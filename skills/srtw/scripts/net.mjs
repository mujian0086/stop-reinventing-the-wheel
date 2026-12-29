// One anonymous GET boundary shared by CLI, desk, MCP, expansion and inspection.
// No credential lookup, redirect following, remote link fetching or automatic retry.
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {HOSTS, VERSION, validateSources, hash, int, invariant, clean} from './common.mjs'

/**
 * Default-anonymous GitHub auth resolver.
 * Never reads env tokens or gh CLI unless explicitly opted in via allowCliAuth=true (--auth).
 */
export function resolveGithubToken({allowCliAuth=false}={}){
  if(!allowCliAuth)return {token:null,source:'anonymous'}
  const env=(process.env.GITHUB_TOKEN||process.env.GH_TOKEN||'').trim()
  if(env)return {token:env,source:process.env.GITHUB_TOKEN?'GITHUB_TOKEN':'GH_TOKEN'}
  try{
    const out=execFileSync('gh',['auth','token'],{timeout:2500,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
    if(out)return {token:out,source:'gh-cli'}
  }catch{}
  return {token:null,source:'anonymous'}
}

const sharedClock = new Map()
const hostRoutes={
 'api.github.com':/^\/(?:search\/repositories|repos\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+(?:\/(?:issues|contents|readme|commits\/HEAD|releases\/latest|git\/trees\/[a-fA-F0-9]{40}))?)$/,
 'raw.githubusercontent.com':/^\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/(?:HEAD|[0-9a-f]{40})\/[\w.@+/-]+$/,
 'hn.algolia.com':/^\/api\/v1\/search$/, 'export.arxiv.org':/^\/api\/query$/,
 'api.crossref.org':/^\/works$/, 'en.wikipedia.org':/^\/w\/api\.php$/,
 'registry.npmjs.org':/^\/(?:-\/v1\/search|(?:%40|@)?[a-z0-9_.-]+(?:%2F[a-z0-9_.-]+)?)$/i,
 'pypi.org':/^\/pypi\/[a-z0-9_.-]+\/json$/i,
 'crates.io':/^\/api\/v1\/crates(?:\/[a-z0-9_-]+)?$/i
}
function gate(source,raw,allowed){
  invariant(allowed.has(source),'来源未启用')
  const u=new URL(raw)
  invariant(raw.length<2400 && u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&HOSTS[source].includes(u.hostname)&&hostRoutes[u.hostname]?.test(u.pathname),'拒绝非预期目的地或路径')
  return u
}
async function read(response,max) {
  if(Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw Error('oversize')}
  if(!response.body)return Buffer.alloc(0)
  const parts=[]
  let n=0
  for await(const bytes of response.body){
    n+=bytes.byteLength
    if(n>max)throw Error('oversize')
    parts.push(bytes)
  }
  return Buffer.concat(parts,n)
}
function emptyRow(source){return {source,calls:0,ok:0,empty:0,failed:0,cached:0,skipped:0,truncated:0,rateLimited:false,notes:[]}}
function count(row){return row.ok?'完成':row.failed?'失败':row.skipped?'受限':'未请求'}
function note(row,n){if(n&&row.notes.length<12&&!row.notes.includes(n))row.notes.push(clean(n,180))}
function reserve(bucket,ms,clock,authed=false){
  const now=performance.now(), prior=clock.get(bucket)??[]
  const times=prior.filter(t=>now-t<62000)
  const gap=bucket==='github-search'?(authed?250:450):bucket==='arxiv'?3250:bucket==='crossref'||bucket==='crates'?1050:bucket==='github'?200:200
  const max=bucket==='github-search'?(authed?24:8):bucket==='github'?(authed?90:48):80
  const t=Math.max(now,(times.at(-1)??-1e6)+gap,(times.at(-max)??-1e6)+62000)
  if(t-now>ms)return null
  clock.set(bucket,[...times,t])
  return t-now
}
export class Session {
  constructor({sources,budget=18,timeout=9000,deadline=35000,signal,transport=globalThis.fetch,clock=sharedClock,githubToken=null,authSource='anonymous'}={}){
    this.allowed=new Set(validateSources(sources))
    this.rows=new Map([...this.allowed].map(x=>[x,emptyRow(x)]))
    this.budget=int(budget,1,60,'budget')
    this.timeout=int(timeout,300,20000,'timeout')
    this.started=performance.now()
    this.cutoff=this.started+int(deadline,500,120000,'deadline')
    this.transport=transport
    this.signal=signal
    this.clock=clock
    this.githubToken=githubToken||null
    this.authSource=this.githubToken?(authSource||'token'):'anonymous'
    this.records=[]; this.refusals=[]; this.cache=new Map()
    this.stopped=new Set();this.pending=new Map()
  }
  get remaining(){return this.budget-this.records.length}
  ledger(){return [...this.rows.values()].map(r=>({...r,status:r.rateLimited?'限流':r.failed&&r.ok?'部分失败':count(r)}))}
  audit(){return {requests:this.records,refusals:this.refusals,ledger:this.ledger(),cost:{requests:this.records.length,budget:this.budget,bytes:this.records.reduce((n,x)=>n+(x.bytes||0),0),elapsedMs:Math.round(performance.now()-this.started)}}}
  skip(source,phase,error,planId) {
    const row=this.rows.get(source)
    if(row){row.skipped++;note(row,phase+' · '+error)}
    if(this.refusals.length<100)this.refusals.push({source,phase,error,planId})
    return {ok:false,skipped:true,error,data:null}
  }
  get(source,raw,phase,parser=x=>JSON.parse(x),options={}){
    const u=gate(source,raw,this.allowed)
    const key=u.href
    if(this.cache.has(key)){this.rows.get(source).cached++;return this.cache.get(key)}
    const bucket=source==='github'&&u.pathname==='/search/repositories'?'github-search':source
    const before=this.pending.get(bucket)||Promise.resolve()
    const p=before.then(()=>this._send(source,key,phase,parser,options,bucket))
    this.pending.set(bucket,p.catch(()=>{}))
    this.cache.set(key,p)
    return p
  }
  async _send(source,url,phase,parse,options,bucket){
    const row=this.rows.get(source)
    const skip=e=>this.skip(source,phase,e,options.planId)
    if(this.stopped.has(bucket))return skip('此接口已停用')
    if(this.signal?.aborted)throw Error('已取消')
    if(this.remaining<=0)return skip('总请求预算用尽')
    const wait=reserve(bucket,this.cutoff-performance.now()-300,this.clock,Boolean(this.githubToken))
    if(wait==null)return skip('留给该源的时间不足')
    if(wait>0)await sleep(Math.ceil(wait),null,{signal:this.signal})
    const ms=Math.min(this.timeout,Math.floor(this.cutoff-performance.now()))
    if(this.signal?.aborted)throw Error('已取消')
    if(ms<200)return skip('到达时间上限')
    if(this.remaining<=0)return skip('总请求预算用尽')
    const started=performance.now()
    const r={id:'R'+(this.records.length+1),source,bucket,phase,url,planId:options.planId,status:0,ok:false,waitMs:Math.round(wait),rows:null,bytes:0,truncated:false}
    this.records.push(r);row.calls++
    let stage='transport'
    try{
      const headers={'User-Agent':'PriorArtRadar/'+VERSION+' (https://github.com/mujian0086/stop-reinventing-the-wheel)',Accept:options.text?'text/plain, application/atom+xml, application/xml':'application/json'}
      if(options.commit&&source==='github')headers.Accept='application/vnd.github.sha'
      if(this.githubToken&&source==='github'&&new URL(url).hostname==='api.github.com')headers.Authorization='Bearer '+this.githubToken
      const timer=AbortSignal.timeout(ms)
      const res=await this.transport(url,{method:'GET',headers,redirect:'error',credentials:'omit',signal:this.signal?AbortSignal.any([timer,this.signal]):timer})
      r.status=res.status
      const remaining=res.headers.get('x-ratelimit-remaining')
      if(remaining!=null)r.remaining=Number(remaining)
      const retry=res.headers.get('retry-after')
      if(retry)r.retryAfter=clean(retry,72)
      if(res.status===429||res.status===403&&(remaining==='0'||retry||/rate limit/i.test((await read(res,32768).catch(()=>Buffer.alloc(0))).toString()))){
        row.rateLimited=true;this.stopped.add(bucket);r.limited=true
      }
      if(!res.ok){
        if(!res.bodyUsed)await res.body?.cancel().catch(()=>{})
        r.error='HTTP '+res.status+(r.limited?' 限流':'')
        throw Error('response')
      }
      const bytes=await read(res,options.max??3_200_000)
      r.bytes=bytes.length;r.sha256=hash(bytes)
      stage='parse'
      const data=parse(bytes.toString('utf8'))
      invariant(data!=null,'shape')
      const n=options.rows?options.rows(data):Array.isArray(data)?data.length:1
      invariant(Number.isSafeInteger(n)&&n>=0,'shape')
      r.rows=n
      if(!n)row.empty++
      const total=options.total?.(data)
      if(Number.isFinite(total)){r.total=total}
      r.truncated=Boolean(/rel="next"/i.test(res.headers.get('link')||'')||total>n||data.incomplete_results||options.more?.(data))
      if(r.truncated){row.truncated++;note(row,phase+' · 只取了部分结果'+(r.total!=null?' ('+n+'/'+total+')':''))}
      if(remaining==='0'){this.stopped.add(bucket);note(row,'本次成功，后续额度为 0')}
      row.ok++;r.ok=true
      return {ok:true,data,request:r}
    }catch(e){
      if(this.signal?.aborted)throw Error('已取消')
      r.error??=e.message==='oversize'?'响应超过读取上限':e.name==='TimeoutError'||e.name==='AbortError'?'超时':stage==='parse'?'响应结构不符':'网络不可用或跳转被拦'
      row.failed++;note(row,phase+' · '+r.error)
      return {ok:false,data:null,error:r.error,request:r}
    }finally{r.ms=Math.round(performance.now()-started)}
  }
}

import {VERSION,uniq,lower,invariant} from './common.mjs'
import {reframe} from './frame.mjs'
import {traceCode} from './trace.mjs'
import {has,norm} from './language.mjs'
import {discover,phrases,repositoryOrder,imported} from './discovery.mjs'
import {validate,plan,outbound,schedule,queryStatus} from './plan.mjs'
import {Session,resolveGithubToken} from './net.mjs'
import {searchGithub,meta,cross,groupExternal} from './sources.mjs'
import {readme,inspect,issues,npmLink,pypiLink,crateLink} from './inspect.mjs'
import {rank,readingList,inspectDocument} from './evidence.mjs'
import {assemble,template} from './verdict.mjs'
import {vocabulary,routes,delta} from './explore.mjs'

export function normalize(input){
  const o={...input}
  if(o.mode==='unwrap'&&o.sources===undefined)o.sources=['github','npm','pypi','crates',...(o.showHN?['hn']:[])]
  if(o.mode==='expand'){o.noIssues=true;o.noHop=true;o.searches=1;o.reads=0}
  if(o.mode==='plan')o.dryRun=true
  return validate(o)
}
function header(s,p) {
  const audit=s.audit()
  return {version:VERSION,format:'srtw.v1',generatedAt:new Date().toISOString(),authSource:s.authSource||'anonymous',plan:p,outbound:outbound(p),queryPlan:queryStatus(p,audit,!s.records.length&&!s.refusals.length),...audit}
}
export function finish(p,rawItems,docs,extra,record,more={},now=Date.now()){
  const repos=rank(rawItems,p,docs,extra,now)
  for(const trace of more.traces||[]){
    const r=repos.find(c=>c.fullName===trace.repo)
    if(!r)continue
    const lines=trace.files.flatMap(f=>f.matches.map(m=>({...m,path:f.path,request:f.request,example:f.example})))
    r.sourceHits=[]
    for(const c of r.cells){
      const need=p.needs.find(n=>n.id===c.id)
      const match=lines.find(m=>need.terms.some(t=>has(norm(m.quote),t)))
      if(!match)continue
      r.sourceHits.push({...match,id:c.id})
      if(c.state==='unknown'||c.state==='clue'||c.state==='tag')c.state='source'
    }
  }
  const output={...record,...extra,plan:p,repos,...assemble(p,repos,extra,record.ledger),
    autonomousExpansion:vocabulary(p,repos,extra),routes:routes(p,repos,extra,docs),
    painPoints:[],round:null,...more}
  if(p.discover)output.discovery=discover(p,extra,repositoryOrder(repos,p))
  else if(p.external?.length)output.external=imported(p)
  output.phrases=output.autonomousExpansion.phrases
  output.reviewTemplate=template(output)
  return output
}
async function gather(s,p){
  const hits=[]
  if(!s.allowed.has('github'))return hits
  const ids=schedule(p).filter(x=>x.source==='github').map(x=>x.id)
  for(const name of p.anchors){
    const m=await meta(s,name,'anchor',ids.shift())
    if(m)hits.push(m)
  }
  for(const track of p.tracks)hits.push(...await searchGithub(s,{...track,planId:ids.shift()},p))
  return hits
}
async function gatherDocs(s,p,rows,existing,amount){
  if(!amount||!s.allowed.has('github'))return []
  const seen=new Set(existing.map(x=>lower(x.fullName)))
  const candidates=uniq([...rows.filter(r=>r.tracks.includes('anchor')), ...readingList(rows,amount+seen.size),
    ...rows.filter(r=>!r.offTopic&&r.role==='index'&&!p.noAwesome)],r=>r.family)
    .filter(r=>!seen.has(lower(r.fullName))).slice(0,amount)
  const docs=[]
  for(const r of candidates){
    if(!s.remaining)break
    const doc=await readme(s,r.fullName)
    if(doc.ok)docs.push(inspectDocument(doc,p))
  }
  return docs
}
export async function engine(input,opts={}){
  const v=normalize(input)
  if(v.mode==='deanchor'){
    const f=reframe(v)
    return {version:VERSION,format:'srtw.v1',generatedAt:new Date().toISOString(),framingOnly:true,...f,authSource:'none',
      outbound:[],requests:[],ledger:[],cost:{requests:0,budget:0,bytes:0,elapsedMs:0},decision:{state:'REFRAME',title:'先拆掉可以改变的假设',why:f.goal,next:f.experiment}}
  }
  const p=plan(v)
  if(v.dryRun){
    const s=new Session({sources:v.sources,budget:v.budget,timeout:v.timeout,deadline:v.deadline,signal:opts.signal,transport:opts.transport,clock:opts.clock,githubToken:null,authSource:'anonymous'})
    const head=header(s,p)
    return {...head,preview:true,decision: p.boundary??{state:'PLAN',title:'检查公开词和来源',why:'规划阶段没有联网。',next:'确认可公开的检索词后再运行。'}}
  }
  if(p.boundary){
    const s=new Session({sources:v.sources,budget:v.budget,timeout:v.timeout,deadline:v.deadline,signal:opts.signal,transport:opts.transport,clock:opts.clock,githubToken:null,authSource:'anonymous'})
    return finish(p,[],[],groupExternal(),header(s,p))
  }
  const auth=v.auth?resolveGithubToken({allowCliAuth:true}):{token:null,source:'anonymous'}
  const s=new Session({sources:v.sources,budget:v.budget,timeout:v.timeout,deadline:v.deadline,signal:opts.signal,transport:opts.transport,clock:opts.clock,githubToken:auth.token,authSource:auth.source})
  if(v.mode==='unwrap'){
    const results=[]
    const ids=schedule(p).filter(x=>x.source==='github').map(x=>x.id)
    const extra=p.showHN?await cross(s,p):groupExternal()
    for(const name of v.anchors){
      const info=await inspect(s,name,v,ids.shift())
      if(v.deep&&!v.noHop&&!info.error&&s.remaining>=3)info.trace=await traceCode(s,info,p)
      results.push(info)
    }
    const discovery=discover(p,extra,[],results)
    if(!p.discover)discovery.items=[]
    return {...header(s,p),results,hn:extra.hn,discovery,phrases:phrases(p,extra,results)}
  }
  const [rawItems,extra]=await Promise.all([gather(s,p),cross(s,p)])
  if(v.mode==='expand'){
    const ranked=rank(rawItems,p,[],extra)
    const terms=vocabulary(p,ranked,extra)
    return {...header(s,p),...terms,query:p.literal}
  }
  const initial=rank(rawItems,p,[],extra)
  const docs=p.noHop?[]:await gatherDocs(s,p,initial,[],v.reads)
  const first=rank(rawItems,p,docs,extra)
  const aug=vocabulary(p,first,extra)
  let round=null
  const followed=[]
  if(!p.noHop&&s.allowed.has('github')&&v.deep&&!p.private&&!p.discover){
    const proposed=aug.terms[0]
    const slots=v.searches-p.tracks.length
    const start=s.records.length
    const discoveries=routes(p,first,extra,docs)
    // One bounded additional search, never a command. Do not send unapproved
    // original text or a URL supplied by external content.
    if(proposed&&slots>0&&s.remaining>=2&&proposed.rank>=4){
      rawItems.push(...await searchGithub(s,{track:'anchored',query:proposed.query,sort:'best',field:'default'},p))
    }
    let recovered=0
    for(const item of discoveries.slice(0,3)){
      if(s.remaining<3||recovered>=2||s.stopped.has('github'))break
      const target=await meta(s,item.slug,'linked')
      followed.push({slug:item.slug,relation:item.relation,from:item.from,url:item.url,matched:item.matches,found:Boolean(target)})
      if(target){
        rawItems.push({...target,hopSeed:item.from})
        recovered++
      }
    }
    const reranked=rank(rawItems,p,docs,extra)
    if(s.records.length>start&&v.reads){
      const previously=new Set(first.map(r=>lower(r.fullName)))
      const fresh=reranked.filter(r=>!previously.has(lower(r.fullName)))
      const used=s.records.filter(r=>r.phase==='readme').length
      docs.push(...await gatherDocs(s,p,fresh,docs,Math.max(0,Math.min(2,v.reads-used))))
    }
    const second=rank(rawItems,p,docs,extra)
    round={...delta(first,second,s.records.length-start),
      query:s.records.slice(start).find(r=>r.phase==='anchored')?proposed.query:null,
      first:readingList(first).map(r=>r.fullName),contract:p.contract}
  }
  const ranked=rank(rawItems,p,docs,extra)
  const painPoints=[],issueChecks=[],traces=[]
  if(v.deep&&!p.noHop&&s.allowed.has('github')&&s.remaining>=3){
    const target=readingList(ranked,1)[0]
    if(target){
      const tr=await traceCode(s,target,p)
      if(!p.private&&!p.discover&&tr.manifest?.dependencyEntries?.length){
        const linkedRepos=[]
        for(const dep of tr.manifest.dependencyEntries){
          if(linkedRepos.length>=3||s.remaining<2)break
          const hit=dep.ecosystem==='pypi'&&s.allowed.has('pypi')?await pypiLink(s,dep.name)
            :dep.ecosystem==='npm'&&s.allowed.has('npm')?await npmLink(s,dep.name)
            :dep.ecosystem==='cargo'&&s.allowed.has('crates')?await crateLink(s,dep.name):null
          if(hit&&lower(hit.slug)!==lower(target.fullName)&&!linkedRepos.some(x=>lower(x.slug)===lower(hit.slug)))linkedRepos.push(hit)
        }
        tr.linkedRepos=linkedRepos
        for(const lr of linkedRepos){
          if(s.remaining<2||s.stopped.has('github'))break
          if(rawItems.some(x=>lower(x.fullName)===lower(lr.slug)))continue
          const upstream=await meta(s,lr.slug,'linked')
          followed.push({slug:lr.slug,relation:'dependency:'+lr.ecosystem,from:target.fullName,url:'https://github.com/'+lr.slug,matched:[lr.name],found:Boolean(upstream)})
          if(upstream)rawItems.push({...upstream,hopSeed:target.fullName})
        }
      }
      traces.push(tr)
    }
  }
  if(!p.noIssues&&s.allowed.has('github')){
    const candidates=readingList(ranked,v.deep?2:1)
    for(const r of candidates){
      const result=await issues(s,r)
      painPoints.push(...result.items)
      issueChecks.push({fullName:r.fullName,status:result.status})
    }
  }
  if(opts.signal?.aborted)throw Error('已取消')
  return finish(p,rawItems,docs,extra,header(s,p),{painPoints,issueChecks,round,traces,followed})
}
export function compareReports(a,b){
  invariant(a?.plan?.contract&&a.plan.contract===b?.plan?.contract&&a.shortlist&&b.shortlist,'仅比较需求、来源和条件完全一致的两份侦察报告')
  const previously=new Map(a.repos.map(r=>[lower(r.fullName),r]))
  const old=new Set(a.shortlist.map(s=>lower(s.fullName)))
  const now=new Set(b.shortlist.map(s=>lower(s.fullName)))
  const changed=b.repos.flatMap(r=>{
    const prev=previously.get(lower(r.fullName))
    if(!prev)return []
    const diff=['license','archived','pushedAt','disabled'].filter(k=>prev[k]!==r[k])
    if(prev.document?.digest&&r.document?.digest&&prev.document.digest!==r.document.digest)diff.push('README')
    return diff.length?[{repo:r.fullName,changed:diff}]:[]
  })
  return {contract:a.plan.contract,entered:[...now].filter(x=>!old.has(x)),left:[...old].filter(x=>!now.has(x)),
    changed,...delta(a.repos,b.repos,b.cost.requests),before:a.decision.state,after:b.decision.state,
    warning:'榜单变化只说明两次记录不同。来源故障和排序波动都能造成变化。'}
}

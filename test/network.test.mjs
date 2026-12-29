import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {Session} from '../skills/prior-art-radar/scripts/net.mjs'
import {engine} from '../skills/prior-art-radar/scripts/engine.mjs'
import {hash} from '../skills/prior-art-radar/scripts/common.mjs'
import {feed} from '../skills/prior-art-radar/scripts/sources.mjs'
const session=(transport,extra={})=>new Session({sources:['github'],clock:new Map(),transport,...extra})
const g='https://api.github.com/',search=g+'search/repositories?q=',repoUrl=g+'repos/demo/reader'
const json=(obj,status=200,headers={})=>new Response(JSON.stringify(obj),{status,headers})
const item=(name,description='audio codec offline')=>({full_name:name,description,topics:[],license:{spdx_id:'MIT'}})
test('destinations and scope are validated before transport',()=>{
  let requests=0
  const s=session(async()=>{requests++;return json({})})
  assert.throws(()=>s.get('npm','https://registry.npmjs.org/example','x'))
  for(const url of ['https://example.org/','http://api.github.com/search/repositories','https://user@api.github.com/search/repositories',
    'https://api.github.com:8888/search/repositories',g+'unknown',g+'repos/demo/repo/releases/latest#fragment'])
    assert.throws(()=>s.get('github',url,'x'))
  assert.equal(requests,0)
})
test('bounded anonymous GET, identical requests share their result and hash',async()=>{
  let init
  const s=session(async (url,opt)=>{init=opt;return json({hello:'world'})})
  const [a,b]=await Promise.all([s.get('github',repoUrl,'read'),s.get('github',repoUrl,'read')])
  assert.ok(a.ok&&b.ok)
  assert.equal(a,b)
  assert.deepEqual([init.method,init.credentials,init.redirect],['GET','omit','error'])
  assert.deepEqual(Object.keys(init.headers).sort(),['Accept','User-Agent'])
  assert.equal(s.audit().cost.requests,1)
  assert.equal(s.ledger()[0].cached,1)
  assert.equal(s.records[0].sha256,hash('{"hello":"world"}'))
})
test('successful last page consumes remaining search quota without blocking ordinary reads',async()=>{
  const s=session(async u=>u===repoUrl?json({}):json([] ,200,{'x-ratelimit-remaining':'0'}))
  const a=await s.get('github',search+'a','a')
  const b=await s.get('github',search+'b','b')
  const c=await s.get('github',repoUrl,'repo')
  assert.ok(a.ok&&b.skipped&&c.ok)
  assert.deepEqual(s.records.map(x=>x.bucket),['github-search','github'])
})
for(const code of [403,429])test('respect quota response '+code+' without retry',async()=>{
  const s=session(async()=>json({message:'slow down'},code,{'retry-after':'300','x-ratelimit-remaining':'0'}))
  const a=await s.get('github',search+'a','a')
  const b=await s.get('github',search+'b','b')
  assert.equal(a.request.limited,true)
  assert.equal(a.request.retryAfter,'300')
  assert.ok(b.skipped)
  assert.equal(s.records.length,1)
})
test('ordinary 403 differs from rate limiting',async()=>{
  const s=session(async()=>json({message:'unavailable'},403,{'x-ratelimit-remaining':'5'}))
  await s.get('github',repoUrl,'x')
  assert.equal(s.ledger()[0].rateLimited,false)
  assert.equal(s.ledger()[0].failed,1)
})
test('429, timeout, bad payload, and an empty success do not collapse into a single status',async()=>{
  const o={literal:'audio codec',noHop:true,noIssues:true}
  const data=await engine(o,{clock:new Map(),transport:async u=>{
    const host=new URL(u).hostname
    if(host==='api.github.com')return json({items:[],total_count:0})
    if(host==='registry.npmjs.org')return json({objects:[]})
    if(host==='api.crossref.org')return json({message:{items:[{title:['Audio codec review'],DOI:'10.2000/ABC'}]}})
    if(host==='export.arxiv.org')return new Response('<feed>invalid')
    if(host==='hn.algolia.com')throw Object.assign(Error('private stack'),{name:'TimeoutError'})
    return json({},429)
  }})
  const row=k=>data.ledger.find(x=>x.source===k)
  assert.equal(data.cost.requests,6)
  assert.equal(data.decision.state,'INCOMPLETE')
  assert.equal(row('github').empty,1)
  assert.equal(row('arxiv').failed,1)
  assert.equal(row('wiki').rateLimited,true)
  assert.match(row('hn').notes.join(),/超时/)
  assert.equal(data.works.length,1)
  assert.ok(!JSON.stringify(data).includes('private stack'))
})
test('query audit matches requests across all six sources',async()=>{
  const urls=[]
  const input={mode:'scout',mechanisms:['audio codec','subtitle format'],contradictions:['latency vs cost'],deep:true,noHop:true,noIssues:true}
  const mock=async u=>{
    urls.push(decodeURIComponent(u))
    const host=new URL(u).hostname
    const feed='<feed><entry><id>https://arxiv.org/abs/2201.12345</id><title>Audio Codec</title><arxiv:doi>10.120/ABC</arxiv:doi></entry></feed>'
    return host==='api.github.com'?json({items:[item('demo/sound')],total_count:33}):
      host==='export.arxiv.org'?new Response(feed):host==='api.crossref.org'?json({message:{items:[{title:['Audio codec analysis'],DOI:'10.120/ABC'}]}}):
      host==='hn.algolia.com'?json({hits:[{objectID:'77',title:'Audio codec',url:'https://github.com/demo/sound'}]}):
      host==='registry.npmjs.org'?json({objects:[{package:{name:'codec',links:{repository:'git+https://github.com/demo/sound.git'}}}]}):
      json({query:{search:[{title:'Audio codec'}]}})
  }
  const a=await engine(input,{transport:mock,clock:new Map()})
  assert.equal(a.requests.length,urls.length)
  assert.equal(a.ledger.reduce((s,x)=>s+x.calls,0),urls.length)
  assert.equal(a.ledger.filter(x=>x.ok).length,6)
  assert.equal(a.ledger.find(x=>x.source==='github').truncated,3)
  assert.equal(a.works.length,1)
  assert.equal(a.repos[0].packs.length,1)
  assert.equal(a.repos[0].stories.length,1)
  for(const e of a.outbound)for(const term of e.terms)assert.ok(a.requests.some(x=>x.source===e.source&&decodeURIComponent(x.url).includes(term)))
})
test('a total cap applies across concurrent sources',async()=>{
  let sent=0
  const a=await engine({mechanisms:['audio codec'],budget:1},{clock:new Map(),transport:async()=>{sent++;return json({items:[]})}})
  assert.equal(a.cost.requests,1)
  assert.equal(sent,1)
  assert.ok(a.refusals.length>=5)
})
test('real cancellation of pending work is not an empty success',async()=>{
  const c=new AbortController()
  const s=session(async(_,opt)=>{c.abort();await delay(1000,null,{signal:opt.signal})},{signal:c.signal})
  await assert.rejects(s.get('github',repoUrl,'read'),/取消/)
})
test('an actual timer interrupts a slow fixture',async()=>{
  const s=session(async(_,opt)=>{await delay(1000,null,{signal:opt.signal});return json([])},{timeout:300})
  const a=await s.get('github',repoUrl,'read')
  assert.equal(a.error,'超时')
})
test('reject both stated and streamed response overflows',async()=>{
  for(const headers of [{},{'content-length':'8100000'}]){
    const s=session(async()=>new Response('abcdefgh',{headers}))
    const a=await s.get('github',repoUrl,'read',x=>x,{max:4})
    assert.match(a.error,/上限/)
  }
})
test('schema failures stay visible, including unavailable or private repository metadata',async()=>{
  for(const malformed of [new Response('bad'),json({items:{}}),json({items:[{...item('demo/repo'),private:true}]})]){
    const r=await engine({mechanisms:['audio codec'],sources:['github'],noHop:true,noIssues:true},{clock:new Map(),transport:async()=>malformed})
    assert.equal(r.decision.state,'INCOMPLETE')
    assert.equal(r.ledger[0].failed,1)
    assert.equal(r.ledger[0].empty,0)
  }
  for(const f of ['nonsense','<feed><entry><title>Error</title></entry></feed>','<!DOCTYPE foo><feed></feed>'])assert.throws(()=>feed(f))
})
test('linked discoveries respect the total README cap, not an extra per-round allowance',async()=>{
  const fetcher=async u=>{
    const p=new URL(u).pathname
    if(p==='/search/repositories')return json({items:[item('demo/first')]})
    if(p.endsWith('/readme'))return json({content:Buffer.from('Audio codec built with https://github.com/demo/second').toString('base64')})
    if(p==='/repos/demo/second')return json(item('demo/second'))
    return json({},404)
  }
  const r=await engine({mechanisms:['audio codec'],needs:['离线=offline'],sources:['github'],searches:1,deep:true,reads:1,noIssues:true},
     {transport:fetcher,clock:new Map()})
  assert.equal(r.requests.filter(x=>x.phase==='readme').length,1)
  assert.equal(r.round.newFamilies,1)
  assert.equal(r.requests.filter(x=>x.bucket==='github-search').length,1)
})

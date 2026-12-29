import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from '../skills/srtw/scripts/engine.mjs'
import {handleJsonRpcMessage} from '../skills/srtw/scripts/mcp-server.mjs'
import {renderCompact,renderMarkdown,renderHtml} from '../skills/srtw/scripts/render.mjs'
import {discover,community,phrases,relations,repositoryOrder} from '../skills/srtw/scripts/discovery.mjs'
import {parseArgs} from '../skills/srtw/scripts/cli.mjs'

const request={literal:'private project',private:true,mechanisms:['music discovery'],adjacents:['concert archives'],sources:['hn','wiki'],showHN:true,wikiLists:true,discover:true}
const product={title:'Show HN: Crate – Music discovery',url:'https://crate.example/',objectID:'23'}
const hand={origin:'manual',title:'Independent directory',url:'https://manual.example/'}
function mock(calls=[]){
  return {clock:new Map(),transport:async url=>{
    calls.push(url)
    const u=new URL(url)
    if(u.hostname==='hn.algolia.com')return Response.json({hits:u.searchParams.get('tags')==='show_hn'?[product]:[]})
    if(u.hostname==='en.wikipedia.org')return Response.json({query:{search:[{title:'Comparison of concert archives',snippet:'music discovery'}]}})
    throw Error('unexpected host')
  }}
}
test('one public schedule across preview, execution and failures, no ID leakage',async()=>{
  const calls=[],io=mock(calls)
  const input={...request,external:[hand],objects:['local words'],actions:['local action']}
  const preview=await engine({...input,dryRun:true},io)
  assert.equal(calls.length,0)
  const result=await engine(input,io)
  assert.deepEqual(result.outbound,preview.outbound)
  assert.equal(calls.length,4)
  assert.ok(calls.some(u=>u.includes('tags=show_hn')))
  assert.ok(calls.some(u=>decodeURIComponent(u).includes('intitle:Comparison concert archives')))
  assert.doesNotMatch(decodeURIComponent(calls.join(' ')),/local |private project|manual.example/)
  assert.deepEqual(result.queryPlan.map(j=>j.status),['empty','ok','ok','ok'])
  assert.deepEqual(result.queryPlan.map(j=>j.id),preview.queryPlan.map(j=>j.id))
  assert.equal(result.discovery.items[0].url,product.url)
  assert.equal(result.discovery.external[0].source,'manual')
  assert.equal(result.decision.state,'HOLD')
  for(const render of [renderCompact,renderHtml,renderMarkdown]){
    const s=render(result)
    for(const url of [product.url,hand.url,'https://news.ycombinator.com/item?id=23'])assert.ok(s.includes(url),url)
  }
})
test('CLI flags and MCP use the same discovery view and anonymous query scope',async()=>{
  const args=parseArgs(['scout','private project','--private','-m','music discovery','-a','concert archives','--discover','--sources','hn,wiki','--show-hn','--wiki-lists','--object','song','--action','listen'])
  const expected=await engine(args.input,mock())
  const {literal,...rest}=request
  const res=await handleJsonRpcMessage({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'srtw_retrieve',arguments:{query:literal,...rest,objects:['song'],actions:['listen']}}},mock())
  assert.deepEqual(res.result.structuredContent.discovery.items.map(x=>x.id),expected.discovery.items.map(x=>x.id))
  assert.equal(res.result.structuredContent.queryPlan.length,4)
  assert.match(res.result.content[0].text,/crate\.example/)
})
test('quota and slot exhaustion never masquerade as empty responses',async()=>{
  const args={...request,sources:['hn'],wikiLists:false}
  for(const status of [429,200]){
    let calls=0
    const r=await engine({...args,budget:1},{clock:new Map(),transport:async()=>{calls++;return Response.json({hits:[]},{status})}})
    assert.equal(calls,1)
    assert.deepEqual(r.queryPlan.map(x=>x.status),[status===429?'failed':'empty','skipped'])
    assert.ok(r.queryPlan[1].reason)
  }
  const r=await engine({...args,discover:false,showHN:false,dryRun:true})
  assert.equal(r.queryPlan.at(-1).status,'unassigned')
})
test('manual data cannot claim verification, insert script or create requests',async()=>{
  await assert.rejects(engine({...request,external:[{...hand,title:'</script><b>unsafe</b>'}],dryRun:true}))
  const external=[{...hand,level:'verified',title:'<img onerror=unsafe>'}]
  const r=await engine({...request,external},mock())
  assert.equal(r.discovery.external[0].level,'lead')
  assert.ok(!renderHtml(r).includes('<img onerror=unsafe'))
  for(const url of ['javascript:alert(1)','https://user:pw@test.example','https://127.0.0.1/','https://host.example/?key=x']){
    await assert.rejects(engine({...request,external:[{...hand,url}],dryRun:true}))
  }
  await assert.rejects(engine({...request,sources:['github'],dryRun:true}))
})
test('same destination combines post provenance, different pages stay separate',()=>{
  const a=[1,2,3].map(n=>({...product,url:product.url+(n===2?'?utm_source=test':n===3?'other':''),hnUrl:'https://news.ycombinator.com/item?id='+n}))
  const result=community(a,request)
  assert.equal(result.links.length,2)
  assert.equal(result.links[0].origins.length,2)
})
test('unfamiliar vocabulary and papers survive without a repository',()=>{
  const extra={works:[{title:'Bibliographic coupling',summary:'Music discovery for collectors',url:'https://example.org/article',request:'R1',source:'arxiv'}]}
  assert.equal(discover(request,extra).items[0].kind,'paper')
  assert.ok(phrases(request,extra,[]).some(x=>x.query==='bibliographic coupling'&&x.request==='R1'))
})
test('named seed relationships stop at one hop and retain direction, section and source',async()=>{
  const md='## Alternatives\n[A](https://github.com/demo/alpha)\n## Other\n[ignore](https://github.com/demo/extra)\nInspired by https://beta.example/'
  const refs=relations(md,'demo/root','https://github.com/demo/root/blob/HEAD/README.md','R2')
  assert.deepEqual(refs.map(x=>x.relation),['alternatives','inspired by'])
  assert.match(refs[0].proof,/#L2$/)
  const calls=[]
  const result=await engine({mode:'unwrap',private:true,anchors:['demo/root'],noIssues:true,sources:['github']},{
    clock:new Map(),transport:async url=>{
      calls.push(url)
      if(url.endsWith('readme'))return Response.json({content:Buffer.from(md).toString('base64')})
      if(url.endsWith('contents'))return Response.json([])
      return Response.json({full_name:'demo/root',topics:['spatial-audio']})
    }})
  assert.equal(calls.length,3)
  assert.ok(calls.every(x=>x.startsWith('https://api.github.com/repos/demo/root')))
  assert.equal(result.discovery.related.length,2)
  assert.ok(result.phrases.some(x=>x.query==='spatial audio'))
  assert.match(renderCompact(result),/beta\.example/)
})
test('stars cannot alter local object priority, family and exclusion gates survive',()=>{
  const rows=['legacy','modern','third'].map((name,i)=>({fullName:'example/'+name,description:i?'GLtf support':'obj viewer',
    topics:[],useful:[],eligible:i<2,family:name,score:5-i,stars:i?0:99999,url:'https://github.com/example/'+name,hits:[{identity:'x'}]}))
  const rank=()=>repositoryOrder(rows,{objects:['gltf']}).map(x=>x.title)
  assert.deepEqual(rank(),['example/modern','example/legacy'])
  rows[0].stars=0;rows[1].stars=99999
  assert.deepEqual(rank(),['example/modern','example/legacy'])
})

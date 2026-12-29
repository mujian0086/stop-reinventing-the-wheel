import test from 'node:test'
import assert from 'node:assert/strict'
import {engine} from '../skills/srtw/scripts/engine.mjs'
import {renderCompact,renderMarkdown} from '../skills/srtw/scripts/render.mjs'
import {relations,phrases} from '../skills/srtw/scripts/discovery.mjs'
import {handleJsonRpcMessage} from '../skills/srtw/scripts/mcp-server.mjs'

const sample={literal:'Music discovery',mechanisms:['music discovery','library search','audio collections','catalog search'],
  adjacents:['concert archive','digital collections'],sources:['github','hn','wiki','arxiv','crossref','npm'],
  searches:6,reads:0,noIssues:true,budget:18,private:true,
  needs:['music','discovery','archive','library','sound','catalog','concert','audio']}
const host={origin:'host',title:'Other app',url:'https://supplement.example/'}
function io(urls=[],empty=true){
  let batch=0
  return {clock:{get(){},set(){}},transport:async url=>{
    urls.push(url)
    const u=new URL(url)
    switch(u.hostname){
      case 'api.github.com':{
        const n=++batch
        return Response.json({items:Array.from({length:12},(_,i)=>({
          full_name:'test/music'+n+'x'+i,description:'Music discovery, concert archive, library search, sound catalog, audio collections '+n+'x'+i,
          license:{spdx_id:'MIT'},pushed_at:new Date().toISOString(),stargazers_count:i+2}))})
      }
      case 'hn.algolia.com':return Response.json({hits:Array.from({length:5},(_,i)=>({
        objectID:String(15+i),title:'Show HN: Music discovery via record shops '+i,url:'https://app'+i+'.example/'}))})
      case 'en.wikipedia.org':return Response.json({query:{search:[{title:'Music discovery via record collections',snippet:'music discovery'}]}})
      case 'api.crossref.org':return Response.json({message:{items:[]}})
      case 'registry.npmjs.org':return Response.json({objects:[]})
      case 'export.arxiv.org':return new Response(empty?'<feed></feed>':'<feed><entry><id>2401.1234</id><title>Music discovery</title></entry></feed>')
      default:throw Error('unexpected destination')
    }
  }}
}
test('legacy reports keep the original shortlist first and never enable discovery implicitly',async()=>{
  const r=await engine(sample,io())
  assert.ok(r.repos.length>=40&&r.shortlist.length===5&&r.smallProjectGems.length)
  assert.equal(Boolean(r.discovery),false)
  assert.doesNotMatch(renderMarkdown(r),/Open first|先打开这些/)
})
test('long mixed reports keep the original leaders, gems, status and costs in CLI and MCP',async()=>{
  const input={...sample,discover:true,showHN:true,wikiLists:true,external:[host]}
  const report=await engine(input,io())
  const {literal,noIssues,...args}=input
  const m=await handleJsonRpcMessage({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'srtw_retrieve',arguments:{...args,query:literal,include_issues:false}}},io())
  assert.ok(!m.result.isError)
  const compact=renderCompact(report)
  assert.ok(compact.split('\n').length<=55)
  for(const body of [compact,m.result.content[0].text]){
    for(const r of report.shortlist.slice(0,3))assert.ok(body.includes(r.fullName),r.fullName)
    assert.match(body,/低星组件|Small-Project Gems/)
    assert.match(body,/成本|Requests:/)
    assert.match(body,/app0\.example/)
    assert.match(body,/supplement\.example/)
  }
  assert.ok(!report.discovery.items.some(x=>x.kind==='external'))
  const native=await engine({...input,external:[]},io())
  assert.deepEqual(report.discovery.items,native.discovery.items)
  assert.equal(report.discovery.items.length,5)
  assert.ok(m.result.structuredContent.smallProjectGems.length)
  for(const n of report.needs)n.label='['.repeat(320)
  const huge=renderCompact(report)
  assert.ok(huge.length<=16000&&huge.split('\n').length<=55)
  assert.match(huge,/低星组件|Small-Project Gems/)
  assert.match(huge,/成本|Requests:/)
  for(const t of report.shortlist.slice(0,3))assert.ok(huge.includes(t.fullName))
})
test('every conditional external search has a public plan, trigger and request id',async()=>{
  const input={mechanisms:['music discovery'],sources:['hn','arxiv'],deep:true}
  for(const flags of [{private:true},{discover:true},{noHop:true},{}]){
    const urls=[],o={...input,...flags}
    const preview=await engine({...o,dryRun:true},io(urls))
    assert.equal(urls.length,0)
    const r=await engine(o,io(urls))
    assert.equal(r.requests.length,Object.keys(flags).length?2:4)
    assert.deepEqual(r.outbound,preview.outbound)
    for(const req of r.requests){
      const row=preview.queryPlan.find(x=>x.id===req.planId)
      assert.ok(row&&row.source===req.source&&row.phase===req.phase)
      assert.equal(r.queryPlan.find(x=>x.id===row.id).request,req.id)
      if(['fallback','postmortem'].includes(req.phase)){
        assert.ok(row.condition)
        assert.ok(preview.outbound.some(e=>e.conditional?.some(j=>j.id===row.id)))
        const u=new URL(req.url)
        assert.equal(u.searchParams.get(req.source==='arxiv'?'search_query':'query'),row.query)
      }
    }
  }
  const limited=await engine({...input,budget:2},io())
  assert.deepEqual(limited.queryPlan.filter(x=>x.condition).map(x=>x.status),['skipped','skipped'])
  const r=await engine(input,io([],false))
  assert.equal(r.queryPlan.find(t=>t.phase==='fallback').status,'skipped')
  assert.equal(r.requests.length,3)
})
test('expand shows anchored and independent vocabulary together',async()=>{
  const r=await engine({mode:'expand',mechanisms:['music discovery'],sources:['wiki','hn']},io())
  assert.ok(r.phrases.length&&r.terms.length)
  for(const text of [renderMarkdown(r),renderCompact(r)]){
    assert.ok(text.includes(r.terms[0].query))
    assert.ok(text.includes(r.phrases[0].query))
  }
})
test('case aliases share one seed and badges do not count as relations',async()=>{
  const r=await engine({mode:'unwrap',anchors:['Example/A','example/a'],sources:['github'],private:true,dryRun:true})
  assert.deepEqual(r.plan.anchors,['Example/A'])
  const offers=phrases(r.plan,{},[{fullName:'example/a',url:'https://github.com/example/a',topics:['audio-index']}])
  assert.equal(offers[0].query,'audio index')
  const a=relations('## Related projects\n[![ci](https://img.shields.io/badge/build-green)](https://github.com/demo/ci)\n[original](https://github.com/demo/root)','demo/tool','https://github.com/demo/tool/blob/HEAD/README.md','R1')
  assert.deepEqual(a.map(t=>t.title),['demo/root'])
})

test('standalone Show HN survives a full discussion list and tracks overlapping requests',async()=>{
  const story=id=>({objectID:String(id),title:(id===5?'Show HN: ':'')+'Sound tool '+id,url:'https://sound.example/'+id})
  const input={literal:'Sound tools',mechanisms:['field recording'],sources:['hn'],showHN:true}
  const fixture=ids=>({clock:new Map(),transport:async url=>{
    const tag=new URL(url).searchParams.get('tags')
    return Response.json({hits:(tag==='show_hn'?ids:[1,2,3,4,5,6]).map(story)})
  }})
  const r=await engine(input,fixture([7,8,9]))
  assert.equal(r.hn.length,9)
  assert.equal(r.discovery,undefined)
  const [ordinary,show]=renderMarkdown(r).split('## Show HN\n')
  assert.ok(show)
  for(const id of [1,2,3,4])assert.ok(ordinary.includes(story(id).url))
  for(const id of [7,8,9]){
    assert.ok(show.includes(story(id).url))
    assert.ok(show.includes('https://news.ycombinator.com/item?id='+id))
    assert.ok(!ordinary.includes(story(id).url))
  }
  assert.ok(!show.includes(story(5).url)) // Title alone is not provenance.
  const overlap=await engine(input,fixture([2,6,9]))
  assert.equal(overlap.hn.length,7)
  const md=renderMarkdown(overlap)
  assert.ok(md.split('## Show HN\n')[1].includes(story(6).url))
  assert.equal(md.split(story(2).url).length,2)
  const legacy=await engine({...input,showHN:false},fixture([]))
  assert.doesNotMatch(renderMarkdown(legacy),/^## Show HN$/m)
})

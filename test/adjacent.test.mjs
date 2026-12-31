import test from 'node:test'
import assert from 'node:assert/strict'
import {adjacentLeads,renderCompact,renderMarkdown} from '../skills/srtw/scripts/render.mjs'
import {engine} from '../skills/srtw/scripts/engine.mjs'
import {handleJsonRpcMessage} from '../skills/srtw/scripts/mcp-server.mjs'

const args={private:true,mechanisms:['warehouse shipping'],adjacents:['duplicate suppression'],sources:['github'],budget:2,reads:0,searches:2}
const transport=async url=>{
  const side=new URL(url).searchParams.get('q')==='duplicate suppression'
  return Response.json({total_count:5,items:Array.from({length:5},(_,i)=>({
    full_name:(side?'radio/echo':'store/shipping')+i,description:side?'audio feedback':'warehouse shipping',stargazers_count:i
  }))})
}
test('adjacent hits stay separate with their actual source positions',async()=>{
  const r=await engine({...args,literal:'shipping',mode:'scout',noIssues:true},{transport,clock:new Map()})
  const copy=structuredClone(r),rows=adjacentLeads(r)
  assert.deepEqual(rows.map(x=>x.rank),[1,2,3])
  assert.equal(rows[0].stars,0)
  for(const text of [renderMarkdown(r),renderCompact(r)]){
    assert.match(text,/radio\/echo2/)
    assert.match(text,/offTopic/)
    assert.doesNotMatch(text,/radio\/echo3/)
  }
  assert.deepEqual(r,copy)
  r.requests.find(q=>q.phase==='adjacent').ok=false
  assert.deepEqual(adjacentLeads(r),[])
})
test('MCP presents the same unverified leads separately',async()=>{
  const {result}=await handleJsonRpcMessage({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'srtw_retrieve',arguments:{...args,query:'shipping',auto_expand:false,include_issues:false}}},{transport,clock:new Map()})
  assert.match(result.content[0].text,/radio\/echo2/)
  assert.equal(result.structuredContent.adjacentLeads[2].rank,3)
  assert.ok(!result.structuredContent.shortlist.some(x=>x.fullName.startsWith('radio/')))
})

test('crowded discovery cannot hide adjacent evidence, leaders, query status or cost',async()=>{
  const r=await engine({...args,literal:'shipping',mode:'scout',noIssues:true},{transport,clock:new Map()})
  r.plan.discover=true
  const items=Array.from({length:70},(_,i)=>({id:i,title:'Extra '+i,url:'https://example.org/'+i}))
  r.discovery={items:items.slice(0,5),community:items}
  for(const padding of [0,650]){
    for(const x of items)x.title='Extra '+x.id+'x'.repeat(padding)
    const text=renderCompact(r)
    assert.ok(text.length<=16000)
    assert.ok(text.split('\n').length<=55)
    assert.match(text,/radio\/echo2.*offTopic/)
    assert.match(text,/Queries · |查询 · /)
    assert.match(text,/Requests: |成本/)
    for(const x of [...r.shortlist.slice(0,3),...r.smallProjectGems.slice(0,4)])assert.ok(text.includes(x.fullName))
  }
})

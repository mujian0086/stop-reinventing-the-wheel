import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lookup} from '../skills/srtw/scripts/lookup.mjs'
import {handleJsonRpcMessage} from '../skills/srtw/scripts/mcp-server.mjs'

const report={format:'srtw.v1',plan:{needs:[]},repos:[
  {fullName:'a/demo',url:'https://github.com/a/demo',family:'a/demo',stars:0},
  {fullName:'b/demo',url:'https://github.com/b/demo',family:'a/demo',stars:3}
],shortlist:[],smallProjectGems:[{fullName:'a/demo'}],
registries:[{name:'@a/demo',registry:'npm',repoSlug:'A/Demo',url:'https://www.npmjs.com/package/@a/demo'}],
hn:[{title:'one post',url:'https://github.com/B/demo',hnUrl:'https://news.ycombinator.com/item?id=123',request:'R1',points:1,comments:2}],
requests:[{url:'https://api.github.com/repos/a/demo/readme',phase:'readme',ok:false,status:404,id:'R2'}]}
test('same family across forks, registry and HN keeps facts and failure scoped to each repo',()=>{
  const listing=lookup(report,{group:'hn'})
  assert.match(listing,/1 families/)
  const id=JSON.parse(listing.split('\n')[2])[0]
  const view=lookup(report,{query:id})
  assert.equal(view,lookup(report,{query:'@a/demo'}))
  assert.match(view,/page 1\/2/)
  const all=view+'\n'+lookup(report,{query:id,page:2})
  for(const text of ['0 ★','3 ★','failed','404','not checked','item?id=123','npm','Not sampled'])assert(all.includes(text),text)
  assert.match(lookup(report,{group:'unlisted'}),/0 families/)
  assert.throws(()=>lookup(report,{page:2}))
})
test('ambiguous titles, pagination and untrusted data',()=>{
 const r={format:'srtw.v1',repos:[],shortlist:[],plan:{external:Array.from({length:9},(_,n)=>({title:'demo',url:'https://example.org/'+n,origin:'manual'}))}}
 assert.match(lookup(r,{query:'demo',page:2}),/9 families.*page 2\/2/)
 assert.match(lookup(r,{query:'https://example.org/8'}),/manual/)
 assert.match(lookup(r,{query:'missing'}),/0 families/)
 assert.throws(()=>lookup(r,{group:'private'}))
 assert.throws(()=>lookup(r,{page:0}))
 assert.throws(()=>lookup({...r,preview:true}))
})
test('MCP only accepts the retained unexpired snapshot in this session and never reads a path',async()=>{
 const saved={id:'known',report,expires:Date.now()+60000}
 const call=async(session,extra={})=>(await handleJsonRpcMessage({id:1,jsonrpc:'2.0',method:'tools/call',params:{name:'srtw_lookup',arguments:{snapshot:'known',...extra}}},{session,transport:()=>assert.fail('network')})).result
 assert.match((await call({saved})).content[0].text,/1 families/)
 for(const s of [{},{saved:{...saved,expires:0}},{saved:{...saved,id:'different'}}])assert((await call(s)).isError)
 assert((await call({saved},{path:'scan.json'})).isError)
})
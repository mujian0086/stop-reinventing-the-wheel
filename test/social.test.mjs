import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lookup} from '../skills/srtw/scripts/lookup.mjs'
import {handleJsonRpcMessage} from '../skills/srtw/scripts/mcp-server.mjs'
const r={format:'srtw.v1',repos:[{fullName:'a/tool',stars:0}],shortlist:[],plan:{external:[{title:'other',url:'https://example.org/',origin:'host'}]}}
const p={url:'https://x.com/author/status/123?s=20',text:'See https://github.com/A/Tool.'}
test('host aliases coalesce without changing native lookup or scores',()=>{
 const before=JSON.stringify(r)
 const xInbox=[p,{...p,url:'https://twitter.com/author/status/123'}, {...p,url:'https://x.com/i/status/125'}]
 const text=lookup(r,{xInbox,query:'a/tool'})
 assert.match(text,/2 unique posts/)
 assert.equal(text.match(/"external",/g).length,2)
 assert.match(text,/0 ★/)
 assert(!text.includes('?s='))
 assert.equal(JSON.stringify(r),before)
 assert(!lookup(r,{query:'a/tool'}).includes('status/123'))
})
test('one post can identify multiple leads, with no implicit verification',()=>{
 const xInbox=[{...p,links:['https://github.com/b/test','https://github.com/a/tool']}]
 assert.match(lookup(r,{xInbox}),/2 families/)
 assert.match(lookup(r,{xInbox,query:'b/test'}),/External pages not fetched/)
 assert.match(lookup(r,{xStatus:'limited',xInbox}),/host limited/)
 for(const xStatus of ['unavailable','failed','empty','limited'])assert.match(lookup(r,{xStatus}),/0 families/)
 for(const x of [{...p,id:'555'},{...p,url:'https://x.com.evil/user/status/123'}])assert.throws(()=>lookup(r,{xInbox:[x]}))
 assert.throws(()=>lookup(r,{xStatus:'empty',xInbox}))
 assert(!lookup(r,{xInbox:[{...p,text:'password=example'}]}).includes('password='))
})
test('MCP caller can supply ephemeral leads, not paths',async()=>{
 const session={saved:{id:'snap',report:r,expires:Date.now()+60000}}
 const run=async args=>(await handleJsonRpcMessage({jsonrpc:'2.0',method:'tools/call',id:1,params:{name:'srtw_lookup',arguments:{snapshot:'snap',...args}}},{session,transport:()=>assert.fail()})).result
 const args={xInbox:[p],query:'a/tool'}
 assert.equal((await run(args)).content[0].text,lookup(r,args))
 assert((await run({xInbox:'posts.json'})).isError)
 assert(!(await run({query:'a/tool'})).content[0].text.includes('status/123'))
})

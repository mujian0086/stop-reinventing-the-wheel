import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {engine} from '../skills/srtw/scripts/engine.mjs'
import {handleJsonRpcMessage} from '../skills/srtw/scripts/mcp-server.mjs'
import {startDesk} from '../skills/srtw/scripts/desk.mjs'
import {renderMarkdown} from '../skills/srtw/scripts/render.mjs'

const base={private:true,noHop:true,noIssues:true,mechanisms:['field recording'],sources:['github']}
for(const [name,opts,expected] of [
  ['Wiki Comparison',{sources:['wiki'],wikiLists:true,adjacents:['sound archive']},['field recording','intitle:Comparison sound archive']],
  ['quoted GitHub term',{adjacents:['meta search']},['field recording','"meta search"']],
  ['merged GitHub track',{adjacents:['Field-recording'],lang:'Rust',minStars:5},['field recording stars:>=5 language:Rust']]
]){
  test('adjacent disclosure follows the underlying term for '+name,async()=>{
    const sent=[]
    const io={clock:new Map(),transport:async url=>{
      const u=new URL(url)
      sent.push(u.searchParams.get('q')||u.searchParams.get('srsearch'))
      return Response.json({items:[],query:{search:[]}})
    }}
    const input={...base,...opts,adjacents:[...opts.adjacents,'unused angle'],searches:expected.length}
    const preview=await engine({...input,dryRun:true},io)
    assert.equal(sent.length,0)
    const result=await engine(input,io)
    assert.deepEqual(sent,expected)
    for(const report of [preview,result]){
      assert.deepEqual(report.queryPlan.filter(x=>x.status==='unassigned').map(x=>x.query),['unused angle'])
      assert.deepEqual(report.outbound[0].terms,expected)
    }
    assert.deepEqual(result.requests.map(x=>x.planId),preview.queryPlan.filter(x=>x.status==='planned').map(x=>x.id))
  })
}

test('CLI rejects local ranking hints without explicit discovery',()=>{
  const cli=fileURLToPath(new URL('../bin/srtw.mjs',import.meta.url))
  for(const flag of ['--object','--action']){
    const r=spawnSync(process.execPath,[cli,'scout','--private','-m','field recording',flag,'audio','--dry-run'],
      {encoding:'utf8',timeout:8000,windowsHide:true,env:{SystemRoot:process.env.SystemRoot}})
    assert.notEqual(r.status,0)
    assert.match(r.stderr,/--discover/)
  }
})
test('MCP and desk reject implicit discovery before any outbound request',async t=>{
  let calls=0
  const transport=async()=>{calls++;return Response.json({items:[]})}
  const m=await handleJsonRpcMessage({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'srtw_retrieve',
    arguments:{query:'audio',private:true,mechanisms:base.mechanisms,sources:['github'],actions:['record']}}},{transport,clock:new Map()})
  const d=await startDesk({log:false,transport})
  t.after(()=>d.close())
  const res=await fetch(d.url+'api',{method:'POST',headers:{origin:d.origin,'x-srtw':'workspace','content-type':'application/json'},
    body:JSON.stringify({action:'plan',input:{...base,mode:'scout',objects:['audio']}})})
  assert.equal(res.status,400)
  assert.match((await res.json()).error,/--discover/)
  assert.ok(m.result.isError)
  assert.match(m.result.content[0].text,/--discover/)
  assert.equal(calls,0)
})

test('Wiki page IDs collapse aliases without hiding a comparison or its provenance',async()=>{
  const primary=[{pageid:11,title:'Field recorders'},{pageid:12,title:'Comparison of microphones'},{title:'Sound design'}]
  const comparison=[{pageid:11,title:'Comparison of field recorders'},primary[1],{pageid:13,title:'Comparison of mixing desks'}]
  const r=await engine({...base,sources:['wiki'],discover:true,wikiLists:true},{clock:new Map(),transport:async url=>
    Response.json({query:{search:new URL(url).searchParams.get('srsearch').startsWith('intitle:')?comparison:primary}})})
  assert.deepEqual(r.queryPlan.map(j=>j.rows),[3,3])
  assert.deepEqual(r.wiki.articles.map(a=>a.title),[...primary,comparison[2]].map(a=>a.title))
  const first=r.wiki.articles[0]
  assert.equal(first.pageId,11)
  assert.equal(first.request,'R1')
  assert.equal(first.alsoSeen[0].request,'R2')
  assert.equal(first.alsoSeen[0].phase,'comparison')
  assert.deepEqual(r.discovery.directories.map(d=>d.title),comparison.map(a=>a.title))
  assert.deepEqual(r.discovery.directories[0].origins.map(x=>x.request),['R1','R2'])
  assert.equal(r.discovery.directories[0].request,'R2')
  assert.match(renderMarkdown(r),/Comparison of mixing desks/)
})

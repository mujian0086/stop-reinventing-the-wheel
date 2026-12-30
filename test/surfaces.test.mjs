import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {mkdtempSync,realpathSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,dirname,resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {renderHtml,renderMarkdown} from '../skills/srtw/scripts/render.mjs'
import {startDesk} from '../skills/srtw/scripts/desk.mjs'
import {engine} from '../skills/srtw/scripts/engine.mjs'
import {handleJsonRpcMessage} from '../skills/srtw/scripts/mcp-server.mjs'
const cli=fileURLToPath(new URL('../bin/srtw.mjs',import.meta.url))
const run=(args,input,cwd)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:8000,windowsHide:true,shell:false,input,cwd,env:{SystemRoot:process.env.SystemRoot,PATH:''}})
const body={mode:'scout',literal:'small sample',sources:['github'],noIssues:true,noHop:true}
const r=await engine(body,{clock:new Map(),transport:async()=>new Response(JSON.stringify({items:[{full_name:'demo/example',description:'small sample </script><b>inert text</b>'}]}))})
test('HTML escapes public excerpts, embeds one hashed program and disables all remote loads',()=>{
  const page=renderHtml(r)
  assert.ok(!page.includes('</script><b>'))
  assert.equal(page.match(/<\/script>/g).length,2)
  assert.ok(page.includes('connect-src &#39;none&#39;'))
  assert.ok(!/<(?:img|iframe|link|script)\b[^>]*\s(?:src|href)=/i.test(page))
  const script=page.match(/<script>([\s\S]+?)<\/script>/)[1]
  const digest=createHash('sha256').update(script).digest('base64')
  assert.ok(page.includes('sha256-'+digest))
  assert.equal(JSON.parse(page.match(/id="payload">([\s\S]+?)<\/script>/)[1]).desk,false)
  const md=renderMarkdown(r)
  assert.ok(!md.includes('</script>'))
})
test('loopback plans are local and bound to the exact confirmation, with single use',async t=>{
  let requests=0
  const d=await startDesk({log:false,transport:async()=>{requests++;return new Response('{"items":[]}')}})
  t.after(()=>d.close())
  const home=await fetch(d.url)
  assert.equal(new URL(d.url).hostname,'127.0.0.1')
  assert.equal(home.headers.get('referrer-policy'),'no-referrer')
  assert.equal(home.headers.get('cache-control'),'no-store')
  assert.equal(home.headers.get('x-frame-options'),'DENY')
  assert.match(await home.text(),/"desk":true/)
  const post=(obj,origin=d.origin)=>fetch(d.url+'api',{method:'POST',body:JSON.stringify(obj),headers:{origin,'x-srtw':'workspace','content-type':'application/json'}})
  assert.equal((await post({action:'run',input:body})).status,400)
  assert.equal((await post({action:'plan',input:body},'https://example.org')).status,403)
  assert.equal((await fetch(d.origin+'/')).status,403)
  const {preview,proof}=await (await post({action:'plan',input:body})).json()
  assert.equal(preview.cost.requests,0)
  assert.equal(requests,0)
  assert.equal((await post({action:'run',input:{...body,literal:'changed'},proof})).status,400)
  assert.equal(requests,0)
  const result=await post({action:'run',input:body,proof})
  assert.equal(result.status,200)
  assert.equal((await result.json()).decision.state,'HOLD')
  assert.equal(requests,1)
  assert.equal((await post({action:'run',input:body,proof})).status,400)
  assert.ok((await (await post({action:'html'})).text()).includes('"desk":false'))
  assert.equal((await post({action:'close'})).status,200)
})
test('CLI keeps local brief, private original, output and input paths distinct',()=>{
  const base=realpathSync(tmpdir())
  const dir=mkdtempSync(join(base,'srtw-io-'))
  try{
    const brief=JSON.stringify({literal:'private sample 中文',private:true,mechanisms:['document storage']})
    const preview=run(['plan','--brief','-','--json'],brief,dir)
    assert.equal(preview.status,0,preview.stderr)
    assert.equal(JSON.parse(preview.stdout).cost.requests,0)
    assert.ok(!preview.stdout.includes('private sample'))
    writeFileSync(join(dir,'中文 简报.json'),'\uFEFF'+brief)
    const args=['plan','--brief','中文 简报.json','--out','中文 计划.json']
    assert.equal(run(args,undefined,dir).status,0)
    assert.ok(JSON.parse(readFileSync(join(dir,'中文 计划.json'))).preview)
    assert.equal(run(args,undefined,dir).status,1)
    assert.equal(run([...args,'--replace'],undefined,dir).status,0)
    assert.equal(run(['plan','--brief','中文 简报.json','--out','中文 简报.json','--replace'],undefined,dir).status,1)
    assert.equal(run(['plan','--brief','-'],JSON.stringify({mode:'scout',literal:'test'}),dir).status,1)
    assert.equal(run(['demo','--out','x','--html','x'],undefined,dir).status,1)
    assert.equal(run(['demo','--out','snap.json','--html','查看.html','--template','notes.json'],undefined,dir).status,0)
    assert.ok(existsSync(join(dir,'查看.html')))
    assert.equal(run(['render','snap.json','--html','copy.html'],undefined,dir).status,0)
    assert.deepEqual(readFileSync(join(dir,'查看.html')),readFileSync(join(dir,'copy.html')))
    const rev=run(['review','snap.json','notes.json','--json'],undefined,dir)
    assert.equal(JSON.parse(rev.stdout).decision.state,'HOLD')
    const cmp=run(['compare','snap.json','snap.json','--json'],undefined,dir)
    assert.deepEqual(JSON.parse(cmp.stdout).changed,[])
  }finally{
    const actual=realpathSync(dir)
    if(dirname(actual)===base&&/^srtw-io-[a-zA-Z0-9_-]{6}$/.test(basename(actual)))rmSync(actual,{recursive:true,maxRetries:2})
  }
})
const rpc=(method,params,id=1)=>({jsonrpc:'2.0',method,id,params})
test('MCP preview and retrieval use the same outbound plan, unknown inputs are rejected',async()=>{
  const common={query:'voice over',sources:['github'],include_issues:false,budget:1}
  const mock={clock:new Map(),transport:async()=>new Response('{"items":[]}')}
  const call=(name,args)=>handleJsonRpcMessage(rpc('tools/call',{name,arguments:args}),mock)
  const p=(await call('srtw_plan',common)).result.structuredContent
  const s=(await call('srtw_retrieve',common)).result.structuredContent
  assert.equal(p.cost.requests,0)
  assert.deepEqual(p.outbound,s.outbound)
  assert.equal(s.cost.requests,1)
  assert.equal((await call('srtw_plan',{...common,notAllowed:true})).result.isError,true)
  assert.equal((await call('unknown',{})).error.code,-32602)
  assert.equal((await handleJsonRpcMessage({jsonrpc:'2.0',method:'notifications/initialized'})),null)
})
test('stdio newline frames support explicit initialization, tool discovery, ping and parse errors',()=>{
  const messages=[rpc('initialize',{protocolVersion:'2025-06-18'}),rpc('tools/list',{},2),rpc('ping',{},3)]
  const res=run(['mcp'],messages.map(x=>JSON.stringify(x)).join('\n')+'\ninvalid\n')
  assert.equal(res.status,0,res.stderr)
  const replies=res.stdout.trim().split('\n').map(s=>JSON.parse(s))
  assert.equal(replies.find(x=>x.id===1).result.protocolVersion,'2025-06-18')
  assert.deepEqual(replies.find(x=>x.id===2).result.tools.map(t=>t.name).sort(),['srtw_deanchor','srtw_expand_terms','srtw_lookup','srtw_plan','srtw_retrieve','srtw_unwrap'])
  assert.ok(replies.some(x=>x.error?.code===-32700))
})
test('stdio byte-framed UTF-8 call also works across arbitrarily split writes',async t=>{
  const child=spawn(process.execPath,[cli,'mcp'],{shell:false,windowsHide:true,env:{SystemRoot:process.env.SystemRoot,PATH:''}})
  t.after(()=>{if(child.exitCode===null)child.kill()})
  const payload=JSON.stringify(rpc('tools/call',{name:'srtw_plan',arguments:{query:'本地语音识别'}}))
  let out=''
  child.stdout.on('data',x=>out+=x)
  const done=once(child,'close')
  const frame=Buffer.from('Content-Length: '+Buffer.byteLength(payload)+'\r\n\r\n'+payload)
  for(let i=0;i<frame.length;i+=5)child.stdin.write(frame.subarray(i,i+5))
  child.stdin.end()
  assert.equal((await done)[0],0)
  const [header,s]=out.split('\r\n\r\n')
  assert.equal(Number(header.split(':')[1]),Buffer.byteLength(s))
  assert.equal(JSON.parse(s).result.structuredContent.cost.requests,0)
})

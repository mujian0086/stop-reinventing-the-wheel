// Optional foreground workspace. Bound to loopback only. No telemetry, auth
// store, history database, URL fetch proxy or file access API.
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {execFile} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {clean,hash,invariant} from './common.mjs'
import {engine} from './engine.mjs'
import {renderHtml,renderMarkdown} from './render.mjs'
import {review} from './verdict.mjs'
export async function startDesk({open=false,log=true,idle=20*60*1000,transport}={}){
  const secret=randomBytes(22).toString('hex'),root='/'+secret+'/'
  let active=null,origin='',last=null,receipt='',timer=null,closed=false
  const demo=JSON.parse(readFileSync(new URL('../references/demo.json',import.meta.url),'utf8'))
  function end(){
    if(closed)return
    closed=true
    clearTimeout(timer);active?.abort();server.close();server.closeIdleConnections()
    last=null;receipt=''
  }
  function touch(){clearTimeout(timer);timer=setTimeout(end,idle);timer.unref()}
  const server=http.createServer({requestTimeout:12000,headersTimeout:6000,maxHeaderSize:9000},async(req,res)=>{
    function send(status,body,format='application/json'){
      if(res.destroyed||res.writableEnded)return
      res.writeHead(status,{'content-type':format+'; charset=utf-8','cache-control':'no-store','x-frame-options':'DENY',
        'referrer-policy':'no-referrer','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin',
        'permissions-policy':'camera=(), microphone=(), geolocation=()','connection':'close'})
      res.end(format==='application/json'?JSON.stringify(body):body)
    }
    if(closed||'http://'+req.headers.host!==origin)return send(403,{error:'拒绝非本机请求'})
    if(req.url===root&&req.method==='GET'){
      touch()
      return send(200,renderHtml(demo,{desk:true}),'text/html')
    }
    if(req.url!==root+'api'||req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json'||req.headers['x-prior-art']!=='workspace')return send(403,{error:'请求未被允许'})
    if(active)return send(409,{error:'请先完成或取消当前检索。'})
    const ctrl=new AbortController()
    active=ctrl
    res.on('close',()=>{if(!res.writableEnded)ctrl.abort()})
    touch()
    try{
      let size=0
      const chunks=[]
      for await(const data of req){
        size+=data.length
        if(size>90000)return send(413,{error:'内容过长'})
        chunks.push(data)
      }
      const {action,input,proof,notes}=JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if(action==='close'){send(200,{closed:true});end();return}
      if(action==='html'||action==='markdown'){
        invariant(last,'请先完成一次检索')
        return action==='html'?send(200,renderHtml(last),'text/html'):send(200,renderMarkdown(last),'text/plain')
      }
      if(action==='review'){invariant(last?.shortlist,'请先完成一次检索');return send(200,review(last,notes))}
      invariant(input&&typeof input==='object'&&['retrieve','scout','unwrap'].includes(input.mode),'需要有效的检索模式')
      invariant(!input.auth,'本机工作台仅使用匿名公开请求')
      if(action==='plan'){
        const preview=await engine({...input,dryRun:true},{signal:ctrl.signal,transport})
        receipt=hash(secret+JSON.stringify(input))
        return send(200,{preview,proof:receipt})
      }
      invariant(action==='run'&&receipt&&proof===receipt&&proof===hash(secret+JSON.stringify(input)),'输入已改变，请重新查看外发范围。')
      receipt=''
      const result=await engine({...input,dryRun:false},{signal:ctrl.signal,transport})
      if(ctrl.signal.aborted||closed)return
      last=result
      send(200,result)
    }catch(e){
      if(!ctrl.signal.aborted)send(400,{error:e instanceof SyntaxError?'输入格式不正确':clean(e.message)})
    }finally{if(active===ctrl)active=null}
  })
  server.maxConnections=8
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)})
  origin='http://127.0.0.1:'+server.address().port
  const url=origin+root
  touch()
  if(log)console.error('\n  Prior-Art Radar  ·  仅本机可用\n  '+url+'\n\n  关闭窗口或按 Ctrl+C 停止。空闲 20 分钟自动结束。无需登录。\n')
  if(open){
    const exe=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open'
    execFile(exe,[url],{windowsHide:true,timeout:12000},err=>{if(err&&log)console.error('如未打开，请在浏览器访问上方本地地址。')})
  }
  return {url,origin,close:end,server}
}

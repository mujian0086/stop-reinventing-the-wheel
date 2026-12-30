(() => {
'use strict'
const {report:sample,desk,version,proof=[]}=JSON.parse(document.getElementById('payload').textContent)
const root=document.getElementById('root')
const $=id=>document.getElementById(id)
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const h=escape
const href=v=>{
  if(typeof v!=='string'||!/^https?:\/\//i.test(v)||/[\u0000-\u0020<>"\\]/.test(v))return ''
  try{const url=new URL(v);return url.hostname.includes('.')&&!/^\d+(\.\d+)*$/.test(url.hostname)&&!url.hostname.endsWith('.local')&&!url.username&&!url.password&&!url.port?url.href:''}catch{return ''}
}
const link=(label,url,cls='')=>href(url)?'<a class="'+cls+'" href="'+h(href(url))+'" target="_blank" rel="noopener noreferrer nofollow">'+h(label)+' <span aria-hidden="true">↗</span></a>':h(label)
const pad=x=>String(x).padStart(2,'0')
const when=d=>d?String(d).slice(0,10):'日期未知'
const button=(action,title,cls='plain',value='',extra='')=>'<button type="button" class="'+cls+'" data-do="'+action+'" data-value="'+h(value)+'" '+extra+'>'+h(title)+'</button>'
const mark='<svg width="30" height="30" viewBox="0 0 36 36" fill="none" aria-hidden="true"><rect x="1.2" y="1.2" width="33.6" height="33.6" rx="9" fill="#ffffff" stroke="#e4e4e7" stroke-width="1.4"/><circle cx="18" cy="18" r="9" stroke="#09090b" stroke-width="2"/><path d="M18 18L24.4 11.6" stroke="#09090b" stroke-width="2" stroke-linecap="round"/><circle cx="24.4" cy="11.6" r="2.4" fill="#09090b"/><circle cx="18" cy="18" r="1.8" fill="#09090b"/></svg>'
const states={tag:'仅见标签',mention:'文档提及',planned:'计划中',clue:'摘要线索',caution:'需核对上下文',unknown:'尚无证据',source:'源码匹配'}
const statesEn={tag:'Tag only',mention:'README',planned:'Planned',clue:'Summary',caution:'Caveat',unknown:'No evidence',source:'Source'}
const sources={github:'GitHub',hn:'Hacker News',npm:'npm',pypi:'PyPI',crossref:'Crossref',arxiv:'arXiv',wiki:'Wikipedia',crates:'crates.io'}
const initLang=()=>{
  try{
    const q=new URLSearchParams(location.search).get('lang')
    if(q==='en'||q==='zh')return q
    const lit=sample?.plan?.literal||''
    if(!desk&&lit&&!/[\u4e00-\u9fff]/.test(lit))return 'en'
    return (navigator.language||'').toLowerCase().startsWith('zh')?'zh':'en'
  }catch{return 'zh'}
}
let uiLang=initLang()
const isEn=()=>uiLang==='en'
const tr=(zh,en)=>isEn()?en:zh
const stLabel=s=>(isEn()?statesEn:states)[s]||s
const terms=(a,limit=9)=>a.slice(0,limit).map(x=>'<span class="chip">'+h(x)+'</span>').join('')
const statePill=s=>'<span class="pill '+(s==='mention'||s==='source'?'good':s==='caution'||s==='planned'?'warn':'')+'">'+h(stLabel(s))+'</span>'
const empty=m=>'<div class="empty">'+h(m)+'</div>'
const rule=(label,t)=>'<div class="rule"><span>'+h(label)+'</span><p>'+h(t)+'</p></div>'
let report=null,notes=null,watch=null,selected=0,view='home',filter='short',search='',tab='pick',mode='retrieve',retrieved=false,planToken='',currentInput=null
let checked=null,previewFrame=null,liveReport=null,formDraft={},timer=null,controller=null,working=false,dirty=false,previous=null,lens='any',activeNeed=''
const choices=['github','hn','arxiv','crossref','wiki','npm','pypi','crates']
const examples=[
  {goal:'云端三维显微数据只读一小块，不拉全量',mechanisms:'chunked arrays\narray storage',adjacents:'volume rendering',needs:'多维分块=chunked arrays|chunk|chunks|multidimensional\n对象存储=object storage|s3|gcs\n按选区读取=slice|slices|subvolume|region of interest'},
  {goal:'两人离线编辑同一篇文档，重新联网后自动合并',mechanisms:'collaborative editing\ncrdt editor',adjacents:'replicated data',needs:'离线编辑=offline|local first\n自动合并=merge|convergence|conflict resolution\n富文本=rich text|richtext'},
  {goal:'给访谈录音加字幕，在本地完成',mechanisms:'offline speech recognition\nsubtitle generation',adjacents:'forced alignment',needs:'本地识别=offline|on device|local\n时间轴=timestamps|time alignment\n字幕导出=srt|vtt'}
]
function banner(actions=''){
  return '<header><div class="wrap bar"><div class="brand">'+mark+'<strong>Stop Reinventing the Wheel</strong><span class="ver">'+h(version)+'</span></div><div class="bar-actions">'+actions+button('lang',isEn()?'中文':'EN','lang-btn')+'<span class="mode"><i></i>'+(desk?tr('本机','Local'):tr('离线','Offline'))+'</span></div></div></header>'
}
const footer=()=>'<footer class="wrap"><span>Stop Reinventing the Wheel</span><span>'+tr('静态只读，不运行第三方代码','Read-only static inspection')+'</span></footer>'
function put(html){root.innerHTML=html+'<div role="status" aria-live="polite" id="toast"></div>';window.scrollTo(0,0)}
function tell(msg,err=false){
  clearTimeout(timer)
  const el=$('toast')
  if(!el)return
  el.textContent=msg;el.className=err?'shown error':'shown'
  timer=setTimeout(()=>el.className='',5600)
}
function save(name,s,type='application/json'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([s],{type}));a.download=name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function call(data,signal,plain=false){
  if(!desk)throw Error(tr('离线报告没有联网功能','Offline reports cannot make network requests'))
  const res=await fetch('api',{method:'POST',signal,credentials:'omit',redirect:'error',cache:'no-store',headers:{'content-type':'application/json','x-srtw':'workspace'},body:JSON.stringify(data)})
  if(!res.ok)throw Error((await res.json()).error||tr('本机服务未响应','Local server did not respond'))
  return plain?res.text():res.json()
}
const draftTextIds=['external','objects','actions','idea','needs','repos','files','fileNeeds','mechanisms','adjacents','contradiction','avoid','licenses','budget']
function saveFormDraft(){
  for(const id of draftTextIds)if($(id))formDraft[id]=$(id).value
  for(const id of ['protect','deep','issues','discover','showHN','wikiLists'])if($(id))formDraft[id]=Boolean($(id).checked)
  if($('config'))formDraft.configOpen=Boolean($('config').open)
  const boxes=[...document.querySelectorAll('[name=src]')]
  if(boxes.length)formDraft.sources=boxes.filter(el=>el.checked).map(el=>el.value)
}
function restoreFormDraft(){
  for(const id of draftTextIds)if($(id)&&formDraft[id]!==undefined)$(id).value=formDraft[id]
  for(const id of ['protect','deep','issues','discover','showHN','wikiLists'])if($(id)&&typeof formDraft[id]==='boolean')$(id).checked=formDraft[id]
  if($('config')&&typeof formDraft.configOpen==='boolean')$('config').open=formDraft.configOpen
  if(Array.isArray(formDraft.sources)){
    const chosen=new Set(formDraft.sources)
    document.querySelectorAll('[name=src]').forEach(el=>{el.checked=chosen.has(el.value)})
  }
}
function begin(preserve=false){
  view='home'
  if(!preserve)formDraft={}
  put(banner((previous?button('back',tr('返回','Back'),'plain'):'')+button('demo',tr('示例','Example'),'neutral')+button('close',tr('结束','Quit'),'plain'))+
    '<main class="wrap" id="main"><section class="intro"><div class="eyebrow">SRTW</div><h1>'+tr('动手前，先查一查','Check before you build.')+'</h1><p>'+tr('跨仓库、包与论文检索，直达源码行。','Search repos, packages, and papers. Inspect source lines first.')+'</p></section>'+
    '<div class="grid home"><section class="box form"><div class="switch">'+button('find',tr('搜方案','Search'),'selected')+button('inspect',tr('查仓库','Inspect Repo'))+'</div>'+
    '<form id="spec"><div id="fields"></div>'+
    '<div class="checks"><label><input id="protect" type="checkbox">'+tr('仅发公开词','Public terms only')+'</label><label><input id="deep" type="checkbox" checked>'+tr('深查源码','Deep source trace')+'</label></div>'+
    '<details id="config"><summary>'+tr('来源与筛选','Options & sources')+'</summary><div class="contents">'+
    '<label>'+tr('机制词（每行一个）','Mechanisms (one per line)')+'<textarea id="mechanisms" rows="2" placeholder="spaced repetition"></textarea></label>'+
    '<label class="findonly">'+tr('相邻领域词','Adjacent field')+'<textarea id="adjacents" rows="1" placeholder="forgetting curve"></textarea></label>'+
    '<label class="findonly">'+tr('权衡词','Tradeoff')+'<input id="contradiction" placeholder="retention vs workload"></label>'+
    '<label class="findonly">'+tr('排除词（逗号分隔）','Avoid terms (comma-separated)')+'<input id="avoid" placeholder="cloud only"></label>'+
    '<label class="findonly">'+tr('许可（SPDX，逗号分隔）','License (SPDX, comma-separated)')+'<input id="licenses" placeholder="MIT, Apache-2.0"></label>'+
    '<div class="checks">'+[['discover',tr('发现模式 · 跨来源分配相邻词','Discovery · route adjacent terms')],['showHN','Show HN'],['wikiLists','Wiki · Comparison']].map(([id,label])=>'<label class="'+(id==='showHN'?'':'findonly')+'"><input type="checkbox" id="'+id+'">'+label+'</label>').join('')+'</div>'+
    '<label class="findonly">'+tr('本地对象别名（逗号分隔）','Local object aliases (comma-separated)')+'<input id="objects"></label><label class="findonly">'+tr('本地动作别名','Local action aliases')+'<input id="actions"></label>'+
    '<label class="findonly">'+tr('本地补充公开链接，每行标题 | https://地址（不抓取）','Manual leads, one title | https://URL per line (no fetching)')+'<textarea id="external" rows="2"></textarea></label>'+
    '<div class="opts">'+choices.map(x=>'<label data-source="'+x+'"><input type="checkbox" name="src" value="'+x+'" '+(x!=='crates'?'checked':'')+'>'+sources[x]+'</label>').join('')+'</div>'+
    '<div class="checks"><label>'+tr('请求上限','Budget')+' <input type="number" min="1" max="60" id="budget" value="24"></label><label><input id="issues" type="checkbox" checked>'+tr('读议题','Issues')+'</label></div>'+
    '</div></details><div class="endline"><small>'+tr('预览不联网','Preview makes zero requests.')+'</small><button type="submit" class="primary" id="preview">'+tr('预览计划 →','Preview plan →')+'</button></div></form></section>'+
    '<aside id="previewBox"></aside></div></main>'+footer())
  $('spec').addEventListener('submit',ev=>{ev.preventDefault();void preview()})
  $('spec').addEventListener('input',e=>{if(e.target.id==='protect'&&e.target.checked)$('config').open=true;invalid()})
  $('spec').addEventListener('change',e=>{if(e.target.id==='deep')$('budget').value=e.target.checked?'24':'13';invalid()})
  fields(mode)
  if(preserve){restoreFormDraft();invalid()}
}
function fields(m){
  const is=m==='unwrap'
  mode=m
  for(const id of ['idea','needs','repos','files','fileNeeds'])if($(id))formDraft[id]=$(id).value
  const saved=formDraft.idea||''
  $('fields').innerHTML=is?'<label>'+tr('GitHub 仓库（每行一个，最多 5 个）','GitHub repos (up to 5, one per line)')+'<textarea id="repos" required rows="3" placeholder="owner/repo"></textarea></label><label>'+tr('可选源码路径','Optional file paths')+'<textarea id="files" rows="2" placeholder="src/module.py"></textarea></label><label>'+tr('核对条件','Requirements')+'<textarea id="fileNeeds" rows="2" placeholder="slice=slice|subvolume"></textarea></label>':
  '<label>'+tr('目标','Goal')+'<textarea id="idea" required rows="3" maxlength="1500" placeholder="'+tr('例：两人离线编辑文档，重连自动合并','e.g. Offline collaborative editing with auto-merge')+'">'+h(saved)+'</textarea></label>'+
  '<label>'+tr('硬性条件','Must-have requirements')+' <small>'+tr('每行一项，最多 8 项','up to 8, one per line')+'</small><textarea id="needs" rows="3" placeholder="'+tr('离线=offline|local first&#10;合并=conflict resolution|merge','offline=offline|local first&#10;merge=conflict resolution|merge')+'"></textarea></label>'
  for(const id of ['needs','repos','files','fileNeeds'])if($(id))$(id).value=formDraft[id]||''
  document.querySelectorAll('.findonly').forEach(el=>el.hidden=is)
  document.querySelectorAll('[data-source]').forEach(el=>{el.hidden=is&&!['github','hn','npm','pypi','crates'].includes(el.dataset.source);if(is&&el.dataset.source==='github')el.querySelector('input').checked=true})
  document.querySelectorAll('.switch button').forEach(b=>b.className=(b.dataset.do==='inspect')===is?'selected':'plain')
  invalid()
}
function invalid(){
  planToken='';currentInput=null;previewFrame=null
  $('previewBox').innerHTML='<div class="box guide"><div class="eyebrow">'+tr('示例','EXAMPLE')+'</div><h2>'+tr('9 星项目 → TensorStore','9-star repo → TensorStore')+'</h2><div class="mini"><span>01 · REPO</span><strong>chunkmirage (9★)</strong><span>02 · SOURCE</span><strong>tensorstore_source.py</strong><span>03 · CHECK</span><strong>'+tr('核验切片读取','Verify slice read')+'</strong></div>'+button('demo',tr('打开实录 →','Open case →'),'dark')+'</div>'+
    (mode==='unwrap'?'':'<div class="starter"><strong>'+tr('快速填入','Try an example')+'</strong>'+[[tr('显微切片','Microscopy')],[tr('协作文档','CRDT Docs')],[tr('访谈字幕','Subtitles')]].map(([v],i)=>button('sample',v,'neutral',i)).join('')+'</div>')
}
const lines=id=>($(id)?.value||'').split(/\n/g).map(s=>s.trim()).filter(Boolean)
const split=id=>($(id)?.value||'').split(/[,，]/g).map(s=>s.trim()).filter(Boolean)
function input(){
  const controls={mode,private:$('protect').checked,budget:Number($('budget').value),mechanisms:lines('mechanisms'),deep:$('deep').checked,noIssues:!$('issues').checked,
      sources:[...document.querySelectorAll('[data-source]:not([hidden]) input:checked')].map(el=>el.value)}
  controls.showHN=!!$('showHN')?.checked
  if(mode==='unwrap')return {...controls,anchors:lines('repos'),paths:lines('files'),needs:lines('fileNeeds')}
  const external=lines('external').map(line=>{const i=line.lastIndexOf('|');return {origin:'manual',title:line.slice(0,i).trim(),url:i<0?'':line.slice(i+1).trim()}})
  return {...controls,external,objects:split('objects'),actions:split('actions'),discover:!!$('discover')?.checked,wikiLists:!!$('wikiLists')?.checked,literal:$('idea').value,needs:lines('needs'),adjacents:lines('adjacents'),contradictions:lines('contradiction'),licenses:split('licenses'),avoid:split('avoid')}
}
function alternateFrame(f,allow=false) {
  if(!f)return ''
  return '<div class="framing">'+rule(tr('先保住什么','Keep core goal'),f.goal)+
    (f.removedShell?.length?rule(tr('可试着放下','Optional shell to drop'),f.removedShell.join(' / ')):'')+
    f.routes.map((route,i)=>'<div class="reading"><div class="line"><strong>'+h(route.field)+'</strong>'+link(route.resource,route.url)+'</div>'+
      '<p>'+h(route.mapping)+'</p><p class="fine">'+tr('失效边界　','Limit: ')+h(route.limit)+'</p>'+
      (allow&&!lines('adjacents').includes(route.seed)&&!lines('mechanisms').includes(route.seed)?button('applyRoute',tr('加入 '+route.seed+'，重新预览','Add '+route.seed+' & re-preview'),'neutral',i):'')+'</div>').join('')+
    rule(tr('先做小实验','Smallest check first'),f.experiment)+'<p class="fine">'+tr('来自本机规则。联想需要验证，打开外部参考链接会访问该网站。','Generated locally by heuristics. Verify leads; opening external links contacts those sites.')+'</p></div>'
}
async function preview(){
  const temp=input()
  const pane=$('previewBox')
  try{
    const {preview:a,proof}=await call({action:'plan',input:temp})
    if(JSON.stringify(temp)!==JSON.stringify(input()))return
    currentInput=temp;planToken=proof
    const p=a.plan;previewFrame=p.framing
    pane.innerHTML='<div class="box guide"><div class="eyebrow">'+tr('02　/　尚未联网','02 / PREVIEW · OFFLINE')+'</div>'+
      (p.boundary?'<h2>'+h(a.decision.state==='INFEASIBLE'?tr('先改变条件','Change constraints'):tr('先补充需求','Clarify goal'))+'</h2><p>'+h(a.decision.why)+'</p><p>'+h(a.decision.next)+'</p>':
      '<h2>'+tr('这些内容会公开查询','Public queries to send')+'</h2>'+(a.queryPlan?.filter(x=>x.status==='planned').map(x=>rule(x.id+' '+sources[x.source]+' / '+x.phase,[x.query,x.condition].filter(Boolean).join(' · '))).join('')||'')+
      a.outbound.filter(e=>!e.terms.length||e.follow!=='无').map(e=>rule(sources[e.source],e.follow)).join('')+
      (a.queryPlan?.filter(x=>x.status==='unassigned').map(x=>rule(tr('未分配，不外发','Unassigned, stays local'),x.query)).join('')||'')+
      '<p class="fine">'+tr('上限 '+p.budget+' 次匿名请求。可能继续读取已选来源的公开仓名、文档、源码路径和议题。','Up to '+p.budget+' anonymous requests. May read public repo metadata, READMEs, source paths, and issues from selected sources.')+(p.deep&&!p.private?tr('深查还会检查公开代码目录及少量源文件。',' Deep trace also inspects public code trees and a few source files.'):'')+'</p>'+
      (p.framing?.routes.length?'<details class="hypothesis"><summary>'+tr('还有别的解法吗？　','Alternative angle: ')+h(p.framing.routes[0].field)+'</summary>'+alternateFrame(p.framing,true)+'</details>':'')+
      (p.pending?.length?rule(tr('此次暂不查','Deferred for now'),p.pending.map(t=>t.query).join(' / ')):'')+
      p.warnings.map(w=>'<p class="fine">'+h(w)+'</p>').join('')+
      '<div class="endline">'+button('brief',tr('保存需求原文','Save brief'),'plain')+button('run',tr('确认并检索　→','Confirm & search →'),'dark')+'</div>')+'</div>'
    if(innerWidth<850)pane.scrollIntoView({behavior:'smooth',block:'start'})
  }catch(err){pane.innerHTML='<div class="box guide"><h2>'+tr('再检查一下输入','Check your input')+'</h2><p>'+h(err.message)+'</p></div>'}
}
async function run(){
  if(!planToken||!currentInput||working)return
  const pane=$('previewBox')
  working=true;controller=new AbortController()
  const started=performance.now()
  $('spec').inert=true
  document.querySelectorAll('.switch button,[data-do=demo],[data-do=close]').forEach(b=>b.disabled=true)
  pane.innerHTML='<div class="box guide" role="status"><div class="eyebrow">'+tr('02　/　正在检索','02 / SEARCHING')+'</div><h2>'+tr('按已确认的范围查找','Searching confirmed scope')+'</h2><p>'+tr('匿名读取公开材料，遇到限流会停止该接口。可以随时取消。','Reading public sources anonymously; rate-limited sources stop automatically. Cancel anytime.')+'</p><div class="progress"></div><div class="endline"><span id="clock">'+tr('0 秒','0s')+'</span>'+button('cancel',tr('取消检索','Cancel'),'neutral')+'</div></div>'
  const interval=setInterval(()=>{if($('clock'))$('clock').textContent=Math.floor((performance.now()-started)/1000)+tr(' 秒','s')},500)
  try{
    const r=await call({action:'run',proof:planToken,input:currentInput},controller.signal)
    liveReport=r;showReport(r,true)
  }catch(e){invalid();tell(e.name==='AbortError'?tr('本次已取消，未生成成功记录。','Search canceled. No result saved.'):e.message,true)}
  finally{
    clearInterval(interval);working=false
    if($('spec'))$('spec').inert=false
    document.querySelectorAll('.switch button,[data-do=demo],[data-do=close]').forEach(b=>b.disabled=false)
  }
}
function showReport(r,live=false){
  lens='any';activeNeed='';report=r;retrieved=live&&r===liveReport;checked=null;notes=r.reviewTemplate?structuredClone(r.reviewTemplate):null;dirty=false
  selected=Math.max(0,(r.repos||[]).findIndex(t=>t.fullName===r.shortlist?.[0]?.fullName))
  watch=new Set((r.shortlist||[]).slice(0,3).map(x=>x.fullName))
  tab='pick';filter=r.shortlist?.length?'short':'all';search='';view='report'
  draw()
}
function draw(){
  const r=report,p=r.plan||{},d=r.decision||{}
  const costs=r.cost
  const status=r.preview?'预览 · 未联网':r.example?'实录 · 已封存':costs?(costs.requests+' 次请求　/　'+(costs.elapsedMs/1000).toFixed(1)+' 秒'):'本地复核'
  const controls=(desk&&previous&&previous.report!==r?button('back',tr('返回','Back'),'plain'):'')+(desk?button('new',tr('＋ 新建','+ New'),'neutral'):'')+(retrieved?button('html',tr('保存网页','Save HTML'),'neutral'):'')+button('json',tr('导出 JSON','JSON'),'plain')
  const stateTitlesEn={VERIFY:'Verify remaining requirement',PILOT:'Pilot one option',PAIR:'Test complementary pair',INSPECT:'Inspect primary source',DEFINE:'Define requirements',HOLD:'Hold decision',INCOMPLETE:'Insufficient evidence',INFEASIBLE:'Change constraints',CLARIFY:'Clarify goal'}
  const title=isEn()?(stateTitlesEn[d.state]||d.title||d.state||'Report'):(r.caseNote?'先试读一个小区域':d.title||d.state||(r.results?'追到源码再判断':r.terms?'发现新检索词':r.entered?'两次记录的变化':'本机检索计划'))
  const tabs=[['pick',r.shortlist?tr('优先阅读','Shortlist'):tr('结果','Results')],...(r.repos?.length?[['compare',tr('比较','Compare')],['notes',tr('实测','Notes')]]:[]),
    ...(r.works||r.terms?[['more',tr('线索','Leads')]]:[]),...(r.ledger&&r.plan?[['log',tr('请求','Requests')]]:[])]
  const trouble=r.ledger?.filter(l=>l.failed||l.skipped||l.rateLimited)||[]
  put(banner(controls)+'<main id="main" class="wrap"><section class="intro compact"><div class="eyebrow">'+h(status)+'　　'+h(r.generatedAt?when(r.generatedAt)+' UTC':'')+'</div>'+
    '<div class="decision"><div><h1>'+h(title)+'</h1><p>'+(r.caseNote?h(r.caseNote.summary):h(d.why||p.literal||r.limit||'查看取证位置，避免把线索误当结论。'))+'</p></div>'+
    (d.next?'<aside class="next"><strong>下一步</strong><p>'+h(r.caseNote?.check||d.next)+'</p></aside>':'')+'</div>'+
    (p.framing?.routes.length&&!r.caseNote&&!r.preview&&!p.boundary?'<details class="hypothesis"><summary>省掉哪些工作，怎么试？</summary>'+alternateFrame(p.framing)+'</details>':'')+
    (r.example?'<p class="fine stamp">'+h(r.example)+'</p>':'')+
    (trouble.length?'<div class="warning">本轮有来源未完整返回　'+h(trouble.map(x=>sources[x.source]||x.source).join(' · '))+' '+button('tab','查看原因 →','plain','log')+'</div>':'')+
    '</section><nav id="tabs" aria-label="报告章节">'+tabs.map(([k,v])=>button('tab',v,'nav',k)).join('')+'</nav><div id="content"></div></main>'+footer())
  drawTab()
}
function discoveryBox(r){
  const d=r.discovery
  const line=t=>'<p>'+link(t.title,t.url)+' · '+h([t.source,t.request,t.posted,t.relation,t.object,t.stars!=null?t.stars+'★':null].filter(Boolean).join(' / '))+
    (t.discussion&&t.discussion!==t.url?' · '+link(tr('讨论','Discussion'),t.discussion):'')+
    (t.proof?' · '+link(tr('原文','Source'),t.proof):'')+'</p>'
  const external=d?.external||r.external||[]
  if(!d?.items?.length&&!d?.related?.length&&!external.length&&!r.phrases?.length&&!r.queryPlan?.length)return ''
  const items=r.plan?.discover?d?.items||[]:[]
  const seen=new Set(items.map(t=>t.id))
  const more=[...(d?.community||[]),...(d?.repositories||[]),...(d?.related||[]),...(d?.directories||[])]
    .filter(t=>!seen.has(t.id)&&seen.add(t.id))
  return '<section class="box section">'+(items.length?'<h2>'+tr('先打开这些 · 仍需核实','Open first · unverified leads')+'</h2>'+items.map(line).join(''):'')+
    (more.length?'<details><summary>'+tr('更多候选','More candidates')+'</summary>'+more.map(line).join('')+'</details>':'')+
    (external.length?'<details open><summary>'+tr('外部导入 · 本地','Imported leads · local')+'</summary>'+external.map(line).join('')+'</details>':'')+
    (r.phrases?.length?'<p>'+tr('换一种叫法 · 确认后才外发','Related phrases · review before sharing')+'　'+r.phrases.slice(0,3).map(t=>link(t.query,t.url)+' · '+h(t.source)).join(' · ')+'</p>':'')+
    (r.queryPlan?.length?'<details><summary>'+tr('首轮去向','Initial queries')+' · '+h(r.queryPlan.length)+'</summary>'+r.queryPlan.map(x=>rule(x.id+' '+x.source+' / '+x.phase,[x.query,x.condition].filter(Boolean).join(' · ')+' · '+x.status+' '+(x.reason||''))).join('')+'</details>':'')+'</section>'
}
function drawTab(){
  document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',String(tab===b.dataset.value)))
  const r=report
  if(tab==='pick'&&r.shortlist){
    $('content').innerHTML=(r.plan.discover?discoveryBox(r):'')+(r.plan.literal?'<div class="query"><span>原需求</span><strong>'+h(r.plan.literal)+'</strong>'+
      '<span class="rowend">'+r.shortlist.length+' 项优先阅读　/　'+r.repos.length+' 个仓库</span></div>':'')+
      (r.disagreement?'<div class="disagree"><div><strong>值得交叉复核　'+h(r.disagreement.challenger)+'</strong><p>按检索顺序第 1，按条件第 '+h(r.disagreement.criteriaRank)+'。'+(r.disagreement.moved?'为它保留第 3 个阅读位。':'用同一样本对照。')+'</p></div>'+button('inspectAlt','对照这两项','neutral')+'</div>':'')+
      (r.repos.length?'<details class="lens"><summary>试改筛选条件　<span class="fine">只在本页重算，不联网</span></summary><div class="contents"><div class="line"><label>优先满足<select id="activeNeed"><option value="">所有条件</option>'+r.needs.map(n=>'<option value="'+h(n.id)+'" '+(activeNeed===n.id?'selected':'')+'>'+h(n.label)+'</option>').join('')+'</select></label><label>保留哪些候选<select id="lens">'+[['any','不设限制'],['clue','有摘要、原文或源码线索'],['mention','有文档或源码匹配'],['caution','有冲突或仅计划中'],['unknown','信息不足，值得补查']].map(([k,v])=>'<option value="'+k+'" '+(k===lens?'selected':'')+'>'+v+'</option>').join('')+'</select></label><small>选“所有条件”时，正面要求逐项满足。<br>标签不计入证据，结果为零也不代表没有方案。</small></div></div></details>'+
      '<div class="grid picks"><aside class="box results"><div class="picker"><select id="filter" aria-label="筛选候选">'+
      [['short','优先阅读'],['all','全部仓库'],['eligible','有相关线索'],['archive','归档或久未更新'],['index','目录与资料'],['related','分支和镜像'],['offTopic','相关性弱'],['mechanism','机制词'],['adjacent','相邻领域'],['tradeoff','两难条件'],['longtail','长尾线索'],['anchored','锚定扩展']].map(([v,t])=>'<option value="'+v+'" '+(filter===v?'selected':'')+'>'+t+'</option>').join('')+
        '</select><input id="search" type="search" aria-label="在结果中查找" placeholder="查名称或说明" value="'+h(search)+'"></div><div id="count"></div><div id="list"></div></aside><article id="detail" class="box detail"></article></div>':
        empty(r.decision?.why||'这次没有仓库结果，可查其他路线。'))+
      sourceNote('')+
      (r.caseNote?'<div class="footnote">'+h(r.caseNote.caution)+'</div>':'')+
      (r.combinations?.length?'<section class="box section"><h2>文档线索互补</h2>'+r.combinations.map(c=>rule(c.repos.join(' + '),c.check)).join('')+'</section>':'')
    if($('filter')){
      $('filter').value=filter
      $('activeNeed').onchange=()=>{activeNeed=$('activeNeed').value;drawList()}
      $('lens').onchange=()=>{lens=$('lens').value;drawList()}
      $('filter').onchange=e=>{filter=e.target.value;drawList()}
      $('search').oninput=e=>{search=e.target.value;drawList()}
      drawList()
    }
  }else if(tab==='pick')$('content').innerHTML=discoveryBox(r)+otherReport()
  else if(tab==='log')$('content').innerHTML=ledger()+discoveryBox({queryPlan:r.queryPlan})
  else if(tab==='more')$('content').innerHTML=extra()+(r.plan?.discover?'':discoveryBox(r))
  else if(tab==='compare')$('content').innerHTML=compare()
  else if(tab==='notes')$('content').innerHTML=journal()
}
function drawList(){
  const r=report,needle=search.trim().toLowerCase()
  const ids=r.shortlist.map(x=>x.fullName)
  const order=filter==='short'?ids.map(name=>r.repos.findIndex(x=>x.fullName===name)):r.repos.map((_,i)=>i)
  const active=order.filter(i=>{
    const x=r.repos[i]
    if(!x)return false
    const cells=x.cells.filter(c=>!activeNeed||c.id===activeNeed)
    const supports=['mention','source']
    if(lens==='mention'&&(!cells.length||!cells.every(c=>supports.includes(c.state))))return false
    if(lens==='clue'&&(!cells.length||!cells.every(c=>supports.includes(c.state)||c.state==='clue')))return false
    if(lens==='caution'&&!cells.some(c=>['planned','caution'].includes(c.state)))return false
    if(lens==='unknown'&&!cells.some(c=>['unknown','tag','clue'].includes(c.state)))return false
    if(needle&&![x.fullName,x.description,x.language,...x.topics].join(' ').toLowerCase().includes(needle))return false
    return filter==='short'||filter==='all'||filter==='eligible'&&x.eligible||filter==='archive'&&(x.archived||x.stale)||
      filter==='offTopic'&&x.offTopic||x.role===filter||x.tracks.includes(filter)
  })
  if(!active.includes(selected))selected=active[0]??-1
  $('count').textContent=active.length+' 个结果 · 同上游仅优先读一份'
  $('list').innerHTML=active.map((index,i)=>{
    const x=r.repos[index],name=x.fullName.split('/')
    return '<button type="button" class="result" aria-pressed="'+(selected===index)+'" data-do="pick" data-value="'+index+'"><span class="num">'+pad(i+1)+'</span>'+
      '<span class="repo"><small>'+(r.disagreement?.challenger===x.fullName?'另一路 · ':'')+h(name[0])+'</small><strong>'+h(name[1])+'</strong><span>'+
      h(x.archived?'已归档':x.role==='index'?'资料目录':x.offTopic?'弱相关':x.role==='related'?'同源线索':x.document?'已读文档':'仅有摘要')+
      ' · '+h(x.license||'许可待查')+'</span></span><span class="chev">›</span></button>'
  }).join('')||empty('没有匹配项，试试清空筛选。')
  $('detail').innerHTML=selected>=0?detail(r.repos[selected]):empty('当前没有可查看的项目。')
}
function cellContent(r,c){
  const hits=(r.document?.hits||[]).filter(z=>c.snippets.includes(z.digest))
  const code=r.sourceHits?.find(z=>z.id===c.id)
  const markup=[...hits.slice(0,2),...code?[code]:[]].map(e=>
    '<blockquote><span>'+h(e.quote)+'</span> '+link((e.example?'示例':e.path?'源码':'文档')+' L'+e.line,e.url)+'</blockquote>').join('')
  return statePill(c.state)+(markup||'<p class="hint">'+h(c.state==='tag'?'标签包含 '+(c.tags||[]).join('、')+'，不能当作功能证明。':c.terms.length?'匹配 '+c.terms.slice(0,4).join('、')+'，仍需查原文。':'未见直接支持。缺证不能推断不支持。')+'</p>')
}
function traceBlock(trace){
  if(!trace)return ''
  return '<section class="trace"><div class="line"><h3>追到源码</h3><span class="mono">'+h(trace.commit?.slice(0,10)||trace.status)+'</span></div>'+
    (trace.manifest?'<p class="fine">依赖清单　'+link(trace.manifest.path,trace.manifest.url)+'</p>':'')+
    trace.files.map((f,i)=>'<details '+(i?'':'open')+'><summary>'+h((f.example?'示例 · ':'')+f.path)+'</summary><div class="contents">'+
      f.signals.map(e=>'<div class="signals"><b>'+h(e.dependency)+'</b>'+link('导入 '+e.import.line,e.import.url)+
        (e.types||[]).slice(0,1).map(t=>link('类型 '+t.line,t.url)).join('')+
        e.uses.slice(0,3).map(t=>link('疑似调用 '+t.line,t.url)).join('')+'</div>').join('')+
      f.matches.slice(0,4).map(m=>'<blockquote><code>'+h(m.quote)+'</code> '+link('L'+m.line,m.url)+'</blockquote>').join('')+
      '</div></details>').join('')+'<p class="fine">'+h(trace.status)+'。'+h(trace.limit)+'</p></section>'
}
function sourceNote(repo){
  if(report!==sample||!proof.length)return ''
  const items=proof.filter(x=>x.repo===repo)
  if(!items.length)return ''
  const labels={supported:tr('文档支持','Documented'),partial:tr('部分满足','Partial'),mismatch:tr('用途不符','Mismatch'),unclear:tr('证据不足','Unclear')}
  return '<section data-evidence="'+(repo?'repo':'web')+'" class="'+(repo?'footnote':'box section')+'"><strong>'+tr('后补依据 · 未实测，保留原检索判断','Source notes · untested, original assessment retained')+'</strong>'+
    items.map(x=>'<div class="rule"><span>'+h(labels[x.status])+'<br>'+h(x.date)+'</span><div style="overflow-wrap:anywhere">'+
      (repo?'':link(x.title,x.target)+' · '+link(tr('讨论','Discussion'),x.discussion))+
      '<p>'+h(x.basis)+'</p><details><summary>'+tr('查看原句','Source excerpt')+'</summary><p>'+h(x.quote)+'</p>'+
      link(tr('原始资料','Source'),x.source)+'</details></div></div>').join('')+'</section>'
}
function issueSample(x){
  const a=activity(report,x,isEn())
  return link(tr('未关闭议题','Open issues'),a.url)+'　'+h(a.issue)
}
function detail(x){
  const r=report
  const doc=x.document
  const trace=r.traces?.find(t=>t.repo===x.fullName)
  const included=watch.has(x.fullName)
  const label={candidate:'候选实现',archive:'归档或停用',index:'资料入口',related:'分支或镜像'}
  return '<div class="line"><div class="eyebrow">'+h(x.offTopic?'相关性不足':label[x.role])+'</div>'+button('toggle',included?'✓ 已加入比较':'＋ 加入比较','neutral',selected,'aria-pressed="'+included+'"')+'</div>'+
    '<h2>'+link(x.fullName,x.url)+'</h2><p class="desc">'+h(x.description||'没有项目简介')+'</p>'+
    '<div class="chips">'+terms([x.language,x.license||'许可待查',activity(r,x,isEn()).stars,activity(r,x,isEn()).push].filter(Boolean))+'</div>'+
    '<p class="fine">'+issueSample(x)+'</p>'+
    sourceNote(x.fullName)+
    (x.issues.length?'<div class="warning">'+h(x.issues.join(' · '))+'</div>':'')+
    (x.family!==x.fullName.toLowerCase()?'<p>上游　'+h(x.family)+'</p>':'')+
    '<div class="line criteria"><h3>逐条检查</h3><span class="fine">'+(r.needs.some(n=>!n.explicit)?'推断条件，待确认':'按你设置的条件')+'</span></div>'+
    x.cells.map((c,i)=>'<div class="cell"><div><span class="num">'+pad(i+1)+'</span><b>'+h((r.needs.find(n=>n.id===c.id)?.shared?'! ':'')+r.needs.find(n=>n.id===c.id)?.label)+'</b></div><div>'+cellContent(x,c)+'</div></div>').join('')+
    (!x.cells.length?empty('只提供了仓库名。添加一条硬条件后再判断。'):'')+
    traceBlock(trace)+
    '<details><summary>为什么排在这里</summary><div class="contents">'+rule('命中词',x.why.join(' / ')||'无足够匹配')+
    (x.queryRank?rule('检索顺序','合并各条查询名次后，在合格候选中排第 '+x.queryRank+'。这是同批材料的另一种排序。'):'')+
    rule('检索来源',x.hits.map(t=>t.track+' · '+t.query+' · 第 '+t.rank+' 位').join(' · '))+
    rule('阅读优先级',Object.entries(x.basis).map(([k,n])=>k+' '+Number(n).toFixed(2)).join(' · '))+
    '<p class="fine">数值只用于安排阅读先后。重复查询、星数和包数量均不能证实功能。</p></div></details>'+
    (x.packs.length||x.stories.length?'<h3>同一仓库的其他入口</h3>'+[...x.packs,...x.stories].map(q=>'<p>'+link(q.name||q.title,q.hnUrl||q.url)+'</p>').join(''):'')+
    '<div class="endline"><span class="fine">'+(doc?link('查看完整 README',doc.url):'建议核对项目文档和源码')+'</span>'+
    (desk?button('drill','单独查这个仓库　→','primary',selected):button('tab','记录实测　→','primary','notes'))+'</div>'
}
function compare(){
  const r=report,rs=r.repos.filter(x=>watch.has(x.fullName))
  if(!rs.length)return empty('在阅读页选择要比较的项目，最多三项。')
  const row=(name,fn)=>'<tr><th scope="row">'+h(name)+'</th>'+rs.map(x=>'<td>'+fn(x)+'</td>').join('')+'</tr>'
  return '<div class="box section"><div class="line"><h2>同一份需求，逐格核对</h2>'+button('tab','调整候选','neutral','pick')+'</div><p>只列你选中的候选。缺证、否定和计划中的能力都需要再核验。</p><div class="overflow"><table><thead><tr><th>条件</th>'+rs.map(x=>'<th>'+link(x.fullName,x.url)+' '+button('toggle','移除','plain',r.repos.indexOf(x))+'</th>').join('')+'</tr></thead><tbody>'+
    row(tr('星数','Stars'),x=>h(activity(r,x,isEn()).stars))+row(tr('最近推送','Last push'),x=>h(when(x.pushedAt)))+
    row(tr('未关闭议题抽样','Open issue sample'),issueSample)+
    row('许可',x=>h(x.license||'未知'))+row('同源归并',x=>h(x.family))+
    r.needs.map(n=>row(n.label,x=>cellContent(x,x.cells.find(c=>c.id===n.id)))).join('')+
    row('还要留意',x=>h(x.issues.join(' · ')||'仍需实际验证'))+'</tbody></table></div></div>'
}
function recordSummary(r){
  return '<div class="line"><h3>'+h(r.decision.title)+'</h3>'+button('saveDecision','导出本次复核','neutral')+'</div><p>'+h(r.decision.why)+'</p><p>'+h(r.decision.next)+'</p>'+
    r.matrix.map(n=>rule(n.label,'通过 '+(n.pass.join(' 或 ')||'未核')+' · 失败 '+(n.fail.join(' / ')||'未记'))).join('')+'<p class="fine">'+h(r.limit)+'</p>'
}
async function restoreNotes(file){
  if(!file||file.size>90000)throw Error('核验表过大')
  if(!leave())return
  let data
  try {data=JSON.parse((await file.text()).replace(/^\uFEFF/,''))}catch{throw Error('核验表应为 UTF-8 JSON 文件')}
  localRecords.check(report,data)
  const next=structuredClone(report.reviewTemplate)
  for(const item of data.entries){
    const row=next.entries.find(x=>x.repo===item.repo)
    row.revision=item.revision;row.licenseChecked=item.licenseChecked
    for(const c of item.checks){
      const target=row.checks.find(x=>x.id===c.id)
      for(const key of ['state','observation','evidence'])target[key]=c[key]
    }
  }
  notes=next;checked=null;dirty=false;drawTab();tell('已恢复核验表，未联网。')
}
function journal(){
  if(!notes?.entries?.length)return empty('尚无通过基本筛选的候选。')
  const ok=report.needs.every(n=>n.explicit)&&report.needs.length>0
  return '<div class="box section"><div class="line"><h2>留下能复查的实测</h2><div class="line"><input type="file" hidden id="restoreFile" accept=".json,application/json">'+button('restore','载入核验表','neutral')+button('downloadNotes','保存核验表','primary')+'</div>'+'</div>'+
    '<p>每项绑定同一仓库、40 位提交号和具体源码行。写下输入与输出，保留失败样本。草稿仅保存在本页内存中，关闭前请下载。</p>'+
    (!ok?'<div class="warning">本次条件来自自动推断。请先明确填写硬条件，才能进入复用试点。</div>':'')+
    notes.entries.map((e,i)=>'<details '+(i===0?'open':'')+'><summary>'+h(e.repo)+'</summary><div class="contents" data-entry="'+i+'">'+
      '<label>提交号<input data-prop="revision" value="'+h(e.revision)+'" maxlength="40"></label>'+
      '<label class="inline"><input type="checkbox" data-prop="licenseChecked" '+(e.licenseChecked?'checked':'')+'> 已人工核实该版本许可适合目标用途</label>'+
      e.checks.map((c,j)=>'<fieldset data-check="'+j+'"><legend>'+h(c.label)+'</legend><label>结果<select data-prop="state">'+
        [['unknown','待核'],['pass','通过'],['fail','失败']].map(([v,t])=>'<option value="'+v+'" '+(c.state===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
        '<label>固定版本的源码行<input type="url" data-prop="evidence" value="'+h(c.evidence)+'" placeholder="https://github.com/'+h(e.repo)+'/blob/提交号/文件名#L12"></label>'+
        '<label>实测输入和观察结果<textarea data-prop="observation" rows="2" maxlength="500">'+h(c.observation)+'</textarea></label></fieldset>').join('')+
    '</div></details>').join('')+'<div class="endline"><small>本表由使用者填写。工具只检查记录完整性，无法担保测试真实性。</small>'+
    button('check','在本机检查记录','dark')+'</div><div id="verdict">'+(checked?recordSummary(checked):'')+'</div></div>'
}
function ledger(){
  const r=report,p=r.plan
  return '<section class="box section"><h2>请求去了哪里</h2><p>'+h(r.example||'按本次实际发送情况记录。HTTP 成功不代表有合适的方案。')+'</p>'+
    '<div class="overflow"><table><thead><tr><th>来源</th><th>状态</th><th>发出</th><th>成功</th><th>空</th><th>截断</th><th>失败</th><th>跳过</th></tr></thead><tbody>'+
    r.ledger.map(l=>'<tr><th>'+h(sources[l.source]||l.source)+'</th><td>'+h(l.status)+'</td>'+['calls','ok','empty','truncated','failed','skipped'].map(k=>'<td>'+h(l[k]??0)+'</td>').join('')+'</tr>').join('')+
    '</tbody></table></div>'+r.ledger.filter(l=>l.notes.length).map(l=>rule(l.source,l.notes.join(' · '))).join('')+
    '<h3>输入和限制</h3>'+rule('机制词',p.mechanisms.join(' / ')||'无')+rule('相邻领域',p.adjacents.join(' / ')||'无')+rule('矛盾词',p.contradictions.join(' / ')||'无')+
    p.warnings.map(w=>'<p class="fine">'+h(w)+'</p>').join('')+
    (r.round?'<h3>追加查询</h3>'+rule(r.round.query||'关联仓',r.round.requests+' 次请求 · 新增 '+r.round.newFamilies+' 个上游 · '+r.round.reason):'')+
    '<details><summary>请求明细 · '+r.requests.length+'</summary><div class="contents">'+
    r.requests.map(a=>'<div class="wire"><b>'+h(a.id+' · '+a.phase)+'</b><span>'+h((a.status||a.error||'—')+' · '+a.ms+' ms')+'</span><code>'+h(a.url)+'</code>'+(a.error?'<p>'+h(a.error)+'</p>':'')+'</div>').join('')+'</div></details></section>'
}
function extra(){
  const r=report
  const ideas=r.terms||r.autonomousExpansion?.terms||[]
  const parts=[['词汇线索',ideas,t=>rule(t.query,'保留 '+t.anchor+'，新词来自 '+t.sources[0].via)+'<p>'+link(t.sources[0].title,t.sources[0].url)+'</p>'],
    [tr('值得关注的低星真组件 (≤300★)','Small-Project Gems (≤300★)'),r.smallProjectGems,g=>'<p>'+link(g.fullName,g.url)+'　'+h(g.stars+'★ · '+(g.license||tr('许可待查','no license'))+' · '+(g.pushedAt||'—'))+'</p><small>'+h((g.trustSignals||[]).join(' · ')+(g.description?' — '+g.description:''))+'</small>'],
    [tr('HN 踩坑与复盘','HN Postmortems'),r.postmortems,t=>'<p>'+link(t.title,t.hnUrl)+'　'+h(t.points+' pts · '+t.comments+tr(' 条评论',' comments'))+'</p>'],
    ['值得追到原仓',r.routes,t=>'<p>'+link(t.slug,'https://github.com/'+t.slug)+'　'+link('线索来自 '+t.from,t.url)+'</p>'],
    ['软件包',r.registries,t=>'<p>'+link(t.name+' · '+t.version,t.url)+'　'+h(t.description)+'</p>'+(t.repoSlug?'<p>'+link(t.repoSlug,'https://github.com/'+t.repoSlug)+'</p>':'')],
    ['论文',r.works,t=>'<p>'+link(t.title,t.url)+'　'+h(t.year||t.published||'')+'</p>'],
    ['讨论',r.hn,t=>'<p>'+((r.plan?.discover||r.plan?.showHN)&&t.url&&t.url!==t.hnUrl?link(t.title,t.url)+' · '+link(tr('讨论','Discussion'),t.hnUrl):link(t.title,t.hnUrl))+'　'+h(t.comments)+' 条评论</p>'],
    ['百科词义',r.wiki?.articles,t=>'<p>'+link(t.title,t.url)+'　'+h(t.snippet)+'</p>'],
    ['未关闭议题，按更新时间取样',r.painPoints,issue]]
  return '<section class="box section"><h2>下一条线索从哪里来</h2><p>这里展示索引、讨论和可能的相邻术语。提到某个项目，不能单独证实它满足条件。</p>'+
    (parts.filter(([,v])=>v?.length).map(([name,data,fn])=>'<details '+(name==='词汇线索'?'open':'')+'><summary>'+name+'　'+data.length+'</summary><div class="contents">'+data.map(t=>'<div class="reading">'+fn(t)+'</div>').join('')+'</div></details>').join('')||empty('本轮没有额外线索。'))+'</section>'
}
function issue(v){return '<p>'+link('#'+v.number+' '+v.title,v.url)+'</p><small>'+h((v.repo||'')+' · 更新 '+when(v.updatedAt)+' · 👍 '+v.reactions+' / 总反应 '+v.totalReactions+' · 评论 '+v.comments)+'</small>'}
function otherReport(){
  const r=report
  if(r.framingOnly)return '<section class="box section">'+alternateFrame(r)+r.rung2_alternative_lenses.slice(0,3).map(a=>rule(a.lens,a.prompt)).join('')+terms(r.suggestedQueries)+'</section>'
  if(r.results)return r.results.map(t=>'<section class="box section"><h2>'+link(t.fullName,t.url)+'</h2>'+
    '<div class="chips">'+terms([t.license||'许可待查',t.status,t.fork?'分支':'',t.mirror_url?'镜像':'',t.archived?'归档':''].filter(Boolean))+'</div>'+
    (t.error?empty(t.error):'')+(t.parent||t.source?rule('上游',t.source||t.parent):'')+
    (t.readme?'<p>'+link('README',t.readme.url)+'　'+h(t.readmeSummary)+'</p>':'')+
    t.manifests.map(f=>'<div class="reading">'+link(f.path,f.url)+'<div class="chips">'+terms(t.dependencies.filter(d=>d.path===f.path).map(x=>x.name),24)+'</div></div>').join('')+
    t.claims.map(c=>'<p>'+link(c.slug,t.readme.url+'?plain=1#L'+c.line)+' · '+(c.kind==='credit'?'致谢或灵感':'作者声明')+'</p>').join('')+
    t.linked.map(c=>'<p>'+h(c.name)+' → '+link(c.slug,'https://github.com/'+c.slug)+'</p>').join('')+
    (t.files||[]).map(f=>'<div class="reading">'+link(f.path,f.url)+f.matches.map(m=>'<blockquote>'+link('L'+m.line,m.url)+' '+h(m.text)+'</blockquote>').join('')+'</div>').join('')+
    traceBlock(t.trace)+'<h3>未关闭议题</h3><p>'+h(t.issueStatus||'未读取')+'</p>'+
    t.painPoints.map(p=>'<div class="reading">'+issue(p)+'</div>').join('')+t.errors.map(e=>'<p class="warning">'+h(e)+'</p>').join('')+
    '<p class="fine">'+h(t.limit||'')+'</p></section>').join('')
  if(r.terms)return extra()
  if(r.preview)return '<section class="box section">'+r.outbound.map(e=>rule(sources[e.source],e.terms.join(' / ')||e.follow)).join('')+'</section>'
  if(r.entries)return '<section class="box section">'+r.entries.map(t=>'<h3>'+h(t.repo)+'</h3>'+t.checks.map(c=>rule(c.label,c.state+' · '+c.observation)).join('')).join('')+'<p>'+h(r.limit)+'</p></section>'
  if(r.entered)return '<section class="box section">'+rule('新增',r.entered.join(' / ')||'无')+rule('退出',r.left.join(' / ')||'无')+r.changed.map(t=>rule(t.repo,t.changed.join(' / '))).join('')+'<p>'+h(r.warning)+'</p></section>'
  return empty('请在命令行查看完整记录。')
}
root.addEventListener('change',ev=>{
  if(ev.target.id!=='restoreFile')return
  const file=ev.target.files[0]
  ev.target.value=''
  if(file)void restoreNotes(file).catch(e=>tell(e.message,true))
})
function leave(){return !dirty||confirm('核验表有未下载的内容。确认放弃吗？')}
root.addEventListener('input',ev=>{
  const t=ev.target
  if(!t.dataset.prop)return
  const entry=notes.entries[+t.closest('[data-entry]').dataset.entry]
  const check=t.closest('[data-check]')
  const data=check?entry.checks[+check.dataset.check]:entry
  data[t.dataset.prop]=t.type==='checkbox'?t.checked:t.value
  if(t.dataset.prop==='evidence'&&!entry.revision){
    const found=t.value.match(/\/blob\/([a-f0-9]{40})\//)
    if(found&&t.value.startsWith('https://github.com/'+entry.repo+'/blob/')){
      entry.revision=found[1];t.closest('[data-entry]').querySelector('[data-prop=revision]').value=found[1]
    }
  }
  dirty=true;checked=null
  if($('verdict'))$('verdict').innerHTML=''
})
root.addEventListener('click',async ev=>{
  const b=ev.target.closest('button[data-do]')
  if(!b||b.disabled)return
  const act=b.dataset.do,v=b.dataset.value
  if(working&&act!=='cancel')return
  try{
    if(act==='lang'){if(view==='home')saveFormDraft();uiLang=isEn()?'zh':'en';if(view==='home')begin(true);else draw();return}
    if(act==='demo'&&leave())showReport(sample)
    if(act==='new'&&leave()){previous={report,notes,retrieved};mode='retrieve';dirty=false;begin()}
    if(act==='back'&&previous&&leave()){const prev=previous;previous=null;showReport(prev.report,prev.retrieved);notes=prev.notes}
    if(act==='close'&&leave()){await call({action:'close'});put(banner()+'<main class="wrap">'+empty(tr('工作台已结束，窗口可以关闭。','Workbench closed. You can close this tab.'))+'</main>')}
    if(act==='find'&&mode!=='retrieve')fields('retrieve')
    if(act==='inspect'&&mode!=='unwrap')fields('unwrap')
    if(act==='sample'){
      const s=examples[Number(v)]
      if(mode!=='retrieve')fields('retrieve')
      $('idea').value=s.goal;$('needs').value=s.needs;$('mechanisms').value=s.mechanisms;$('adjacents').value=s.adjacents
      $('config').open=true;invalid();$('idea').focus()
    }
    if(act==='applyRoute'){
      const next=previewFrame.routes[+v].seed
      if(lines('adjacents').length>=4){tell(tr('已有四个相邻领域词，先移除一项。','Up to 4 adjacent terms allowed. Remove one first.'));return}
      $('adjacents').value=[next,...lines('adjacents')].join('\n')
      $('config').open=true;invalid();await preview()
    }
    if(act==='inspectAlt'){
      watch=new Set([report.disagreement.preferred,report.disagreement.challenger]);tab='compare';drawTab();$('tabs').scrollIntoView({block:'nearest'})
    }
    if(act==='run')await run()
    if(act==='cancel')controller?.abort()
    if(act==='brief'&&currentInput)save('srtw-brief.json',JSON.stringify(Object.fromEntries(Object.entries(currentInput).filter(([k])=>k!=='mode')),null,2))
    if(act==='tab'){tab=v;drawTab();$('tabs').scrollIntoView({block:'nearest'})}
    if(act==='pick'){selected=+v;drawList();if(innerWidth<850)$('detail').scrollIntoView({behavior:'smooth',block:'start'})}
    if(act==='toggle'){
      const name=report.repos[+v].fullName
      if(watch.has(name))watch.delete(name)
      else if(watch.size>=3){tell('最多比较三个项目。先到「并排比较」移除一项。');return}
      else watch.add(name)
      if(tab==='compare')drawTab();else drawList()
    }
    if(act==='drill'&&leave()){
      const name=report.repos[+v].fullName,p=report.plan
      previous={report,notes,retrieved};dirty=false;mode='unwrap';begin();$('repos').value=name;$('config').open=true
      $('mechanisms').value=p.mechanisms.join('\n');$('protect').checked=Boolean(p.private);$('issues').checked=!p.noIssues
      $('fileNeeds').value=p.needs.filter(n=>n.explicit).map(n=>(n.shared?'!':'')+n.label+'='+n.terms.join('|')).join('\n')
      for(const box of document.querySelectorAll('[name=src]'))box.checked=p.sources.includes(box.value)
    }
    if(act==='json')save('srtw-report.json',JSON.stringify(report,null,2))
    if(act==='html')save('srtw-report.html',await call({action:'html'},undefined,true),'text/html;charset=utf-8')
    if(act==='downloadNotes'){save('srtw-review.json',JSON.stringify(notes,null,2));dirty=false;tell('已生成本地核验表，请保留原报告以便对照。')}
    if(act==='restore')$('restoreFile').click()
    if(act==='saveDecision'&&checked)save('srtw-decision.json',JSON.stringify(checked,null,2))
    if(act==='check'){
      checked=localRecords.check(report,notes)
      $('verdict').innerHTML=recordSummary(checked)
      $('verdict').scrollIntoView({block:'nearest'})
    }
  }catch(e){tell(e.message,true)}
})
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
if(desk)begin();else showReport(sample)
})()

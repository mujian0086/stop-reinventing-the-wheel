import {safeLink,clean,lower,invariant,filterSecrets,uniq,isSlug,validateSources,publicQuery,cjk,stringList,int,hash,pathOk} from './common.mjs'
import {reframe} from './frame.mjs'
import {concepts,detectBoundary,tokens,alternatives,norm} from './language.mjs'
const arrays={objects:10,actions:10,mechanisms:6,adjacents:4,contradictions:3,anchors:5,needs:8,avoid:8,paths:3,licenses:12}
export const allowedKeys=new Set(['discover','showHN','wikiLists','external','literal','intent','sources','minStars','lang','budget','deadline','timeout','searches','reads','mode','noIssues','noHop','noAwesome','private','includeLiteral','autoExpand','zoomOut','deep','dryRun','auth',...Object.keys(arrays)])
export function validate(o) {
  invariant(o&&typeof o==='object'&&!Array.isArray(o),'请输入需求对象')
  for(const k of Object.keys(o))invariant(allowedKeys.has(k),'不支持该字段 '+clean(k))
  const v={...o}
  for(const k of ['discover','showHN','wikiLists','noIssues','noHop','noAwesome','private','includeLiteral','autoExpand','zoomOut','deep','dryRun','auth']){
    invariant(v[k]===undefined||typeof v[k]==='boolean',k+' 应为布尔值')
    v[k]??=false
  }
  v.literal??=''
  invariant(typeof v.literal==='string'&&v.literal.length<=1500,'需求上限 1500 字符')
  v.literal=clean(v.literal,1500)
  for(const [k,max] of Object.entries(arrays))v[k]=stringList(v[k]??[],k,max,k==='needs'?350:k==='paths'?215:120)
  invariant(v.discover||!(v.objects.length||v.actions.length),
    '--object / --action require --discover (discover=true). 请先勾选发现模式并重新预览外发范围。')
  invariant(v.anchors.every(isSlug),'请用 owner/repo 指定仓库')
  invariant(v.paths.every(p=>pathOk(p)&&/\.(?:py|rs|cc|cpp|c|hpp|h|go|js|mjs|tsx?|jsx|kt|java|swift|dart|rb|cs|md|toml|txt|json|yaml|yml)$/i.test(p)),'检查路径只接受仓库内的源码或文档相对路径')
  invariant(!v.paths.length||v.anchors.length===1,'指定源码路径时请只指定一个仓库')
  invariant(v.licenses.every(s=>/^[\w.+-]+$/.test(s)),'许可筛选仅接受 SPDX 标识符')
  v.lang??=''
  invariant(typeof v.lang==='string'&&(!v.lang||/^[\w#+.-]{1,36}$/.test(v.lang)),'语言名不正确')
  v.intent??='open'
  invariant(['open','infeasible','unclear'].includes(v.intent),'intent 须为 open、infeasible 或 unclear')
  v.mode??='scout'
  invariant(['plan','retrieve','scout','expand','unwrap','deanchor'].includes(v.mode),'未知操作')
  v.sources=validateSources(v.sources)
  invariant(!v.showHN||v.sources.includes('hn')&&v.mechanisms.length,'Show HN requires hn and a public mechanism')
  invariant(!v.wikiLists||v.mode!=='unwrap'&&v.sources.includes('wiki')&&(v.adjacents.length||v.mechanisms.length),'Comparison requires wiki and a public term')
  invariant(Array.isArray(v.external??[])&&(v.external??[]).length<=12,'Expect up to 12 external leads')
  v.external=(v.external??[]).map(x=>{
    invariant(x&&typeof x.title==='string'&&clean(x.title)&&x.title.length<=160&&['host','manual'].includes(x.origin)&&safeLink(x.url)?.startsWith('https://'),'Use {title, url: public HTTPS, origin: host or manual}')
    const u=new URL(x.url)
    invariant(!u.search&&!u.hash&&!filterSecrets(x.title),'Use a plain public URL and title')
    return {title:clean(x.title,160),url:u.href,origin:x.origin}
  })
  invariant(!v.anchors.length||v.sources.includes('github'),'读取指定仓库需要 github 来源')
  invariant(v.mode!=='deanchor'||v.literal,'请提供要重新考虑的需求')
  invariant(v.mode!=='unwrap'||v.anchors.length,'请提供 1 至 5 个仓库名')
  invariant(v.literal||v.mechanisms.length||v.adjacents.length||v.anchors.length,'请描述要解决的问题或提供检索词')
  invariant(!(v.private&&v.includeLiteral),'本地原文与外发原句选项不能同时使用')
  invariant(!v.paths.length||v.mode==='unwrap','指定源码路径仅限拆仓操作')
  v.minStars=int(v.minStars??0,0,1e8,'min-stars')
  v.budget=int(v.budget??(v.mode==='unwrap'?Math.min(60,v.anchors.length*14):v.deep?32:16),1,60,'budget')
  v.searches=int(v.searches??(v.deep?6:4),1,8,'searches')
  v.reads=int(v.reads??(v.deep?6:3),0,10,'reads')
  v.timeout=int(v.timeout??8500,300,20000,'timeout')
  v.deadline=int(v.deadline??(v.deep?52000:28000),500,120000,'deadline')
  return v
}
function requirement(s,i) {
  const shared=s.startsWith('!')
  if(shared)s=s.slice(1).trim()
  const eq=s.indexOf('=')
  const label=eq<0?s.split('|')[0].trim():s.slice(0,eq).trim()
  const parts=stringList(s.slice(eq+1).split('|').map(x=>x.trim()),'条件同义词',12,105)
  invariant(label&&parts.length&&parts.every(p=>norm(p)&&norm(p).length>=2),'条件格式示例：按需读取=partial read|slice|subvolume')
  const compound=eq<0&&parts.length===1&&cjk(label)?concepts(label).slice(0,4).map(g=>uniq(g.terms.map(norm))):[]
  return {id:'N'+(i+1),label,terms:uniq(parts.map(norm)),shared,explicit:true,...compound.length?{compound}:{}}
}
function hintTerms(xs) {
  return xs.map(x=>({name:x,key:x,terms:[x,...(tokens(x).length===1?alternatives(x):[])]}))
}
function compact(raw){
  const parts=tokens(raw)
  return parts.length>4?parts.slice(0,3).join(' '):raw
}
export function plan(raw){
  const v=validate(raw)
  const inferred=concepts(v.literal)
  const framing=v.mode==='unwrap'?null:reframe(v)
  const reasons=[], warnings=[]
  const boundary=v.mode==='unwrap'?null:detectBoundary(v.literal,v.intent)
  const explicit=v.mechanisms.length+v.adjacents.length>0
  if(!boundary&&!explicit&&cjk(v.literal))warnings.push(inferred.length?'中文术语由本机词表推断，先确认哪些是硬条件。':'本机词表不能可靠翻译，请补充公开英文机制词。')
  if(!v.private&&filterSecrets(v.literal)&&!boundary)throw Error('原句可能包含隐私。使用 --private 并提供脱敏后的 -m 词组。')
  const useAuto=!explicit&&!v.private&&!boundary
  let mechanisms=v.mechanisms.map(publicQuery)
  const adjacents=v.adjacents.map(publicQuery) 
  const contradictions=v.contradictions.map(publicQuery)
  const sanitized=useAuto&&v.literal?publicQuery(v.literal):''
  if(useAuto&&inferred.length){
    mechanisms=uniq(inferred.slice(0,4).map(c=>c.key))
    reasons.push('外发本地词表中的通用概念，不发送原文')
  }else if(useAuto&&sanitized){
    const primary=compact(sanitized)
    mechanisms=[primary]
    if(tokens(sanitized).length>=5)mechanisms.push(tokens(sanitized).slice(-3).join(' '))
    if(cjk(sanitized))warnings.push('无对应术语，将用公开输入直接检索。敏感内容请改用 --private。')
  }
  if(v.private&&!boundary&&!(explicit||v.anchors.length))throw Error('私密模式需要独立提供公开词 -m 或公开仓库，原句不会外发。')
  if(v.private)reasons.push('只发你给出的公开词或仓名。不会把原句、条件、自动扩词作为请求参数。')
  if(v.zoomOut&&!boundary&&framing){
    if(v.private)warnings.push('隐私模式只给出本地联想，不外发自动生成的相邻词。')
    else {
      const seed=framing.routes.find(z=>![...mechanisms,...adjacents].some(q=>norm(q)===norm(z.seed)))?.seed
      if(seed){adjacents.push(publicQuery(seed));reasons.push('按明确启用的去锚定选项补充相邻词 '+seed)}
      else warnings.push('没有找到额外的相邻机制词，可手动补充。')
    }
  }
  const needs=v.needs.length?v.needs.map(requirement):uniq((inferred.length?inferred:hintTerms(mechanisms.length?mechanisms:adjacents)),x=>x.key).slice(0,6).map((x,i)=>({
    id:'N'+(i+1),label:x.name,terms:uniq(x.terms.map(norm)),explicit:false
  }))
  invariant(new Set(needs.map(x=>lower(x.label))).size===needs.length,'条件名请勿重复')
  const core=uniq([...mechanisms,...(!mechanisms.length?adjacents:[])])
  const mk=(track,query,sort='best',field='default')=>({track,query,sort,field})
  const clash=contradictions.map(c=>c.replace(/\s+(?:vs\.?|versus|or)\s+/ig,' ').trim())
  const tracks=boundary||v.mode==='unwrap'?[]:uniq([
    ...(v.includeLiteral&&v.literal?[mk('literal',publicQuery(v.literal))]:[]),
    ...mechanisms.slice(0,2).map(q=>mk('mechanism',q)),
    ...adjacents.slice(0,1).map(q=>mk('adjacent',q)),
    ...clash.slice(0,1).map(q=>mk('tradeoff',q,'best','readme')),
    ...mechanisms.slice(2).map(q=>mk('mechanism',q)),...adjacents.slice(1).map(q=>mk('adjacent',q)),
    ...clash.slice(1).map(q=>mk('tradeoff',q,'best','readme'))
  ],t=>norm(t.query))
  const lead=tracks.find(t=>t.track==='mechanism')?.query||tracks[0]?.query
  if(!boundary&&lead&&!v.noHop&&v.mode!=='unwrap'){
    // Budget one slot for archives in deep searches, one for less visible README matches.
    if(v.deep)tracks.push(mk('archive',lead,'stars','archive'))
    if(v.mode==='retrieve'||v.deep||v.autoExpand)tracks.push(mk('longtail',lead,'updated','readme'))
    if(!v.deep)tracks.push(mk('archive',lead,'stars','archive'))
  }
  if(tracks.length>v.searches)warnings.push('GitHub 预算只覆盖前 '+v.searches+' 条，其余列入待查。')
  if(v.mode==='unwrap'&&v.sources.includes('npm')&&!v.private)warnings.push('可向 npm 发送公开清单中最多 4 个依赖名，若要关闭请仅选 github。')
  if(!boundary&&v.mode!=='unwrap'&&(!needs.length||!v.needs.length))warnings.push('未显式定义验收条件。只提供方向，不直接批准采用。')
  const coreWords = uniq([...core.flatMap(s=>tokens(s)),...inferred.flatMap(x=>[x.key,...x.terms]),...needs.flatMap(x=>[...x.terms,...(x.compound||[]).flat()])])
  if(v.deep&&v.sources.includes('github')&&v.mode!=='unwrap'&&!v.private&&!v.noHop&&!v.discover)warnings.push('查到的公开仓库名可能来自包、讨论或目录。只会在已允许的 GitHub 中继续核对。')
  if(v.deep&&!v.private&&!v.noHop&&!v.discover&&tracks.length>=v.searches)warnings.push('首轮优先用完 GitHub 页预算。本轮扩词仅供查看，不自动再搜。')
  if(v.deep&&!v.private&&!v.noHop&&!v.discover&&tracks.length<v.searches)warnings.push('如有相关原文，深查可追加一次保留原机制词的公开查询。')
  const criteria={needs,avoid:v.avoid,licenses:v.licenses,minStars:v.minStars,lang:v.lang}
  const options=v.discover||v.showHN||v.wikiLists||v.objects.length||v.actions.length||v.external.length
    ?[!!v.discover,!!v.showHN,!!v.wikiLists,v.objects,v.actions,v.external]:[]
  const contract=hash(JSON.stringify([v.literal,v.intent,criteria,core,adjacents,contradictions,v.sources,v.private,v.anchors,...options]))
  return {discover:v.discover,showHN:v.showHN,wikiLists:v.wikiLists,objects:v.objects,actions:v.actions,external:v.external,
    literal:v.private?'（原文仅在本机处理）':v.literal,private:v.private,anchors:v.anchors,
    mechanisms,adjacents,contradictions,tracks:tracks.slice(0,v.searches),pending:tracks.slice(v.searches),
    coreWords, ...criteria, boundary,warnings,reasons,contract,framing,
    crossSourceQueries:uniq([lead,...clash,...adjacents,...mechanisms].filter(Boolean)),
    sources:v.sources,mode:v.mode,budget:v.budget,maxGithubSearches:v.searches,reads:v.reads,
    noHop:v.noHop,noIssues:v.noIssues,noAwesome:v.noAwesome,deadline:v.deadline,deep:v.deep,auth:v.auth}
}
const HOMONYM_EXACT_PHRASES=new Set(['meta search'])
export function githubQuery(entry,p) {
  const qText=HOMONYM_EXACT_PHRASES.has(norm(entry.query))&&!/["()]/.test(entry.query)?'"'+entry.query+'"':entry.query
  return [qText,entry.field==='readme'?'in:name,description,readme':'',entry.field==='archive'?'archived:true':'',p.minStars?'stars:>='+p.minStars:'',p.lang?'language:'+p.lang:''].filter(Boolean).join(' ')
}
// A query id describes one first-pass request. Redirects and follow-ups never change its audience.
export function schedule(p){
  if(p.boundary)return []
  // Keep the input term before source-specific quoting, prefixes and filters.
  const jobs=[], add=(source,query,phase,kind,inputTerm=query)=>jobs.push({
    id:'Q'+(jobs.length+1),source,query,phase,kind,inputTerm:kind==='anchor'?undefined:inputTerm})
  const enabled=s=>p.sources.includes(s)
  const adj=p.adjacents[0], q=p.crossSourceQueries
  const diversify=p.discover&&adj&&p.mechanisms.length&&p.mode!=='unwrap'
  const target=diversify&&(p.sources.filter(s=>s!=='pypi').length>1||p.showHN)&&['wiki','crossref','hn','arxiv'].find(enabled)
  for(const source of p.sources){
    if(source==='github'){
      for(const slug of p.anchors)add(source,slug,p.mode==='unwrap'?'inspect':'anchor','anchor')
      for(const t of p.tracks)add(source,githubQuery(t,p),t.track,t.track,t.query)
    }else if(source!=='pypi'&&q.length&&p.mode!=='unwrap'){
      const term=source===target?adj:source==='hn'&&p.contradictions.length?q[1]||q[0]:
        source==='npm'&&p.mechanisms.length>1&&p.deep?p.mechanisms[1]:q[0]
      add(source,term,'search',p.adjacents.includes(term)?'adjacent':source==='hn'&&term!==q[0]?'tradeoff':'primary')
    }
  }
  if(p.showHN)add('hn',p.mechanisms[0],'show','show')
  if(p.wikiLists)add('wiki','intitle:Comparison '+(adj||p.mechanisms[0]),'comparison','directory',adj||p.mechanisms[0])
  // Conditional public searches share the same disclosure and audit path.
  if(!p.private&&!p.discover&&!p.noHop&&p.mode!=='unwrap'){
    const arxiv=jobs.find(j=>j.source==='arxiv')
    const broad=arxiv?.query.split(/\s+/).filter(t=>t.length>=2).map(t=>'all:'+t).join(' AND ')
    if(broad)jobs.push({id:'Q'+(jobs.length+1),source:'arxiv',query:broad,inputTerm:arxiv.inputTerm,phase:'fallback',
      kind:'conditional',condition:'if '+arxiv.id+' succeeds with zero papers and budget remains'})
    if(p.deep&&enabled('hn')&&q[0])jobs.push({id:'Q'+(jobs.length+1),source:'hn',phase:'postmortem',inputTerm:q[0],
      query:'('+q[0]+') (postmortem OR "why we" OR "stopped using" OR "moved away" OR "switched from" OR pitfalls)',
      kind:'conditional',condition:'deep search after initial calls if HN and budget remain available'})
  }
  return jobs
}
export function queryStatus(p,audit,preview=false){
  const planned=schedule(p)
  const result=planned.map(job=>{
    const r=audit.requests.find(x=>x.planId===job.id)
    const skip=audit.refusals.find(x=>x.planId===job.id)
    return {...job,status:preview?'planned':!r?'skipped':!r.ok?'failed':!r.rows?'empty':r.truncated?'cut':'ok',
      request:r?.id,rows:r?.rows,reason:r?.error||skip?.error||(!preview&&!r&&job.condition?'condition not met or source unavailable':undefined)}
  })
  // Use the same equivalence as track deduplication, including merged mechanisms.
  const assigned=new Set(planned.filter(j=>j.inputTerm).map(j=>norm(j.inputTerm)))
  if(!p.boundary&&p.mode!=='unwrap')for(const term of p.adjacents){
    if(!assigned.has(norm(term)))
      result.push({id:'Q'+(result.length+1),source:'—',query:term,phase:'adjacent',kind:'adjacent',status:'unassigned'})
  }
  return result
}
export function outbound(p){
  if(p.boundary)return []
  const jobs=schedule(p),preview=[]
  for(const source of p.sources){
    const terms=jobs.filter(j=>j.source===source&&!j.condition).map(j=>j.query)
    const conditional=jobs.filter(j=>j.source===source&&j.condition)
    const follow=source==='github'?'同源仓库名、README、清单路径或议题':source==='pypi'?(!p.private&&!p.noHop?'公开 Python 依赖名（仅拆仓/深查时）':'无'):source==='npm'&&p.mode==='unwrap'&&!p.private?'公开依赖名':'无'
    preview.push({source,terms,follow,...(conditional.length?{conditional}:{})})
  }
  return preview
}

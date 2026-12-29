import {uniq,clean,lower,hash,github,isSlug,slugFromUrl} from './common.mjs'
import {tokens,has,norm,alternatives,roots,localMatches} from './language.mjs'
import {claims} from './inspect.mjs'
const future=/\b(roadmap|planned|planning|todo|to-do|coming soon|future|unimplemented|wish list|unsupported|not yet|wip)\b|计划|暂未|尚未|未来|待实现/i
const negated=/\b(no|not|never|without|lacks?|missing|disabled|unsupported|doesn['’]?t|cannot|can['’]?t|isn['’]?t|only supports?)\b|不支持|没有|暂不|无法|尚不|不兼容/i
export function inspectDocument(doc,plan){
  if(!doc?.ok)return null
  const {text,...source}=doc
  const hits=[],mentions=[],links=claims(text,doc.fullName)
  const matches=new Map()
  let road=0,example=false
  for(const [i,raw] of text.split(/\r?\n/).slice(0,2600).entries()){
    const orig=raw.slice(0,1800)
    if(/^\s*(?:~~~|\x60\x60\x60)/.test(orig))example=!example
    if(/^#{1,6} /.test(orig))road=future.test(orig)?i+60:0
    if(!orig.trim()||/^\s*(?:\[?!\[|<img|<!--|<svg|<script|https?:\/\/)/i.test(orig))continue
    const line=clean(orig.replace(/\[([^\]]{0,160})\]\([^)]{0,380}\)/g,'$1').replace(/<[^>]{0,150}>/g,' ').replace(/https?:\/\/\S+/g,' '),470)
    const plain=norm(line)
    if(plain.length<3)continue
    const kind=road>i||future.test(line)?'planned':negated.test(line)?'caution':example?'example':'mention'
    const requirements=plan.needs.filter(n=>localMatches(plain,n).length)
    const exclusions=plan.avoid.filter(t=>has(plain,t))
    if(!requirements.length&&!exclusions.length)continue
    const item={kind,line:i+1,quote:line,url:source.url+'?plain=1#L'+(i+1),request:source.request,
      needs:requirements.map(n=>n.id),exclusions,digest:hash(source.digest+':'+(i+1)+':'+line).slice(0,18)}
    if(exclusions.length&&mentions.length<4)mentions.push(item)
    for(const n of requirements){
      const key=n.id+'-'+kind
      if(!matches.has(key))matches.set(key,item)
    }
  }
  hits.push(...uniq([...matches.values(),...mentions],x=>x.digest))
  const summary=clean(text.split(/\r?\n/).slice(0,42).find(x=>x.trim().length>40&&!/^\s*[<!#\[\x60|]/.test(x)&&!x.includes('http'))||'',225)
  return {...source,summary,hits,links}
}
export function families(items) {
  const parent=new Map()
  const root=x=>{
    if(!parent.has(x))parent.set(x,x)
    let k=x
    while(k!==parent.get(k))k=parent.get(k)
    parent.set(x,k)
    return k
  }
  // A fork/mirror remains visible, but is not a second independent implementation.
  for(const x of items){
    let slug=lower(x.fullName)
    for(const y of [x.parent,slugFromUrl(x.mirror_url),x.source].filter(isSlug)){
      const a=root(slug),b=root(lower(y));if(a!==b)parent.set(a,b)
    }
  }
  return new Map(items.map(r=>[lower(r.fullName),root(lower(r.fullName))]))
}
function matching(text,terms) {return terms.filter(t=>has(text,t))}
const broad=new Set('3d 2d memory learning display control management scheduling server database task digital information user filter array storage file data web cloud search project programming application open language learning system software engine platform model online offline simple tools tool library algorithm code API service python javascript typescript browser user workflow time base text image local remote server support high level development best project editor processing'.toLowerCase().split(' '))
function anchorMatch(text,p){
  const phrases=uniq([...p.mechanisms,...p.needs.flatMap(n=>n.terms)]).map(norm)
  const hits=matching(text,phrases)
  const words=uniq(p.coreWords.flatMap(t=>tokens(t)))
  const matches=uniq(words.flatMap(w=>alternatives(w).filter(a=>has(text,a))))
  const focus=matches.filter(t=>!broad.has(t))
  const phrase=hits.some(t=>t.includes(' ')||!broad.has(t))
  const primaryTerms=uniq((p.mechanisms.length?p.mechanisms:p.adjacents).flatMap(w=>tokens(w,true)))
  const direct=primaryTerms.filter(w=>alternatives(w).some(a=>has(text,a)))
  const primary=direct.some(w=>!broad.has(w))||direct.length>=2||(primaryTerms.length===1&&direct.length===1)
  const strongNeeds=p.needs.filter(n=>localMatches(text,n).some(t=>!broad.has(t)||n.explicit&&t.includes(' ')))
  const ok=primary||strongNeeds.length>=2||(!primaryTerms.length&&phrase)||strongNeeds.some(n=>n.explicit&&n.terms.some(t=>t.includes(' ')&&has(text,t)))
  return {hits,matches,focus,phrase,ok}
}
function roleOf(x) {
  const key=x.fullName.split('/').at(-1)
  if(x.archived||x.disabled)return 'archive'
  if(x.fork||x.mirror_url)return 'related'
  if(x.longDescription||x.description?.length>2000||/^(?:awesome(?:[-_]|$)|papers[-_]|books?[-_]|reading[-_]list)/i.test(key)||x.topics.some(t=>/^(?:awesome|awesome-list|reading-list|books|cheatsheet)$/.test(t))||/curated (?:collection|list)|\blist of (?:libraries|tools|projects)|resource list|资源汇总|书单|书籍列表|书籍收藏|资料收集/i.test(x.description))return 'index'
  return 'candidate'
}
function matrix(r,doc,plan){
  const description=norm([r.fullName.split('/')[1],clean(r.description,500)].join(' '))
    .replace(/\bpoint clouds?\b/g,'pointcloud')
  const topic=norm(r.topics.join(' ')), base=roots(description)
  const cells=plan.needs.map(n=>{
    const hits=doc?.hits.filter(h=>h.needs.includes(n.id))||[]
    let terms=localMatches(description,n)
    const tags=localMatches(topic,n)
    const morphology=terms.length?[]:n.terms.filter(t=>t.length>=5&&has(base,roots(t)))
    if(!terms.length)terms=morphology
    const caution=hits.find(x=>x.kind==='caution')
    const mention=hits.find(x=>x.kind==='mention'||x.kind==='example')
    const future=hits.find(x=>x.kind==='planned')
    const state=caution?'caution':mention?'mention':future?'planned':terms.length?'clue':tags.length?'tag':'unknown'
    return {id:n.id,state,terms,tags,morphology,snippets:hits.map(h=>h.digest)}
  })
  return cells
}
function calculate(r,p,doc,external,now){
  const role=roleOf(r)
  const packs=external.registries.filter(x=>lower(x.repoSlug)===lower(r.fullName))
  const stories=external.hn.filter(x=>lower(x.repoSlug)===lower(r.fullName))
  const desc=norm([r.fullName.split('/')[1],clean(r.description,500),...r.topics].join(' '))
    .replace(/\bpoint clouds?\b/g,'pointcloud')
  const primary=anchorMatch(desc,p)
  const bodyMatch=anchorMatch(norm([r.fullName.split('/').at(-1),clean(r.description,500)].join(' ')),p)
  const described=anchorMatch(norm(doc?.summary),p)
  const cells=matrix(r,doc,p)
  const useful=cells.filter(x=>['mention','clue'].includes(x.state)).map(x=>x.id)
  const mentions=cells.filter(x=>x.state==='mention').length
  const gap=cells.filter(x=>['planned','caution'].includes(x.state))
  const issues=[]
  if(r.disabled)issues.push('已停用')
  if(r.archived)issues.push('归档，仅追溯旧方案')
  if(r.fork||r.mirror_url)issues.push('分支或镜像，回到上游核实')
  if(role==='index')issues.push('目录只能导路')
  if(!r.license)issues.push('未取得 SPDX 许可标识')
  const licenseMismatch=p.licenses.length>0&&!p.licenses.some(l=>lower(l)===lower(r.license))
  if(licenseMismatch)issues.push('不在指定许可清单内')
  const exclusion=uniq([...matching(desc,p.avoid),...(doc?.hits.flatMap(x=>x.exclusions)||[])])
  if(exclusion.length)issues.push('需排查限制词 '+exclusion.join(' / '))
  if(gap.length)issues.push('有否定或路线图表述，须复核上下文')
  const stale=!!(r.pushedAt&&now-Date.parse(r.pushedAt)>365*2*86400000)
  if(stale)issues.push('超过两年未推送，核实维护状态')
  const rootHit=cells.some(c=>c.morphology?.some(t=>t.includes(' ')))
  const focus=primary.ok||described.ok||mentions>=2||rootHit
  const offTopic=!focus&&!r.tracks.includes('anchor')
  const excluded=Boolean(role!=='candidate'||licenseMismatch||exclusion.length)
  const status=r.archived?'ARCHIVED':r.disabled?'DISABLED':stale?'STALE':r.pushedAt?'RECENT_PUSH':'UNKNOWN'
  const rrfScore=Array.from(new Map(r.hits.map(t=>[t.identity,1/(60+Math.max(1,t.rank))])).values()).reduce((a,b)=>a+b,0)
  // Match strength is only a reading priority. Stars never decide fit or evidence.
  const firstRank=Math.min(...r.hits.filter(t=>['mechanism','literal','adjacent'].includes(t.track)).map(t=>t.rank))
  const basis={retrieval:Number.isFinite(firstRank)?3.2/Math.log2(1+firstRank):0,conditions:4*useful.length,tags:1.4*cells.filter(c=>c.state==='tag').length,body:bodyMatch.ok?2:0,maintenance:(stale?-1:0)+(!r.license?-0.5:0),document:2*mentions,topic:Math.min(4,primary.focus.length)+Math.min(4,primary.hits.length),
    phrase:primary.phrase?3:0,proximity:Math.min(2,24*rrfScore),risk:-1.5*gap.length,anchor:r.tracks.includes('anchor')?1:0}
  const score=Object.values(basis).reduce((a,b)=>a+b,0)
  const tier=offTopic?0:excluded?1:!focus?2:3
  const why=uniq([...primary.hits,...primary.matches,...described.hits]).slice(0,7)
  return {...r,role,offTopic,eligible:tier===3,status,issues,exclusion,licenseMismatch,packs,stories,
    cells,useful,mentions,why,tier,stale,basis,score:+score.toFixed(4),rrfScore:+rrfScore.toFixed(6),
    document:doc??null,bridge:false}
}
function compare(a,b){
  return b.tier-a.tier||b.score-a.score||b.rrfScore-a.rrfScore||a.fullName.localeCompare(b.fullName,'en')
}
export function rank(raw,plan,docs=[],external={registries:[],hn:[]},now=Date.now()){
  const family=families(raw)
  const map=new Map()
  for(const x of raw){
    const id=lower(x.fullName)
    if((x.stars??0)<plan.minStars||plan.lang&&lower(x.language)!==lower(plan.lang))continue
    const {rank=1,query='',sort,field,track='mechanism',request=null,queryUrl,hopSeed,...base}=x
    const identity=norm(query.replace(/^topic:/,'').replace(/ archived:true| in:[\w,]+/g,''))||id
    if(!map.has(id))map.set(id,{...base,family:family.get(id),tracks:[],hits:[]})
    const r=map.get(id)
    if(!r.tracks.includes(track))r.tracks.push(track)
    if(!r.hits.some(h=>h.identity===identity))r.hits.push({query,identity,track,rank,request,hopSeed})
  }
  const docBy=new Map(docs.map(d=>[lower(d.fullName),d]))
  const ranked=[...map.values()].map(r=>calculate(r,plan,docBy.get(lower(r.fullName)),external,now)).sort(compare)
  const alternate=ranked.filter(r=>r.eligible)
  for(const r of alternate)r.queryPriority=queryPriority(r)
  alternate.sort((a,b)=>b.queryPriority-a.queryPriority||a.fullName.localeCompare(b.fullName,'en'))
  alternate.forEach((r,i)=>{r.queryRank=i+1})
  return ranked
}
function similarity(a,b){
  const left=new Set(tokens([a.description,...a.topics].join(' ')))
  const right=new Set(tokens([b.description,...b.topics].join(' ')))
  return [...right].filter(t=>left.has(t)).length/Math.max(1,new Set([...left,...right]).size)
}
// A second ordering for disagreement checks. The constants follow Outframe
// 0.5's relative track weights. It never uses popularity or multiplies a score
// for apparent "independence". One vote per track, duplicate queries removed
// before this point. It is not the 0.5 scoring function.
const queryWeights={anchor:2,mechanism:1.6,adjacent:1.4,literal:.6,tradeoff:.8,archive:.4,longtail:1.15,linked:1.1}
export function queryPriority(r){
  const by=new Map()
  for(const {track,rank} of r.hits){
    const value=(queryWeights[track]??.8)/(12+Math.max(1,rank))
    by.set(track,Math.max(by.get(track)||0,value))
  }
  return +[...by.values()].reduce((x,y)=>x+y,0).toFixed(7)
}
export function readingList(ranked,k=4,{counter=true}={}) {
  const pool=ranked.filter(x=>x.eligible), picked=[],seen=new Set()
  const copyKey=r=>r.description.length>=32?lower(r.fullName.split('/')[1])+'|'+norm(r.description):lower(r.fullName)
  // If the best original retrieval signal is absent from the first three,
  // reserve the third slot for that single challenger. Same attention budget.
  let counterName=''
  if(counter&&k>=3&&pool.length>=4){
    const first=pool.find(x=>x.queryRank===1)
    if(first&&first.useful.length&&!readingList(ranked,3,{counter:false}).some(x=>x.family===first.family||copyKey(x)===copyKey(first)))counterName=first.fullName
  }
  // Marginal gain in unmet conditions, penalizing near-duplicates. The separate
  // relevance gate runs first, so novelty alone cannot put a random item here.
  while(picked.length<k){
    const available=pool.filter(x=>!picked.some(y=>y.family===x.family||copyKey(y)===copyKey(x))).map(x=>{
      const newNeeds=x.useful.filter(id=>!seen.has(id))
      const penalty=4*Math.max(0,...picked.map(y=>similarity(x,y)))
      const gain=picked.length?newNeeds.length*3:0
      return {x,newNeeds,gain,penalty,priority:x.score+gain-penalty}
    }).sort((a,b)=>b.priority-a.priority||compare(a.x,b.x))
    const challenger=picked.length===2&&counterName?available.find(z=>z.x.fullName===counterName):null
    const best=challenger||available[0]
    if(!best)break
    picked.push({...best.x,newNeeds:best.newNeeds,priority:+best.priority.toFixed(3),reason:challenger?'counter':picked.length&&best.newNeeds.length?'gap':'fit'})
    best.newNeeds.forEach(n=>seen.add(n))
  }
  return picked
}

export function disagreement(ranked,list) {
  const candidates=ranked.filter(r=>r.eligible)
  if(candidates.length<2)return null
  const alt=candidates.find(r=>r.queryRank===1)
  if(!alt||alt.family===candidates[0].family)return null
  const idx=candidates.findIndex(r=>r.fullName===alt.fullName)
  const slot=list.findIndex(x=>x.fullName===alt.fullName)
  if(slot<0)return null
  const original=readingList(ranked,3,{counter:false})
  const moved=list[slot].reason==='counter'
  return {preferred:candidates[0].fullName,challenger:alt.fullName,criteriaRank:idx+1,queryRank:1,
    slot:slot+1,moved,displaced:moved?original[2]?.fullName:null,
    why:'两种排序读取的是同一批材料。检索顺序更看好这一项，条件匹配更看好另一项。先用同一样本对照。'}
}

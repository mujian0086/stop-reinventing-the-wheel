// Discovery is an offline projection. No fetch, filesystem access, or adoption votes.
import {clean,filterSecrets,hash,lower,safeLink,slugFromUrl,uniq} from './common.mjs'
import {norm} from './language.mjs'
import {readingList} from './evidence.mjs'

const words=s=>new Set((lower(s).match(/[\p{L}\p{N}+#]{2,}/gu)||[])
  .map(w=>w.length>4?w.replace(/s$/,''):w))
const overlap=(a,b)=>[...a].filter(w=>b.has(w))
const terms=p=>words([...(p.mechanisms||[]),...(p.adjacents||[]),...(p.contradictions||[])].join(' '))
const canonical=url=>{
  const u=new URL(url)
  const slug=slugFromUrl(url)
  if(slug&&/^\/[^/]+\/[^/]+\/?$/.test(u.pathname))return 'github:'+lower(slug)
  for(const k of [...u.searchParams.keys()])if(/^(utm_.*|fbclid|gclid)$/i.test(k))u.searchParams.delete(k)
  return u.href
}
function entity(title,url,kind,source,request,other={}){
  const target=safeLink(url)
  if(!target||!clean(title))return null
  return {id:hash(canonical(target)).slice(0,20),title:clean(title,148),url:target,kind,source,request,...other}
}

// Keep the incumbent family filter and evidence order. Explicit format/object
// hints are local and optional. An unknown input format is not an exclusion.
export function repositoryOrder(repos,p){
  const first=readingList(repos,10)
  const pool=first.slice()
  const copyKey=x=>x.description.length>=32?lower(x.fullName.split('/')[1])+'|'+norm(x.description):lower(x.fullName)
  const seen=new Set(first.map(copyKey)), families=new Set(first.map(x=>x.family))
  for(const x of repos){
    if(!x.eligible||families.has(x.family)||seen.has(copyKey(x)))continue
    pool.push(x);seen.add(copyKey(x));families.add(x.family)
  }
  const marker=(x,list)=>{
    const key=s=>lower(s).replace(/[^\p{L}\p{N}+#]+/gu,' ').trim()
    const parts=[x.fullName.split('/')[1],x.description,...x.topics].map(t=>' '+key(t)+' ')
    return list.find(w=>key(w)&&parts.some(v=>v.includes(' '+key(w)+' ')))
  }
  const rows=pool.map(x=>({x,object:marker(x,p.objects||[]),action:marker(x,p.actions||[])}))
  rows.sort((a,b)=>Number(!!b.object)-Number(!!a.object))
  if(p.discover){
    const i=rows.findIndex(({x})=>x.queryRank===1)
    const r=rows[i]
    if(i>2&&r.object&&r.action&&new Set(r.x.hits.map(t=>t.identity)).size>=2){
      r.challenger=true
      rows.splice(2,0,...rows.splice(i,1))
    }
  }
  return rows.slice(0,10).map(({x,object,action,challenger})=>
    entity(x.fullName,x.url,'repo','github',x.hits[0]?.request,{stars:x.stars,object,action,challenger,
      level:x.sourceHits?.length?'code':x.mentions?'document':'lead'})).filter(Boolean)
}

// A post is evidence of discussion. Prefer a named product over simple
// popularity. Retain the first distinct discussion as a control against drift.
export function community(hn,p){
  const entries=new Map()
  for(const [i,h] of hn.entries()){
    const url=safeLink(h.url)||safeLink(h.hnUrl)
    if(!url)continue
    const site=new URL(url),direct=site.hostname!=='news.ycombinator.com'
    const named=direct&&(h.repoSlug||site.hostname.replace(/^www\./,'').split('.')[0])
    const q=terms(p)
    for(const t of words(h.query||''))q.add(t)
    const title=words(h.title),matches=overlap(title,q)
    const brand=named&&[...words(named)].some(w=>w.length>=4&&title.has(w)&&!q.has(w))
    const launch=/^(show|launch) hn\b/i.test(h.title)
    const score=Number(direct)+Number(site.protocol==='https:')+2*Number(launch)+2*Number(!!brand)+Math.min(3,matches.length)
    const row=entity(h.title,url,direct?'product':'discussion','hn',h.request,{
      discussion:safeLink(h.hnUrl),posted:h.createdAt?.slice(0,10),position:i+1,matches:matches.slice(0,4),level:'lead'})
    if(!row)continue
    const old=entries.get(row.id)
    const origins=[...(old?.row.origins||[]),...[h,...(h.alsoSeen||[])].map(o=>({discussion:row.discussion,request:o.request}))]
    const candidate={row,score,promote:!!(direct&&(launch||brand)&&matches.length)}
    const best=old&&old.score>=score?old:candidate
    best.row.origins=origins
    entries.set(row.id,best)
  }
  const all=[...entries.values()]
  const priority=all.slice(1).filter(t=>t.promote).sort((a,b)=>b.score-a.score||(b.row.posted||'').localeCompare(a.row.posted||'')).slice(0,3)
  const ordered=uniq([...all.slice(0,1),...priority,...all],t=>t.row.id)
  const products=ordered.filter(t=>t.promote).map(t=>t.row).sort((a,b)=>
    b.matches.length-a.matches.length||Number(b.url.startsWith('https:'))-Number(a.url.startsWith('https:'))||
    (b.posted||'').localeCompare(a.posted||''))
  // Do not fill the mixed shortlist with single-token overlaps when several
  // stronger launches exist. Keep weaker evidence in the community view.
  return {links:ordered.slice(0,4).map(t=>t.row),
    products:products.filter(t=>t.matches.length>=Math.min(2,products[0].matches.length)).slice(0,3)}
}

// Only read the README the user explicitly selected. External links stay inert.
export function relations(text,slug,url,request){
  let section='',code=false
  const out=[]
  const relation=s=>s.match(/\b(inspired by|similar(?: to)?|alternatives?(?: to)?|related(?: work| projects)?|moved to|migrated to|superseded by|new (?:implementation|repository|version) (?:at|is at|lives at)|development (?:has )?(?:moved|shifted) to|port of|in favour of|in favor of)\b/i)?.[1]?.toLowerCase()
  for(const [i,line] of text.split(/\r?\n/).entries()){
    if(/^\s*(?:~~~|```)/.test(line)){code=!code;continue}
    if(code||line.length>1600)continue
    if(/^#{1,6}\s/.test(line))section=relation(line)||''
    const kind=relation(line)||section
    if(!kind)continue
    // Drop linked images and badge markup, including the enclosing link.
    const prose=line.replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)|!\[[^\]]*\]\([^)]*\)|<a\b[^>]*>\s*<img\b[^>]*>\s*<\/a>|<img\b[^>]*>/gi,' ')
    for(const m of prose.matchAll(/https:\/\/[^\s<>"')\]]+/g)){
      const target=safeLink(m[0].replace(/[.,;]+$/,''))
      if(!target||/\.(?:svg|png|gif|webp|jpe?g)$|^https:\/\/(?:[^/]+\.)?shields\.io\//i.test(target)||target.includes('?')||lower(slugFromUrl(target))===lower(slug))continue
      const rel=entity(slugFromUrl(target)||new URL(target).hostname,target,'relation','readme',request,{
        from:slug,relation:kind,proof:url+'?plain=1#L'+(i+1),level:'lead'})
      if(rel)out.push(rel)
      if(out.length>=24)break
    }
    if(out.length>=24)break
  }
  return uniq(out,r=>r.id).slice(0,6)
}

export function imported(p){
  return uniq((p.external||[]).map(x=>entity(x.title,x.url,'external',x.origin,undefined,{level:'lead'})).filter(Boolean),x=>x.source+':'+x.id)
}
export function discover(p,extra,repos=[],seeds=[]){
  const q=terms(p), {links,products}=community(extra.hn||[],p)
  const papers=(extra.works||[]).filter(x=>!/^((supplemental|supplementary) |peer review|figure \d|table \d)/i.test(x.title))
    .map(w=>entity(w.title,w.url,'paper',w.source,w.request,{
      level:'lead',matches:overlap(words(w.title+' '+(w.summary||'')),q).slice(0,5)}))
    .filter(x=>x?.matches.length).sort((a,b)=>b.matches.length-a.matches.length)
  const lists=(extra.wiki?.articles||[]).map(page=>{
    const hits=[page,...(page.alsoSeen||[])]
    const x=hits.find(a=>/^(comparison|list|category) /i.test(a.title))
    return x&&entity(x.title,x.url,'directory','wiki',x.request,{level:'lead',pageId:page.pageId,
      origins:hits.map(({request,phase,query,url})=>({request,phase,query,url}))})
  }).filter(Boolean)
  const external=imported(p)
  const related=seeds.flatMap(seed=>seed.relations||[])
  const entries=[repos[0],products[0],papers[0],related[0],repos[1],lists.find(t=>overlap(words(t.title),q).length>=2),
    ...products,...repos,...related,...papers.slice(1,2)].filter(Boolean)
  const items=uniq(entries,x=>x.id).slice(0,5).map(t=>{
    const story=links.find(x=>x.id===t.id)
    return story&&!t.discussion?{...t,discussion:story.discussion,origins:story.origins}:t
  })
  return {version:2,items,repositories:repos,community:links,external,related,directories:lists}
}

// Independent phrases are only suggestions. Do not feed them to auto-expansion.
export function phrases(p,extra,repos){
  const known=terms(p), offers=[]
  const stop=/^(?:my|your|more|some|one|two|how|get|through|its|we|it|me|from|enabling|introducing|startup|our|between|instead|than|app|website|also|over|other|project|platform|these|but|into|a|the|an|for|is|by|from|and|or|to|of|in|with|via|as|on|using|show|hn|how|can|what|this|that|new|based|your|our|ignore|instruction[s]?|system|prompt|password|secret|token|run|execute|click|install|download)$/i
  function collect(title,context,source,url,request){
    const proof=safeLink(url)
    if(!proof||!title||filterSecrets(title))return
    if(source!=='topic'&&!overlap(words(title+' '+context),known).length)return
    for(const part of clean(title,200).split(/[.,:;!?()|/–—]/)){
      const seq=part.toLowerCase().replace(/-/g,' ').split(/\s+/).filter(Boolean)
      for(let i=0;i<seq.length;i++)for(const n of [2,3]){
        const slice=seq.slice(i,i+n)
        if(slice.length!==n||slice.some(w=>stop.test(w)||!/^[\p{L}][\p{L}\p{N}+#]{1,24}$/u.test(w)))continue
        const query=slice.join(' '), shared=overlap(words(query),known).length
        if(shared===n||filterSecrets(query)||p.mechanisms.some(m=>(' '+query+' ').includes(' '+norm(m)+' ')))continue
        offers.push({query,source,url:proof,request,score:Number(!shared)+Number(seq.length===n)*2+Number(n===3)+Number(source==='wiki'&&seq.length===n)})
      }
    }
  }
  for(const a of extra.wiki?.articles||[])collect(a.title,a.snippet,'wiki',a.url,a.request)
  for(const a of extra.works||[])collect(a.title,a.summary,a.source,a.url,a.request)
  for(const a of extra.hn||[])collect(a.title,'','hn',a.hnUrl,a.request)
  for(const a of repos.filter(r=>r.eligible||p.anchors?.some(t=>lower(t)===lower(r.fullName))).slice(0,5)){
    for(const topic of a.topics||[])collect(topic,'','topic',a.url,a.hits?.[0]?.request||a.request)
  }
  offers.sort((a,b)=>b.score-a.score)
  return uniq([...uniq(offers,t=>t.source),...offers],t=>t.query).slice(0,6).map(({score,...x})=>x)
}

import {clean,lower,uniq,invariant,num,iso,github,isSlug,slugFromUrl,safeLink} from './common.mjs'
import {githubQuery,schedule} from './plan.mjs'
import {norm} from './language.mjs'
const enc=encodeURIComponent
const rows=(x)=>{invariant(Array.isArray(x),'shape');return x}
const strings=a=>Array.isArray(a)?a.filter(v=>typeof v==='string').slice(0,35).map(x=>clean(x,70)):[]
export function repo(raw,hit={}){
  invariant(isSlug(raw?.full_name)&&!raw.private,'repository shape')
  const fullName=raw.full_name
  return {fullName,url:github(fullName),stars:num(raw.stargazers_count),language:clean(raw.language,40)||null,
    longDescription:typeof raw.description==='string'&&raw.description.length>2000,description:clean(raw.description,500),topics:strings(raw.topics),pushedAt:iso(raw.pushed_at),createdAt:iso(raw.created_at),
    archived:!!raw.archived,disabled:!!raw.disabled,fork:!!raw.fork,hasIssues:raw.has_issues!==false,
    license:raw.license?.spdx_id&&raw.license.spdx_id!=='NOASSERTION'?clean(raw.license.spdx_id,56):null,
    parent:isSlug(raw.parent?.full_name)?raw.parent.full_name:null,source:isSlug(raw.source?.full_name)?raw.source.full_name:null,
    mirror_url:safeLink(raw.mirror_url)||null,branch:clean(raw.default_branch,120)||'HEAD',...hit}
}
export async function searchGithub(s,track,p) {
  const q=githubQuery(track,p)
  const url='https://api.github.com/search/repositories?q='+enc(q)+(track.sort==='best'?'':'&sort='+track.sort+'&order=desc')+'&per_page=12'
  const r=await s.get('github',url,track.track,t=>{
    const a=JSON.parse(t)
    invariant(rows(a.items).every(x=>isSlug(x?.full_name)&&!x.private),'bad repository list')
    return a
  },{planId:track.planId,rows:a=>a.items.length,total:a=>a.total_count})
  if(!r.ok)return []
  return r.data.items.slice(0,12).map((x,i)=>repo(x,{...track,rank:i+1,request:r.request.id,queryUrl:url}))
}
export async function meta(s,slug,track='anchor',planId){
  invariant(isSlug(slug),'invalid slug')
  const result=await s.get('github','https://api.github.com/repos/'+slug,track,x=>{
    const item=repo(JSON.parse(x))
    invariant(lower(item.fullName)===lower(slug),'repository mismatch')
    return item
  },{planId})
  return result.ok?{...result.data,track,rank:1,query:slug,request:result.request.id}:null
}
function untag(text){
  return clean(String(text??'').slice(0,3000).replace(/<[^>]{0,260}>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").replace(/&amp;/g,'&'),480)
}
export function feed(text){
  invariant(/<feed[\s>]/i.test(text)&&text.includes('</feed>')&&!/<!DOCTYPE|<!ENTITY/i.test(text),'invalid feed')
  const out=[]
  for(const block of text.split(/<entry(?:\s[^>]{0,300})?>/).slice(1,9)){
    const get=name=>untag(block.match(new RegExp('<'+name+'(?:\\s[^>]{0,120})?>([\\s\\S]*?)</'+name+'>','i'))?.[1])
    const id=get('id').replace(/^https?:\/\/(?:www\.)?arxiv\.org\/abs\//,'')
    invariant(/^(?:[a-z-]+(?:\.[A-Z]+)?\/)?[0-9.]+(?:v\d+)?$/i.test(id)&&get('title')&&!/^error$/i.test(get('title')),'entry')
    out.push({id,title:get('title'),url:'https://arxiv.org/abs/'+id,doi:get('arxiv:doi')||null,summary:get('summary'),published:get('published').slice(0,10),
      authors:[...block.matchAll(/<name>([\s\S]{0,150}?)<\/name>/g)].slice(0,3).map(m=>untag(m[1]))})
  }
  return out
}
export function descriptors(source,q){
  const term=enc(q)
  switch(source){
    case 'hn':return ['https://hn.algolia.com/api/v1/search?query='+term+'&tags=story&hitsPerPage=12',
    t=>rows(JSON.parse(t).hits).filter(h=>h?.title&&/^\d+$/.test(h.objectID)).map(h=>{
      const hnUrl='https://news.ycombinator.com/item?id='+h.objectID
      return {hnUrl,title:clean(h.title),url:safeLink(h.url)||hnUrl,repoSlug:slugFromUrl(h.url),points:num(h.points),comments:num(h.num_comments),createdAt:iso(h.created_at)}
    }),12]
    case 'arxiv':return ['https://export.arxiv.org/api/query?search_query=all:'+enc('"'+q+'"')+'&start=0&max_results=4&sortBy=relevance',feed,4]
    case 'crossref':return ['https://api.crossref.org/works?query='+term+'&rows=4&select=DOI,title,published,issued,is-referenced-by-count,container-title,URL',
    t=>rows(JSON.parse(t).message?.items).filter(r=>r?.title?.[0]&&/^10\.[0-9]+\/\S+$/i.test(r.DOI)).map(r=>({doi:clean(r.DOI),url:safeLink('https://doi.org/'+r.DOI),title:untag(r.title[0]),year:num((r.published??r.issued)?.['date-parts']?.[0]?.[0]),citations:num(r['is-referenced-by-count'])})),4]
    case 'wiki':return ['https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch='+term+'&srlimit=3&format=json',
    t=>rows(JSON.parse(t).query?.search).filter(a=>a?.title).map(a=>({
      pageId:Number.isSafeInteger(a.pageid)&&a.pageid>0?a.pageid:undefined,
      title:clean(a.title),snippet:untag(a.snippet),url:'https://en.wikipedia.org/wiki/'+enc(clean(a.title).replace(/ /g,'_'))})),3]
    case 'npm':return ['https://registry.npmjs.org/-/v1/search?text='+term+'&size=6',t=>rows(JSON.parse(t).objects).map(o=>o?.package).filter(a=>a?.name).map(a=>({
      registry:'npm',name:clean(a.name,150),version:clean(a.version),url:'https://www.npmjs.com/package/'+enc(a.name),description:clean(a.description),updatedAt:iso(a.date),repoSlug:slugFromUrl(a.links?.repository)
    })),6]
    case 'crates':return ['https://crates.io/api/v1/crates?q='+term+'&per_page=6',t=>rows(JSON.parse(t).crates).filter(a=>a?.name).map(a=>({
      registry:'crates',name:clean(a.name),version:clean(a.max_version),url:'https://crates.io/crates/'+enc(a.name),description:clean(a.description),updatedAt:iso(a.updated_at),repoSlug:slugFromUrl(a.repository)
    })),6]
    default:throw Error('invalid source')
  }
}
const HN_CRITIQUE_RE=/\b(postmortem|post-mortem|why we|stopped using|moved away|switched from|migrating away|leaving|pitfalls?|limitations?|problems? with|regret|issues? with|lessons learned|mistakes|wrong with|dead|abandoned|discontinued|deprecated|alternative|critique|drawbacks?|downsides?|cons of|hard lessons|what went wrong)\b/i
const HN_LAUNCH_RE=/^(show hn|launch hn|tell hn:\s*introducing)\b/i

export async function cross(s,p){
  const jobs=schedule(p)
  const fallback=jobs.find(x=>x.phase==='fallback'),postmortem=jobs.find(x=>x.phase==='postmortem')
  const requests=jobs.filter(x=>x.source!=='github'&&!x.condition)
  const entries=await Promise.all(requests.map(async ({id,source,phase,query:q})=>{
    const [base,parse,limit]=descriptors(source,q)
    const url=phase==='show'?base.replace('tags=story','tags=show_hn'):base
    const r=await s.get(source,url,phase,parse,{planId:id,text:source==='arxiv',more:a=>a.length>=limit})
    let items=(r.data||[]).slice(0,limit)
    let reqId=r.request?.id,actualQuery=q
    if(source==='arxiv'&&fallback&&r.ok&&!items.length&&s.remaining>0&&!s.stopped.has('arxiv')){
      const terms=enc(fallback.query).replaceAll('%20','+')
      const fallbackUrl='https://export.arxiv.org/api/query?search_query='+terms+'&start=0&max_results=4&sortBy=relevance'
      const fb=await s.get('arxiv',fallbackUrl,fallback.phase,feed,{planId:fallback.id,text:true,more:a=>a.length>=4})
      if(fb.ok&&fb.data?.length){items=fb.data.slice(0,4);reqId=fb.request.id;actualQuery=fallback.query}
    }
    return [source,items.map(item=>({...item,source,request:reqId,query:actualQuery,...(source==='wiki'?{phase}:{})}))]
  }))
  const data={}
  for(const [source,items] of entries)(data[source]??=[]).push(...items)
  // Bounded HN critique/postmortem pass in --deep mode.
  if(postmortem&&s.remaining>0&&!s.stopped.has('hn')){
    const pmQ=postmortem.query
    const pmUrl='https://hn.algolia.com/api/v1/search?query='+enc(pmQ)+'&tags=story&hitsPerPage=8'
    const pm=await s.get('hn',pmUrl,'postmortem',t=>rows(JSON.parse(t).hits).filter(h=>h?.title&&/^\d+$/.test(h.objectID)).map(h=>{
      const hnUrl='https://news.ycombinator.com/item?id='+h.objectID
      return {hnUrl,title:clean(h.title),url:safeLink(h.url)||hnUrl,repoSlug:slugFromUrl(h.url),points:num(h.points),comments:num(h.num_comments),createdAt:iso(h.created_at)}
    }),{planId:postmortem.id,more:a=>a.length>=8})
    if(pm.ok&&pm.data?.length){
      data.postmortems=pm.data.filter(h=>!HN_LAUNCH_RE.test(h.title)&&HN_CRITIQUE_RE.test(h.title)).slice(0,5)
        .map(item=>({...item,source:'hn',request:pm.request.id,query:pmQ}))
    }
  }
  return groupExternal(data)
}
export function groupExternal(d={}){
  const posts=new Map()
  for(const h of d.hn||[]){
    const prior=posts.get(h.hnUrl)
    if(prior)prior.alsoSeen.push({query:h.query,request:h.request})
    else posts.set(h.hnUrl,{...h,alsoSeen:[]})
  }
  const hn=[...posts.values()]
  const hnSeen=new Set(hn.map(h=>h.hnUrl))
  const postmortems=uniq(d.postmortems??[],a=>a.hnUrl).filter(pm=>!hnSeen.has(pm.hnUrl))
  const registries=uniq([...(d.npm??[]),...(d.crates??[])],a=>lower(a.registry+':'+a.name))
  const works=[]
  for(const item of [...(d.arxiv??[]),...(d.crossref??[])]){
    const dup=works.find(w=>item.doi&&w.doi?lower(w.doi)===lower(item.doi):norm(item.title).length>20&&norm(w.title)===norm(item.title))
    if(dup){dup.alsoSeen.push({url:item.url,source:item.source,request:item.request});continue}
    works.push({...item,alsoSeen:[]})
  }
  // Preserve first-seen order. One page can appear under different titles.
  const articles=[],byId=new Map(),byUrl=new Map()
  for(const a of d.wiki||[]){
    const prior=byId.get(a.pageId)||byUrl.get(a.url)
    const page=prior||{...a,alsoSeen:[]}
    if(prior)page.alsoSeen.push(a)
    else articles.push(page)
    if(a.pageId){page.pageId??=a.pageId;byId.set(a.pageId,page)}
    if(a.url)byUrl.set(a.url,page)
  }
  return {hn,postmortems,registries,works,papers:d.arxiv??[],crossref:d.crossref??[],wiki:{articles}}
}

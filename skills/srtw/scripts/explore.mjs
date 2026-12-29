// Expansion yields provenance-bearing suggestions, never facts. Follow-up keeps
// the same contract and one of the already public mechanisms, not the raw idea.
import {uniq,lower,publicQuery,filterSecrets,isSlug,clean,slugFromUrl} from './common.mjs'
import {phrases} from './discovery.mjs'
import {tokens,norm,has,alternatives} from './language.mjs'
const common=new Set('research evaluation generating generated generator generate server library implementation efficient collection different small tools mcp cli sdk controlled solution stack package performance study study based model method framework time new user systems methods software learning based model network data open source introduction survey study towards related tools system approach support language tool package resources overview python javascript github website database general library framework developers source ai cpp java js api framework app collection code performance management service cloud web processing network drive server work design solution computer using algorithm architecture single end into science technical features used digital platform'.split(' '))
function ok(w){return /^[a-z][a-z0-9+-]{2,23}$/.test(w)&&!common.has(w)&&!filterSecrets(w)}
function overlap(text,set){return tokens(text).filter(w=>alternatives(w).some(t=>set.has(t)))}
export function vocabulary(plan,repos,x) {
  const seeds=plan.mechanisms.length?plan.mechanisms:plan.adjacents
  const known=new Set([...seeds,...plan.adjacents,...plan.contradictions].flatMap(s=>tokens(s).flatMap(alternatives)))
  // These include local constraint aliases for ranking, never for composing
  // the public query unless the word also occurs in an already public track.
  const local=new Set(plan.coreWords.flatMap(t=>tokens(t).flatMap(alternatives)))
  const docs=[
    ...x.wiki.articles.map(a=>({title:a.title,context:a.snippet,url:a.url,via:'wiki'})),
    ...x.works.map(a=>({title:a.title,context:a.summary,url:a.url,via:a.source})),
    ...x.registries.map(a=>({title:a.name,context:a.description,url:a.url,via:a.registry})),
    ...x.hn.map(a=>({title:a.title,context:'',url:a.hnUrl,via:'hn'})),
    ...repos.filter(r=>r.eligible).slice(0,12).flatMap(r=>[
      {title:r.topics.join(' '),context:r.description,url:r.url,via:'topics'},
      ...r.document?[{title:r.document.summary,context:r.description,url:r.document.url,via:'README'}]:[]
    ])]
  const pool=new Map()
  for(const a of docs){
    const body=norm([a.title,a.context].join(' '))
    const anchored=overlap(body,known)
    if(!anchored.length)continue
    const affinity=overlap(body,local)
    const exact=seeds.some(s=>has(body,s))
    if(!exact&&affinity.length<2)continue
    const title=tokens(a.title)
    if(a.via==='npm'||a.via==='crates')continue // identifiers stay in the registry lane; only human-readable terms expand searches
    for(const w of title.filter(ok).filter(w=>!known.has(w)).slice(0,9)){
      const rank=Math.min(7,affinity.length)+(exact?2:0)+(a.via==='wiki'?1:0)+(title.length<4?1:0)
      if(!pool.has(w))pool.set(w,[])
      pool.get(w).push({url:a.url,via:a.via,title:clean(a.title,118),anchor:anchored[0],rank})
    }
  }
  const proposed=[]
  for(const [word,records] of pool){
    const proof=uniq(records.sort((a,b)=>b.rank-a.rank),r=>r.url)
    const best=proof[0]
    const phrase=seeds.find(s=>tokens(s).some(w=>alternatives(w).includes(best.anchor)))||seeds[0]
    if(!phrase||!ok(word))continue
    const q=publicQuery(phrase+' '+word)
    if(q.length>110||plan.tracks.some(t=>norm(t.query)===norm(q)))continue
    const continuity=new Set(proof.map(r=>r.via))
    const rank=best.rank+Math.min(3,continuity.size-1)*2
    proposed.push({word,query:q,anchor:phrase,rank,sources:proof.slice(0,3)})
  }
  const terms=proposed.sort((a,b)=>b.rank-a.rank||a.word.localeCompare(b.word,'en')).slice(0,10)
  // Keep anchored terms for v1 consumers. New independent phrases are review-only.
  return {terms,phrases:phrases(plan,x,repos),suggestedMechanisms:terms.slice(0,2).map(t=>t.query),suggestedAdjacents:terms.slice(2,5).map(t=>t.query),
    note:plan.private?'原文保留在本地。下一轮只允许手动提供公开词。':plan.warnings[0]||'扩展词来自同一篇公开文本，保留了原机制，需要人工确认语义。'}
}
export function routes(plan,repos,extra,docs) {
  const out=[]
  for(const d of docs){
    if(!d)continue
    const related=repos.find(r=>lower(r.fullName)===lower(d.fullName))
    if(!related||related.offTopic)continue
    const isList=related.role==='index'
    for(const link of d.links){
      if(link.kind==='credit')continue
      const support=plan.coreWords.some(w=>has(norm(link.quote),w))
      if(!support&&link.kind!=='author-claim')continue
      out.push({slug:link.slug,from:d.fullName,relation:isList?'directory':link.kind,url:d.url+'?plain=1#L'+link.line,quote:link.quote})
    }
  }
  for(const r of [...extra.registries,...extra.hn]){
    if(!isSlug(r.repoSlug))continue
    const txt=norm([r.name,r.title,r.description].join(' '))
    if(!plan.coreWords.some(w=>has(txt,w)))continue
    out.push({slug:r.repoSlug,from:r.name||r.title,relation:r.name?'package':'discussion',url:r.hnUrl||r.url,quote:clean(r.description||r.title,220)})
  }
  // Keep alternative channels alive when one registry has stale links.
  const candidates=uniq(out.filter(x=>!repos.some(r=>lower(r.fullName)===lower(x.slug))),x=>lower(x.slug))
  for(const c of candidates){
    const body=norm(c.from+' '+c.quote)
    c.matches=plan.needs.filter(n=>n.terms.some(t=>has(body,t))).map(n=>n.id)
    c.priority=3*c.matches.length+Math.min(3,overlap(body,new Set(plan.mechanisms.flatMap(t=>tokens(t)))).length)+
      Number(plan.mechanisms.some(t=>has(body,t)))*2+Number(c.relation==='author-claim')
  }
  const pick=[],channels=new Set(),covered=new Set()
  while(candidates.length&&pick.length<12){
    const utility=r=>r.priority+(channels.has(r.relation)?0:5)+2*r.matches.filter(n=>!covered.has(n)).length
    candidates.sort((a,b)=>utility(b)-utility(a))
    // Reserve one early opportunity for a different relation if it addresses
    // an actual requirement or the full anchor. A weak novelty cue cannot qualify.
    const alternate=pick.length===1?candidates.findIndex(r=>!channels.has(r.relation)&&(r.matches.length||plan.mechanisms.some(t=>has(norm(r.from+' '+r.quote),t)))):-1
    const [best]=candidates.splice(Math.max(0,alternate),1)
    channels.add(best.relation);best.matches.forEach(n=>covered.add(n));pick.push(best)
  }
  return pick
}
export function delta(first,second,requests) {
  const old=new Set(first.filter(x=>x.eligible).map(x=>x.family))
  const fresh=second.filter(x=>x.eligible&&!old.has(x.family))
  const seen=a=>new Set(a.filter(r=>r.eligible).flatMap(r=>r.cells.filter(c=>c.state==='mention').map(c=>c.id)))
  const before=seen(first)
  const added=[...seen(second)].filter(x=>!before.has(x))
  return {newFamilies:new Set(fresh.map(x=>x.family)).size,addedMentions:added,requests,
    stop:true,reason:added.length?'有新文档线索，先查证再决定。':'没有增加可核条件的文档线索，停止自动扩展。'}
}

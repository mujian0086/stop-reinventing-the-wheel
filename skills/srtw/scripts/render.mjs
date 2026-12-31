import {localEvidence} from './local-evidence.mjs'
import {recordBook} from './record-book.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {github,clean,esc,md,safeLink,safeJson,cjk,VERSION} from './common.mjs'
function link(name,url) {
  const u=safeLink(url)
  return u?'['+md(name)+']('+u.replace(/\(/g,'%28').replace(/\)/g,'%29')+')':md(name)
}
const stateZh={tag:'仅见标签',source:'源码匹配',mention:'正文提及',planned:'尚在计划',clue:'摘要线索',caution:'需查否定',unknown:'缺证'}
const stateEn={tag:'tag only',source:'source match',mention:'readme mention',planned:'planned',clue:'summary clue',caution:'negation/caveat',unknown:'no evidence'}
const decisionTitleEn={
  REFRAME:'Reframe before searching',
  PLAN:'Review outbound scope',
  INFEASIBLE:'Change constraints',
  CLARIFY:'Clarify the goal',
  INCOMPLETE:'Insufficient evidence',
  HOLD:'Hold decision',
  DEFINE:'Define hard requirements',
  PILOT:'Pilot one existing option',
  PAIR:'Test a complementary pair',
  INSPECT:'Inspect primary source',
  VERIFY:'Verify remaining requirement',
}
function isEnglish(r){
  const sample=[r?.plan?.literal,...(r?.plan?.needs||[]).map(n=>n.label),r?.rung0_literal].filter(Boolean).join(' ')
  return Boolean(sample&&!cjk(sample))
}
function frameText(f,en){
  return [en?'## Alternative Paths':'## 换一种解法','',md(f.goal),'',
    ...f.rung2_alternative_lenses.map(a=>'- **'+md(a.lens)+'** '+md(a.prompt)),
    ...f.routes.map(a=>'- '+link(a.resource,a.url)+' · '+md(a.seed)+' · '+md(a.limit)),
    ...f.protectedNeeds.length?[(en?'Protected constraints: ':'固定条件　')+md(f.protectedNeeds.join(' / '))]:[],
    ...f.suggestedQueries.length?[(en?'Suggested terms: ':'可补查　')+md(f.suggestedQueries.join(' / '))]:[],md(f.note),'']
}
export function activity(r,x,en){
  const t=(zh,eng)=>en?eng:zh
  const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d/.test(s)&&Number.isFinite(Date.parse(s))?s.slice(0,10):'—'
  const stars=Number.isSafeInteger(x.stars)&&x.stars>=0?x.stars+' ★':'—'
  const push=t('最近推送 ','Pushed ')+date(x.pushedAt)
  const rows=(r.painPoints||[]).filter(v=>v.repo===x.fullName)
  const check=(r.issueChecks||[]).find(c=>c.fullName===x.fullName)
  const complete=['首页，按更新时间排序','前两页，按更新时间排序'].includes(check?.status)
  const latest=rows.map(v=>date(v.updatedAt)).filter(d=>d!=='—').sort().at(-1)
  let issue=x.archived?t('已归档','Archived'):x.disabled?t('仓库停用','Disabled'):x.hasIssues===false?t('未启用','Off'):
    !check?t('未查','Not sampled'):complete?t('样本为空','Empty sample'):t('未查成','Unavailable')
  if(rows.length)issue=(check&&!complete?t('部分数据 · ','Partial · '):'')+
    (en?rows.length+' sampled · latest update ':'抽样 '+rows.length+' 条 · 最近更新 ')+(latest||'—')
  const url=/^[\w.-]+\/[\w.-]+$/.test(x.fullName)&&x.url==='https://github.com/'+x.fullName?x.url+'/issues':''
  return {stars,push,issue,url}
}
function activityText(r,x,en){
  const a=activity(r,x,en)
  return [a.stars,a.push,link(en?'Open issues':'未关闭议题',a.url)+' '+a.issue].join(' · ')
}
function hnGroups(r){
  const ids=new Set((r.queryPlan||[]).filter(x=>x.phase==='show'&&x.request).map(x=>x.request))
  const posts=r.hn||[]
  return {
    ordinary:posts.filter(h=>!ids.has(h.request)).slice(0,4),
    show:posts.filter(h=>ids.has(h.request)||h.alsoSeen?.some(x=>ids.has(x.request)))
  }
}
function discoveryLines(r,en,compact=false){
  const d=r.discovery, out=[], opted=!!r.plan?.discover
  const entry=t=>'- '+link(t.title,t.url)+' · '+md([t.source,t.request,t.posted,t.relation,t.object,t.challenger?'↗':null,t.stars!=null?t.stars+'★':null].filter(Boolean).join(' / '))+
    (t.discussion&&t.url!==t.discussion?' · '+link(en?'discussion':'讨论',t.discussion):'')+
    (t.proof?' · '+link(en?'source':'原文',t.proof):'')
  if(opted&&d?.items?.length)out.push(en?'## Open first · leads, not verified':'## 先打开这些 · 仍需核实','',...d.items.map(entry),'')
  if(r.phrases?.length)out.push(en?'Related phrases · review before sharing':'换一种叫法 · 确认后才外发',
    ...r.phrases.slice(0,3).map(x=>'- '+link(x.query,x.url)+' · '+md(x.source)),'')
  const external=d?.external||r.external||[]
  if(external.length)out.push(en?'### Imported leads · local':'### 外部导入 · 本地',...(compact?external.slice(0,2):external).map(entry))
  if(compact&&!d&&r.plan?.showHN){
    const posts=hnGroups(r).show
    if(posts.length)out.push('Show HN',...posts.slice(0,2).map(h=>entry({...h,discussion:h.hnUrl})))
  }
  if(compact&&d?.community?.length){
    const rest=d.community.filter(x=>!d.items.some(y=>x.id===y.id))
    if(rest.length)out.push(en?'Community · unverified':'社区线索 · 待核实',...rest.map(entry))
  }
  if(!compact)for(const [title,rows] of [[en?'Local reading order':'本地复查顺序',d?.repositories],[en?'One-hop suggestions':'下一跳建议',d?.related],[en?'Directories':'参考目录',d?.directories]]){
    const rest=rows?.filter(x=>!d.items.some(y=>x.id===y.id))
    if(rest?.length)out.push('### '+title,...rest.map(entry),'')
  }
  if(!compact&&r.queryPlan?.length)out.push(en?'### Query plan':'### 请求计划',
    ...r.queryPlan.map(x=>'- '+md([x.id,x.source,x.phase,x.query,x.condition,x.status,x.request,x.reason].filter(Boolean).join(' · '))),'')
  if(compact&&r.queryPlan?.length){
    const counts=new Map()
    for(const x of r.queryPlan)counts.set(x.status,(counts.get(x.status)||0)+1)
    out.push((en?'Queries · ':'查询 · ')+[...counts].map(([key,n])=>md(key)+' '+n).join(' / '))
  }
  return out
}
function evidenceLines(r,opts,en,compact=false){
  const labels=en?{supported:'Documented',partial:'Partial',mismatch:'Mismatch',unclear:'Unclear'}:
    {supported:'文档支持',partial:'部分满足',mismatch:'用途不符',unclear:'证据不足'}
  const rows=localEvidence(r,opts.evidence),seen=new Set()
  return rows.filter(x=>{
    if(!compact)return true
    const group=(x.repo?'repo':'web')+x.status
    return !seen.has(group)&&seen.add(group)
  }).map(x=>{
    const name=opts.linksOnly?new URL(x.target).hostname+(x.repo?'/'+x.repo:''):x.title
    const parts=[link(name,x.target),labels[x.status],x.date]
    if(x.source!==x.target)parts.push(link(en?'Source':'原文',x.source))
    if(x.discussion)parts.push(link(en?'Discussion':'讨论',x.discussion))
    if(!opts.linksOnly)parts.push(md(x.basis))
    if(!compact)parts.push('“'+md(x.quote)+'”')
    return (compact?(en?'Local note · untested · ':'本地复核 · 未实测 · '):'- ')+parts.join(' · ')
  })
}
// Source positions are provenance only. Never modify the combined ranking.
export function adjacentLeads(r){
  const seen=new Set([...(r.shortlist||[]),...(r.smallProjectGems||[])].map(x=>x.fullName))
  const groups=[]
  for(const q of r.queryPlan||[]){
    if(q.source!=='github'||q.phase!=='adjacent'||!q.request)continue
    const req=r.requests?.find(x=>x.id===q.request&&x.planId===q.id&&x.source==='github'&&x.phase==='adjacent'&&x.ok)
    if(!req||!Number.isInteger(req.rows))continue
    const rows=[]
    for(const [i,x] of (r.repos||[]).entries()){
      const hit=x.hits?.find(h=>h.request===req.id&&h.track==='adjacent'&&h.query===q.query)
      if(!hit||!Number.isInteger(hit.rank)||hit.rank<1||hit.rank>Math.min(3,req.rows)||!github(x.fullName)||seen.has(x.fullName))continue
      rows.push({fullName:x.fullName,url:github(x.fullName),stars:x.stars,rank:hit.rank,combined:i+1,offTopic:x.offTopic,eligible:x.eligible})
    }
    if(rows.length)groups.push({request:req.id,query:q.query,rows:rows.sort((a,b)=>a.rank-b.rank)})
  }
  const result=[]
  for(let i=0;i<3;i++)for(const g of groups){
    const row=g.rows[i]
    if(!row||seen.has(row.fullName))continue
    result.push({request:g.request,query:g.query,...row})
    seen.add(row.fullName)
    if(result.length===6)return result
  }
  return result
}
function adjacentLines(r,en){
  const leads=adjacentLeads(r)
  return [...new Set(leads.map(x=>x.request))].map(id=>{
    const rows=leads.filter(x=>x.request===id)
    return (en?'Unverified adjacent leads · not recommendations (source → overall) ':'待核相邻机制线索 · 非推荐（来源排名 → 综合排名）')+
      md(id)+' · '+md(rows[0].query)+' · '+rows.map(x=>link(x.fullName,x.url)+' '+x.stars+'★ '+x.rank+'→'+x.combined+
        (x.offTopic?' offTopic':'')+(x.eligible===false?(en?' ineligible':' 未入选'):'')).join(' · ')
  })
}
export function renderCompact(r,opts={}){
  if(!r.shortlist||r.framingOnly||r.preview)return renderMarkdown(r).split('\n').filter(Boolean).slice(0,55).join('\n')
  const en=isEnglish(r)
  const state=en?stateEn:stateZh
  const dTitle=en?(decisionTitleEn[r.decision.state]||r.decision.title):r.decision.title
  const out=['# SRTW · '+md(dTitle),md(r.decision.why),(en?'Next: ':'下一步　')+md(r.decision.next)]
  const f=r.plan?.framing
  if(f?.routes.length)out.push((en?'Smallest test: ':'最小实验　')+md(f.experiment))
  if(r.disagreement)out.push(en?'Cross-check: '+md(r.disagreement.challenger)+' ranked #1 by retrieval, #'+r.disagreement.criteriaRank+' by criteria.':'交叉复核　'+md(r.disagreement.challenger)+' 在检索顺序上排首位，按条件排第 '+r.disagreement.criteriaRank+'。')
  if(r.coverage.limitedSources?.length)out.push((en?'Limited sources: ':'受限来源　')+md(r.coverage.limitedSources.join(' / ')))
  out.push((en?'Unverified requirements: ':'待核条件　')+md(r.needs.filter(n=>n.gap).map(n=>n.label).join(' / ')||(en?'all require live testing':'全部仍待实测')))
  for(const s of r.shortlist.slice(0,3)){
    const c=r.repos.find(t=>t.fullName===s.fullName)
    out.push('## '+link(c.fullName,c.url)+' · '+md(c.license||(en?'license unknown':'许可待查')),md(c.description)+' · '+activityText(r,c,en))
    const matches=[]
    for(const n of r.needs){
      const cell=c.cells.find(t=>t.id===n.id)
      const hit=c.document?.hits.find(h=>cell.snippets.includes(h.digest))||c.sourceHits?.find(h=>h.id===n.id)
      matches.push('- '+md(n.label)+' · '+state[cell.state]+(hit?' · '+link('L'+hit.line,hit.url):''))
    }
    if((r.plan?.discover||r.external?.length||r.plan?.showHN)&&matches.length>4)out.push(matches.join('  '))
    else out.push(...matches)
    if(c.issues.length)out.push((en?'Caveats: ':'待查　')+md(c.issues.join(' / ')))
  }
  if(r.smallProjectGems?.length)out.push((en?'Small-Project Gems (≤300★): ':'低星组件　')+r.smallProjectGems.slice(0,4).map(g=>link(g.fullName,g.url)+' ('+g.stars+'★'+(g.license?', '+g.license:'')+')').join(' · '))
  for(const a of (r.routes||[]).slice(0,2))out.push((en?'Upstream: ':'上游　')+link(a.slug,a.url))
  for(const a of (r.autonomousExpansion?.terms||[]).slice(0,2))out.push((en?'Follow-up term: ':'补查　')+md(a.query)+' · '+link(en?'source':'出处',a.sources[0]?.url))
  out.push(en?'Requests: '+r.cost.requests+'. Static leads only; no third-party code executed.':'成本　'+r.cost.requests+' 次请求。来源只作线索，未运行第三方代码。')
  // Reserve the v1 leaders, evidence, gems and cost before optional reading links.
  const extras=discoveryLines(r,en,true).filter(Boolean)
  const adjacent=adjacentLines(r,en)
  // Reserve source positions and the query summary ahead of optional community links.
  const status=r.queryPlan?.length?extras.splice(-1):[]
  const room=Math.max(0,55-out.length-adjacent.length-status.length)
  const result=[...out,...adjacent,...extras.slice(0,room),...status].join('\n')
  const proof=evidenceLines(r,opts,en,true)
  if(result.length<=16000&&result.split('\n').length<=55){
    let text=result
    for(const row of proof){
      if(text.split('\n').length>=55||text.length+row.length+1>16000)break
      text+='\n'+row
    }
    return text
  }
  // Very long source URLs and labels can exceed the MCP text budget.
  // Compress the evidence matrix to requirement IDs, never drop a leading row.
  const priority=[out[0],out[2],...r.shortlist.slice(0,3).map(s=>{
    const c=r.repos.find(x=>x.fullName===s.fullName)
    return link(c.fullName,c.url)+' · '+c.cells.map(x=>md(x.id)+' '+state[x.state]).join(' / ')
  })]
  if(r.smallProjectGems?.length)priority.push((en?'Small-Project Gems: ':'低星组件　')+
    r.smallProjectGems.slice(0,4).map(g=>link(g.fullName,g.url)+' '+g.stars+'★').join(' · '))
  priority.push(out.at(-1),en?'See full report for details.':'逐项原文见完整报告。')
  priority.push(...status)
  for(const row of [...adjacent,...extras,...out.slice(1,-1)]){
    if(priority.length>=55)break
    if(!priority.includes(row)&&priority.join('\n').length+1+row.length<=16000)priority.push(row)
  }
  return priority.join('\n')
}
export function renderMarkdown(r,opts={}){
  const en=isEnglish(r)
  const state=en?stateEn:stateZh
  if(r.framingOnly)return [en?'# SRTW · Local Reframe':'# SRTW · 本机拆解','',md(r.rung0_literal),'',...frameText(r,en),en?'No network requests made.':'本次未联网。'].join('\n')
  const heading=en?(r.preview?'Preview':r.results?'Repository Inspection':r.terms?'Vocabulary Leads':r.entered?'Snapshot Comparison':'Prior-Art Report'):(r.preview?'本地预览':r.results?'拆仓记录':r.terms?'术语线索':r.entered?'两次记录对比':'选型记录')
  const lines=['# SRTW · '+heading,'']
  if(r.example)lines.push('> '+md(r.example),'')
  if(r.plan?.literal)lines.push((en?'**Goal:** ':'**需求** ')+md(r.plan.literal),'')
  const d=r.decision
  if(d){
    const dTitle=en?(decisionTitleEn[d.state]||d.title||d.state):(d.title||d.state)
    lines.push('## '+md(dTitle),'',md(d.why),'',(en?'**Next:** ':'**下一步** ')+md(d.next),...(d.flip?['',(en?'**Reconsider when:** ':'**重新考虑的条件** ')+md(d.flip)]:[]),'')
  }
  if(r.preview||r.plan?.discover||r.results||r.terms)lines.push(...discoveryLines(r,en))
  if(r.preview){
    for(const a of r.outbound)lines.push('- '+a.source+' · '+md(a.terms.join(' / ')||(en?'no search terms':'不提交查询'))+' · '+md(a.follow))
    lines.push('')
  }
  if(r.entered)lines.push((en?'Added: ':'新增候选 ')+md(r.entered.join(' / ')||(en?'none':'无')),(en?'Removed: ':'退出候选 ')+md(r.left.join(' / ')||(en?'none':'无')),(en?'New doc mentions: ':'新增文档条件 ')+md(r.addedMentions.join(' / ')||(en?'none':'无')),...r.changed.map(t=>'- '+md(t.repo)+' · '+md(t.changed.join(' / '))),md(r.warning))
  if(r.entries)for(const e of r.entries){
    lines.push('### '+md(e.repo)+' · '+(e.fit?(en?'Checklist complete':'实测表已填齐'):(en?'Open items':'有待解决')),'')
    for(const c of e.checks)lines.push('- '+link(c.label,c.evidence)+' · '+md(c.state)+' '+md(c.observation))
    lines.push('')
  }
  if(r.matrix)lines.push(en?'## Requirement Coverage':'## 各项实测覆盖','',...r.matrix.map(c=>'- '+md(c.label)+' · '+(en?'pass ':'通过 ')+md(c.pass.join(' / ')||(en?'untested':'未核'))+' · '+(en?'fail ':'失败 ')+md(c.fail.join(' / ')||(en?'none':'未记'))),'')
  if(r.covers?.length)lines.push((en?'Minimal verified set: ':'最少组件的核验组合（只计本表） · ')+r.covers.map(c=>md(c.repos.join(' + '))).join(en?' or ':' 或 '),'')
  if(r.limit)lines.push(md(r.limit))
  if(r.results)for(const t of r.results){
    lines.push('## '+link(t.fullName,t.url)+' · '+md(t.status),'',[t.license||(en?'license unknown':'许可待查'),t.fork?'fork':'',t.source||t.parent,t.mirror_url?(en?'mirror':'镜像'):'',t.archived?(en?'archived':'归档'):'',t.issueStatus].filter(Boolean).map(md).join(' · '),'')
    if(t.error)lines.push(md(t.error))
    if(t.readme)lines.push(link('README',t.readme.url)+' · '+md(t.readmeSummary))
    for(const f of t.manifests)lines.push('- '+link(f.path,f.url)+' · '+md(t.dependencies.filter(a=>a.path===f.path).map(a=>a.name).slice(0,16).join(' / ')||(en?'no dependencies detected':'未辨识依赖')))
    for(const c of t.claims)lines.push('- '+(c.kind==='credit'?(en?'credit':'致谢或灵感'):(en?'author claim':'作者声明'))+' · '+link(c.slug,t.readme.url+'?plain=1#L'+c.line))
    for(const a of t.linked)lines.push('- '+(en?'Registry link: ':'包声明的仓库 · ')+md(a.name)+' → '+md(a.slug))
    for(const a of t.files){
      lines.push('- '+link(a.path,a.url)+' · '+a.matches.length+(en?' matches':' 处词面匹配'))
      a.matches.forEach(m=>lines.push('  - '+link('L'+m.line,m.url)+' '+md(m.text)))
    }
    for(const err of t.errors)lines.push('- '+md(err))
    lines.push(md(t.limit||''),'')
  }
  if(r.shortlist?.length){
    lines.push(en?'## Top Candidates':'## 先读这几项','')
    for(const [i,x] of r.shortlist.entries()){
      const c=r.repos.find(z=>z.fullName===x.fullName)
      lines.push('### '+(i+1)+'. '+link(c.fullName,c.url)+' · '+md(c.license||(en?'license unknown':'许可待查'))+'','',md(c.description),'',activityText(r,c,en),'')
      if(c.issues.length)lines.push((en?'Caveats: ':'注意 ')+md(c.issues.join(' / ')),'')
      for(const n of r.needs){
        const cell=c.cells.find(z=>z.id===n.id)
        const evidence=c.document?.hits.find(a=>cell.snippets.includes(a.digest))||c.sourceHits?.find(h=>h.id===cell.id)
        lines.push('- '+md(n.label)+' · '+state[cell.state]+(evidence?' · '+link((en?'L':'原文 L')+evidence.line,evidence.url)+' '+md(evidence.quote):''))
      }
      lines.push('')
    }
  }
  if(r.disagreement)lines.push(en?'## Ranking Disagreement':'## 两种排序的分歧','',en?md(r.disagreement.challenger)+' ranked #1 by retrieval order, #'+r.disagreement.criteriaRank+' by criteria.':md(r.disagreement.challenger)+' 按检索顺序排第 1，按条件排第 '+r.disagreement.criteriaRank+'。'+md(r.disagreement.why),'')
  if(r.plan?.framing?.routes.length)lines.push(...frameText(r.plan.framing,en))
  if(r.combinations?.length)lines.push(en?'## Complementary Pairs':'## 可试的配合','',...r.combinations.map(c=>'- '+md(c.repos.join(' + '))+' · '+md(c.check)),'')
  const terms=r.terms||r.autonomousExpansion?.terms||[]
  if(terms.length)lines.push(en?'## Vocabulary Leads':'## 可补查的词','',...terms.slice(0,4).map(t=>'- '+md(t.query)+' · '+link(t.sources[0].title,t.sources[0].url)),'')
  for(const t of (r.traces||r.results?.map(x=>x.trace).filter(Boolean)||[])){
    lines.push((en?'## Source Trace · ':'## 源码线索 · ')+md(t.repo),'',md(t.status)+' · '+md(t.commit||(en?'unpinned':'未固定版本')),'')
    for(const f of t.files){
      if(f.example)lines.push((en?'Example file: ':'示例文件　')+md(f.path))
      for(const dep of f.signals)lines.push('- '+link(dep.dependency+(en?' import L':' 导入 L')+dep.import.line,dep.import.url)+' '+(dep.types??[]).map(u=>link((en?'type L':'类型 L')+u.line,u.url)).join(' / ')+' '+dep.uses.map(u=>link((en?'call L':'疑似使用 L')+u.line,u.url)).join(' / '))
      for(const n of f.matches.slice(0,3))lines.push('- '+link(f.path+' L'+n.line,n.url)+' '+md(n.quote))
    }
    lines.push(md(t.limit),'')
  }
  if(r.smallProjectGems?.length){
    lines.push(en?'## Small-Project Gems (≤300★)':'## 值得关注的低星真组件 (≤300★)','',...r.smallProjectGems.map(g=>'- '+link(g.fullName,g.url)+' · '+g.stars+'★ · '+md(g.license||(en?'license unknown':'许可待查'))+' · '+md(g.pushedAt||'—')+' · '+g.trustSignals.map(md).join(', ')+(g.description?' — '+md(g.description.slice(0,88)):'')),'')
  }
  for(const row of adjacentLines(r,en))lines.push(row,'')
  const proof=evidenceLines(r,opts,en)
  if(proof.length)lines.push(en?'## Local source notes · not tested':'## 本地复核依据 · 未实测','',...proof,'')
  const points=r.painPoints||r.results?.flatMap(t=>t.painPoints)||[]
  if(points.length)lines.push(en?'## Open Issues (recently updated)':'## 未关闭议题，按更新时间取样','',...points.slice(0,10).map(q=>'- '+link(q.repo+' #'+q.number+' '+q.title,q.url)+' · 👍 '+q.reactions+' / total '+q.totalReactions+' · '+md(q.updatedAt?.slice(0,10)||'—')),'')
  if(r.postmortems?.length)lines.push(en?'## HN Critiques & Postmortems':'## HN 踩坑与复盘','',...r.postmortems.slice(0,5).map(q=>'- '+link(q.title,q.hnUrl)+' · '+q.points+' pts / '+q.comments+(en?' comments':' 评论')),'')
  const groups=en?[['Packages',r.registries],['Papers',r.works],['Discussions',r.hn],['Wikipedia',r.wiki?.articles],['Upstream Leads',r.routes]]:[['包',r.registries],['论文',r.works],['讨论',r.hn],['百科',r.wiki?.articles],['上游线索',r.routes]]
  for(const [title,group] of groups){
    if(group===r.hn&&r.plan?.discover&&r.discovery?.community?.length){
      lines.push('## '+title,'',...r.discovery.community.map(t=>'- '+link(t.title,t.url)+(t.discussion!==t.url?' · '+link(en?'discussion':'讨论',t.discussion):'')),'')
      continue
    }
    if(group===r.hn&&r.plan?.showHN&&group?.length){
      const {ordinary,show}=hnGroups(r)
      const row=t=>'- '+link(t.title,t.url||t.hnUrl)+(t.url&&t.url!==t.hnUrl?' · '+link(en?'discussion':'讨论',t.hnUrl):'')
      const additional=show.filter(t=>!ordinary.includes(t)).slice(0,4)
      if(ordinary.length)lines.push('## '+title,'',...ordinary.map(t=>row(t)+(show.includes(t)?' · Show HN':'')),'')
      if(additional.length)lines.push('## Show HN','',...additional.map(row),'')
      continue
    }
    if(group?.length)lines.push('## '+title,'',...group.slice(0,4).map(q=>'- '+link(q.title||q.name||q.slug,q.hnUrl||q.url)+(q.repoSlug?' → '+md(q.repoSlug):'')),'')
  }
  if(!r.preview&&!r.plan?.discover&&!r.results&&!r.terms)lines.push(...discoveryLines(r,en))
  if(r.round)lines.push(en?'Follow-up requests: '+r.round.requests+', new doc mentions: '+md(r.round.addedMentions.join(', ')||'none')+'. '+md(r.round.reason):'追加 '+r.round.requests+' 次请求，新文档条件 '+md(r.round.addedMentions.join('、')||'无')+'。'+md(r.round.reason),'')
  if(r.plan?.reasons?.length)lines.push(...r.plan.reasons.map(w=>'> '+md(w)),'')
  if(r.plan?.warnings?.length)lines.push(...r.plan.warnings.map(w=>'> '+md(w)),'')
  if(r.cost)lines.push((en?'## Requests\n\n**Requests:** ':'**实际请求** ')+r.cost.requests+' / '+r.cost.budget+' · '+(r.cost.elapsedMs/1000).toFixed(1)+(en?'s':' 秒'),'',...r.ledger.map(s=>'- '+md(s.source)+' · '+md(s.status)+' · '+(en?'ok ':'成功 ')+s.ok+'/'+s.calls+' · '+(en?'empty ':'空 ')+s.empty+' · '+(en?'truncated ':'截断 ')+s.truncated+(s.notes.length?' · '+md(s.notes.join(' / ')):'')))
  return lines.join('\n').trim()
}
function resource(name){return readFileSync(new URL('./'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n')}
export function renderHtml(report,{desk=false,evidence}={}){
  const proof=localEvidence(report,evidence)
  const css=resource('reader.css'),js=activity.toString().replace(/\r\n/g,'\n')+'\nconst localRecords=('+recordBook.toString().replace(/\r\n/g,'\n')+')();\n'+resource('reader.js')
  const digest=createHash('sha256').update(js).digest('base64')
  const csp="default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-"+digest+"'; connect-src "+(desk?"'self'":"'none'")
  const text=report?renderMarkdown(report,{evidence}):''
  const fallback=text+(report?.repos?.length?'\n\n## Raw candidates\n'+report.repos.map(r=>clean(r.fullName)+' · '+clean(r.description,500)).join('\n'):'')
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+esc(csp)+'"><title>Stop Reinventing the Wheel (SRTW)</title><style>'+css+'</style></head><body><a class="skip" href="#main">Skip to content</a><div id="root"></div><noscript><pre>'+esc(fallback||'Enable JavaScript in your browser or use the CLI.')+'</pre></noscript><script type="application/json" id="payload">'+safeJson({report,desk,version:VERSION,...(proof.length?{proof}:{})})+'</script><script>'+js+'</script></body></html>'
}

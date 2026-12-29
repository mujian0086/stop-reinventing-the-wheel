import {recordBook} from './record-book.mjs'
import {uniq,hash} from './common.mjs'
import {readingList,disagreement} from './evidence.mjs'

export function coverage(p,shortlist) {
  return p.needs.map(n=>{
    const groups={clue:[],tag:[],mention:[],planned:[],caution:[],source:[]}
    for(const r of shortlist){
      const kind=r.cells.find(c=>c.id===n.id)?.state
      if(Object.hasOwn(groups,kind))groups[kind].push(r.fullName)
    }
    return {...n,...groups,gap:!groups.mention.length}
  })
}
const isCovered=c=>c&&(c.state==='mention'||c.state==='source')
function combinations(readers,requirements) {
  if(readers.length<2)return []
  const pairs=[]
  for(const a of readers)for(const b of readers){
    if(a.family===b.family||a.fullName>=b.fullName)continue
    if(requirements.some(n=>n.shared&&[a,b].some(r=>!isCovered(r.cells.find(c=>c.id===n.id)))))continue
    const use=r=>r.cells.filter(isCovered).map(c=>c.id)
    const x=use(a),y=use(b),u=uniq([...x,...y])
    const gain=u.length-Math.max(x.length,y.length)
    if(gain<=0)continue
    pairs.push({repos:[a.fullName,b.fullName],coverage:u,gain,check:'先核桥接格式、目标版本及许可，再试跑同一份最小样本。'})
  }
  return pairs.sort((a,b)=>b.coverage.length-a.coverage.length||b.gain-a.gain).slice(0,2)
}
const action=(state,title,why,next,flip)=>({state,title,why,next,flip})
export function decide(p,list,dimensions,ledger,extra,combos) {
  if(p.boundary)return action(p.boundary.state,p.boundary.state==='CLARIFY'?'先问清楚':'先改变条件',p.boundary.why,p.boundary.next,'补齐可观察的输入与预期结果。')
  const short=ledger.filter(r=>r.failed||r.rateLimited||r.skipped)
  const primary=ledger.find(r=>r.source==='github')
  if(!ledger.some(r=>r.ok))return action('INCOMPLETE','本轮未取得可用证据','请求失败、受限或没有发出。','查看来源记录，等待额度恢复或改用可访问的公开资料。','至少取得一项可读原文。')
  if(!list.length){
    const exists=extra.works.length+extra.registries.length+extra.hn.length+extra.wiki.articles.length
    return action(short.length||primary&&!primary.ok?'INCOMPLETE':'HOLD',exists?'有外围线索，尚无可核仓库':'暂缓选型',
      exists?'论文、包和讨论可帮助找术语，单独命中无法证明功能。':'本轮没有通过相关性和基本限制的实现。不能由此断定需要自研。',
      exists?'打开与硬条件对应的论文或包，追到它实际使用的实现。':'保留原需求，补一个早期术语或可观测的输入输出。','找到能逐条验证关键能力的一手实现。')
  }
  const lead=list[0]
  const condition=dimensions.find(n=>!n.mention.length&&!n.clue.length)||dimensions.find(n=>n.gap)||dimensions[0]
  const subject=condition?'「'+condition.label+'」':'最难的功能'
  const check='取最小真实样本，验证'+subject+'。记录版本、输入、实测结果和可复查位置。'
  if(!dimensions.length||dimensions.some(n=>!n.explicit))return action('DEFINE','先确认验收条件',lead.fullName+' 是当前优先阅读的线索。条件由检索词推断，可能偏离实际需求。','确认至少一个必须满足的结果，删去无关条件。','确认条件后，按同一份样本核验。')
  const full=list.find(r=>r.mentions===dimensions.length&&r.license&&!/^(other|noassertion|unknown|none)$/i.test(r.license)&&!r.stale&&!r.cells.some(c=>c.tags?.length&&!c.snippets.length))
  if(full)return action('PILOT','先试一个现成实现',full.fullName+' 的 README 提到了全部条件。尚未运行，也未判断许可适用性。',check,'任一关键条件实测失败，就退回替代项或补齐缺口。')
  const leadCoveredAll=dimensions.length>0&&dimensions.every(n=>isCovered(lead.cells.find(c=>c.id===n.id)))
  if(!leadCoveredAll&&combos[0]?.coverage.length===dimensions.length)return action('PAIR','先验证两项能否配合',combos[0].repos.join(' + ')+' 的文档线索互补。尚未证明接口可连接。',combos[0].check,'接口或使用条件不兼容时放弃组合。')
  if(!lead.document)return action('INSPECT','先打开原始实现','首选阅读 '+lead.fullName+'。目前只有检索摘要或元数据。','在项目文档和源码中查找'+subject+'，确认输入输出、许可和版本。','缺少一手证据时，不把它列为可直接使用。')
  return action('VERIFY','先核实未解决的条件',lead.fullName+' 有相关线索，仍缺少可复查的完整适配证据。',check,'换方案前先找一条足以推翻首选的直接证据。')
}
export function extractSmallProjectGems(repos,now=Date.now(),{maxStars=300,maxAgeDays=365,limit=6}={}){
  const maxAgeMs=maxAgeDays*86400000
  const gems=[]
  for(const r of repos||[]){
    if(!r.eligible||r.offTopic||r.role!=='candidate'||r.archived||r.fork||r.licenseMismatch||(r.exclusion&&r.exclusion.length))continue
    const stars=Number(r.stars??0)
    if(stars<0||stars>maxStars)continue
    const pushedMs=r.pushedAt?Date.parse(r.pushedAt):NaN
    const active=Number.isFinite(pushedMs)?now-pushedMs<=maxAgeMs:!r.stale
    if(!active)continue
    const trustSignals=['non-fork',r.license||'no-license',r.status==='RECENT_PUSH'?'active':r.status.toLowerCase()]
    if(r.tracks?.includes('longtail'))trustSignals.push('longtail')
    if(r.tracks?.includes('linked'))trustSignals.push('linked-dep')
    gems.push({fullName:r.fullName,url:r.url,stars,license:r.license||null,pushedAt:r.pushedAt?String(r.pushedAt).slice(0,10):null,score:r.score??0,description:r.description||'',trustSignals})
  }
  return gems.sort((a,b)=>(Number(Boolean(b.license))-Number(Boolean(a.license)))||(b.score-a.score)||(b.stars-a.stars)).slice(0,limit)
}
export function assemble(plan,repos,external,ledger,now=Date.now()) {
  const list=readingList(repos,5)
  const needs=coverage(plan,list)
  const groups=new Set(list.map(r=>r.family))
  const aliases=repos.filter(r=>r.fork||r.mirror_url||r.parent||r.source)
  const combos=combinations(list,plan.needs)
  const decision=decide(plan,list,needs,ledger,external,combos)
  const archive=repos.filter(r=>r.archived||r.stale)
  const smallProjectGems=extractSmallProjectGems(repos,now)
  const issues=ledger.filter(r=>r.failed||r.skipped||r.rateLimited||!r.calls).map(r=>r.source)
  const unmapped=needs.filter(n=>n.gap).map(n=>n.id)
  // Legacy fields are compatibility markers only. No inference of a global
  // unknown probability, universal maturity, or overall build authorization.
  const epistemics={
    wardley:{code:'UNASSESSED',action:decision.state},paradigm:{code:'UNASSESSED'},
    goodTuring:{risk:'NOT_ESTIMATED',reason:'定向检索与截断排序不满足独立同分布抽样假设'},
    graveyard:archive,round2Command:''
  }
  return {decision,needs,disagreement:disagreement(repos,list),shortlist:list.map(r=>({fullName:r.fullName,newNeeds:r.newNeeds,priority:r.priority,reason:r.reason})),combinations:combos,smallProjectGems,
    coverage:{readFamilies:groups.size,documents:list.filter(x=>x.document).length,unresolved:unmapped,limitedSources:issues,
      retrievalOverlap:repos.filter(r=>r.hits.length>1).length,aliases:aliases.length,archiveCount:archive.length},
    floor:{level:'UNASSESSED'},epistemics,telemetry:{bridgeCount:0,totalUnique:repos.length}}
}
export function candidateId(report,x){
  return hash(JSON.stringify([report.plan.contract,x.fullName,x.license,x.pushedAt,x.document?.digest??null,x.description,x.cells,x.sourceHits??null]))
}
export function template(report){
  return {version:1,contract:report.plan.contract,entries:report.shortlist.map(s=>{
    const r=report.repos.find(x=>x.fullName===s.fullName)
    return {repo:r.fullName,snapshot:candidateId(report,r),revision:report.traces?.find(t=>t.repo===r.fullName)?.commit||'',licenseChecked:false,
      checks:report.plan.needs.map(n=>({id:n.id,label:n.label,state:'unknown',evidence:'',observation:''}))}
  })}
}
const book=recordBook()
export const smallestCover=book.smallestCover
export function review(report,notes) {
  return book.check(report,notes,template(report))
}

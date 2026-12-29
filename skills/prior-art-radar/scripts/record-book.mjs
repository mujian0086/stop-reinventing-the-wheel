// This pure function is embedded verbatim in exported, CSP-hashed HTML.
// The browser checks the embedded snapshot IDs. The CLI also recomputes
// the snapshot IDs from JSON first. Neither attests to an actual test run.
export function recordBook(){
  const action=(state,title,why,next,flip)=>({state,title,why,next,flip})
  function invariant(v,msg){if(!v)throw Error(msg)}
  function clean(value,max){return value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim().slice(0,max)}
  function check(report,notes,blank=report.reviewTemplate) {
    invariant(notes?.version===1&&notes.contract===report.plan.contract,'核验表与本次需求不符，请勿套用旧结论')
    invariant(blank?.contract===notes.contract&&Array.isArray(blank.entries),'缺少可关联的原始核验表')
    invariant(Array.isArray(notes.entries)&&notes.entries.length<=5&&new Set(notes.entries.map(x=>String(x?.repo).toLowerCase())).size===notes.entries.length,'核验表含重复或无效仓库')
    const valid=notes.entries.map(entry=>{
      invariant(entry&&typeof entry.repo==='string'&&/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(entry.repo),'仓库标识不正确')
      const r=report.repos.find(x=>x.fullName===entry.repo)
      invariant(r?.eligible&&blank.entries.some(t=>t.repo===entry.repo&&t.snapshot===entry.snapshot),'候选或证据版本不一致')
      invariant(Array.isArray(entry.checks)&&entry.checks.length===report.plan.needs.length&&new Set(entry.checks.map(x=>x?.id)).size===entry.checks.length,'缺失或重复的验收项')
      invariant(typeof entry.revision==='string'&&typeof entry.licenseChecked==='boolean','许可或版本格式不正确')
      const revision=clean(entry.revision,64)
      invariant(!revision||/^[a-f0-9]{40}$/.test(revision),'请提供 40 位提交号')
      const pin=report.traces?.find(t=>t.repo===r.fullName)?.commit
      if(pin&&revision)invariant(pin===revision,'提交号与本次源码快照不同。请重新核查目标版本。')
      const checks=entry.checks.map(c=>{
        invariant(c&&typeof c.evidence==='string'&&typeof c.observation==='string'&&c.evidence.length<=750&&c.observation.length<=500,'证据或实测记录格式不正确')
        const n=report.plan.needs.find(n=>n.id===c.id)
        invariant(n&&n.label===c.label&&['pass','fail','unknown'].includes(c.state),'条件或状态不一致')
        const observation=clean(c.observation,500)
        const evidence=clean(c.evidence,750)
        if(c.state!=='unknown'){
          invariant(observation.length>=8&&/^[a-f0-9]{40}$/.test(revision),'已核验项需固定 40 位提交号，并写明样本和实测结果')
          const root="https://github.com/"+r.fullName+'/blob/'+revision+'/'
          invariant(evidence.startsWith(root)&&/^[\w./@+-]+#L[1-9]\d*(?:-L[1-9]\d*)?$/.test(evidence.slice(root.length))&&!evidence.includes('/../')&&!evidence.includes('/./'),'需要同仓同提交的源码行链接')
          const range=evidence.match(/#L(\d+)(?:-L(\d+))?$/)
          invariant(range&&Number.isSafeInteger(+range[1])&&(!range[2]||Number.isSafeInteger(+range[2])),'源码行号无效')
          invariant(!range?.[2]||Number(range[1])<=Number(range[2]),'源码起止行顺序不正确')
        }
        return {id:n.id,label:n.label,state:c.state,evidence,observation}
      })
      const passed=checks.filter(c=>c.state==='pass').map(c=>c.id),failed=checks.filter(c=>c.state==='fail').map(c=>c.id)
      const eligible=checks.length>0&&report.plan.needs.every(n=>n.explicit&&(!n.shared||passed.includes(n.id)))&&r.license&&!/^(other|noassertion|unknown|none)$/i.test(r.license)&&!r.disabled&&!r.archived&&!r.fork&&!r.mirror_url&&!r.licenseMismatch&&entry.licenseChecked===true
      return {repo:r.fullName,family:r.family,usable:Boolean(eligible),revision,checks,licenseChecked:entry.licenseChecked===true,passed,failed,fit:Boolean(eligible&&checks.length===passed.length)}
    })
    const fit=valid.filter(x=>x.fit)
    const evidence=valid.filter(x=>x.usable&&x.passed.length)
    const matrix=report.plan.needs.map(n=>{
      const yes=evidence.filter(r=>r.passed.includes(n.id))
      const no=valid.filter(r=>r.failed.includes(n.id))
      const unknown=valid.filter(r=>!yes.includes(r)&&!no.includes(r))
      return {id:n.id,label:n.label,pass:yes.map(x=>x.repo),fail:no.map(x=>x.repo),pending:unknown.map(x=>x.repo)}
    })
    const gaps=matrix.filter(n=>!n.pass.length)
    const covers=smallestCover(evidence,matrix.map(n=>n.id))
    let d
    if(fit.length){
      d=action('REUSE_TRIAL','复用试点',fit.map(x=>x.repo).join('、')+' 的逐项核验已由使用者记录。','在目标环境锁定已测提交，保留回退方式。','运行环境、提交或许可条件变化后重新核验。')
    }else if(covers.length){
      d=action('INTEGRATION_TEST','先验证组合',covers[0].repos.join(' + ')+' 各自通过了不同条件。单项通过不保证组合可用。','让同一份最小输入走完接口、格式转换和错误恢复，记录端到端结果及两边的许可要求。','若数据格式、隐私边界或时延冲突，放弃组合。')
    }else{
      const unresolved=gaps.map(g=>g.label).join('、')
      d=action('HOLD','暂缓采用',unresolved?'仍缺可复查的通过记录，包括'+unresolved:'尚未通过全部条件。','只对缺口补查替代项、适配层或最小实验。保留已通过的证据。','单仓全部通过或互补实现通过联调后再决定。')
    }
    return {contract:notes.contract,entries:valid,matrix,gaps:gaps.map(g=>g.label),covers,decision:d,limit:'由使用者提交的实测记录。只检查记录完整性和来源关联，未独立运行、核实许可或鉴证。'}
  }

  // Exhaustive only within at most five reviewed candidates (31 non-empty subsets).
  // Count no duplicate lineages, never mix unknowns into a successful cover.
  function smallestCover(entries,needIds){
    invariant(entries.length<=5,'最多五个核验候选')
    if(!entries.length||!needIds.length)return []
    const covers=[]
    for(let mask=1;mask<2**entries.length;mask++){
      const part=entries.filter((_,i)=>mask&(1<<i))
      if(part.some(x=>!x.usable)||new Set(part.map(x=>x.family)).size!==part.length)continue
      if(!needIds.every(k=>part.some(r=>r.passed.includes(k))))continue
      covers.push({repos:part.map(x=>x.repo),steps:needIds.map(id=>({id,via:part.filter(r=>r.passed.includes(id)).map(r=>r.repo)}))})
    }
    const best=Math.min(...covers.map(c=>c.repos.length))
    return covers.filter(c=>c.repos.length===best)
  }
  return {check,smallestCover}
}

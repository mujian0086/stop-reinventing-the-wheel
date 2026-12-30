// Optional local annotations for an existing search snapshot. Never fetch, score or write a review.
import {clean,hash,invariant,safeLink} from './common.mjs'
const digest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const endpoint=value=>{
  const s=safeLink(value)
  return s.startsWith('https://')&&!/[?#]/.test(s)?s:''
}
export function evidenceId(report){
  const receipts=(report.requests||[]).filter(x=>x.ok&&digest(x.sha256)).map(x=>[x.planId,x.url,x.sha256]).sort()
  invariant(digest(report.plan?.contract)&&receipts.length,'Missing search snapshot')
  return hash(JSON.stringify([report.plan.contract,receipts]))
}
export function localEvidence(report,notes){
  if(notes===undefined)return []
  invariant(notes?.format==='srtw.evidence.v1'&&notes.snapshot===evidenceId(report),'Evidence belongs to another search snapshot')
  invariant(Array.isArray(notes.rows)&&notes.rows.length<=64,'Invalid evidence rows')
  const entries=new Map()
  for(const row of notes.rows){
    invariant(typeof row?.key==='string'&&['supported','partial','mismatch','unclear'].includes(row.status)
      &&digest(row.sourceSha256)&&typeof row.basis==='string'&&row.basis.length<=440&&clean(row.basis)&&typeof row.quote==='string'&&row.quote.length<=260&&clean(row.quote)
      &&(row.at===undefined||typeof row.at==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(row.at)&&Number.isFinite(Date.parse(row.at))),
      'Incomplete evidence record')
    const key=endpoint(row.key)||row.key.toLowerCase()
    invariant(!entries.has(key),'Duplicate evidence record')
    entries.set(key,row)
  }
  const out=[]
  // Traverse the original lists. Never join by title, hostname alone or a guessed alias.
  for(const x of [...(report.repos||[]),...(report.hn||[])]){
    const target=endpoint(x.url), repo=x.fullName, key=repo?repo.toLowerCase():target
    const row=entries.get(key)
    if(!row)continue
    const source=endpoint(row.url)
    const sameRepo=repo&&/^[-\w]+\/[-.\w]+$/.test(repo)&&target.toLowerCase()==='https://github.com/'+key
      &&[target.toLowerCase()+'/', 'https://raw.githubusercontent.com/'+key+'/'].some(root=>(source.toLowerCase()+'/').startsWith(root))
    invariant(target&&source&&(repo?sameRepo:source===target),'Evidence source does not match candidate')
    out.push({repo:repo||'',title:repo?clean(repo,125):new URL(target).hostname+' · '+clean(x.title,125),target,source,discussion:repo?'':safeLink(x.hnUrl),
      basis:clean(row.basis,440),quote:clean(row.quote,260),status:row.status,date:row.at?.slice(0,10)||'—'})
    entries.delete(key)
  }
  invariant(entries.size===0,'Evidence candidate missing from report')
  return out
}

// Read-only static inspection. Paths are selected by this program, never from links.
// No installs, checkouts, scripts, interpreters, or code execution.
import {raw,dependencies} from './inspect.mjs'
import {clean,invariant,github,isSlug,pathOk,uniq} from './common.mjs'
import {norm,tokens,has} from './language.mjs'
const short=/^(?:src|app|lib|pkg|util|common|data|init|index|main|types|helpers|setup|test|spec|models|config|core|tests|module|common|utils|base|api|shared|impl|interface|client|source|sources|examples?|utils?|version)$/
const skip=/(?:^|\/)(?:\.|third[-_]party|vendor|node_modules|external|generated|dist|build|test[s]?|docs?|benchmarks?|assets?|fixtures|migrations?|target)(?:\/|$)|(?:\.min\.|(?:_|\.)test\.|(?:_|\.)spec\.|lock\.|generated\.)/i
const source=/\.(?:py|ts|js|mjs|tsx|jsx|go|rs|kt|swift|rb|java|c|cc|cpp|hpp|h|cs|dart)$/i
export function selectPaths(tree,p,summary='',deps=[]){
  const focus=new Set(p.coreWords.flatMap(w=>tokens(w)))
  const context=new Set(tokens(summary).filter(w=>w.length>=5))
  const hardTerms=new Set(p.needs.filter(n=>n.explicit).flatMap(n=>n.terms.flatMap(t=>tokens(t))).filter(t=>t.length>2&&!short.test(t)))
  const candidates=[]
  const names=new Set(deps.flatMap(d=>tokens(d.name)).filter(w=>w.length>=4&&!short.test(w)))
  for(const item of tree.slice(0,26000)){
    const path=item?.path
    if(item?.type!=='blob'||item.mode==='120000'||!pathOk(path)||!source.test(path)||skip.test(path)||item.size>250000)continue
    const dirs=path.split('/'),name=dirs.pop().replace(/\.\w+$/,'').replace(/([a-z])([A-Z])/g,'$1 $2')
    const distinctive=tokens(name).filter(w=>!short.test(w))
    const direct=distinctive.filter(t=>focus.has(t)).length
    const contextMatch=distinctive.filter(t=>context.has(t)).length
    const within=tokens(dirs.join(' ')).filter(t=>focus.has(t)).length
    const named=distinctive.some(t=>names.has(t))
    const example=/(^|\/)(?:examples?|demo|sample|test[s]?)(?:\/|_)|\/test_/.test(path)
    const exactNeed=distinctive.some(w=>hardTerms.has(w))
    if(example&&!exactNeed)continue
    const rank=7*direct+5*contextMatch+2*within+Number(named)*11+Number(example&&exactNeed)*6+Number(dirs.includes('src'))+Number(dirs.some(t=>/^(?:engine|adapters?|providers?|sources?|backend|storage)$/i.test(t)))-dirs.length*.08
    if(rank>1.2)candidates.push({path,rank,named,example,signals:distinctive.filter(t=>focus.has(t)||context.has(t)||names.has(t))})
  }
  return candidates.sort((a,b)=>b.rank-a.rank||a.path.localeCompare(b.path,'en'))
}
function imports(line){
  const v=line.trim()
  if(/^(?:#|\/\/|\/\*|\*|['"]{3})/.test(v))return null
  const match=v.match(/^import\s+([\w.]+)(?:\s+as\s+(\w+))?\s*(?:$|#)/)||v.match(/^from\s+([\w.]+)\s+import\s+([\w]+)/)||
    v.match(/^use\s+(\w+)::(\w+)/)
  if(match)return [match[1],match[2]||match[1].split('.')[0]]
  const js=v.match(/^(?:import\s+(?:\*\s+as\s+)?|(?:const|let|var)\s+)(\w+)\s*(?:from\s*|=\s*require\s*\(\s*)["']([@a-z0-9_./-]+)["']/i)
  if(js&&!js[2].startsWith('.'))return [js[2],js[1]]
  return null
}
export function scanFile(f,p) {
  const lines=f.text.split(/\r?\n/).slice(0,7000).map(x=>x.slice(0,1250))
  const refs=[],loc=[]
  let docstring=null
  const focus=new Set(p.coreWords.flatMap(x=>tokens(x)))
  const name=norm(f.path.split('/').at(-1))
  const ref=i=>({line:i+1,quote:clean(lines[i],240),url:f.url+'#L'+(i+1)})
  for(let i=0;i<lines.length;i++){
    let ln=lines[i].trim()
    if(docstring){if(ln.includes(docstring))docstring=null;continue}
    const triple=ln.match(/^(["']{3})/)?.[1]
    if(triple){if(!ln.slice(3).includes(triple))docstring=triple;continue}
    const imp=imports(ln)
    ln=ln.replace(/(?:#|\/\/).*$/,'').replace(/(["'])[^"']*\1/g,'')
    if(!ln||/^(#|\/\/|\/\*|\*|['"]{3})/.test(ln))continue
    if(imp&&refs.length<50){
      const [dependency,alias]=imp
      if(!/^[\w.\/@-]+$/.test(dependency)||alias.length<2)continue
      refs.push({dependency,alias,import:ref(i),uses:[],types:[],match:has(name,dependency)||focus.has(dependency)})
      continue
    }
    for(const e of refs){
      if(e.types.length<2&&new RegExp('(?:->|:)\\s*'+e.alias+'\\.\\w+').test(ln))e.types.push(ref(i))
    }
    if(!ln.includes('(')&&!ln.includes('['))continue
    const words=tokens(ln)
    const matched=words.filter(t=>focus.has(t))
    if(matched.length&&loc.length<80)loc.push({...ref(i),terms:matched})
    for(const e of refs){
      if(e.uses.length>=5)continue
      const member=new RegExp('(?:^|[^\\w$.])'+e.alias+'(?:(?:\\.|::)\\w+)*\\s*\\(')
      if(member.test(ln))e.uses.push(ref(i))
    }
  }
  refs.sort((a,b)=>Number(b.match)-Number(a.match)||Number(!!b.uses.length)-Number(!!a.uses.length))
  for(const e of refs)e.uses=e.uses.slice(0,4)
  const {text,...meta}=f
  return {...meta,signals:refs.filter(e=>e.match||e.uses.length).slice(0,6),matches:loc.sort((a,b)=>b.terms.length-a.terms.length||Number(/\[.*\].*\(/.test(b.quote))-Number(/\[.*\].*\(/.test(a.quote))).slice(0,6)}
}
export async function traceCode(s,r,p,k=2){
  invariant(isSlug(r.fullName),'仓库名无效')
  const url='https://api.github.com/repos/'+r.fullName
  const head=await s.get('github',url+'/commits/HEAD','pin',t=>{
    const ref=t.trim().replace(/^"|"$/g,'')
    invariant(/^[0-9a-f]{40}$/.test(ref),'缺少有效提交号')
    return ref
  },{commit:true,max:200})
  const result={repo:r.fullName,commit:head.data,files:[],status:'尚未取得源码',limit:'静态文本抽样。导入与疑似调用只用于定位，未经运行验证。'}
  if(!head.ok)return {...result,status:head.error}
  const tree=await s.get('github',url+'/git/trees/'+head.data+'?recursive=1','tree',t=>{
    const data=JSON.parse(t)
    invariant(Array.isArray(data.tree),'tree')
    return data
  },{rows:o=>o.tree.length,more:o=>o.truncated||o.tree.length>26000,max:6400000})
  if(!tree.ok)return {...result,status:tree.error}
  result.treeRequest=tree.request.id
  result.truncated=tree.request.truncated
  // If available, spend one read on the root manifest. A dependency name
  // shared by a source file is a better reason to inspect it than word count.
  const root=tree.data.tree.find(e=>e?.type==='blob'&&e.mode!=='120000'&&/^(package\.json|pyproject\.toml|Cargo\.toml|go\.mod|requirements\.txt)$/.test(e.path))
  let deps=[]
  if(root&&s.remaining>k){
    const file=await raw(s,r.fullName,root.path,head.data)
    if(file.ok){
      deps=dependencies(root.path,file.text)
      result.manifest={path:file.path,url:file.url,request:file.request,digest:file.digest,dependencies:deps.map(x=>x.name),dependencyEntries:deps}
    }
  }
  const paths=selectPaths(tree.data.tree,p,[r.document?.summary,r.readmeSummary,r.description,...(r.document?.hits||[]).map(h=>h.quote)].filter(Boolean).join(' '),deps)
  result.candidatePaths=paths.length
  const sampled=[]
  while(paths.length&&sampled.length<k){
    const priority=x=>x.rank-(sampled.some(y=>y.path.split('/')[0]===x.path.split('/')[0])?2:0) - (sampled.some(y=>x.example&&y.example||y.signals.some(t=>x.signals.includes(t)))?14:0)
    paths.sort((a,b)=>priority(b)-priority(a))
    sampled.push(paths.shift())
  }
  result.sample=sampled
  for(const entry of result.sample){
    const f=await raw(s,r.fullName,entry.path,head.data)
    if(f.ok)result.files.push({...scanFile(f,p),example:entry.example})
  }
  result.status=result.files.length?'已抽样 '+result.files.length+' 个文件':!sampled.length?'缺少可定位的相关文件名':'样本读取失败或预算不足'
  return result
}

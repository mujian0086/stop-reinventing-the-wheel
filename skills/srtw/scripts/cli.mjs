import {mkdirSync,writeFileSync,readFileSync,statSync,renameSync,unlinkSync,existsSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {VERSION,clean,invariant} from './common.mjs'
import {engine,compareReports} from './engine.mjs'
import {review,template} from './verdict.mjs'
import {renderMarkdown,renderHtml,renderCompact} from './render.mjs'
export const HELP='SRTW '+VERSION+" (Stop Reinventing the Wheel)\nCLI: srtw | srw | prior-art | stop-reinventing-the-wheel\n\n  srtw desk                           本机工作台，在浏览器里规划、查找、比较\n  srtw deanchor 「目标」                本地拆解方案，查看相邻路线和最小实验\n  srtw plan \"中文或英文需求\"     预览检索词和外发范围，不联网\n  srtw retrieve \"public idea\"   从公开概念查询并给出扩展词\n  srtw scout \"公开需求\" -m \"public terms\" --need \"目标=term|alias\"\n  srtw expand \"public terms\"     查候选术语及来源\n  srtw unwrap owner/repo [更多]       核查清单、README、npm/PyPI/crates 依赖、源码行与议题\n  srtw demo --html demo.html          内置实例，全程离线\n  srtw lookup report.json [ID 或名称] [--group gems] [--page 2]  离线查证\n  srtw lookup report.json --x-inbox posts.json [--x-status limited]  本地补查\n  srtw review report.json notes.json        按实际验收记录复核，离线\n  srtw compare a.json b.json                比较同一需求的快照，离线\n  srtw render report.json --html report.html        离线重绘\n  srtw mcp                            stdio 服务 (srtw)\n\n  --discover 相邻词分配到已选公开源 · --show-hn 单查 Show HN · --wiki-lists 查询 Comparison 目录\n  --object 对象别名 · --action 用途别名（需 --discover，可重复，仅本地排序）\n  --private   仅外发显式 -m、-a、-c、仓库名和相应公开路径，不发原句\n  --auth      显式启用本机 GITHUB_TOKEN / GH_TOKEN / gh CLI 令牌（仅发往 api.github.com，默认匿名）\n  --sources github,hn,arxiv,crossref,wiki,npm,pypi   限源，可加 crates\n  --brief brief.json 或 --brief -   读取需求 JSON，本身不能指定输出路径\n  -m --mechanism · -a --adjacent · -c --contradiction · --anchor owner/repo\n  --need 条件名=phrase|alias   可重复，前缀 ! 表示组合里每一项都得通过。--avoid 需排查词  --license SPDX 许可清单\n  --lang Rust  --min-stars 0    GitHub 限定。--path 相对路径 仅供单仓 unwrap\n  --zoom-out 引入一个相邻领域检索词 · --compact 生成精简交接\n  --include-literal 主动发原句 · --dry-run 只规划 · --deep 允许一次锚定扩展与踩坑/源码追踪\n  --searches 4  --reads 3  --budget 16  --deadline 28000  --timeout 8500 （时间为毫秒）\n  --no-hop 不读候选文档和扩展 · --no-issues 不查议题 · --no-awesome 不读目录\n  --json  --out report.json  --html report.html  --template notes.json  --replace\n\n  默认匿名联网，公开查询。私密内容不要直接粘贴到命令行；传入本地文件，预览后再查。\n"
export const fail=e=>{console.error('SRTW · '+clean(e?.message||e,300));process.exitCode=1}
const fields={'--object':'objects','--action':'actions', '-m':'mechanisms','--mechanism':'mechanisms','-a':'adjacents','--adjacent':'adjacents','-c':'contradictions','--contradiction':'contradictions','--need':'needs','--avoid':'avoid','--anchor':'anchors','--path':'paths','--license':'licenses'}
const single={'--sources':'sources','--literal':'literal','-l':'literal','--lang':'lang','--min-stars':'minStars','--reads':'reads','--budget':'budget','--searches':'searches','--deadline':'deadline','--timeout':'timeout','--intent':'intent'}
const flags={'--discover':'discover','--show-hn':'showHN','--wiki-lists':'wikiLists','--deep':'deep','--zoom-out':'zoomOut','--no-hop':'noHop','--no-issues':'noIssues','--no-awesome':'noAwesome','--private':'private','--include-literal':'includeLiteral','--dry-run':'dryRun','--auth':'auth'}
const files={'--evidence':'evidence','--out':'out','--html':'html','--brief':'brief','--template':'template'}
function readJson(path,max=12_000_000){
  let txt
  try{
    const stat=path==='-'?null:statSync(path)
    if(stat&&!stat.isFile())throw Error()
    if(!stat||stat.size<=max)txt=readFileSync(path==='-'?0:path,'utf8')
  }catch{throw Error('无法读取输入文件。请检查文件是否存在及读取权限。')}
  invariant(txt!==undefined,'文件超出上限')
  invariant(txt.length<=max,'文件超出上限')
  try{return JSON.parse(txt.replace(/^\uFEFF/,''))}catch{throw Error('输入不是有效 UTF-8 JSON')}
}
export function parseArgs(argv) {
  const args=argv.slice()
  if(!args.length||args.includes('--help')||args.includes('-h'))return {cmd:'help'}
  if(args.includes('-v')||args.includes('--version'))return {cmd:'version'}
  const commands=['lookup','scout','retrieve','expand','unwrap','plan','deanchor','review','compare','mcp','desk','demo','render']
  const cmd=commands.includes(args[0])?args.shift():'scout'
  if(cmd==='desk'&&args.length===1&&args[0]==='--open')return {cmd,io:{open:true}}
  const v={},io={},rest=[]
  const once=(obj,k,value)=>{invariant(!Object.hasOwn(obj,k),'选项重复 '+k);obj[k]=value}
  while(args.length){
    const a=args.shift()
    const next=()=>{invariant(args.length&&args[0].trim()&&(!args[0].startsWith('-')||args[0]==='-'),'选项缺少值 '+a);return args.shift()}
    if(a==='--'){rest.push(...args);break}
    if(Object.hasOwn(fields,a))(v[fields[a]]??=[]).push(next())
    else if(Object.hasOwn(single,a))once(v,single[a],a==='--sources'?next().split(',').map(x=>x.trim()):next())
    else if(Object.hasOwn(flags,a))once(v,flags[a],true)
    else if(Object.hasOwn(files,a))once(io,files[a],next())
    else if(cmd==='lookup'&&['--group','--page','--x-inbox','--x-status'].includes(a))once(io,a.slice(2),next())
    else if(a==='--json')io.json=true
    else if(a==='--compact')io.compact=true
    else if(a==='--replace')io.replace=true
    else if(a.startsWith('-'))throw Error('未知选项 '+a)
    else rest.push(a)
  }
  if(cmd==='lookup'){
    invariant(rest.length>=1&&!Object.keys(v).length&&Object.keys(io).every(k=>['group','page','x-inbox','x-status'].includes(k))&&!/^(?:[a-z]+:)?[\\/]{2}/i.test(rest[0]),'lookup report.json [id or text] [--group source] [--page N]')
    return {cmd,rest,io}
  }
  if(io.evidence)invariant(!/^(?:[a-z]+:)?[\\/]{2}/i.test(io.evidence),'Use a local evidence file')
  if(io.evidence)invariant(cmd==='render'&&!io.template&&!io.json&&!/\.json$/i.test(io.out||''),'--evidence is only for offline render to text or HTML')
  if(['desk','mcp'].includes(cmd))invariant(!rest.length&&!Object.keys(v).length&&!Object.keys(io).length,'服务器模式不接受额外参数')
  if(['review','compare','demo','render'].includes(cmd)){
    invariant(cmd==='demo'?!rest.length:rest.length===(cmd==='render'?1:2),'请输入正确的文件数量')
    invariant(!io.brief&&!Object.keys(v).length,'离线操作不接受检索参数')
    return {cmd,rest,io}
  }
  if(cmd==='unwrap'){if(rest.length)once(v,'anchors',rest)}
  else if(rest.length)once(v,'literal',rest.join(' '))
  const brief=io.brief?readJson(io.brief,65000):{}
  invariant(brief&&typeof brief==='object'&&!Array.isArray(brief),'brief 必须为对象')
  invariant(!Object.hasOwn(brief,'mode'),'需求文件不能改变操作')
  invariant(!Object.hasOwn(brief,'auth'),'需求文件不能开启认证，请由用户显式传 --auth')
  for(const k of Object.keys(brief))invariant(!Object.hasOwn(v,k),'需求文件和命令行重复设置 '+k)
  const input={...brief,...v,mode:cmd}
  invariant(!input.paths||cmd==='unwrap','--path 仅供 unwrap 使用')
  return {cmd,input,io}
}
function safeDestination(path,replace){
  invariant(path&&path!=='-'&&!/^(?:\\\\|\/\/|[a-zA-Z]+:\/\/)/.test(path),'输出只支持本地路径')
  const p=resolve(path)
  invariant(!existsSync(p)||replace,'输出文件已存在。改名，或用 --replace 明确替换。')
  return p
}
function output(path,text,replace){
  const dest=safeDestination(path,replace)
  mkdirSync(dirname(dest),{recursive:true})
  const tmp=dest+'.'+randomUUID()+'.tmp'
  try{
    writeFileSync(tmp,text,{encoding:'utf8',flag:'wx',mode:0o600})
    safeDestination(dest,replace)
    renameSync(tmp,dest)
  }finally{if(existsSync(tmp))unlinkSync(tmp)}
  console.error('已保存 '+dest)
}
export async function main(argv){
  const {cmd,input,rest,io}=parseArgs(argv)
  if(cmd==='lookup'){
    const path=io['x-inbox']
    invariant(!path||!/^(?:[a-z]+:)?[\\/]{2}/i.test(path),'Use a local public post file')
    const {lookup}=await import('./lookup.mjs')
    return console.log(lookup(readJson(rest[0]),{xInbox:path?readJson(path,256000):undefined,xStatus:io['x-status'],query:rest.slice(1).join(' '),group:io.group,page:Number(io.page??1)}))
  }
  if(cmd==='help')return console.log(HELP)
  if(cmd==='version')return console.log('SRTW '+VERSION)
  if(cmd==='mcp')return (await import('./mcp-server.mjs')).startMcpServer()
  if(cmd==='desk')return (await import('./desk.mjs')).startDesk({open:io?.open})
  const paths=[io.out,io.template,io.html].filter(Boolean).map(f=>safeDestination(f,io.replace).toLowerCase())
  invariant(new Set(paths).size===paths.length,'报告、核验表和网页要使用不同文件')
  for(const f of [...(rest??[]),io.brief,io.evidence].filter(Boolean))invariant(!paths.includes(resolve(f).toLowerCase()),'不能覆盖输入文件')
  let data
  if(cmd==='review')data=review(readJson(rest[0]),readJson(rest[1],90000))
  else if(cmd==='compare')data=compareReports(readJson(rest[0]),readJson(rest[1]))
  else if(cmd==='demo')data=readJson(fileURLToPath(new URL('../references/demo.json',import.meta.url)))
  else if(cmd==='render'){
    data=readJson(rest[0])
    invariant(['srtw.v1','prior-art.v1','outframe.v4'].includes(data?.format),'只接受 SRTW 报告格式')
  }else data=await engine(input)
  const opts=io.evidence?{evidence:readJson(io.evidence,180000)}:{}
  if(io.template){invariant(data.shortlist,'此操作没有候选核验表');output(io.template,JSON.stringify(template(data),null,2)+'\n',io.replace)}
  if(io.html)output(io.html,renderHtml(data,opts),io.replace)
  const payload=io.json||/\.json$/i.test(io.out||'')?JSON.stringify(data,null,2):io.compact?renderCompact(data,opts):renderMarkdown(data,opts)
  if(io.out)output(io.out,payload+'\n',io.replace)
  else console.log(payload)
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv.slice(2)).catch(fail)

import {clean,lower,uniq,invariant,hash,isSlug,pathOk,num,github,slugFromUrl,iso} from './common.mjs'
import {relations} from './discovery.mjs'
import {meta} from './sources.mjs'
const base=slug=>'https://api.github.com/repos/'+slug
export async function readme(s,slug) {
  invariant(isSlug(slug),'无效仓名')
  const r=await s.get('github',base(slug)+'/readme','readme',t=>{
    const d=JSON.parse(t)
    invariant(typeof d.content==='string'&&/^[A-Za-z0-9+/\r\n=]+$/.test(d.content),'readme')
    const text=Buffer.from(d.content,'base64').toString('utf8')
    invariant(text&&!text.includes('\u0000'),'README 不是文本')
    return {path:pathOk(d.path)?d.path:'README.md',sha:d.sha&&/^[a-f0-9]{40}$/i.test(d.sha)?d.sha:null,text}
  })
  if(!r.ok)return {ok:false,error:r.error,fullName:slug}
  const {path,sha,text}=r.data
  return {ok:true,fullName:slug,request:r.request.id,path,blob:sha,digest:hash(text),
    url:github(slug)+'/blob/HEAD/'+path,text:text.slice(0,115000),clipped:text.length>115000}
}
export async function raw(s,slug,path,ref='HEAD'){
  invariant(isSlug(slug)&&pathOk(path)&&/^(HEAD|[a-f0-9]{40})$/.test(ref),'不接受该源码路径')
  const url='https://raw.githubusercontent.com/'+slug+'/'+ref+'/'+path
  const r=await s.get('github',url,'source',t=>{invariant(!t.includes('\u0000'),'不是文本');return t},{text:true,max:680000})
  return r.ok?{ok:true,path,text:r.data,request:r.request.id,url:github(slug)+'/blob/'+ref+'/'+path,digest:hash(r.data)}:{ok:false,path,error:r.error}
}
const useful=/^(?:package\.json|Cargo\.toml|go\.mod|pyproject\.toml|requirements\.txt|Gemfile|pom\.xml|composer\.json|pubspec\.yaml|build\.gradle(?:\.kts)?)$/i
export function dependencies(path,text) {
  const file=path.split('/').at(-1)
  const out=[]
  const add=(name,ecosystem)=>{
    if(!name||out.length>=100||!/^[a-z0-9@_./+-]{1,155}$/i.test(name))return
    out.push({name,ecosystem,path})
  }
  const strings=(re,kind)=>{for(const m of text.matchAll(re))add(m[1],kind)}
  try{
    if(file==='package.json'||file==='composer.json'){
      const pkg=JSON.parse(text)
      for(const n of Object.keys(file==='package.json'?pkg.dependencies??{}:pkg.require??{}))add(n,file==='package.json'?'npm':'composer')
    }else if(file==='go.mod'){
      for(const ln of text.split('\n'))if(!ln.includes('// indirect'))add(ln.match(/^\s*(?:require\s+)?([a-z.\d-]+\/[\w./-]+)\s+v\d/i)?.[1],'go')
    }else if(file==='Cargo.toml'||file==='pyproject.toml'){
      const kind=file==='Cargo.toml'?'cargo':'pypi'
      let active=false,py=false
      for(const ln of text.split('\n')){
        const line=ln.trim()
        if(!line||line.startsWith('#'))continue
        if(line.startsWith('[')){active=/^\[(?:(?:workspace|tool\.poetry)\.)?dependencies\]$/i.test(line);py=false;continue}
        if(active)add(line.match(/^["']?([\w.-]+)["']?\s*=/)?.[1],kind)
        if(kind==='pypi'&&/^dependencies\s*=\s*\[/.test(line))py=true
        if(py){
          for(const x of line.matchAll(/["']([a-z0-9_.-]+)(?:[^"']{0,130})["']/ig))add(x[1],kind)
          if(/\]\s*(?:#.*)?$/.test(line))py=false
        }
      }
    }else if(file==='requirements.txt')strings(/^\s*([a-z0-9_.-]+)(?:\s|[<>=;~!\[]|$)/gim,'pypi')
    else if(file==='Gemfile')strings(/^\s*gem\s+['"]([\w-]+)["']/gm,'ruby')
    else if(file==='pom.xml')strings(/<artifactId>([\w.-]+)<\/artifactId>/g,'maven')
    else if(file==='pubspec.yaml')strings(/^  ([\w-]+):/gm,'dart')
    else if(file.startsWith('build.gradle'))strings(/\bimplementation\s*[( ]?['"][\w.-]+:([\w.-]+):/g,'gradle')
  }catch{return []}
  return uniq(out,x=>lower(x.name))
}
export function claims(text,self){
  const found=[]
  for(const [idx,original] of text.split(/\r?\n/).slice(0,2500).entries()){
    const line=original.slice(0,1500)
    for(const m of line.matchAll(/https?:\/\/github\.com\/[\w-]+\/[\w.-]+/gi)){
      const slug=slugFromUrl(m[0].replace(/\.+$/,''))
      if(!slug||lower(slug)===lower(self))continue
      const lead=line.slice(Math.max(0,m.index-90),m.index)
      const kind=/\b(?:powered by|built (?:on|with)|based on|uses|using|depends on)\b[^.!,;]{0,46}$/i.test(lead)&&!/(?:no|never|not|formerly|previously|isn't|without)\s+(?:\w+\s+){0,2}(powered|built|based|uses|using|depends)/i.test(lead)?'author-claim':/inspir|thanks|credit|参考|致谢/i.test(lead)?'credit':'link'
      found.push({slug,kind,line:idx+1,quote:clean(line,240)})
      if(found.length>=100)return found
    }
  }
  return found
}
export async function issues(s,repo,limit=5) {
  if(repo.hasIssues===false||repo.disabled||repo.archived)return {items:[],status:repo.archived?'归档':'议题未启用'}
  const out=[]
  let status='首页，按更新时间排序'
  for(let page=1;page<=2;page++){
    const url=base(repo.fullName)+'/issues?state=open&sort=updated&direction=desc&per_page=30&page='+page
    const r=await s.get('github',url,'issues',t=>{const x=JSON.parse(t);invariant(Array.isArray(x),'issues');return x},{more:xs=>xs.length>=30})
    if(!r.ok){status=r.error;break}
    for(const item of r.data){
      if(!item||item.pull_request||!num(item.number)||item.state==='closed')continue
      out.push({repo:repo.fullName,number:item.number,title:clean(item.title,190),url:repo.url+'/issues/'+item.number,
        request:r.request.id,reactions:num(item.reactions?.['+1']),totalReactions:num(item.reactions?.total_count),
        createdAt:iso(item.created_at),updatedAt:iso(item.updated_at),comments:num(item.comments),
        labels:(Array.isArray(item.labels)?item.labels:[]).slice(0,6).map(x=>clean(x?.name??x,34)),excerpt:clean(item.body,200)})
    }
    if(page===2)status='前两页，按更新时间排序'
    if(!r.request.truncated||out.length>=limit)break
  }
  return {items:uniq(out,x=>x.number).slice(0,limit),status}
}
export async function npmLink(s,name) {
  if(!/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/.test(name)||/^\.+$/.test(name))return null
  const r=await s.get('npm','https://registry.npmjs.org/'+encodeURIComponent(name),'dependency',t=>{
    const d=JSON.parse(t)
    invariant(!d.name||d.name===name,'不同名包')
    return {slug:slugFromUrl(d.repository?.url??d.repository)}
  })
  return r.data?.slug?{name,ecosystem:'npm',slug:r.data.slug,request:r.request.id,kind:'registry-link'}:null
}
const PYPI_SOURCE_KEY=/^(?:source(?:\s*code)?|repository|code|github|git|vcs)$/i
const PYPI_HOME_KEY=/^(?:home(?:\s*page)?)$/i
const PYPI_SKIP_KEY=/doc|bug|issue|tracker|changelog|release|sponsor|fund|chat|discord|slack|forum|wiki/i
export async function pypiLink(s,name) {
  if(!/^[a-z0-9_.-]{1,100}$/i.test(name)||/^\.+$/.test(name))return null
  const r=await s.get('pypi','https://pypi.org/pypi/'+encodeURIComponent(name)+'/json','dependency',t=>{
    const d=JSON.parse(t),info=d?.info||{}
    const entries=info.project_urls&&typeof info.project_urls==='object'?Object.entries(info.project_urls):[]
    const tier1=entries.filter(([k])=>PYPI_SOURCE_KEY.test(String(k).trim())).map(([,u])=>u)
    const tier2=[...entries.filter(([k])=>PYPI_HOME_KEY.test(String(k).trim())).map(([,u])=>u),info.home_page,info.project_url]
    const tier3=entries.filter(([k])=>!PYPI_SOURCE_KEY.test(String(k).trim())&&!PYPI_HOME_KEY.test(String(k).trim())&&!PYPI_SKIP_KEY.test(String(k))).map(([,u])=>u)
    for(const candidate of [...tier1,...tier2,...tier3]){
      const slug=slugFromUrl(candidate)
      if(slug)return {slug}
    }
    return {slug:null}
  },{max:12_000_000})
  return r.data?.slug?{name,ecosystem:'pypi',slug:r.data.slug,request:r.request.id,kind:'registry-link'}:null
}
export async function crateLink(s,name) {
  if(!/^[a-z0-9_-]{1,100}$/i.test(name))return null
  const r=await s.get('crates','https://crates.io/api/v1/crates/'+encodeURIComponent(name),'dependency',t=>{
    const c=JSON.parse(t)?.crate||{}
    const slug=slugFromUrl(c.repository)||slugFromUrl(c.homepage)
    return {slug}
  })
  return r.data?.slug?{name,ecosystem:'cargo',slug:r.data.slug,request:r.request.id,kind:'registry-link'}:null
}
export async function inspect(s,slug,v,planId){
  const r=await meta(s,slug,'inspect',planId)
  const baseInfo={fullName:slug,url:github(slug),painPoints:[],poweredBySlugs:[],coreDeps:[],manifests:[],claims:[],errors:[],files:[],dependencies:[],linked:[]}
  if(!r)return {...baseInfo,status:'unavailable',error:'仓库不可读取，不能据此推断实现'}
  const info={...baseInfo,...r}
  const d=await readme(s,slug)
  if(d.ok){
    info.readme={url:d.url,path:d.path,request:d.request,digest:d.digest,blob:d.blob,clipped:d.clipped}
    info.relations=relations(d.text,slug,d.url,d.request)
    info.readmeSummary=clean(d.text.split(/\r?\n/).find(x=>x.trim().length>36&&!/^\s*[<!#\[]/.test(x))??'',240)
    info.claims=claims(d.text,slug).filter(x=>x.kind!=='link').slice(0,12)
  }else info.errors.push('README · '+d.error)
  const listing=await s.get('github',base(slug)+'/contents','manifest index',t=>{const xs=JSON.parse(t);invariant(Array.isArray(xs),'contents');return xs})
  if(!listing.ok)info.errors.push('目录 · '+listing.error)
  const paths=(listing.data||[]).filter(f=>f?.type==='file'&&useful.test(f.name)&&pathOk(f.path)).map(f=>f.path)
  if(paths.length>4)info.errors.push('根清单只查前 4 份')
  for(const path of uniq([...v.paths,...paths.slice(0,4)])){
    const f=await raw(s,slug,path)
    if(!f.ok){info.errors.push(path+' · '+f.error);continue}
    const {text,...record}=f
    if(useful.test(path.split('/').at(-1))){
      info.manifests.push(record)
      info.dependencies.push(...dependencies(path,text))
    }else{
      const needles=uniq([...v.mechanisms,...v.needs.flatMap(x=>x.split('=').at(-1).split('|'))]).map(lower)
      const lines=text.split(/\r?\n/).flatMap((line,i)=>needles.some(q=>lower(line).includes(q))?[{line:i+1,text:clean(line,240),url:f.url+'#L'+(i+1)}]:[])
      info.files.push({...record,matches:lines.slice(0,10)})
    }
  }
  info.manifestPath=info.manifests[0]?.path??null
  info.coreDeps=uniq(info.dependencies.map(d=>d.name))
  if(!v.noIssues){const p=await issues(s,r);info.painPoints=p.items;info.issueStatus=p.status}
  if(!v.private&&!v.noHop){
    if(s.allowed.has('npm'))
      for(const dep of info.dependencies.filter(x=>x.ecosystem==='npm').slice(0,4)){
        const match=await npmLink(s,dep.name)
        if(match)info.linked.push(match)
      }
    if(s.allowed.has('pypi'))
      for(const dep of info.dependencies.filter(x=>x.ecosystem==='pypi').slice(0,4)){
        const match=await pypiLink(s,dep.name)
        if(match)info.linked.push(match)
      }
    if(s.allowed.has('crates'))
      for(const dep of info.dependencies.filter(x=>x.ecosystem==='cargo').slice(0,4)){
        const match=await crateLink(s,dep.name)
        if(match)info.linked.push(match)
      }
  }
  info.poweredBySlugs=uniq([...info.claims.filter(x=>x.kind==='author-claim'),...info.linked].map(x=>x.slug))
  info.status=info.errors.length?'partial':'inspected'
  info.limit='根目录有限清单与作者说法只是线索。依赖声明、致谢和源码匹配均不能证明运行路径。'
  return info
}

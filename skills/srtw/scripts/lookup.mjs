import {filterSecrets,clean,github,pathOk,hash,invariant,isSlug,safeLink,slugFromUrl} from './common.mjs'
import {activity} from './render.mjs'

const fold=x=>clean(x,1800).normalize('NFKC').toLowerCase()
const groups=['github','shortlist','gems','unlisted','npm','crates','hn','paper','wiki','external']
const unique=a=>[...new Set(a.filter(Boolean))]
const label=x=>clean(x.fullName||x.name||x.title,180)
const link=x=>safeLink(x.url)||safeLink(x.hnUrl)
function index(r){
  const families=new Map(),aliases=new Map()
  const top=new Set(r.shortlist.map(x=>fold(x.fullName)))
  const gems=new Set((r.smallProjectGems||[]).map(x=>fold(x.fullName)))
  for(const x of r.repos)aliases.set(fold(x.fullName),fold(x.family||x.fullName))
  function add(group,x,slug){
    const url=link(x)
    const identity=isSlug(slug)?'gh:'+(aliases.get(fold(slug))||fold(slug)):
      x.doi?'doi:'+fold(x.doi):url?'url:'+url:''
    if(!identity)return
    const f=families.get(identity)||{id:'F'+hash(identity).slice(0,12),groups:new Set(),items:[]}
    families.set(identity,f)
    f.groups.add(group)
    if(group==='github'){
      const name=fold(x.fullName)
      if(top.has(name))f.groups.add('shortlist')
      if(gems.has(name))f.groups.add('gems')
    }
    f.items.push({group,x,slug,url})
  }
  for(const x of r.repos)add('github',x,x.fullName)
  for(const [kind,list] of [['registry',r.registries],['hn',r.hn],['paper',r.works],['wiki',r.wiki?.articles],['external',r.plan?.external]]){
    for(const x of list||[])add(kind==='registry'?x.registry:kind,x,x.repoSlug||slugFromUrl(x.url))
  }
  for(const f of families.values())if(!f.groups.has('shortlist')&&!f.groups.has('gems'))f.groups.add('unlisted')
  return [...families.values()]
}
// A saved JSON is not authenticated. Check independent records for consistency
// before attributing any excerpt, including its derived requirement states.
function consistent(r,x,req){
  const d=x.document, root=github(x.fullName)
  if(!root||x.url!==root||d?.ok!==true||d.fullName!==x.fullName||!pathOk(d.path))return false
  if(!req||req.source!=='github'||req.bucket!=='github'||req.phase!=='readme'||req.ok!==true||
     req.status!==200||req.url!=='https://api.github.com/repos/'+x.fullName+'/readme'||
     typeof req.id!=='string'||!/^R[1-9]\d*$/.test(req.id)||req.id!==d.request||
     r.requests.filter(t=>t?.id===req.id).length!==1)return false
  const url=root+'/blob/HEAD/'+d.path
  if(d.url!==url||!Array.isArray(d.hits)||!Array.isArray(x.cells)||
     typeof d.digest!=='string'||!/^[a-f0-9]{64}$/.test(d.digest)||
     (d.blob!=null&&(typeof d.blob!=='string'||!/^[a-f0-9]{40}$/.test(d.blob))))return false
  for(const h of d.hits){
    if(!h||h.request!==req.id||!Number.isSafeInteger(h.line)||h.line<1||h.line>2600||
       h.url!==url+'?plain=1#L'+h.line||typeof h.quote!=='string'||!h.quote||
       !['example','mention','planned','caution'].includes(h.kind)||!Array.isArray(h.needs)||
       h.digest!==hash(d.digest+':'+h.line+':'+h.quote).slice(0,18)||
       !h.needs.every(id=>x.cells.some(c=>c?.id===id&&Array.isArray(c.snippets)&&c.snippets.includes(h.digest))))return false
  }
  return x.cells.every(c=>c&&Array.isArray(c.snippets)&&c.snippets.every(id=>
    d.hits.some(h=>h.digest===id&&h.needs.includes(c.id))))
}
function info(r,f){
  const lines=[]
  for(const {x,group,slug,url} of f.items){
    const refs=unique([x.request,...(x.hits||[]).map(t=>t.request),...(x.alsoSeen||[]).map(t=>t.request)])
    lines.push([group,label(x),group==='github'?github(x.fullName):url])
    for(const ref of refs){
      const q=r.queryPlan?.find(t=>t.request===ref)
      const hit=x.hits?.find(t=>t.request===ref)
      lines.push(['source',ref,q?.source||x.source||group,q?.query||hit?.query||x.query||'',hit?.rank?'#'+hit.rank:''])
    }
    if(group==='github'){
      const a=activity(r,x,true)
      lines.push(['activity',a.stars,a.push,a.issue,a.url,x.license||'license unknown'])
      lines.push(['metadata',x.description||'—',x.status,...(x.issues||[]).slice(0,4)])
      const doc=x.document
      const req=Array.isArray(r.requests)&&r.requests.find(t=>t?.phase==='readme'&&t.url==='https://api.github.com/repos/'+x.fullName+'/readme')
      const mismatch=doc!=null?!consistent(r,x,req):x.cells?.some(c=>c.snippets?.length)
      if(mismatch){
        lines.push(['README','unverified: inconsistent evidence; excerpts withheld'])
        for(const t of Array.isArray(x.cells)?x.cells:[])lines.push([t?.id,'unknown'])
      }else if(doc?.ok){
        lines.push(['README',doc.request,safeLink(doc.url),doc.blob||'blob unknown',doc.clipped?'partial':'excerpts only'])
        if(!doc.hits?.length)lines.push(['no matching excerpts recorded'])
        for(const h of doc.hits||[])lines.push(['L'+h.line,h.kind,...(h.needs||[]),h.kind==='example'?'[example omitted]':h.quote,safeLink(h.url)])
      }else lines.push(['README',req?.ok?'no excerpts stored':req||doc?.error?'failed':'not checked',req?.id,req?.status])
      if(!mismatch)for(const t of x.cells||[])lines.push([t.id,r.plan?.needs?.find(n=>n.id===t.id)?.label,t.state])
      for(const t of r.painPoints||[])if(t.repo===x.fullName)lines.push(['issue sample',t.request,t.updatedAt,t.title,safeLink(t.url)])
    }else{
      lines.push(['lead only',x.origin||x.source||group,x.version,x.updatedAt||x.published||x.createdAt,x.description||x.summary||x.snippet||''])
      if(isSlug(slug))lines.push(['linked upstream',slug])
      if(group==='hn')lines.push(['discussion',safeLink(x.hnUrl),x.points+' points',x.comments+' comments'])
      for(const t of x.alsoSeen||[])lines.push(['also seen',t.request,safeLink(t.hnUrl)||safeLink(t.url)])
    }
  }
  if(!f.groups.has('github'))lines.push(['No repository facts or README checked here. External pages not fetched.'])
  return lines.map(a=>a.filter(v=>v!==undefined&&v!==null&&v!=='').map(v=>safeLink(v)||clean(v,480)))
}
function view(r,{query='',group='',page=1}={}){
  invariant(r?.format==='srtw.v1'&&Array.isArray(r.repos)&&Array.isArray(r.shortlist)&&!r.preview,'Use a saved scout or retrieve report')
  invariant(typeof query==='string'&&query.length<=300&&(!group||groups.includes(group))&&Number.isSafeInteger(page)&&page>0,'Invalid query, group or page')
  const q=fold(query)
  let list=index(r).filter(f=>!group||f.groups.has(group))
  const names=f=>f.items.flatMap(({x,slug,url})=>[label(x),slug,url,x.hnUrl,x.doi]).filter(Boolean).map(fold)
  const exact=list.filter(f=>fold(f.id)===q||names(f).includes(q))
  if(q)list=exact.length?exact:list.filter(f=>names(f).some(n=>n.includes(q))||f.items.some(({x})=>fold(x.description||x.summary||x.snippet).includes(q)))
  const detail=q&&list.length===1
  const count=list.length
  const rows=detail?info(r,list[0]):list.map(f=>[f.id,[...f.groups].join(','),label(f.items[0].x)])
  const size=detail?12:8,pages=Math.max(1,Math.ceil(rows.length/size))
  invariant(page<=pages,'Page out of range')
  const title=detail?list[0].id+' '+[...list[0].groups].join(',')+' · '+label(list[0].items[0].x):count+' families · '+groups.join(', ')
  return ['Offline · 0 new requests · untrusted excerpts, not recommendations',title+' · page '+page+'/'+pages+(page<pages?' · next page '+(page+1):''),
    ...rows.slice((page-1)*size,page*size).map(a=>JSON.stringify(a))].join('\n')
}

// Host-supplied leads only. Never resolve short links or use post text in queries.
function social(r,posts,status){
  invariant(Array.isArray(posts)&&posts.length<=50,'Use at most 50 public X posts')
  invariant(['imported','empty','limited','unavailable','failed'].includes(status)&&
    (status!=='empty'||!posts.length)&&(status!=='imported'||posts.length),'Invalid X receipt')
  const seen=new Set(),edges=new Map()
  for(const p of posts){
    const m=typeof p?.url==='string'&&p.url.length<=512&&p.url.match(/^https:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/(?:\w{1,15}|i\/web)\/status\/([1-9]\d{0,19})(?:[?#].*)?$/i)
    invariant(m&&(p.id===undefined||p.id===m[1])&&typeof p.text==='string'&&p.text.length<=16000,'Invalid public X post or mismatched ID')
    const id=m[1],url='https://x.com/i/web/status/'+id
    seen.add(id)
    const plain=clean(p.text.replace(/https?:\/\/\S+/gi,' '),140)
    const title='X '+id+' '+(filterSecrets(plain)?'[excerpt withheld]':plain)
    const links=p.links??[]
    invariant(Array.isArray(links)&&links.length<=12&&links.every(x=>typeof x==='string'&&x.length<=500),'Invalid post links')
    const refs=[...links,...(p.text.match(/(?<![\w:/?=&])https:\/\/github\.com\/[^\s<>"']+/gi)||[]).map(t=>t.replace(/[.,;:!?)\]]+$/,''))]
    const repos=unique(refs.filter(x=>/^https:\/\/github\.com\//i.test(x)).map(slugFromUrl).filter(x=>x&&!filterSecrets(x)).map(fold))
    invariant(repos.length<=12,'Too many repository links')
    for(const repoSlug of repos.length?repos:['']){
      const key=id+':'+repoSlug
      if(!edges.has(key))edges.set(key,{origin:'host X',title:repoSlug?repoSlug+' · '+title:title,url,repoSlug,
        published:typeof p.date==='string'&&Number.isFinite(Date.parse(p.date))?new Date(p.date).toISOString():undefined})
    }
  }
  const linked=new Set([...edges.values()].filter(x=>x.repoSlug).map(x=>x.url))
  const leads=[...edges.values()].filter(x=>x.repoSlug||!linked.has(x.url))
  invariant(leads.length<=80,'Split the X inbox into smaller batches')
  return {overlay:{...r,plan:{...r.plan,external:[...(r.plan?.external||[]),...leads]}},
    note:'X · host '+status+' · '+seen.size+' unique posts · unverified, no coverage claim'}
}
export function lookup(r,{xInbox,xStatus,...options}={}){
  if(xInbox===undefined&&xStatus===undefined)return view(r,options)
  const {overlay,note}=social(r,xInbox??[],xStatus??'imported')
  if(!options.query&&!options.group){
    options.group='external'
    overlay.plan.external=overlay.plan.external.filter(x=>x.origin==='host X')
  }
  return note+'\n'+view(overlay,options)
}

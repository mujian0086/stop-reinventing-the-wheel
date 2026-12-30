import { createHash } from 'node:crypto'
export const VERSION = '1.1.0'
export const DEFAULT = ['github', 'hn', 'arxiv', 'crossref', 'wiki', 'npm', 'pypi']
export const SOURCES = [...DEFAULT, 'crates']
export const HOSTS = Object.freeze({
  github: ['api.github.com', 'raw.githubusercontent.com'],
  hn: ['hn.algolia.com'], arxiv: ['export.arxiv.org'], crossref: ['api.crossref.org'],
  wiki: ['en.wikipedia.org'], npm: ['registry.npmjs.org'], pypi: ['pypi.org'], crates: ['crates.io']
})
export function hash(x) { return createHash('sha256').update(x).digest('hex') }
export function invariant(ok, message) { if (!ok) throw Error(message) }
export const clean = (value, n=260) => String(value ?? '').slice(0,n*3)
  .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim().slice(0,n)
export const lower = s => clean(s,5000).normalize('NFKC').toLowerCase()
export const uniq = (items, key=lower) => {
  const seen = new Set()
  return items.filter(x=>{const k=key(x);if(!k||seen.has(k))return false;seen.add(k);return true})
}
export const sum = a => a.reduce((x,y)=>x+y,0)
export const num = x => Number.isSafeInteger(x)&&x>=0?x:0
export const isSlug = x => typeof x==='string' && /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(x) && !/\/\.{1,2}$/.test(x)
export function slugFromUrl(input) {
  let s=String(input??'').trim().replace(/^git\+/i,'').replace(/^git@github\.com:/i,'https://github.com/').replace(/^git:\/\//i,'https://')
  try {
    const u=new URL(s)
    if(!/^(www\.)?github\.com$/i.test(u.hostname)||u.username||u.password||u.port||!['http:','https:'].includes(u.protocol))return null
    const [,a,b]=u.pathname.split('/')
    if(!a||!b||/^(orgs|users|sponsors|topics|explore|about|features|contact|marketplace|settings|apps|login)$/i.test(a))return null
    const slug=a+'/'+b.replace(/\.git$/i,'')
    return isSlug(slug)?slug:null
  }catch{return null}
}
export function safeLink(s) {
  if(typeof s!=='string'||s.length>1500||!/^(https?):\/\//i.test(s)||/[\s\u0000-\u001f\\<>"\u202a-\u202e]/.test(s))return ''
  try{const u=new URL(s);if(u.username||u.password||u.port||!u.hostname.includes('.')||u.hostname.endsWith('.local')||/^\d+(\.\d+)*$/.test(u.hostname))return ''
    return u.href
  }catch{return ''}
}
export const github = slug => isSlug(slug)?'https://github.com/'+slug:''
export function pathOk(x) {
  return typeof x==='string' && x.length<240 && x.split('/').every(s=>/^[a-zA-Z0-9_.@+-]+$/.test(s)&&s!=='.'&&s!=='..')
}
export const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const iso = x => x&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():null
export const md = x=>clean(x,1000).replace(/[\\*_[\]()!|<>\x60#~]/g,'\\$&')
export const cjk = x=>/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(x)
export const split = (s)=>String(s).split(',').map(s=>s.trim()).filter(Boolean)
export function stringList(x,name,max=8,chars=128) {
  invariant(Array.isArray(x)&&x.length<=max&&x.every(z=>typeof z==='string'&&z.trim()&&z.length<=chars),name+' 应为非空短文本列表，最多 '+max+' 项，每项不超过 '+chars+' 字符')
  return uniq(x.map(z=>clean(z,chars)))
}
export const nullable = x=> x==null ? null : clean(x)
export function int(x,min,max,name) {
  invariant((typeof x==='number'||typeof x==='string'&&/^\d+$/.test(x))&&Number.isSafeInteger(+x)&&+x>=min&&+x<=max,name+' 须在 '+min+' 至 '+max+' 之间')
  return +x
}
export function validateSources(input=DEFAULT) {
  const src=stringList(input,'sources',SOURCES.length,16).map(lower)
  invariant(src.length && src.every(x=>SOURCES.includes(x)), '有效来源为 '+SOURCES.join(', '))
  return src
}
export function filterSecrets(q) {
  return /(?:\b(?:eyJ[\w-]{10,}\.|(?:gh[pousr]_|github_pat_|sk-|AKIA)[\w-]{12,})|(?:password|api[_-]?key|token|secret|密码|密钥)\s*[:=]|-----BEGIN |[a-z]:\\|\\{2}\S+\\|[\w._%+-]+@[\w.-]+\.\w+|https?:\/\/|(?:[^\s]+\/){2}[^\s]+|^\s*\/)/i.test(q)
}
export function publicQuery(x){
  invariant(!filterSecrets(x),'检测到路径、网址、凭据或邮箱。请仅提交脱敏检索词，原需求放入本地计划。')
  const q=clean(x,170).normalize('NFKC').replace(/[^\p{L}\p{N}.+# -]/gu,' ').replace(/\s+/g,' ').trim()
  invariant(/[\p{L}\p{N}]/u.test(q),'检索词至少包含一个文字或数字')
  return q
}
export const safeJson = value=>JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))

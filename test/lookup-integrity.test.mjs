import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {lookup} from '../skills/srtw/scripts/lookup.mjs'
import {inspectDocument} from '../skills/srtw/scripts/evidence.mjs'
import {hash} from '../skills/srtw/scripts/common.mjs'

function fixture(){
  const plan={needs:[{id:'N1',terms:['audio'],label:'media'}],avoid:[]}
  const requests=[]
  const repos=['org/one','org/two'].map((fullName,i)=>{
    const request='R'+(i+1),url='https://github.com/'+fullName
    const text='audio evidence '+(i+1)
    requests.push({id:request,phase:'readme',source:'github',bucket:'github',url:'https://api.github.com/repos/'+fullName+'/readme',ok:true,status:200})
    const document=inspectDocument({ok:true,fullName,request,path:'README.md',text,url:url+'/blob/HEAD/README.md',digest:hash(text)},plan)
    return {fullName,url,document,cells:[{id:'N1',state:'mention',snippets:[document.hits[0].digest]}]}
  })
  return {format:'srtw.v1',plan,shortlist:[],repos,requests}
}
test('lookup requires matching README owner, successful request, citation and excerpt records',()=>{
  const query={query:'org/one'}
  assert.match(lookup(fixture(),query),/audio evidence 1/)
  for(const change of [
    (x,d,h,r,b)=>{x.document=b.document},
    (x,d,h,r,b)=>{x.document={...b.document,fullName:x.fullName,url:d.url,request:d.request}},
    (x,d)=>{d.fullName='org/two'},(x,d)=>{d.url+='/other'},(x,d)=>{d.request='R2'},
    (x,d)=>{d.path='../README.md'},(x,d)=>{d.digest='0'.repeat(64)},
    (x,d,h)=>{h.quote='false attribution'},(x,d,h)=>{h.request='R2'},(x,d,h)=>{h.url+='#L2'},
    (x,d,h)=>{h.line=90},(x,d,h)=>{h.url='https://example.org/README.md?plain=1#L1'},
    (x,d,h,r)=>{r[0].url=r[1].url},(x,d,h,r)=>{r[0].status=404},(x,d,h,r)=>{r[0].ok=false},
    (x,d,h,r)=>{r[0].phase='other'},(x,d,h,r)=>{r[0].source='hn'},(x,d,h,r)=>{r.push({...r[0]})},
    (x,d,h,r)=>{r.length=0},x=>{x.document=null},x=>{x.url='https://github.com/org/two'}
  ]){
    const r=fixture(),[a,b]=r.repos,d=a.document
    change(a,d,d.hits[0],r.requests,b)
    const result=lookup(r,query)
    assert.match(result,/unverified/)
    assert.match(result,/unknown/)
    assert.doesNotMatch(result,/audio evidence|false attribution|org\/two|#L|mention/)
  }
})
test('CLI file errors never include the local input path',()=>{
 const cli=fileURLToPath(new URL('../bin/srtw.mjs',import.meta.url))
 const missing=fileURLToPath(new URL('./private-marker-absent.json',import.meta.url))
 const dir=fileURLToPath(new URL('.',import.meta.url))
 for(const args of [['lookup',missing],['render',missing],['scout','--brief',missing],['lookup',dir],['lookup',cli]]){
   const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8'})
   assert.equal(r.status,1)
   assert.equal(r.stdout,'')
   assert(!r.stderr.includes(dir)&&!r.stderr.includes('private-marker'))
   assert.match(r.stderr,/^SRTW · (无法读取输入文件。请检查文件是否存在及读取权限。|输入不是有效 UTF-8 JSON)\s*$/)
 }
})
import test from 'node:test'
import assert from 'node:assert/strict'
import {plan} from '../skills/prior-art-radar/scripts/plan.mjs'
import {repo,groupExternal} from '../skills/prior-art-radar/scripts/sources.mjs'
import {inspectDocument} from '../skills/prior-art-radar/scripts/evidence.mjs'
import {finish,compareReports} from '../skills/prior-art-radar/scripts/engine.mjs'
import {review,template,smallestCover} from '../skills/prior-art-radar/scripts/verdict.mjs'
const sha='0123456789abcdef0123456789abcdef01234567'
function make(needs=['读取=decoding','写出=encoding','!本地=offline'],opt={}){
  const p=plan({literal:'转码',mechanisms:['audio codec'],needs,...opt})
  const items=['demo/alpha','demo/beta','demo/gamma'].map((n,i)=>repo({full_name:n,description:'audio codec '+n,license:{spdx_id:'MIT'}},{query:'audio codec',rank:i+1}))
  const docs=items.map((t,i)=>inspectDocument({fullName:t.fullName,ok:true,digest:'d'+i,text:['audio codec decoding offline','encoding offline','decoding'][i],url:t.url,request:'R'+i},p))
  return finish(p,items,docs,groupExternal(),{ledger:[{source:'github',ok:3,calls:3}],cost:{requests:3}},{traces:[{repo:'demo/alpha',commit:sha,files:[]}]})
}
function mark(notes,name,states){
  const t=notes.entries.find(x=>x.repo===name)
  t.licenseChecked=true;t.revision=sha
  for(const [i,c] of t.checks.entries())if(states[i]&&states[i]!=='unknown'){
    c.state=states[i]
    c.observation='synthetic test for '+c.label+' returned '+c.state
    c.evidence='https://github.com/'+name+'/blob/'+sha+'/lib/file.rs#L4-L9'
  }
  return t
}
test('a README pair is only an investigation hypothesis',()=>{
  const r=make()
  assert.equal(r.decision.state,'PAIR')
  assert.equal(r.combinations.length,1)
  assert.deepEqual(r.combinations[0].repos,['demo/alpha','demo/beta'])
  assert.equal(review(r,template(r)).decision.state,'HOLD')
})
test('every accepted member must separately pass shared constraints',()=>{
  const r=make(),notes=template(r)
  mark(notes,'demo/alpha',['pass','unknown','pass'])
  mark(notes,'demo/beta',['unknown','pass','fail'])
  let v=review(r,notes)
  assert.equal(v.decision.state,'HOLD')
  assert.deepEqual(v.gaps,['写出'])
  mark(notes,'demo/beta',['unknown','pass','pass'])
  v=review(r,notes)
  assert.equal(v.decision.state,'INTEGRATION_TEST')
  assert.ok(v.covers[0].repos.length===2)
  assert.ok(v.covers[0].steps.find(n=>n.id==='N3').via.length===2)
})
test('same-version verified fit and a checked license are both required',()=>{
  const r=make(),notes=template(r)
  const t=mark(notes,'demo/alpha',['pass','pass','pass'])
  assert.equal(review(r,notes).decision.state,'REUSE_TRIAL')
  t.licenseChecked=false
  assert.equal(review(r,notes).decision.state,'HOLD')
  t.licenseChecked=true
  const x=r.repos.find(x=>x.fullName==='demo/alpha')
  x.license=null
  assert.throws(()=>review(r,notes),/版本/)
  const other=template(r)
  mark(other,'demo/alpha',['pass','pass','pass'])
  assert.equal(review(r,other).decision.state,'HOLD')
})
test('passing guessed needs is insufficient for a pilot',()=>{
  const r=make([]),notes=template(r)
  mark(notes,'demo/alpha',['pass'])
  assert.equal(review(r,notes).decision.state,'HOLD')
})
for(const [title,change] of [
  ['short revision',t=>t.revision='abcdef'],
  ['wrong pinned version',t=>t.revision='f'.repeat(40)],
  ['offsite proof',t=>t.checks[0].evidence='https://example.org/test'],
  ['other repository',t=>t.checks[0].evidence=t.checks[0].evidence.replace('alpha','beta')],
  ['reversed range',t=>t.checks[0].evidence=t.checks[0].evidence.replace('L4-L9','L9-L4')],
  ['empty observation',t=>t.checks[0].observation=''],
  ['duplicate condition',t=>t.checks[0]=t.checks[1]],
  ['missing condition',t=>t.checks.pop()],
  ['renamed condition',t=>t.checks[0].label='其他条件'],
  ['forged state',t=>t.checks[0].state='auto'],
  ['outdated snapshot',t=>t.snapshot='foo']
])test('reject '+title,()=>{
  const r=make(),n=template(r)
  change(mark(n,'demo/alpha',['pass','pass','pass']))
  assert.throws(()=>review(r,n))
})
test('reject cross-goal, duplicate-candidate and differently anchored notes',()=>{
  const r=make(),notes=template(r)
  assert.throws(()=>review(make(['别的=audio']),notes))
  assert.throws(()=>review(make(undefined,{anchors:['user/other']}),notes))
  notes.entries.push(structuredClone(notes.entries[0]))
  assert.throws(()=>review(r,notes))
})
test('same need set, recaptured documents and changing license are distinguished',()=>{
  const a=make(),b=make()
  b.repos[0].document.digest='changed'
  b.repos[0].license='MPL-2.0'
  b.shortlist.shift()
  const c=compareReports(a,b)
  assert.equal(c.left.length,1)
  assert.deepEqual(c.changed[0].changed,['license','README'])
  assert.throws(()=>compareReports(a,make(undefined,{anchors:['org/public']})))
  assert.throws(()=>compareReports(a,make(['!本地=offline'])))
})
test('minimum cover rejects related projects and retains equally small alternatives',()=>{
  const r=(family,passed,repo=family)=>({family,repo,passed,usable:true})
  const items=[r('a',['x']),r('a',['y'],'a2'),r('b',['y']),r('c',['x','z'])]
  const v=smallestCover(items,['x','y'])
  assert.equal(v.length,3)
  assert.ok(v.every(c=>c.repos.length===2))
  assert.deepEqual(smallestCover(items.slice(0,2),['x','y']),[])
  assert.equal(smallestCover(items,['x','z'])[0].repos[0],'c')
  assert.throws(()=>smallestCover([...items,...items],['x']))
})

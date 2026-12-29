import test from 'node:test'
import assert from 'node:assert/strict'
import {plan} from '../skills/prior-art-radar/scripts/plan.mjs'
import {repo,groupExternal} from '../skills/prior-art-radar/scripts/sources.mjs'
import {inspectDocument,rank,readingList,families} from '../skills/prior-art-radar/scripts/evidence.mjs'
import {routes,vocabulary,delta} from '../skills/prior-art-radar/scripts/explore.mjs'
import {finish} from '../skills/prior-art-radar/scripts/engine.mjs'
import {hash} from '../skills/prior-art-radar/scripts/common.mjs'
const p=plan({mechanisms:['pencil stroke'],needs:['压力=pressure','平滑=smoothing','矢量=vector']})
function item(name='ink/a',desc='Pencil stroke pressure',props={},hit={}){
  return repo({full_name:name,description:desc,license:{spdx_id:'MIT'},...props},{rank:2,query:'pencil stroke',...hit})
}
const doc=(name,text)=>inspectDocument({ok:true,text,fullName:name,url:'https://github.com/'+name+'/blob/HEAD/README.md',digest:hash(text),request:'R2'},p)
const complete=(items,docs=[],goal=p)=>finish(goal,items,docs,groupExternal(),{ledger:[{source:'github',ok:1,calls:1}],cost:{requests:1}})
test('popularity is not a surrogate for fit or maturity',()=>{
  const raw=item()
  const scores=[0,9,999999].map(stars=>rank([{...raw,stars}],p)[0].score)
  assert.equal(new Set(scores).size,1)
  const r=complete([raw,item('mega/stars','shelter adoption software',{stargazers_count:1000000})])
  assert.deepEqual(r.shortlist.map(x=>x.fullName),['ink/a'])
  assert.equal(r.floor.level,'UNASSESSED')
  assert.equal(r.epistemics.goodTuring.risk,'NOT_ESTIMATED')
})
test('duplicate query via another lane or case cannot multiply evidence',()=>{
  const a=item()
  const r=rank([a,{...a,track:'adjacent',query:'PENCIL STROKE'}, {...a,query:'pencil stroke in:name,description,readme'}],p)
  assert.equal(r.length,1)
  assert.equal(r[0].hits.length,1)
  assert.equal(r[0].score,rank([a],p)[0].score)
  assert.equal(r[0].bridge,false)
})
test('fork, mirror and source are one lineage even when the middle alias arrives last',()=>{
  const raw=[item('other/c',undefined,{mirror_url:'https://github.com/fork/b'}),item('origin/a'),item('fork/b',undefined,{fork:true,parent:{full_name:'origin/a'}})]
  assert.equal(new Set(families(raw).values()).size,1)
  assert.deepEqual(readingList(rank(raw,p)).map(x=>x.fullName),['origin/a'])
})
test('low-star archives are discoverable, ineligible and different from inactivity',()=>{
  const a=item('ink/old',undefined,{archived:true,stargazers_count:1})
  const b=item('ink/quiet',undefined,{pushed_at:'2018-01-01T00:00:00Z'})
  const r=complete([a,b])
  assert.equal(r.coverage.archiveCount,2)
  assert.equal(r.repos.find(x=>x.fullName==='ink/old').status,'ARCHIVED')
  assert.equal(r.repos.find(x=>x.fullName==='ink/quiet').status,'STALE')
  assert.deepEqual(r.shortlist.map(x=>x.fullName),['ink/quiet'])
})
test('default reading order drops directories, disabled software, deceptive long descriptions and near copies',()=>{
  const desc='Pencil stroke smoothing pressure on a vector canvas'
  const r=complete([item('a/awesome-draw',desc),item('x/off',desc,{disabled:true}),item('a/spam',desc.repeat(60)),item('a/pen',desc),item('b/pen',desc)])
  assert.equal(r.shortlist.length,1)
  assert.equal(r.repos.filter(x=>x.role==='index').length,2)
})
test('tags, descriptions, source lines and README are distinct',()=>{
  const raw=item('ink/a',undefined,{topics:['smoothing']})
  const r=complete([raw],[doc('ink/a','# Features\nDraw a vector path.')])
  assert.deepEqual(r.repos[0].cells.map(x=>x.state),['clue','tag','mention'])
  assert.deepEqual(r.coverage.unresolved,['N1','N2'])
  assert.match(r.repos[0].document.hits[0].url,/#L2$/)
  assert.equal(r.decision.state,'VERIFY')
})
test('negative clauses outrank promotional matches and roadmap entries do not pass',()=>{
  const d=doc('ink/a','Supports pressure\nPressure is not supported on Windows\n# Future\nSmoothing is coming soon\n## Today\nVector output')
  const r=complete([item()],[d])
  assert.deepEqual(r.repos[0].cells.map(c=>c.state),['caution','planned','mention'])
  assert.equal(r.decision.state,'VERIFY')
})
test('a complete document is only a pilot invitation',()=>{
  const d=doc('ink/a','Pressure, smoothing and vector implementation.')
  const r=complete([item()],[d])
  assert.equal(r.decision.state,'PILOT')
  assert.equal(complete([item('ink/a',undefined,{license:null})],[d]).decision.state,'VERIFY')
})
test('license scope and exclusions apply regardless of rank',()=>{
  const goal=plan({mechanisms:['pencil stroke'],licenses:['Apache-2.0'],avoid:['cloud only']})
  const b=item('ink/b','cloud only pencil stroke',{license:{spdx_id:'Apache-2.0'}})
  const r=complete([item(),b],[],goal)
  assert.equal(r.shortlist.length,0)
  assert.equal(r.decision.state,'HOLD')
})
test('raw metadata may yield an investigation lead, never automatic authorization',()=>{
  const r=complete([item()])
  assert.equal(r.decision.state,'INSPECT')
  const s=complete([item()],[],plan({mechanisms:['pencil stroke']}))
  assert.equal(s.decision.state,'DEFINE')
})
test('an anchor alone does not prove relevance',()=>{
  const r=complete([item('a/b','unrelated board games',{},{track:'anchor'})])
  assert.equal(r.shortlist.length,0)
})
test('distinct public channels remain in contention after stale package leads',()=>{
  const pack=name=>({repoSlug:name,description:'pencil stroke pressure vector smoothing',url:'https://example.org',name})
  const r=routes(p,[],{registries:[pack('org/a'),pack('org/b'),pack('org/c')],hn:[{repoSlug:'org/other',title:'Pencil stroke pressure',hnUrl:'https://news.ycombinator.com/item?id=1'}]},[])
  assert.deepEqual(r.slice(0,2).map(x=>x.relation),['package','discussion'])
  assert.ok(r[1].matches.includes('N1'))
})
test('cross-indexed DOI is not an independent paper',()=>{
  const a={title:'A very long title from a public catalogue',url:'https://arxiv.org/abs/2201.00123',doi:'10.1000/demo'}
  const x=groupExternal({arxiv:[a],crossref:[{...a,doi:'10.1000/DEMO'}]})
  assert.equal(x.works.length,1)
  assert.equal(x.works[0].alsoSeen.length,1)
})
test('no drift to unrelated source terms, public anchor and source retained',()=>{
  const x=groupExternal({wiki:[{title:'Pencil stroke interpolation',url:'https://example.org/a'},{title:'Volcanoes and stratigraphy',url:'https://example.org/b'}]})
  const words=vocabulary(p,[],x).terms
  assert.ok(words.some(w=>w.word==='interpolation'))
  assert.ok(words.every(w=>w.query.startsWith('pencil stroke ')&&w.sources[0].url.endsWith('/a')))
})
test('round gain counts new document evidence separately from new records',()=>{
  const raw=[item()]
  const a=rank(raw,p)
  const b=rank(raw,p,[doc('ink/a','Smoothing in the pencil stroke tool')])
  const d=delta(a,b,1)
  assert.deepEqual([d.newFamilies,d.addedMentions,d.stop],[0,['N2'],true])
})

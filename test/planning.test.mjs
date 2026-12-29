import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,validate,outbound} from '../skills/prior-art-radar/scripts/plan.mjs'
import {engine} from '../skills/prior-art-radar/scripts/engine.mjs'
import {parseArgs} from '../skills/prior-art-radar/scripts/cli.mjs'
import {publicQuery,isSlug,slugFromUrl,safeLink} from '../skills/prior-art-radar/scripts/common.mjs'
import {norm,localMatches,roots} from '../skills/prior-art-radar/scripts/language.mjs'

const local={literal:'内部产品 code-name 不公开',mechanisms:['public mechanism'],private:true}
test('raw sensitive goal is neither a request nor an output label in private mode',()=>{
  const p=plan(local)
  assert.ok(!JSON.stringify(outbound(p)).includes('code-name'))
  assert.ok(!p.literal.includes('code-name'))
  assert.deepEqual(p.mechanisms,['public mechanism'])
})
test('private mode cannot implicitly loosen the disclosure boundary',()=>{
  assert.throws(()=>plan({literal:'原文',private:true}),/公开/)
  assert.throws(()=>plan({...local,includeLiteral:true}))
  assert.throws(()=>plan({...local,adjacents:['https://example.invalid/private']}))
})
test('privacy controls cover the actual requests and suppress derived third-party queries',async()=>{
  const urls=[]
  const r=await engine({...local,deep:true,needs:['secretproject=privatealias'],sources:['github','npm'],noIssues:true},
    {clock:new Map(),transport:async (url,init)=>{
       urls.push(decodeURIComponent(url))
       assert.equal(init.credentials,'omit')
       return new Response(JSON.stringify(url.includes('npmjs.org')?{objects:[{package:{name:'hidden',description:'public mechanism',links:{repository:'https://github.com/anon/candidate'}}}]}:{items:[]}))
    }})
  assert.ok(urls.length>0)
  assert.ok(!/内部|code-name|privatealias|secretproject|anon\/candidate/.test(urls.join(' ')))
  assert.equal(r.round,null)
})
for(const q of ['api_key=fake-value','repo https://example.net/x','person@example.org','D:\\projects\\sample','/home/placeholder/x','password:demo'])
  test('refuse potentially sensitive public argument '+q.slice(0,8),()=>assert.throws(()=>publicQuery(q)))
test('network-free preview even for open-ended requests',async()=>{
  let calls=0
  const r=await engine({literal:'本地语音转文字，生成字幕',mode:'plan'},{transport:async()=>{calls++;throw Error()}})
  assert.equal(calls,0)
  assert.equal(r.cost.requests,0)
  assert.ok(r.outbound[0].terms.some(t=>t.includes('speech recognition')))
  assert.ok(!JSON.stringify(r.outbound).includes('本地'))
})
test('hard constraints are independent of discovery terms',()=>{
  const a=plan({...local,needs:['!离线运行=offline|on device','SVG=svg path|vector']})
  const b=plan({...local,needs:['SVG=svg path|vector']})
  assert.notEqual(a.contract,b.contract)
  assert.deepEqual(outbound(a),outbound(b))
  assert.equal(a.needs[0].shared,true)
  assert.equal(a.needs[1].shared,false)
})
test('compound Chinese constraints require all mapped concepts on one line',()=>{
  const n=plan({...local,needs:['离线编辑']}).needs[0]
  assert.deepEqual(localMatches(norm('A text editor'),n),[])
  assert.ok(localMatches(norm('This editor supports offline mode.'),n).length)
})
test('longer phrases preserve ordinary word order and approximate morphology only for cues',()=>{
  assert.equal(roots('synchronizer'),roots('synchronisation'))
  assert.notEqual(roots('library'),roots('library server'))
  assert.equal(norm('parseWebPage'), 'parse web page')
})
test('distinct tracks share a global search cap, contradiction is not silently truncated',()=>{
  const p=plan({literal:'中文',mechanisms:['graph traversal','data storage'],adjacents:['network science'],contradictions:['speed vs cost']})
  assert.deepEqual(p.tracks.map(t=>t.track),['mechanism','mechanism','adjacent','tradeoff'])
  assert.equal(p.tracks[3].query,'speed cost')
  assert.ok(outbound(p).find(x=>x.source==='hn').terms.includes('speed cost'))
  assert.ok(p.pending.length)
})
test('same query with different case or role is searched once',()=>{
  const p=plan({mechanisms:['file lookup','FILE LOOKUP'],adjacents:['File lookup'],noHop:true})
  assert.equal(p.tracks.length,1)
})
test('a genuine single-input ambiguity should not authorize any requests',async()=>{
  let calls=0
  for(const [literal,state] of [['只凭文件名恢复任意丢失的原文','INFEASIBLE'],['影子随手记，明天给我捡回来','CLARIFY'],['app','CLARIFY']]){
    const r=await engine({literal},{transport:async()=>{calls++}})
    assert.equal(r.decision.state,state)
  }
  assert.equal(calls,0)
  assert.equal(plan({literal:'从备份恢复文件名和原文'}).boundary,null)
})
test('a deliberate clarification takes precedence over guessed capabilities',()=>{
  assert.equal(plan({literal:'browser editor',intent:'unclear'}).boundary.state,'CLARIFY')
})
test('strict ranges for caller-controlled spending',()=>{
  for(const [field,bad] of Object.entries({budget:0,searches:9,timeout:30,reads:20,deadline:0,minStars:1.5}))
    assert.throws(()=>validate({...local,[field]:bad}))
})
test('only known source names, short arguments and repository identifiers',()=>{
  for(const value of [{sources:[]},{sources:['Githubs']},{mode:'script'},{lang:'ts stars:100'},{needs:['x=']},{anchors:['../repo']},{blackbox:true}])assert.throws(()=>plan({...local,...value}))
  for(const s of ['org/.','../dir','a/../b','x/y/z','x/the repo','http://example'])assert.equal(isSlug(s),false)
  assert.ok(isSlug('some-org/demo.core'))
})
test('integration targets reject unexpected URL structure',()=>{
  assert.equal(slugFromUrl('https://notgithub.com/owner/repo'),null)
  assert.equal(slugFromUrl('git+https://github.com/org/pkg.git'),'org/pkg')
  assert.equal(slugFromUrl('https://github.com/topics/js'),null)
  assert.equal(safeLink('local:inert'),'')
  assert.equal(safeLink('https://example.org/public'), 'https://example.org/public')
})
test('CLI options do not consume the following option as an argument',()=>{
  for(const a of [['scout','-m','--json'],['scout','--test'],['unwrap','--out'],['scout','-m','a','--min-stars','0','--min-stars','3']])assert.throws(()=>parseArgs(a))
})
test('an unwrap preview lists only repositories, never hidden keyword searches',()=>{
  const p=plan({mode:'unwrap',anchors:['org/item'],mechanisms:['unrelated phrase'],sources:['github']})
  assert.deepEqual(outbound(p)[0].terms,['org/item'])
})

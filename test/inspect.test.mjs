import assert from 'node:assert/strict'
import test from 'node:test'
import {plan} from '../skills/prior-art-radar/scripts/plan.mjs'
import {Session} from '../skills/prior-art-radar/scripts/net.mjs'
import {engine} from '../skills/prior-art-radar/scripts/engine.mjs'
import {inspect,issues,dependencies,claims,raw} from '../skills/prior-art-radar/scripts/inspect.mjs'
import {scanFile,traceCode,selectPaths} from '../skills/prior-art-radar/scripts/trace.mjs'
const session=(transport,opts={})=>new Session({sources:['github'],clock:new Map(),transport,...opts})
const json=(obj,status=200,headers={})=>new Response(JSON.stringify(obj),{status,headers})
const file=(path,size=1000,mode='100644')=>({type:'blob',path,size,mode})
const p=plan({mechanisms:['tensor storage'],needs:['按块=chunk','切片=slice']})
const pin='a'.repeat(40)
const owner={fullName:'demo/tool',url:'https://github.com/demo/tool'}
test('only a positive relationship is labeled as the author’s claim',()=>{
  const list=claims(['Powered by https://github.com/demo/engine','Thanks https://github.com/demo/credit',
    'Not powered by https://github.com/demo/removed','https://github.com/demo/tool','https://fakegithub.com/demo/other'].join('\n'),owner.fullName)
  assert.deepEqual(list.map(t=>t.kind),['author-claim','credit','link'])
})
test('manifest clues cover several ecosystems, without dev or indirect declarations when known',()=>{
  const names=(file,s)=>dependencies(file,s).map(d=>d.name)
  assert.deepEqual(names('package.json','{"dependencies":{"real":"1"},"devDependencies":{"fake":"1"}}'),['real'])
  assert.deepEqual(names('go.mod','require (\nexample.com/real v1.0\nexample.com/dev v1.2 // indirect\n)'),['example.com/real'])
  assert.deepEqual(names('pyproject.toml','[project]\ndependencies = ["example-io>=1", "lib"]\n[extra]\na=1'),['example-io','lib'])
  assert.deepEqual(names('Cargo.toml','[dependencies]\nreal = "1"\n[dev-dependencies]\nfake="1"'),['real'])
  assert.deepEqual(names('requirements.txt','example-io>=2\n# ignored\npack[extra]>=2'),['example-io','pack'])
  assert.deepEqual(names('package.json','broken document'),[])
})
test('do not confuse type annotations, comments or another identifier with invocation',()=>{
  const text='import tensor as ts\nx: ts.Tensor\nunits.strip()\n# ts.run()\n"ts.run()"\nraw = ts.open(opt)\narr = chunk[slice(1)]'
  const r=scanFile({path:'src/tensor.py',url:owner.url,text},p)
  assert.deepEqual(r.signals[0].types.map(a=>a.line),[2])
  assert.deepEqual(r.signals[0].uses.map(a=>a.line),[6])
  assert.equal(r.matches.find(x=>x.quote.includes('slice')).line,7)
  assert.ok(!Object.hasOwn(r,'text'))
})
test('JavaScript esm and commonjs imports are read before strings are stripped',()=>{
  const text='import * as io from "tensor"\nconst other = require("pack")\nio.load()\nother.open()'
  const r=scanFile({path:'src/tensor.js',url:owner.url,text},p)
  assert.deepEqual(r.signals.map(s=>[s.dependency,s.uses[0].line]),[['tensor',3],['pack',4]])
})
test('only relevant, bounded first-party paths are sampled and examples are labeled',()=>{
  const tree=['src/tensor.py','src/vendor/tensor.py','../src/tensor.py','src/a.js','demo/tensor.py','examples/slice.py','node_modules/chunk.ts'].map(x=>file(x))
  tree.push(file('src/chunk.cc',350000),file('slice.rs',10,'120000'))
  const paths=selectPaths(tree,p)
  assert.equal(paths.length,2)
  assert.equal(paths.find(t=>t.example).path,'examples/slice.py')
  assert.equal(paths.find(t=>!t.example).path,'src/tensor.py')
})
test('static trace pins a commit, notes a partial tree and locates a dependency call',async()=>{
  const calls=[]
  const s=session(async(u,init)=>{
    calls.push([u,init.headers.Accept])
    if(u.endsWith('/commits/HEAD'))return new Response(pin)
    if(u.includes('/trees/'))return json({tree:[file('src/tensor.py'),file('requirements.txt')],truncated:true})
    if(u.endsWith('requirements.txt'))return new Response('tensor>=1\n')
    return new Response('import tensor as ts\nts.open(chunk)')
  })
  const t=await traceCode(s,owner,p)
  assert.equal(t.commit,pin)
  assert.equal(calls[0][1],'application/vnd.github.sha')
  assert.ok(calls.slice(1).every(([url])=>url.includes(pin)))
  assert.equal(t.truncated,true)
  assert.deepEqual(t.manifest.dependencies,['tensor'])
  assert.equal(t.files[0].signals[0].uses[0].line,2)
  assert.ok(t.files[0].signals[0].uses[0].url.endsWith('/blob/'+pin+'/src/tensor.py#L2'))
})
test('missing pin stops trace before arbitrary file reads',async()=>{
  const s=session(async()=>new Response('invalid'))
  const t=await traceCode(s,owner,p)
  assert.equal(t.files.length,0)
  assert.equal(s.records.length,1)
  await assert.rejects(raw(s,owner.fullName,'../txt'))
})
test('pull requests are skipped, second page may be necessary, reaction totals are separate',async()=>{
  const s=session(async u=>u.endsWith('page=1')?json(Array.from({length:30},(_,i)=>({number:i+1,pull_request:{}}))):
    json([{number:42,state:'open',title:'Question',reactions:{'+1':3,total_count:13},updated_at:'2026-01-01',created_at:'2022-01-01'},
          {number:43,state:'closed',title:'irrelevant'}]))
  const r=await issues(s,owner)
  assert.equal(r.items.length,1)
  assert.equal(r.items[0].reactions,3)
  assert.equal(r.items[0].totalReactions,13)
  assert.equal(r.items[0].url,owner.url+'/issues/42')
  assert.match(r.status,/两页/)
  assert.equal(s.records.length,2)
  await issues(s,{...owner,hasIssues:false})
  assert.equal(s.records.length,2)
})
test('unwrap with no README preserves mixed manifests and explicit files, never leaks to npm in private mode',async()=>{
  const trace=[]
  const mock=async u=>{
    trace.push(u)
    if(u.endsWith('/readme'))return json({},404)
    if(u.endsWith('/contents'))return json(['package.json','go.mod'].map(path=>({type:'file',name:path,path})))
    if(u.endsWith('package.json'))return json({dependencies:{alpha:'^2.0.0'}})
    if(u.endsWith('go.mod'))return new Response('require github.com/demo/base v1')
    if(u.endsWith('tool.py'))return new Response('data = chunk[slice(2)]')
    return json({full_name:owner.fullName,has_issues:false,fork:true,parent:{full_name:'upstream/tool'}})
  }
  const r=await engine({mode:'unwrap',anchors:[owner.fullName],private:true,paths:['src/tool.py'],needs:['分块=chunk']},{transport:mock,clock:new Map()})
  const t=r.results[0]
  assert.equal(t.status,'partial')
  assert.equal(t.parent,'upstream/tool')
  assert.deepEqual(t.coreDeps,['alpha','github.com/demo/base'])
  assert.equal(t.files[0].matches[0].line,1)
  assert.ok(!trace.some(u=>/npmjs/.test(u)))
  assert.ok(!t.poweredBySlugs.length)
})
test('wrong repository identity is not accepted as a valid unwrap',async()=>{
  const s=session(async()=>json({full_name:'demo/unrelated'}))
  const t=await inspect(s,owner.fullName,{})
  assert.equal(t.status,'unavailable')
  assert.equal(s.records.length,1)
})

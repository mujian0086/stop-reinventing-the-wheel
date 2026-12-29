// Optional offline recomputation from the unmodified test lab, never the network.
// Elapsed time, request ordering and quota do not enter the ranking.
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {hash} from '../skills/prior-art-radar/scripts/common.mjs'
import {engine} from '../skills/prior-art-radar/scripts/engine.mjs'
if(!process.argv[2])throw Error('请指定本地 holdout 证据目录。没有原始归档可运行 node bench/replay.mjs。')
const dir=resolve(process.argv[2])
const read=name=>readFileSync(join(dir,name))
const spec=read('plan.json')
assert.equal(hash(spec),'0d52d0ea33520c455b49e6efd8fa790480c2270035d7f8a476a1194f087e44f1')
const log=read('wire.jsonl').toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
const rows=[]
Date.now=()=>Date.parse('2026-12-29T17:00:00Z')
globalThis.fetch=async()=>{throw Error('offline only')}
for(const o of JSON.parse(spec).cases){
  const transport=async url=>{
    const key=hash(url)
    const rec=log.find(r=>r.key===key&&r.url===url&&r.case===o.id)
    assert.ok(rec)
    const b=gunzipSync(read(key+'.gz'),{maxOutputLength:3300000})
    assert.equal(hash(b),rec.digest)
    // Cumulative counterfactual, including the completed pages. Ignore reset
    // headers that originally stopped several queries after a successful page.
    return new Response(b,{status:rec.status})
  }
  const r=await engine({mode:'scout',literal:o.literal,mechanisms:o.terms.slice(0,2),adjacents:o.terms.slice(2,3),
    contradictions:o.terms.slice(3),needs:o.criteria,sources:['github'],noHop:true,noIssues:true,budget:4,searches:4},
    {transport,clock:new Map()})
  assert.equal(r.requests.filter(x=>x.ok).length,4,'missing or mismatched response')
  const ranks=list=>o.refs.map(name=>1+list.findIndex(x=>x.fullName.toLowerCase()===name.toLowerCase()))
  const pos=ranks(r.repos)
  rows.push({id:o.id,n:r.repos.length,refs:o.refs,pos,reading:ranks(r.shortlist),pool:pos.filter(Boolean).length,
    top3:pos.filter(x=>x>0&&x<=3).length,top10:pos.filter(x=>x>0&&x<=10).length,
    firstFive:r.shortlist.map(x=>x.fullName)})
}
const totals=Object.fromEntries(['n','pool','top3','top10'].map(k=>[k,rows.reduce((s,r)=>s+r[k],0)]))
console.log(JSON.stringify({method:'offline, cumulative, after seeing results',rows,totals},null,2))

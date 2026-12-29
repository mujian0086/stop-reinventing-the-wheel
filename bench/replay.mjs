import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {engine,compareReports} from '../skills/prior-art-radar/scripts/engine.mjs'
import {template,review} from '../skills/prior-art-radar/scripts/verdict.mjs'
import {rank,readingList} from '../skills/prior-art-radar/scripts/evidence.mjs'
import {renderCompact,renderHtml} from '../skills/prior-art-radar/scripts/render.mjs'
const r=JSON.parse(readFileSync(new URL('../skills/prior-art-radar/references/demo.json',import.meta.url)))
globalThis.fetch=async()=>{throw Error('offline')}
const lead='JaneliaSciComp/chunkmirage'
const raw=r.repos.flatMap(x=>x.hits.map(h=>({fullName:x.fullName,description:x.description,topics:x.topics,language:x.language,
  stars:x.stars,license:x.license,archived:x.archived,fork:x.fork,pushedAt:x.pushedAt,...h})))
const reranked=rank(raw,r.plan,r.repos.map(x=>x.document).filter(Boolean),{registries:[],hn:[]},Date.parse(r.generatedAt))
assert.equal(reranked.length,45)
assert.equal(readingList(reranked)[0].fullName,lead)
assert.equal(r.shortlist[0].fullName,lead)
assert.equal(r.decision.state,'VERIFY')
assert.equal(r.traces[0].commit,'8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d')
assert.ok(r.traces[0].files.some(f=>f.matches.some(m=>m.line===150)))
assert.equal(review(r,template(r)).decision.state,'HOLD')
assert.equal(compareReports(r,r).changed.length,0)
assert.ok(renderHtml(r).includes('connect-src &#39;none&#39;'))
assert.ok(renderCompact(r).split('\n').length<=55)
for(const [literal,state] of [['只凭文件名恢复任意丢失的原文','INFEASIBLE'],['影子随手记，明天给我捡回来','CLARIFY']]){
 const a=await engine({literal})
 assert.equal(a.decision.state,state)
 assert.equal(a.cost.requests,0)
}
const b=await engine({mode:'deanchor',literal:'Electron desktop whiteboard with multi-agent cards'})
assert.equal(b.cost.requests,0)
assert.ok(b.routes[0].experiment)
console.log('Offline replay passed · 45 public leads, '+lead+' first, static line 150, VERIFY, unsigned notes HOLD, zero live calls.')

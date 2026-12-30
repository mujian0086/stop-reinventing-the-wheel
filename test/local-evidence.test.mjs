import test from 'node:test'
import assert from 'node:assert/strict'
import {evidenceId,localEvidence} from '../skills/srtw/scripts/local-evidence.mjs'
import {renderMarkdown,renderHtml,renderCompact} from '../skills/srtw/scripts/render.mjs'
import {parseArgs} from '../skills/srtw/scripts/cli.mjs'

const repo={fullName:'demo/reader',url:'https://github.com/demo/reader',license:'MIT',stars:3,cells:[],issues:[]}
const target='https://example.org/reader'
const sample={format:'srtw.v1',plan:{literal:'read files',needs:[],contract:'a'.repeat(64)},requests:[{url:'https://example.org/search',planId:'Q1',ok:true,sha256:'b'.repeat(64)}],
 coverage:{},decision:{state:'INSPECT',why:'initial',next:'check'},needs:[],shortlist:[repo],repos:[repo],hn:[{url:target,title:'A Reader',hnUrl:'https://news.ycombinator.com/item?id=123'}],smallProjectGems:[{...repo,trustSignals:[]}],cost:{requests:1,budget:1,elapsedMs:50},ledger:[]}
const row={key:'demo/reader',status:'supported',basis:'Reads JSON and writes sorted JSON.',quote:'--input input.json',url:'https://raw.githubusercontent.com/demo/reader/HEAD/README.md',sourceSha256:'e'.repeat(64)}
const web={...row,key:target,url:target,status:'mismatch',basis:'A document, not a viewer.'}
const notes={format:'srtw.evidence.v1',snapshot:evidenceId(sample),rows:[web,row]}
test('local notes keep report, leading rows and cost; display only on explicit request',()=>{
 const before=structuredClone(sample)
 const prev=renderCompact(sample),out=renderCompact(sample,{evidence:notes})
 assert(out.startsWith(prev+'\n'));assert(out.includes('Mismatch'));assert(out.includes(row.basis))
 assert(!prev.includes(row.basis));assert(!out.includes(row.quote))
 assert(!renderCompact(sample,{evidence:notes,linksOnly:true}).includes(row.basis))
 assert(renderMarkdown(sample,{evidence:notes}).includes('sorted JSON'))
 assert.deepEqual(sample,before)
})
test('snapshot, candidate, source, digest and review status must all match',()=>{
 assert.throws(()=>localEvidence({...sample,plan:{contract:'f'.repeat(64)}},notes))
 assert.throws(()=>localEvidence({...sample,requests:[{...sample.requests[0],sha256:'d'.repeat(64)}]},notes))
 for(const rows of [[row,row],[{...row,url:'https://raw.githubusercontent.com/demo/reader2/HEAD/README.md'}],[{...web,url:target+'-other'}],[{...row,sourceSha256:''}],[{...row,status:'pass'}],[{...row,basis:'x'.repeat(441)}],[{...row,key:'someone/reader'}],[{...web,url:'javascript:void(0)'}],[{...row,url:'https://user@example.org/'}]]){
  assert.throws(()=>localEvidence(sample,{...notes,rows}))
 }
})
test('unsafe data stays text, local evidence cannot be submitted to a search or server',()=>{
 const untrusted={...row,basis:'</script><b>inert</b>'}
 const html=renderHtml(sample,{evidence:{...notes,rows:[untrusted]}})
 assert(!html.includes(untrusted.basis));assert(html.includes('connect-src &#39;none&#39;'))
 for(const argv of [['scout','q'],['desk'],['mcp'],['render','report.json','--json']])assert.throws(()=>parseArgs([...argv,'--evidence','notes.json']))
 for(const path of ['//host/share','https://example.org/file','\\\\host\\share'])assert.throws(()=>parseArgs(['render','r.json','--evidence',path]))
 assert.equal(parseArgs(['render','r.json','--evidence','notes.json']).io.evidence,'notes.json')
})

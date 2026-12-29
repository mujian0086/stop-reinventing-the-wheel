import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {groupExternal} from '../skills/srtw/scripts/sources.mjs'
import {community,discover,relations} from '../skills/srtw/scripts/discovery.mjs'

test('author migration wording keeps the direction even without a section heading',()=>{
  const md='A new implementation at https://github.com/example/next. The old repository is archived.'
  const [row]=relations(md,'example/legacy','https://github.com/example/legacy/blob/HEAD/README.md','R1')
  assert.equal(row.from,'example/legacy')
  assert.equal(row.url,'https://github.com/example/next')
  assert.match(row.proof,/#L1$/)
})

test('one story across HN and Show HN is one lead with two request records',()=>{
  const h={title:'Show HN: Music discovery',url:'https://example.org/',hnUrl:'https://news.ycombinator.com/item?id=1'}
  const x=groupExternal({hn:['R1','R2'].map(request=>({...h,request}))})
  assert.equal(x.hn.length,1)
  const d=discover({mechanisms:['music discovery']},x)
  assert.equal(d.items.length,1)
  assert.deepEqual(d.items[0].origins.map(o=>o.request),['R1','R2'])
})

test('one repository card keeps the community trail when both link to the same work',()=>{
  const p={mechanisms:['citation network']}
  const url='https://github.com/example/graph'
  const story={title:'Show HN: Citation networks',url:url+'/',hnUrl:'https://news.ycombinator.com/item?id=5'}
  const {id}=community([story],p).links[0]
  const d=discover(p,{hn:[story]},[{id,url,kind:'repo',title:'example/graph'}])
  assert.equal(d.items.length,1)
  assert.equal(d.items[0].discussion,story.hnUrl)
  assert.equal(d.items[0].kind,'repo')
})

test('a buried launch and the earlier product coexist after deduplication',()=>{
  const {fixture}=JSON.parse(readFileSync(new URL('../bench/real-blindspots.json',import.meta.url)))
  const {links}=community(fixture.hn,{mechanisms:[fixture.hn[0].query]})
  assert.equal(links.length,4)
  assert.equal(new Set(links.map(x=>x.url)).size,4)
  for(const id of fixture.mustKeep){
    const item=links.find(t=>t.discussion.endsWith('='+id))
    assert.ok(item&&item.url!==item.discussion)
    assert.equal(item.level,'lead')
  }
})

test('stronger matched products precede a newer launch sharing just one word',()=>{
  const hn=['Personal network','Citation networks','Citation network viewer'].map((title,i)=>({
    title:'Show HN: '+title,url:'https://host'+i+'.example/',createdAt:'202'+(6-i)+'-01-01',
    hnUrl:'https://news.ycombinator.com/item?id='+i}))
  const d=discover({mechanisms:['citation network']},{hn})
  assert.deepEqual(d.items.map(x=>x.position),[2,3])
  assert.equal(d.community[0].position,1)
})

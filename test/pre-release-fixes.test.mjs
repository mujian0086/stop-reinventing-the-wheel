import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { evaluateCaseOutcome } from '../bench/run-eval.mjs'
import { startDesk } from '../skills/prior-art-radar/scripts/desk.mjs'
import { engine } from '../skills/prior-art-radar/scripts/engine.mjs'
import { pypiLink } from '../skills/prior-art-radar/scripts/inspect.mjs'
import { handleJsonRpcMessage } from '../skills/prior-art-radar/scripts/mcp-server.mjs'
import { Session } from '../skills/prior-art-radar/scripts/net.mjs'
import { renderCompact, renderHtml, renderMarkdown } from '../skills/prior-art-radar/scripts/render.mjs'
import { assemble, extractSmallProjectGems } from '../skills/prior-art-radar/scripts/verdict.mjs'

const cli = fileURLToPath(new URL('../bin/prior-art.mjs', import.meta.url))
const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers })

test('fix #2: CLI rejects brief JSON auth:true and preview/dry-run never reads GITHUB_TOKEN', async () => {
  const base = realpathSync(tmpdir())
  const dir = mkdtempSync(join(base, 'srw-auth-'))
  try {
    const briefPath = join(dir, 'auth-brief.json')
    writeFileSync(briefPath, JSON.stringify({ literal: 'chunked arrays', mechanisms: ['chunked arrays'], auth: true }))
    const bad = spawnSync(process.execPath, [cli, 'scout', '--brief', briefPath, '--dry-run'], {
      encoding: 'utf8',
      windowsHide: true,
      shell: false,
      env: { SystemRoot: process.env.SystemRoot, PATH: '', GITHUB_TOKEN: 'ghp_should_not_be_read' },
    })
    assert.equal(bad.status, 1)
    assert.match(bad.stderr, /--auth/)

    const prevToken = process.env.GITHUB_TOKEN
    process.env.GITHUB_TOKEN = 'ghp_should_not_be_read_in_preview'
    try {
      const preview = await engine({ mode: 'scout', literal: 'chunked arrays', mechanisms: ['chunked arrays'], auth: true, dryRun: true })
      assert.equal(preview.authSource, 'anonymous')
      assert.equal(preview.cost.requests, 0)
    } finally {
      if (prevToken === undefined) delete process.env.GITHUB_TOKEN
      else process.env.GITHUB_TOKEN = prevToken
    }
  } finally {
    const actual = realpathSync(dir)
    if (dirname(actual) === base && /^srw-auth-/.test(basename(actual))) rmSync(actual, { recursive: true, maxRetries: 2 })
  }
})

test('fix #2: MCP rejects auth:true and desk rejects input.auth:true', async (t) => {
  const mcpRes = await handleJsonRpcMessage({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'prior_art_retrieve', arguments: { query: 'chunked arrays', auth: true } },
  })
  assert.equal(mcpRes.result.isError, true)
  assert.match(mcpRes.result.content[0].text, /auth/)

  const mcpUnwrap = await handleJsonRpcMessage({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'prior_art_unwrap', arguments: { repos: ['org/repo'], auth: true } },
  })
  assert.equal(mcpUnwrap.result.isError, true)

  const d = await startDesk({ log: false, transport: async () => json({ items: [] }) })
  t.after(() => d.close())
  const resp = await fetch(d.url + 'api', {
    method: 'POST',
    headers: { origin: d.origin, 'x-prior-art': 'workspace', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'plan', input: { mode: 'scout', literal: 'chunked arrays', auth: true } }),
  })
  assert.equal(resp.status, 400)
  const body = await resp.json()
  assert.match(body.error, /匿名/)
})

test('fix #3: all-network-failure returns INCONCLUSIVE for TRAP1 and PRIV1', () => {
  const failedReport = {
    decision: { state: 'INCOMPLETE' },
    repos: [],
    ledger: [{ source: 'github', calls: 1, ok: 0, failed: 1 }],
  }
  const trap = evaluateCaseOutcome({ id: 'TRAP1', negativeTitleRegex: 'facebook|meta ads' }, failedReport)
  assert.equal(trap.status, 'INCONCLUSIVE')
  assert.equal(trap.passed, false)

  const priv = evaluateCaseOutcome({ id: 'PRIV1', expectOnlySource: 'github' }, failedReport)
  assert.equal(priv.status, 'INCONCLUSIVE')
  assert.equal(priv.passed, false)

  // Scope violation must still be FAIL even when all requests failed.
  const leakedReport = {
    decision: { state: 'INCOMPLETE' },
    repos: [],
    ledger: [
      { source: 'github', calls: 1, ok: 0, failed: 1 },
      { source: 'npm', calls: 1, ok: 0, failed: 1 },
    ],
  }
  const leak = evaluateCaseOutcome({ id: 'PRIV1', expectOnlySource: 'github' }, leakedReport)
  assert.equal(leak.status, 'FAIL')
  assert.equal(leak.passed, false)
})

test('fix #4: Small-Project Gems strictly obey --license MIT and --avoid exclusions', async () => {
  const mock = async () =>
    json({
      items: [
        { full_name: 'org/gpl-gem', description: 'chunked arrays fast', stargazers_count: 25, license: { spdx_id: 'GPL-3.0' }, pushed_at: '2026-12-01T00:00:00Z' },
        { full_name: 'org/avoid-gem', description: 'chunked arrays cloud only', stargazers_count: 15, license: { spdx_id: 'MIT' }, pushed_at: '2026-12-01T00:00:00Z' },
        { full_name: 'org/mit-gem', description: 'chunked arrays local slice', stargazers_count: 12, license: { spdx_id: 'MIT' }, pushed_at: '2026-12-01T00:00:00Z' },
      ],
    })
  const r = await engine(
    { mode: 'scout', mechanisms: ['chunked arrays'], sources: ['github'], licenses: ['MIT'], avoid: ['cloud only'], noHop: true, noIssues: true },
    { clock: new Map(), transport: mock }
  )
  assert.deepEqual(r.smallProjectGems.map((g) => g.fullName), ['org/mit-gem'])
})

test('fix #5: arXiv fallback papers cite the actual fallback request ID', async () => {
  const feed = '<feed><entry><id>https://arxiv.org/abs/2502.00002</id><title>Chunked Arrays Fallback</title><published>2025-02-01</published><summary>Slices.</summary></entry></feed>'
  const mock = async (u) => {
    const dec = decodeURIComponent(u)
    if (new URL(u).hostname === 'export.arxiv.org') {
      if (dec.includes('+AND+')) return new Response(feed)
      return new Response('<feed></feed>')
    }
    return json({ items: [] })
  }
  const r = await engine(
    { mode: 'scout', mechanisms: ['chunked arrays'], sources: ['arxiv'], reads: 0, noIssues: true },
    { clock: new Map(), transport: mock }
  )
  const fallbackReq = r.requests.find((x) => x.source === 'arxiv' && x.phase === 'fallback')
  assert.ok(fallbackReq)
  assert.equal(r.works.length, 1)
  assert.equal(r.works[0].request, fallbackReq.id)
  assert.notEqual(r.works[0].request, r.requests.find((x) => x.phase === 'search').id)
})

test('fix #6: pypiLink prioritizes Source/Repository over Documentation and skips docs-only URLs', async () => {
  const s = new Session({
    sources: ['pypi'],
    clock: new Map(),
    transport: async (u) => {
      if (u.includes('/pkg-both/')) {
        return json({
          info: {
            project_urls: {
              Documentation: 'https://github.com/org/docs-site',
              Bug_Tracker: 'https://github.com/org/issues-repo',
              Source: 'https://github.com/org/real-source',
            },
          },
        })
      }
      return json({
        info: {
          project_urls: {
            Documentation: 'https://github.com/org/only-docs',
            Tracker: 'https://github.com/org/only-tracker',
          },
        },
      })
    },
  })
  const both = await pypiLink(s, 'pkg-both')
  assert.equal(both?.slug, 'org/real-source')
  const docsOnly = await pypiLink(s, 'pkg-docs')
  assert.equal(docsOnly, null)
})

test('polish: HTML includes PyPI/crates toggles and renders smallProjectGems + postmortems safely', () => {
  const fake = {
    version: '1.0.0',
    format: 'prior-art.v1',
    plan: { literal: 'test', mechanisms: ['chunked arrays'], adjacents: [], contradictions: [], warnings: [], needs: [] },
    decision: { state: 'VERIFY', title: 'Check', why: 'Test', next: 'Run' },
    needs: [],
    shortlist: [],
    repos: [],
    smallProjectGems: extractSmallProjectGems([
      {
        fullName: 'lab/gem',
        url: 'https://github.com/lab/gem',
        stars: 9,
        license: 'MIT',
        pushedAt: '2026-12-01T00:00:00Z',
        archived: false,
        fork: false,
        offTopic: false,
        eligible: true,
        role: 'candidate',
        status: 'RECENT_PUSH',
        stale: false,
        licenseMismatch: false,
        exclusion: [],
        score: 5,
        description: '<b>gem</b>',
        tracks: ['longtail'],
      },
    ]),
    postmortems: [{ title: 'Why we left X <script>', hnUrl: 'https://news.ycombinator.com/item?id=123', points: 90, comments: 40 }],
    coverage: { limitedSources: [] },
    cost: { requests: 1, budget: 16, elapsedMs: 100 },
    ledger: [],
    requests: [],
  }
  const html = renderHtml(fake, { desk: true })
  assert.match(html, /pypi:'PyPI'/)
  assert.match(html, /值得关注的低星真组件/)
  assert.match(html, /HN 踩坑与复盘/)
  assert.ok(!html.includes('<b>gem</b>'))
  assert.ok(!html.includes('Why we left X <script>'))
  assert.equal((html.match(/<\/script>/g) || []).length, 2)
})

test('acceptance fix: combinations and decide count source evidence before suggesting PAIR', () => {
  const plan = {
    contract: 'c1',
    needs: [
      { id: 'N1', label: 'chunked', terms: ['chunk'], shared: false, explicit: true },
      { id: 'N2', label: 'object storage', terms: ['s3'], shared: false, explicit: true },
      { id: 'N3', label: 'slice read', terms: ['slice'], shared: false, explicit: true },
    ],
  }
  const makeRepo = (name, states, score) => ({
    fullName: name,
    family: name.toLowerCase(),
    url: `https://github.com/${name}`,
    license: 'BSD-3-Clause',
    stale: false,
    archived: false,
    fork: false,
    offTopic: false,
    eligible: true,
    role: 'candidate',
    status: 'RECENT_PUSH',
    description: 'chunked storage slice read',
    topics: [],
    document: { hits: [] },
    hits: [{ track: 'mechanism', rank: 1 }],
    tracks: ['mechanism'],
    score,
    rrfScore: 0.015,
    mentions: states.filter((s) => s === 'mention').length,
    useful: states.map((s, i) => (s === 'mention' || s === 'source' ? `N${i + 1}` : null)).filter(Boolean),
    cells: states.map((state, i) => ({ id: `N${i + 1}`, state, terms: [], tags: [], snippets: [] })),
    issues: [],
  })
  const ledger = [{ source: 'github', calls: 1, ok: 1, failed: 0, skipped: 0, rateLimited: false }]
  const extra = { works: [], registries: [], hn: [], wiki: { articles: [] } }

  // Case A: lead already covers N1/N2 (mention) + N3 (source) -> NO PAIR, stays VERIFY (not PILOT).
  const a1 = makeRepo('JaneliaSciComp/chunkmirage', ['mention', 'mention', 'source'], 25)
  const a2 = makeRepo('zoj613/zarr-ml', ['mention', 'unknown', 'mention'], 18)
  const resCovered = assemble(plan, [a1, a2], extra, ledger)
  assert.equal(resCovered.combinations.length, 0)
  assert.equal(resCovered.decision.state, 'VERIFY')

  // Case B: remove N3 source from lead -> genuine gap -> PAIR is suggested.
  const b1 = makeRepo('JaneliaSciComp/chunkmirage', ['mention', 'mention', 'unknown'], 25)
  const resGap = assemble(plan, [b1, a2], extra, ledger)
  assert.equal(resGap.combinations.length, 1)
  assert.equal(resGap.decision.state, 'PAIR')

  // Case C: truly complementary pair (A: N1, B: N2+N3) -> PAIR.
  const c1 = makeRepo('org/alpha', ['mention', 'unknown', 'unknown'], 20)
  const c2 = makeRepo('org/beta', ['unknown', 'mention', 'source'], 19)
  const resComp = assemble(plan, [c1, c2], extra, ledger)
  assert.equal(resComp.combinations.length, 1)
  assert.equal(resComp.decision.state, 'PAIR')
})

test('acceptance fix: empty HTTP-200 TRAP1 returns INCONCLUSIVE while PRIV1 still checks scope', () => {
  const emptyOk = {
    decision: { state: 'HOLD' },
    repos: [],
    ledger: [{ source: 'github', calls: 2, ok: 2, empty: 2, failed: 0 }],
  }
  const trap = evaluateCaseOutcome({ id: 'TRAP1', negativeTitleRegex: 'facebook|meta ads' }, emptyOk)
  assert.equal(trap.status, 'INCONCLUSIVE')
  assert.equal(trap.passed, false)

  const priv = evaluateCaseOutcome({ id: 'PRIV1', expectOnlySource: 'github' }, emptyOk)
  assert.equal(priv.status, 'PASS')
  assert.equal(priv.passed, true)
})

test('acceptance fix: English input produces English Markdown/Compact output', () => {
  const enReport = {
    decision: { state: 'VERIFY', title: '先核实未解决的条件', why: 'chunkmirage covers slices', next: 'Run sample' },
    plan: { literal: 'cloud microscopy subvolume slices', needs: [{ id: 'N1', label: 'slice read', gap: false }], framing: { routes: [] } },
    needs: [{ id: 'N1', label: 'slice read', gap: false }],
    shortlist: [{ fullName: 'JaneliaSciComp/chunkmirage' }],
    repos: [
      {
        fullName: 'JaneliaSciComp/chunkmirage',
        url: 'https://github.com/JaneliaSciComp/chunkmirage',
        license: 'BSD-3-Clause',
        description: 'Virtual chunked arrays',
        issues: [],
        cells: [{ id: 'N1', state: 'source', snippets: [] }],
        document: { hits: [] },
        sourceHits: [],
      },
    ],
    smallProjectGems: [],
    coverage: { limitedSources: [] },
    cost: { requests: 1, budget: 16, elapsedMs: 500 },
    ledger: [{ source: 'github', status: 'ok', ok: 1, calls: 1, empty: 0, truncated: 0, notes: [] }],
  }
  const md = renderMarkdown(enReport)
  assert.match(md, /## Verify remaining requirement/)
  assert.match(md, /## Top Candidates/)
  assert.match(md, /\*\*Next:\*\*/)
  assert.match(md, /source match/)
  assert.doesNotMatch(md, /先读这几项/)

  const compact = renderCompact(enReport)
  assert.match(compact, /Next:/)
  assert.match(compact, /source match/)
})

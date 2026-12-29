import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT, SOURCES } from '../skills/prior-art-radar/scripts/common.mjs'
import { Session, resolveGithubToken } from '../skills/prior-art-radar/scripts/net.mjs'
import { engine } from '../skills/prior-art-radar/scripts/engine.mjs'
import { githubQuery } from '../skills/prior-art-radar/scripts/plan.mjs'
import { extractSmallProjectGems } from '../skills/prior-art-radar/scripts/verdict.mjs'
import { renderCompact, renderMarkdown } from '../skills/prior-art-radar/scripts/render.mjs'

const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers })

test('merged: DEFAULT includes pypi and SOURCES includes crates', () => {
  assert.ok(DEFAULT.includes('pypi'))
  assert.ok(SOURCES.includes('crates'))
})

test('merged: resolveGithubToken stays anonymous by default and Session only sends Bearer to api.github.com', async () => {
  const anon = resolveGithubToken({ allowCliAuth: false })
  assert.equal(anon.token, null)
  assert.equal(anon.source, 'anonymous')

  const seenHeaders = []
  const s = new Session({
    sources: ['github', 'pypi'],
    clock: new Map(),
    githubToken: 'ghp_test_token_only_for_api',
    authSource: 'GITHUB_TOKEN',
    transport: async (url, init) => {
      seenHeaders.push({ host: new URL(url).hostname, auth: init.headers.Authorization || null })
      return json({ ok: true })
    },
  })

  await s.get('github', 'https://api.github.com/repos/org/repo', 'meta')
  await s.get('github', 'https://raw.githubusercontent.com/org/repo/HEAD/README.md', 'raw', (t) => t, { text: true })
  await s.get('pypi', 'https://pypi.org/pypi/tensorstore/json', 'dep')

  assert.equal(seenHeaders[0].host, 'api.github.com')
  assert.equal(seenHeaders[0].auth, 'Bearer ghp_test_token_only_for_api')
  assert.equal(seenHeaders[1].host, 'raw.githubusercontent.com')
  assert.equal(seenHeaders[1].auth, null)
  assert.equal(seenHeaders[2].host, 'pypi.org')
  assert.equal(seenHeaders[2].auth, null)
})

test('merged: unwrap resolves PyPI and crates.io upstream repos, skips when --sources github or --private', async () => {
  const hosts = []
  const mock = async (u) => {
    const url = new URL(u)
    hosts.push(url.hostname)
    if (url.hostname === 'api.github.com' && url.pathname === '/repos/lab/demo') {
      return json({ full_name: 'lab/demo', description: 'demo', license: { spdx_id: 'MIT' }, default_branch: 'main' })
    }
    if (url.hostname === 'api.github.com' && url.pathname.endsWith('/readme')) {
      return json({ path: 'README.md', content: Buffer.from('Demo repo for chunked array slicing.').toString('base64') })
    }
    if (url.hostname === 'api.github.com' && url.pathname.endsWith('/contents')) {
      return json([
        { name: 'pyproject.toml', path: 'pyproject.toml', type: 'file' },
        { name: 'Cargo.toml', path: 'Cargo.toml', type: 'file' },
      ])
    }
    if (url.hostname === 'raw.githubusercontent.com' && url.pathname.endsWith('/pyproject.toml')) {
      return new Response('[project]\ndependencies = ["tensorstore>=0.1"]\n')
    }
    if (url.hostname === 'raw.githubusercontent.com' && url.pathname.endsWith('/Cargo.toml')) {
      return new Response('[dependencies]\nzarrs = "0.17"\n')
    }
    if (url.hostname === 'pypi.org') {
      return json({ info: { project_urls: { Source: 'https://github.com/google/tensorstore' } } })
    }
    if (url.hostname === 'crates.io') {
      return json({ crate: { repository: 'https://github.com/zarrs/zarrs' } })
    }
    return json({}, 404)
  }

  const res = await engine({ mode: 'unwrap', anchors: ['lab/demo'], noIssues: true }, { clock: new Map(), transport: mock })
  assert.ok(res.results[0].poweredBySlugs.includes('google/tensorstore'))
  assert.ok(res.results[0].poweredBySlugs.includes('zarrs/zarrs'))
  assert.ok(hosts.includes('pypi.org'))
  assert.ok(hosts.includes('crates.io'))

  hosts.length = 0
  await engine({ mode: 'unwrap', anchors: ['lab/demo'], sources: ['github'], noIssues: true }, { clock: new Map(), transport: mock })
  assert.equal(hosts.includes('pypi.org'), false)
  assert.equal(hosts.includes('crates.io'), false)

  hosts.length = 0
  await engine({ mode: 'unwrap', anchors: ['lab/demo'], private: true, noIssues: true }, { clock: new Map(), transport: mock })
  assert.equal(hosts.includes('pypi.org'), false)
  assert.equal(hosts.includes('crates.io'), false)
})

test('merged: arXiv broad-AND fallback fires on empty exact-phrase response and HN postmortems run in --deep mode', async () => {
  const seenUrls = []
  const feed = '<feed><entry><id>https://arxiv.org/abs/2501.00001</id><title>Chunked Array IO</title><published>2025-01-01</published><summary>Fast slices.</summary></entry></feed>'
  const mock = async (u) => {
    const dec = decodeURIComponent(u)
    seenUrls.push(dec)
    const host = new URL(u).hostname
    if (host === 'export.arxiv.org') {
      if (dec.includes('+AND+')) return new Response(feed)
      return new Response('<feed></feed>')
    }
    if (host === 'hn.algolia.com') {
      if (dec.includes('postmortem')) {
        return json({
          hits: [
            { objectID: '101', title: 'Show HN: My new array viewer', url: 'https://example.com/1', points: 50, num_comments: 10 },
            { objectID: '102', title: 'Why we stopped using FooArray: pitfalls at scale', url: 'https://example.com/2', points: 220, num_comments: 80 },
          ],
        })
      }
      return json({ hits: [{ objectID: '99', title: 'Chunked arrays overview', url: 'https://example.com/0', points: 30, num_comments: 5 }] })
    }
    if (host === 'api.github.com') return json({ items: [] })
    return json({})
  }

  const r = await engine(
    { mode: 'scout', mechanisms: ['chunked arrays'], sources: ['github', 'arxiv', 'hn'], deep: true, noIssues: true, reads: 0 },
    { clock: new Map(), transport: mock }
  )

  assert.equal(seenUrls.some((u) => u.includes('export.arxiv.org') && u.includes('+AND+')), true)
  assert.equal(r.works.length, 1)
  assert.equal(r.works[0].title, 'Chunked Array IO')
  assert.equal(r.postmortems.length, 1)
  assert.match(r.postmortems[0].title, /stopped using FooArray/)
  assert.match(renderMarkdown(r), /## HN Critiques & Postmortems/)
})

test('merged: meta search homonym quotes exact phrase and Small-Project Gems spotlight renders cleanly', () => {
  assert.equal(githubQuery({ query: 'meta search', field: 'default' }, { minStars: 0, lang: '' }), '"meta search"')
  assert.equal(githubQuery({ query: 'chunked arrays', field: 'default' }, { minStars: 0, lang: '' }), 'chunked arrays')

  const now = Date.parse('2026-12-30T00:00:00Z')
  const repos = [
    {
      fullName: 'JaneliaSciComp/chunkmirage',
      url: 'https://github.com/JaneliaSciComp/chunkmirage',
      stars: 9,
      license: 'BSD-3-Clause',
      pushedAt: '2026-12-18T00:00:00Z',
      archived: false,
      fork: false,
      offTopic: false,
      eligible: true,
      role: 'candidate',
      status: 'RECENT_PUSH',
      stale: false,
      score: 12.5,
      description: 'Serve virtual chunked arrays over HTTP.',
      tracks: ['longtail'],
    },
    {
      fullName: 'giant/repo',
      url: 'https://github.com/giant/repo',
      stars: 12000,
      license: 'MIT',
      pushedAt: '2026-12-20T00:00:00Z',
      archived: false,
      fork: false,
      offTopic: false,
      eligible: true,
      role: 'candidate',
      status: 'RECENT_PUSH',
      stale: false,
      score: 15,
      description: 'Huge repo.',
      tracks: ['mechanism'],
    },
    {
      fullName: 'user/fork',
      url: 'https://github.com/user/fork',
      stars: 10,
      license: 'MIT',
      pushedAt: '2026-12-20T00:00:00Z',
      archived: false,
      fork: true,
      offTopic: false,
      eligible: false,
      role: 'related',
      status: 'RECENT_PUSH',
      stale: false,
      score: 9,
      description: 'Forked repo.',
      tracks: ['mechanism'],
    },
  ]

  const gems = extractSmallProjectGems(repos, now)
  assert.equal(gems.length, 1)
  assert.equal(gems[0].fullName, 'JaneliaSciComp/chunkmirage')
  assert.ok(gems[0].trustSignals.includes('longtail'))

  const fakeReport = {
    decision: { state: 'VERIFY', title: 'Check chunkmirage', why: 'Matches slices', next: 'Run sample' },
    needs: [],
    shortlist: [{ fullName: 'JaneliaSciComp/chunkmirage' }],
    repos: repos.map((x) => ({ ...x, cells: [], issues: [] })),
    smallProjectGems: gems,
    coverage: { limitedSources: [] },
    cost: { requests: 1, budget: 16, elapsedMs: 100 },
    ledger: [],
    plan: { framing: { routes: [] } },
  }
  assert.match(renderMarkdown(fakeReport), /值得关注的低星真组件 \(≤300★\)/)
  assert.match(renderCompact(fakeReport), /低星组件/)
})

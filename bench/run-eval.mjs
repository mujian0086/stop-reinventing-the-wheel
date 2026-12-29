import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { engine } from '../skills/prior-art-radar/scripts/engine.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CASES_PATH = resolve(HERE, 'eval-cases.json')

/**
 * Pure 3-state evaluator: PASS | FAIL | INCONCLUSIVE.
 * All-network-failure or INCOMPLETE runs never count as PASS (even for negative/privacy traps).
 */
export function evaluateCaseOutcome(caseSpec, report) {
  const repos = report?.repos || []
  const allSlugs = new Set(repos.map((x) => String(x.fullName || '').toLowerCase()))
  const top10Slugs = new Set(repos.slice(0, 10).map((x) => String(x.fullName || '').toLowerCase()))
  const gold = caseSpec.gold || []
  const goldHits = gold.filter((g) => allSlugs.has(g.toLowerCase()))
  const goldTop10 = gold.filter((g) => top10Slugs.has(g.toLowerCase()))

  let negHits = []
  if (caseSpec.negativeTitleRegex) {
    const re = new RegExp(caseSpec.negativeTitleRegex, 'i')
    negHits = repos
      .slice(0, 5)
      .filter((x) => re.test(`${x.fullName} ${x.description || ''}`))
      .map((x) => x.fullName)
  }

  const scopeViolations = caseSpec.expectOnlySource
    ? (report?.ledger || [])
        .filter((e) => (e.calls || 0) > 0 && e.source !== caseSpec.expectOnlySource)
        .map((e) => `${e.source}:${e.calls}`)
    : []

  const totalOk = (report?.ledger || []).reduce((sum, e) => sum + (e.ok || 0), 0)
  const incomplete = totalOk === 0 || report?.decision?.state === 'INCOMPLETE'
  const emptyNegCheck = Boolean(caseSpec.negativeTitleRegex) && repos.length === 0

  let status = 'PASS'
  if (scopeViolations.length > 0 || negHits.length > 0) status = 'FAIL'
  else if (incomplete || emptyNegCheck) status = 'INCONCLUSIVE'
  else if (gold.length > 0 && goldHits.length === 0) status = 'FAIL'

  return {
    status,
    passed: status === 'PASS',
    goldHits,
    goldTop10,
    goldTotal: gold.length,
    negHits,
    scopeViolations,
    totalOk,
  }
}

async function main() {
  const CASES = JSON.parse(readFileSync(CASES_PATH, 'utf8'))
  const opts = { auth: false, deep: false, caseId: null, out: null }
  for (let i = 2; i < process.argv.length; i += 1) {
    const a = process.argv[i]
    if (a === '--auth') opts.auth = true
    else if (a === '--deep') opts.deep = true
    else if (a === '--case' && process.argv[i + 1]) opts.caseId = process.argv[++i]
    else if (a === '--out' && process.argv[i + 1]) opts.out = process.argv[++i]
  }

  const selected = CASES.filter((c) => !opts.caseId || c.id.toUpperCase() === opts.caseId.toUpperCase())
  const results = []

  for (const c of selected) {
    const t0 = Date.now()
    if (c.mode === 'boundary') {
      const r = await engine({ mode: 'scout', literal: c.literal })
      const passed = r.decision?.state === c.expectState && r.cost.requests === 0
      const status = passed ? 'PASS' : 'FAIL'
      results.push({ id: c.id, quadrant: c.quadrant, mode: c.mode, status, passed, state: r.decision?.state, requests: r.cost.requests, elapsedMs: Date.now() - t0 })
      console.log(`[${status.padEnd(12)}] ${c.id} (${c.quadrant}) — state=${r.decision?.state} req=${r.cost.requests}`)
      continue
    }

    try {
      const r = await engine({
        mode: c.mode,
        literal: c.literal,
        ...(c.mechanisms ? { mechanisms: c.mechanisms } : {}),
        ...(c.adjacents ? { adjacents: c.adjacents } : {}),
        ...(c.contradictions ? { contradictions: c.contradictions } : {}),
        ...(c.sources ? { sources: c.sources } : {}),
        deep: opts.deep,
        auth: opts.auth,
        noIssues: false,
        budget: opts.deep ? 36 : 20,
        deadline: 55000,
      })

      const evalRes = evaluateCaseOutcome(c, r)
      const arxiv = (r.ledger || []).find((e) => e.source === 'arxiv')
      const pypi = (r.ledger || []).find((e) => e.source === 'pypi')
      const row = {
        id: c.id,
        quadrant: c.quadrant,
        mode: c.mode,
        ...evalRes,
        state: r.decision?.state,
        smallGemsCount: r.smallProjectGems?.length ?? 0,
        smallGems: (r.smallProjectGems || []).slice(0, 3).map((g) => `${g.fullName} (${g.stars}★)`),
        postmortemsCount: r.postmortems?.length ?? 0,
        arxivHealth: arxiv ? `${arxiv.ok}/${arxiv.calls}` : 'skip',
        pypiHealth: pypi ? `${pypi.ok}/${pypi.calls}` : 'skip',
        requests: r.cost?.requests ?? 0,
        elapsedMs: Date.now() - t0,
        top5: (r.repos || []).slice(0, 5).map((x) => `${x.fullName} (${x.stars}★)`),
      }
      results.push(row)
      console.log(
        `[${row.status.padEnd(12)}] ${c.id} (${c.quadrant}/${c.mode}) — state=${row.state} ok=${row.totalOk} gold=${row.goldHits.length}/${row.goldTotal} gems=${row.smallGemsCount} neg=${row.negHits.length} pm=${row.postmortemsCount} arxiv=${row.arxivHealth} pypi=${row.pypiHealth} req=${row.requests} ${row.elapsedMs}ms`
      )
    } catch (err) {
      results.push({ id: c.id, quadrant: c.quadrant, mode: c.mode, status: 'INCONCLUSIVE', passed: false, error: String(err?.message || err) })
      console.log(`[INCONCLUSIVE] ${c.id} (${c.quadrant}) — ${err?.message || err}`)
    }
  }

  const passCount = results.filter((r) => r.status === 'PASS').length
  const failCount = results.filter((r) => r.status === 'FAIL').length
  const incCount = results.filter((r) => r.status === 'INCONCLUSIVE').length
  console.log(`\nSummary (functional check, not retrieval accuracy): PASS: ${passCount} · FAIL: ${failCount} · INCONCLUSIVE: ${incCount}`)
  if (opts.out) {
    const outPath = resolve(opts.out)
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), summary: { pass: passCount, fail: failCount, inconclusive: incCount }, results }, null, 2), 'utf8')
    console.log(`Saved: ${outPath}`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}

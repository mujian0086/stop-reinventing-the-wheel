# SRTW discovery candidate

Find a product, a paper or an unfamiliar way to solve a problem. Node 20.11+ is sufficient. This branch keeps the v1 report format, the original shortlist and the existing decision rules. It adds a reading view under `discovery.version = 2`. A link is a lead. Verify that the implementation works for a concrete input before deciding to adopt it.

## Try it from a checkout

```sh
node bin/srtw.mjs scout --private -m "music discovery" -a "music recommendation" --sources hn,wiki,arxiv --discover --show-hn --wiki-lists --no-hop --no-issues --budget 5 --dry-run
```

Check each destination and query. After approval remove `--dry-run` and add `--out music.json --html music.html`. Render the saved record offline with `node bin/srtw.mjs render music.json --compact`. Use a fresh output path. The local desk offers the same controls. The original installed commands keep working. Use this checkout to test these changes.

- `--discover` shifts one available source to the first adjacent term when there is another search route. A source can lose its original term. Check the plan. This mode also disables the legacy deep scout's automatic extra vocabulary and upstream expansion. Use `--private --no-hop --no-issues` to minimize follow-ups.
- `--show-hn` adds a Show HN request for the first explicit mechanism. Include hn. `--wiki-lists` asks English Wikipedia for Comparison titles using the first adjacent term or mechanism. Include wiki. Each additional query consumes the same global request budget. Ordinary HN stories and Show HN overlap. A duplicate story contributes provenance only.
- First-pass `queryPlan` rows use planned, unassigned, skipped, failed, empty, cut or ok. A cut is a possible result cap. Empty describes that query alone. Inspect `requests`, `refusals` and `ledger` for the actual calls, including follow-ups. A plan does not reserve quota.
- For repository searches add local clues, e.g. `--object gltf --action simplify`. Supply the artifact and the operation separately. Eligible families with an explicit object match move up. In discovery mode one retrieval leader may move to third if it matches both facets and has multiple track identities. These signals do not establish independent support. The additional order gives stars no weight. Compare one small project and an established alternative against the same input.
- Up to five mixed leads appear first. The community view keeps a control and up to three matching launches or named destinations, then fills vacancies from the original order. Product links and discussion links are distinct. HTTPS, wording and dates are heuristics. A launch can be abandoned. A title or snippet can be misleading.
- Read the original text behind `phrases`. Choose two or three genuinely different expressions if warranted. Preview a separate run with approved public terms. The engine never submits these suggestions automatically. Legacy anchored terms remain in JSON.
- Inspect a named seed with `node bin/srtw.mjs unwrap owner/repo --private --sources github --no-issues --dry-run`. Optional `--sources github,hn --show-hn -m "public mechanism"` adds a separately scoped HN request. After approval inspect the README lines and topics. Relations are heuristics for explicit HTTPS links, with a source line on HEAD and a recorded README digest. Verify the direction. Another destination needs another approved request. No arbitrary website crawling.

## Include products outside SRTW

A host or a human may independently search an authorized regional directory, shop or web index. Put public results into a local brief and pass `--brief leads.json` to the scout example. No URL is fetched by this import. Opening a link contacts that site. Keep sensitive material out of URLs. Reports can include local constraints and imported data. Review them before sharing.

```json
{"external":[{"title":"Example catalog","url":"https://example.org/catalog","origin":"manual"}]}
```

Use up to 12 plain public HTTPS links without query strings or fragments. Origin is manual or host. Report native, followed, host and manual discoveries separately. Mark previously known items where possible. These local imports do not vote on adoption.

MCP clients use `srtw_plan` then `srtw_retrieve` with matching `discover`, `showHN`, `wikiLists`, `objects`, `actions` and `external`. The named seed tool is `srtw_unwrap` with `repos`. Preview seed-specific requests with the CLI. Full results live in structured content. Compact output has a 55-line limit.

## Verify

Run `node --test` offline. [Historical blind spots](../bench/real-blindspots.json) includes one reduced public replay and a manual checklist. The tests exercise the replay, migration wording, duplicate provenance, false lexical matches, privacy, budgets and output formats. Repeated examples are development data. For prospective evaluation seal unknown tasks and known items independently, compare at equal request and reading budgets, and have reviewers check actual fit without seeing the source of each candidate.

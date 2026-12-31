# Changelog

## 1.2.0

- Inspect unverified GitHub leads from adjacent searches in Markdown, compact output and MCP. Source and overall ranks stay visible without changing the shortlist or scoring.
- Import public X post references into offline lookup with `node bin/srtw.mjs lookup scan.json --x-inbox posts.json` or MCP `xInbox`. Supply an array of objects with `url`, `text` and optional `date` and `links`. SRTW does not search X or fetch those links.
- The Skill guides the calling AI through cross-domain analogies when key requirements remain unmet. The caller chooses search terms and checks original sources. Crossref titles are vocabulary clues only.

## 1.1.0

- Look up candidates and their sources in a saved report or a retained MCP search without new requests. Default retrieval and ranking are unchanged.
- Lookup withholds inconsistent README citations. CLI input-file errors omit local paths.

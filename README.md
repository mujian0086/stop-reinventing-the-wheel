# Stop Reinventing the Wheel (`prior-art-radar`)

**Find existing solutions before you build.** Multi-source prior-art search for AI coding agents and builders — CLI (`prior-art` / `srw`), zero-dependency MCP server (`prior-art-radar`), Agent Skill, and loopback browser workbench.

[中文上手](README.zh-CN.md) · [Open the offline microscopy case](examples/microscopy.html) · [Results & limitations](docs/RESULTS.md)

## From a 9-star repo to a TensorStore slice read

> **Goal**: "Read small 3D subvolumes from cloud microscopy data without downloading the whole dataset."

1. **Surface the hidden gem**: [`JaneliaSciComp/chunkmirage`](https://github.com/JaneliaSciComp/chunkmirage) (**9★**, BSD-3-Clause) surfaces ahead of mega-star giants and is highlighted under **Small-Project Gems (≤300★)** with trust signals (`non-fork`, license, active).
2. **Trace upstream dependencies (npm / PyPI / crates.io)**: `prior-art unwrap JaneliaSciComp/chunkmirage --deep` resolves `pyproject.toml` through PyPI (`Source`/`Repository` URLs prioritized over `Documentation`):
   - `numcodecs` → `zarr-developers/numcodecs`
   - `tensorstore` → `google/tensorstore`
   - `worldarray` → `JaneliaSciComp/worldarray`
   - Default `unwrap` Markdown shows imports/types (`L15`/`L22`/`L42` in `tensorstore_source.py`).
3. **Pin slice-read lines (read-only, never runs third-party code)**: `scout --brief examples/microscopy.json` and the offline case lock commit `8fd4a52dfb24...` and surface [`tensorstore_source.py#L150`](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L150).
4. **Decide with a falsifiable test**: benchmark a single in-chunk vs. cross-chunk slice read, check bytes downloaded and license fit before writing any custom storage engine.

> Language note: the workbench UI includes a live **EN / 中文** toggle, and CLI Markdown/Compact reports follow input language automatically (English input → English headings/labels; Chinese input → Chinese). Core `decide()` explanations remain bilingual-friendly/concise.

![Prior-Art Radar Workbench](docs/home.png)

## What It Does

Zero external npm dependencies (`"dependencies": {}`), Node.js >= 20.11 only:

1. **Reframe before searching**: strip UI/framework lock-in words, propose adjacent routes, and define non-negotiable `--need` constraints plus one falsifiable test.
2. **Multi-source retrieval + Small-Project Gems**: GitHub, Hacker News (plus `--deep` critique/postmortem search), arXiv (with broad-AND fallback linked to its actual request ID), Crossref, Wikipedia, npm, PyPI, and crates.io. All recommendations (including Small-Project Gems) obey hard `--license` / `--avoid` filters.
3. **Three-ecosystem dependency trace & pinned source sampling**: resolves npm, PyPI, and crates.io upstream GitHub repositories and inspects pinned 40-char Commit SHA source files statically.
4. **Evidence grading & dual-ranking cross-check**: distinguishes `source` / `mention` / `planned` / `caution` clauses from READMEs, keeps a challenger slot when pure retrieval order disagrees with requirement matching, and exports an offline review table (`review report.json notes.json`).
5. **Strict privacy & auth boundary**: default **anonymous** GET requests, `--dry-run` preview before sending anything, built-in secret/path detection, and `--private` mode. GitHub auth is **CLI `--auth` opt-in only** (never enabled by brief JSON, MCP, desk, or previews; Bearer token sent strictly to `api.github.com`).

![Prior-Art Radar Report](docs/report.png)

## Quickstart

### 1. Local Workbench (Browser UI)
Double-click [`Open Prior-Art Radar.cmd`](Open%20Prior-Art%20Radar.cmd) on Windows, or run:
```bash
node bin/prior-art.mjs desk --open
```

### 2. CLI (`prior-art`, `srw`, or `stop-reinventing-the-wheel`)
```bash
# Offline framing, demo & preview (zero network requests)
node bin/prior-art.mjs deanchor "Electron desktop whiteboard with multi-agent cards"
node bin/prior-art.mjs demo --out demo.json --html demo.html --template notes.json
node bin/prior-art.mjs scout --brief examples/microscopy.json --dry-run

# Live search (examples/microscopy.json already sets "deep": true)
node bin/prior-art.mjs scout --brief examples/microscopy.json --out scan.json --html scan.html

# Anonymous dependency + pinned source trace
node bin/prior-art.mjs unwrap JaneliaSciComp/chunkmirage --deep
```

### 3. Agent Skill & MCP Server
- Skill entry: [`skills/prior-art-radar/SKILL.md`](skills/prior-art-radar/SKILL.md)
- MCP server: `node bin/prior-art.mjs mcp` (server name `prior-art-radar`)
  - Tools: `prior_art_deanchor`, `prior_art_plan`, `prior_art_retrieve`, `prior_art_expand_terms`, `prior_art_unwrap`

## Verification

```bash
node --test                  # Offline unit & integration tests
node bench/replay.mjs        # Deterministic offline replay of microscopy case
node bench/run-eval.mjs      # 4-quadrant functional eval (PASS / FAIL / INCONCLUSIVE; optional --auth)
```

No search tool can guarantee 100% absence of prior art or auto-approve architecture. Always inspect primary source code, licenses, and test a real sample before adopting or building. See [docs/RESULTS.md](docs/RESULTS.md).

## Naming Map

| Surface | Name |
| :--- | :--- |
| GitHub Repository / Package | `stop-reinventing-the-wheel` |
| CLI Commands | `prior-art` (primary), `srw` (short), `stop-reinventing-the-wheel` (alias) |
| Skill / MCP Server | `prior-art-radar` |

## License

MIT

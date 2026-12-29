# Stop Reinventing the Wheel (SRTW)

**Run SRTW before building.** Find reusable projects and check the source lines behind their claims.

[中文说明](README.zh-CN.md) · [Full test results](docs/RESULTS.md)

**Discovery preview** · [Try the candidate](docs/DISCOVERY.md). Inspect products, discussions, papers and overlooked repositories together. Preview the public terms with `node bin/srtw.mjs scout --private -m "music discovery" -a "music recommendation" --sources hn,wiki --discover --show-hn --no-hop --budget 3 --dry-run` from this checkout. Remove `--dry-run` only after reviewing the destinations. The preview makes zero requests.

## The Problem

On my previous project, my AI and I spent round after round researching and kept concluding that nothing similar existed—so we started building from scratch. Once it was nearly working, I stumbled across several solid open-source projects doing the same thing.

Looking back, it wasn't that they didn't exist. My AI and I were stuck in the same vocabulary:

- I described the problem using the UI and terms I knew, the AI searched with those same words, and both of us missed the established terminology used in adjacent fields.
- Standard star-sorted search buries small, focused tools with 9 to 200 stars under giant repos.
- Titles and README blurbs don't tell you what actually works versus what's a wrapper, archived, or still on a roadmap.

So I built this small tool to surface existing solutions, small components, and primary source lines before writing code.

## How It Works

Zero dependencies (Node.js 20.11+ only), read-only (never executes third-party code), anonymous by default:

1. **Reframe before searching**: strip out UI or framework lock-in (e.g., "Electron desktop app"), keep the hard requirements, and map them to terms used in neighboring fields.
2. **Search across sources & spotlight small repos**: query GitHub, Hacker News, arXiv, Crossref, Wikipedia, npm, PyPI, and crates.io in one pass, and surface active, non-fork repos under 300★ separately so they aren't drowned out.
3. **Trace dependencies to source lines**: resolve upstream repos from npm / PyPI / crates.io manifests, pin a commit SHA, inspect relevant lines statically, and separate README mentions, source matches, planned items, and caveats.
4. **Preview before sending**: inspect the exact outbound queries and sources locally before any network request goes out; private ideas can stay local while only public mechanism terms are queried.

## How to Use

Clone the repo (Node.js 20.11+ required, no `npm install`):

```bash
git clone https://github.com/mujian0086/stop-reinventing-the-wheel.git
cd stop-reinventing-the-wheel
```

### 1. AI Coding Agents (Recommended)

Copy the entire [`skills/srtw/`](skills/srtw/) folder into your agent’s skills directory. Keep its name and include `scripts/` and `references/`.

| Agent | Default install path | Explicit invocation |
| --- | --- | --- |
| Codex | `~/.codex/skills/srtw/` | `$srtw` |
| Claude Code | `~/.claude/skills/srtw/` | `/srtw` |
| Antigravity | `~/.gemini/config/skills/srtw/` | `srtw` |

You can also ask “Run SRTW before building an offline editor. Preview public search terms first.” Automatic skill selection depends on your agent.

- **MCP Server**: stdio command `node bin/srtw.mjs mcp`
  - Server name: `srtw`
  - Tools: `srtw_deanchor` (reframe goal), `srtw_plan` (offline query preview), `srtw_retrieve` (multi-source search), `srtw_expand_terms` (term expansion), `srtw_unwrap` (dependency & source-line trace)

### 2. CLI (`srtw`)

For the short command, optionally run `npm install --global .` from the cloned repo, then try `srtw demo --compact` offline. The examples below use Node directly and need no installation.

```bash
# Reframe a goal locally (zero network requests)
node bin/srtw.mjs deanchor "Electron desktop whiteboard with multi-agent cards"

# Preview outbound queries first, then run
node bin/srtw.mjs scout --brief examples/microscopy.json --dry-run
node bin/srtw.mjs scout --brief examples/microscopy.json --out scan.json --html scan.html

# Trace dependencies and pinned source lines for a single repo
node bin/srtw.mjs unwrap JaneliaSciComp/chunkmirage --deep
```

### 3. Demo & Offline Preview (Optional)

The repo also includes a local browser workbench and an offline HTML case, mainly for demoing the workflow or viewing exported reports:

```bash
# Generate the offline example report (zero network)
node bin/srtw.mjs demo --html demo.html

# Or launch the local demo workbench (loopback only, EN / 中文 toggle)
node bin/srtw.mjs desk --open
```

You can also open [`examples/microscopy.html`](examples/microscopy.html) directly in a browser.

## Current Test Results

Live public API runs below (none of the queries contain target repo names):

| Plain-language goal | Result |
| :--- | :--- |
| Zoomable ancient-map viewer with smooth annotations *(in Chinese)* | Bridged to `deep zoom` + `image annotation` and found [`openseadragon-annotations`](https://github.com/emigre/openseadragon-annotations) (102★), [`ARTiledImageView`](https://github.com/dblock/ARTiledImageView) (233★), and [`deepzoom.py`](https://github.com/openzoom/deepzoom.py) (187★) in 6.8s. |
| Variable-width pen-pressure strokes exported as vector paths | Ranked [`perfect-freehand`](https://github.com/steveruizok/perfect-freehand) (5.9k★) #1 in 7.4s alongside [`paperjs-offset`](https://github.com/glenzli/paperjs-offset) (123★), avoiding the unrelated Rust LLVM binding `inkwell`. |
| Spaced-repetition flashcards that reschedule forgotten words | Found [`py-fsrs`](https://github.com/open-spaced-repetition/py-fsrs), [`fsrs4anki`](https://github.com/open-spaced-repetition/fsrs4anki), and [`ebisu.js`](https://github.com/fasiha/ebisu.js) (48★) in 6.7s. |
| Read small 3D microscopy regions from the cloud without downloading everything | Ranked the **9★** [`chunkmirage`](https://github.com/JaneliaSciComp/chunkmirage) #1, traced its Python dependency to [`google/tensorstore`](https://github.com/google/tensorstore), and pinned the slice-read source line statically. |
| Recover deleted file contents from the filename alone | Stopped locally with 0 network requests and flagged the constraint as infeasible. |
| Offline collaborative document editing with auto-merge | Surfaced real CRDT repos like `conclave` and `mute`, but missed `Automerge` and `Yjs` in that single pass. |

All 101 automated tests pass. A single public search pass can still miss repos—use it to pull primary leads before building, not as proof that nothing exists. Full logs are in [docs/RESULTS.md](docs/RESULTS.md).

<details>
<summary>Command aliases & local checks</summary>

- **GitHub repository**: `stop-reinventing-the-wheel`
- **CLI**: `srtw` (also `stop-reinventing-the-wheel`)
- **Skill / MCP**: `srtw`
- **Checks**: `node --test` (101 tests) · `node bench/replay.mjs` (offline replay) · `node bench/run-eval.mjs` (live eval, optional `--auth`)

</details>

## License

MIT

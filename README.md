# Stop Reinventing the Wheel (`prior-art-radar`)

[中文说明](README.zh-CN.md) · [Open the offline case](examples/microscopy.html) · [Full test results](docs/RESULTS.md)

## Why We Built This

This came straight from a mistake we made ourselves.

On our previous project, my AI and I researched for round after round and kept concluding that nothing similar existed. So we started building from scratch—only to stumble across several solid open-source projects after we were already deep into it. It wasn't that they didn't exist. **My AI and I were trapped inside the exact same words:**

- **Same vocabulary loop**: you describe the UI or label you know, the AI searches with those same words, and both of you miss what another field calls the problem.
- **Star-sorting hides small gems**: plenty of sharp tools solve the exact core problem with 9 to 200 stars, buried ten pages down.
- **READMEs blur promises and reality**: wrappers, archived repos, and roadmap items all look viable in a flat search list.

**Stop Reinventing the Wheel** is a lightweight prior-art radar you run before coding. It reframes your goal, searches across **GitHub, Hacker News, arXiv, Crossref, Wikipedia, npm, PyPI, and crates.io**, spotlights overlooked low-star components, and traces dependencies down to pinned source lines—so you can tell quickly whether to **reuse, compose, or actually build.**

![Prior-Art Radar Workbench](docs/home.png)

## What It Surfaces in Real Tests

Every row below comes from live public API runs (without putting target repo names in the query):

| Plain-language goal | Observed result |
| :--- | :--- |
| **"Zoomable ancient-map viewer with smooth annotations"** *(asked in Chinese)* | Bridged automatically to `deep zoom` + `image annotation` and surfaced [`openseadragon-annotations`](https://github.com/emigre/openseadragon-annotations) (102★), [`ARTiledImageView`](https://github.com/dblock/ARTiledImageView) (233★), and [`deepzoom.py`](https://github.com/openzoom/deepzoom.py) (187★) in 6.8s. |
| **"Variable-width pen-pressure strokes exported as vector paths"** | Ranked [`perfect-freehand`](https://github.com/steveruizok/perfect-freehand) (5.9k★) #1 in 7.4s alongside [`paperjs-offset`](https://github.com/glenzli/paperjs-offset) (123★), avoiding the unrelated Rust LLVM binding `inkwell`. |
| **"Spaced-repetition flashcards that reschedule forgotten words"** | Found [`py-fsrs`](https://github.com/open-spaced-repetition/py-fsrs), [`fsrs4anki`](https://github.com/open-spaced-repetition/fsrs4anki), and the lightweight [`ebisu.js`](https://github.com/fasiha/ebisu.js) (48★) in 6.7s. |
| **"Read small 3D microscopy regions from the cloud without downloading everything"** | Ranked the **9★** [`chunkmirage`](https://github.com/JaneliaSciComp/chunkmirage) #1, traced its Python dependency to [`google/tensorstore`](https://github.com/google/tensorstore), and pinned the slice-read source line statically. |
| **"Recover arbitrary deleted file contents from the filename alone"** | Stopped locally with 0 network requests and flagged the constraint as infeasible. |

> **Honest caveat**: a single search pass can still miss things. In our offline CRDT test, it returned real CRDT repos like `conclave` and `mute` but missed `Automerge` and `Yjs` on that single pass. Treat results as **verifiable primary leads**, never a 100% absence guarantee. Full details are in [docs/RESULTS.md](docs/RESULTS.md).

## What Makes It Different

1. **Reframe before searching**: strip UI/framework lock-in, lock down hard requirements, and surface adjacent-field leads.
2. **Spotlight small real components**: separate active, non-fork repos **≤300★** with license and recency signals so they aren't drowned out by 40k★ giants.
3. **Trace dependencies & source lines, read-only**: resolve upstream repos across npm / PyPI / crates.io, pin a commit SHA, and separate README mentions, planned items, and caveats.
4. **Zero dependencies, anonymous by default**: Node.js 20.11+ only, no `npm install`. Preview outbound queries before sending; never executes third-party code.

## Three Ways to Use It

### Quick Install (Zero Dependencies)
```bash
git clone https://github.com/mujian0086/stop-reinventing-the-wheel.git
cd stop-reinventing-the-wheel
# Requires Node.js 20.11+. No npm install needed.
```

### 1. Local Browser Workbench
Double-click [`Open Prior-Art Radar.cmd`](Open%20Prior-Art%20Radar.cmd) on Windows, or run:
```bash
# Launch the local workbench (loopback only, EN / 中文 toggle in top bar)
node bin/prior-art.mjs desk --open

# Or generate & inspect the offline case with zero network access
node bin/prior-art.mjs demo --html demo.html
```
You can also open [`examples/microscopy.html`](examples/microscopy.html) directly in any browser.

### 2. CLI (`prior-art` / `srw`)
```bash
# Reframe locally (zero network requests)
node bin/prior-art.mjs deanchor "Electron desktop whiteboard with multi-agent cards"

# Preview outbound plan, then run
node bin/prior-art.mjs scout --brief examples/microscopy.json --dry-run
node bin/prior-art.mjs scout --brief examples/microscopy.json --out scan.json --html scan.html

# Trace dependencies and pinned source lines for one repo
node bin/prior-art.mjs unwrap JaneliaSciComp/chunkmirage --deep
```

### 3. Agent Skill & MCP Server
- **Agent Skill**: [`skills/prior-art-radar/SKILL.md`](skills/prior-art-radar/SKILL.md)
- **MCP Server**: `node bin/prior-art.mjs mcp` (server `prior-art-radar`; tools: `prior_art_deanchor`, `prior_art_plan`, `prior_art_retrieve`, `prior_art_expand_terms`, `prior_art_unwrap`)

---

<details>
<summary>Naming map & local checks</summary>

- **GitHub repository**: `stop-reinventing-the-wheel`
- **CLI commands**: `prior-art` (primary), `srw` (short), `stop-reinventing-the-wheel` (alias)
- **Skill / MCP**: `prior-art-radar`
- **Checks**: `node --test` (101 tests) · `node bench/replay.mjs` (offline replay) · `node bench/run-eval.mjs` (live eval, optional `--auth`)

</details>

## License

MIT

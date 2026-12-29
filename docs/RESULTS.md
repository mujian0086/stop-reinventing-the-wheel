# Verification Results & Honest Limitations (`v1.0.0`)

This release candidate (`stop-reinventing-the-wheel` v1.0.0 / `prior-art-radar` v1.0.0) merges the pinned-source tracing, requirement evidence grading, privacy preview, and loopback workbench architecture with multi-ecosystem dependency resolution (`npm` / `PyPI` / `crates.io`), Small-Project Gems (`≤300★`), arXiv broad-AND fallback, `--deep` HN critique search, and explicit CLI `--auth` opt-in.

All functional checks below are **reproducible engineering checks**, **not** statistical retrieval accuracy claims.

## Offline Verification (Zero Network)

- **Unit & integration tests (`node --test`)**: **101/101 passing** (includes regressions for brief `auth:true` rejection, preview credential isolation, MCP/desk auth refusal, 3-state `PASS`/`FAIL`/`INCONCLUSIVE` evaluation including empty HTTP-200 negative traps, source-aware `PAIR` vs `VERIFY` gating, English-input Markdown/Compact output, bidirectional `EN ↔ 中文` workbench switch preserving all settings while invalidating stale confirmation and keeping outbound terms/sources identical, hard `--license`/`--avoid` enforcement on Small-Project Gems, arXiv fallback request ID attribution, PyPI `Source`/`Repository` URL priority, and safe HTML rendering).
- **Offline microscopy replay (`node bench/replay.mjs`)**: **passing** (45 public leads, `JaneliaSciComp/chunkmirage` ranked #1, pinned commit `8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d`, `tensorstore_source.py#L150`, `VERIFY`, unsigned notes `HOLD`, zero live calls).
- **CLI / MCP / Desk smoke checks**:
  - `node bin/prior-art.mjs deanchor ...`: exit 0, offline.
  - `node bin/prior-art.mjs demo ...`: exit 0, offline.
  - `node bin/prior-art.mjs scout --brief examples/microscopy.json --dry-run`: exit 0, zero network, `authSource: anonymous`.
  - `node bin/prior-art.mjs mcp`: `serverInfo` = `prior-art-radar 1.0.0`, 5 tools, `prior_art_plan` makes 0 requests, `auth:true` rejected (`isError: true`).
  - Loopback desk: serves `PyPI` and `crates.io` toggles, rejects `input.auth:true` (`HTTP 400`), accepts valid preview plan (`HTTP 200`).

## Live Public Checks (2026-12-30, Node v26.13.0 on Windows)

- **Documented README brief run** (`node bin/prior-art.mjs scout --brief examples/microscopy.json --out ... --html ...`, `"deep": true` inside brief JSON, anonymous): exit 0.
- **Anonymous dependency + pinned source unwrap** (`node bin/prior-art.mjs unwrap JaneliaSciComp/chunkmirage --deep --compact`): exit 0 in **6.1s** (`github 10/10`, `pypi 4/4`). Resolved `numcodecs → zarr-developers/numcodecs`, `tensorstore → google/tensorstore`, `worldarray → JaneliaSciComp/worldarray`, and pinned commit `8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d` lines in `tensorstore_source.py`.
- **Same-version 4-quadrant functional eval** (`node bench/run-eval.mjs --auth`): **`PASS: 8 · FAIL: 1 · INCONCLUSIVE: 0`** (functional check, not retrieval accuracy):
  - **PASS**: `V` (`1/2`, 6 gems), `D` (`2/3`, 6 gems), `E` (`2/3`, 3 gems), `B` (`1/3`, 4 gems), `ZH1` (`2/3`, 5 gems), `TRAP1` (`ok=11`, `neg=0`), `PRIV1` (`ok=6`, zero cross-source leak), `BOUND1` (`INFEASIBLE`, 0 requests).
  - **FAIL (kept honestly)**: `C` (offline CRDT) returned real CRDT projects (`ok=14`, 6 gems, 0 negative hits) but missed the 3 preset gold repos (`automerge/automerge`, `loro-dev/loro`, `yjs/yjs`) in a single-pass search.
  - **arXiv HTTP health across all online cases**: `9/9` HTTP 200 (0 timeouts, 0 HTTP 429s).

## Prior Baseline Note

An earlier unmerged snapshot (`5a8c049`) recorded **7/9** initially and **8/9** after adjusting the Chinese `deep zoom` mapping (`无限放大|古地图`). Neither figure represents universal retrieval accuracy; both are single-run functional snapshots affected by GitHub search pagination and API ranking drift.

## Known Limitations

- Single-pass GitHub search is capped per page; small or fast-moving repos can still be missed without refined terms or `--anchor`.
- Static text/source matching verifies location clues only — never runtime behavior, performance, security, or legal license compatibility.
- Anonymous public APIs enforce strict rate limits; pass `--auth` explicitly on CLI only when needed.
- CI workflow template is included at [`docs/ci-workflow.yml`](ci-workflow.yml) (move to `.github/workflows/ci.yml` to enable GitHub Actions for `node --test` and `node bench/replay.mjs` on Linux and Windows, Node 20 & 22).

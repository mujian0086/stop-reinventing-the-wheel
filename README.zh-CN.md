# Stop Reinventing the Wheel（`prior-art-radar`）

**动工前先搜一搜，别再重复造轮子。** 面向 AI 编程助手与开发者的多源先例检索器——提供 CLI（`prior-art` / `srw`）、零依赖原生 MCP 服务（`prior-art-radar`）、Agent Skill 以及本机浏览器工作台。

[English README](README.md) · [离线打开显微数据实录](examples/microscopy.html) · [实测与边界说明](docs/RESULTS.md)

## 从一个 9 星项目，追到 Google TensorStore 的切片读取

> **原始需求**：「云端三维显微数据只读一小块，不拉全量。」

1. **捞出被大仓淹没的小项目**：[`JaneliaSciComp/chunkmirage`](https://github.com/JaneliaSciComp/chunkmirage)（**9★**，BSD-3-Clause）排到前列，并在 **低星真组件（≤300★）** 里标出 `non-fork`、许可和活跃状态。
2. **顺藤摸瓜追到上游核心库**：`prior-art unwrap JaneliaSciComp/chunkmirage --deep` 通过 PyPI（优先读取 `Source`/`Repository`，避免误取 `Documentation`）追出：
   - `numcodecs` → `zarr-developers/numcodecs`
   - `tensorstore` → `google/tensorstore`
   - `worldarray` → `JaneliaSciComp/worldarray`
   - 默认 `unwrap` 输出展示 `tensorstore_source.py` 导入与类型行（`L15`/`L22`/`L42`）。
3. **锁定提交号定位切片源码行（绝不运行第三方代码）**：`scout --brief examples/microscopy.json` 与离线案例固定到 `8fd4a52dfb24...`，定位 [`tensorstore_source.py#L150`](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L150)。
4. **用最小样本做复用决策**：对比块内与跨块读取的字节数、请求数与许可是否匹配，再决定直接复用还是补缺口。

> 语言说明：工作台与离线报告支持右上角一键 **EN / 中文** 切换；CLI Markdown/Compact 报告自动跟随输入语言（英文输入输出英文标题与状态词，中文输入输出中文）。

## 核心能力

需要 **Node.js >= 20.11**，零第三方依赖，无需 `npm install`：

1. **先拆需求，再查东西**：剥离界面/框架执念，列出相邻领域思路、硬条件（`--need`）和一条最小推翻实验。
2. **多源检索 + 低星真组件（≤300★）**：GitHub、Hacker News（`--deep` 追加踩坑与复盘）、arXiv（无结果自动宽泛 AND 回退并正确标注实际请求 ID）、Crossref、Wikipedia、npm、PyPI、crates.io；**所有推荐（含低星精品榜）严格遵守 `--license` / `--avoid` 硬性筛选**。
3. **跨生态依赖追溯 + 锁 Commit 源码抽样**：支持 npm / PyPI / crates.io 反查与 40 位提交号静态代码行提取。
4. **证据分层 + 双排序交叉复核**：区分 `源码匹配 / 文档提及 / 计划中 / 需核对上下文`，在 Top 3 保留双排序挑战位，支持导出并在网页中复核实测表。
5. **默认匿名、认证严格收口**：默认匿名 GET，先 `--dry-run` 预览外发清单，支持 `--private` 与敏感词拦截；GitHub 认证**仅接受用户显式传 `--auth`**（需求 JSON、MCP、本机工作台及预览均禁止开启或读取凭据，令牌仅发往 `api.github.com`）。

## 快速上手

- **Windows 本机工作台**：双击 [`Open Prior-Art Radar.cmd`](Open%20Prior-Art%20Radar.cmd)，或运行 `node bin/prior-art.mjs desk --open`。
- **CLI 命令**（已挂载 `prior-art`、`srw`、`stop-reinventing-the-wheel`）：

```powershell
# 完全离线：拆解需求 / 跑内置演示 / 预览外发计划
node bin/prior-art.mjs deanchor "Electron 桌面白板和多智能体卡片"
node bin/prior-art.mjs demo --out demo.json --html demo.html --template notes.json
node bin/prior-art.mjs scout --brief examples/microscopy.json --dry-run

# 联网深查（examples/microscopy.json 已内置 "deep": true，无需重复加参数）
node bin/prior-art.mjs scout --brief examples/microscopy.json --out scan.json --html scan.html

# 匿名拆仓 + 锁定提交号源码追踪
node bin/prior-art.mjs unwrap JaneliaSciComp/chunkmirage --deep
```

- **Agent Skill / MCP**：技能入口 [`skills/prior-art-radar/SKILL.md`](skills/prior-art-radar/SKILL.md)；MCP 入口 `node bin/prior-art.mjs mcp`（工具：`prior_art_deanchor`、`prior_art_plan`、`prior_art_retrieve`、`prior_art_expand_terms`、`prior_art_unwrap`）。

## 离线自检与评测

```powershell
node --test                # 全量离线单测与集成测试
node bench/replay.mjs      # 显微数据案例离线回放
node bench/run-eval.mjs    # 4 象限功能评测（区分 PASS / FAIL / INCONCLUSIVE，可选 --auth）
```

> 诚实边界：评测结果是功能检查记录，**不能宣传为检索准确率**。任何工具都无法保证 100% 穷尽全网先例或自动批准架构选型；采纳或自研前请务必核对一手源码、许可与真实样本。

## 命名映射

| 入口 | 名称 |
| :--- | :--- |
| GitHub 仓库 / 包名 | `stop-reinventing-the-wheel` |
| CLI 命令 | `prior-art`（主名）、`srw`（缩写）、`stop-reinventing-the-wheel`（兜底别名） |
| Skill / MCP | `prior-art-radar` |

# Stop Reinventing the Wheel（`prior-art-radar`）

[English](README.md) · [离线查看案例网页](examples/microscopy.html) · [完整实测记录](docs/RESULTS.md)

## 为什么做这个工具

这件事源于我们自己踩过的一次坑。

做前一个项目时，我和 AI 一起搜了好久、做了好多轮调研，反复确认“市面上应该没有同类产品”，于是开始埋头自己写。结果快做成型的时候，偶然刷到几个已经做得相当不错的开源项目——原来并不是它们不存在，而是**我和 AI 一起困在了同一套词里**：

- **用大白话互搜，越搜越偏**：你只描述自己熟悉的界面或叫法，AI 顺着你的词去搜，双方一起错过另一个领域的标准术语，最后得出“没有现成方案”的错觉。
- **按 Star 排序，埋没了小而准的组件**：不少真正把关键难题解透的项目只有几颗到几百颗星，平时很难浮出水面。
- **只看简介和标题，分不清能不能用**：高星仓库里也有套壳、已归档或 README 还在画饼的方案，光靠列表看不出来。

**Stop Reinventing the Wheel** 是装在动工前的一道先例雷达：先帮你跳出原有措辞、跨 **GitHub、Hacker News、arXiv、Crossref、Wikipedia、npm、PyPI、crates.io** 一起查，把被淹没的低星好项目捞出来，并顺着依赖追到真正的源码行——让你快速判断：**直接复用、组合借力，还是确实值得自己写。**

![桌面工作台](docs/home.png)

## 真实测试里，它能帮你捞出什么？

以下均为公开接口实测结果（未把参考仓名放进查询词）：

| 你用大白话提的需求 | 实测结果 |
| :--- | :--- |
| **“我想做一个能无限放大不卡顿的古地图标注浏览器”** | 自动跳过中文字面，换用 `deep zoom` + `image annotation` 检索，6.8 秒捞出 [`openseadragon-annotations`](https://github.com/emigre/openseadragon-annotations)（102★）、[`ARTiledImageView`](https://github.com/dblock/ARTiledImageView)（233★）和 [`deepzoom.py`](https://github.com/openzoom/deepzoom.py)（187★）。 |
| **“手写笔按轻重画出粗细，导出矢量线”** | 7.4 秒把 [`perfect-freehand`](https://github.com/steveruizok/perfect-freehand)（5.9k★）排到第 1，同时带出 [`paperjs-offset`](https://github.com/glenzli/paperjs-offset)（123★）等小组件，避开同名撞车的 Rust LLVM 库 `inkwell`。 |
| **“背单词忘了就提前复习，记住的晚点再来”** | 6.7 秒直接命中 [`py-fsrs`](https://github.com/open-spaced-repetition/py-fsrs)、[`fsrs4anki`](https://github.com/open-spaced-repetition/fsrs4anki) 以及 48★ 轻量库 [`ebisu.js`](https://github.com/fasiha/ebisu.js)。 |
| **“大体积三维显微数据只读一小块，不拉全量”** | 排第 1 的是只有 **9★** 的 [`chunkmirage`](https://github.com/JaneliaSciComp/chunkmirage)；继续顺着 Python 依赖追出底层引擎 [`google/tensorstore`](https://github.com/google/tensorstore)，并静态定位到实际读切片的源码行。 |
| **“只凭文件名，把彻底删掉的文件原文还原出来”** | 0 次联网直接拦住，提示条件本身不可行，不硬凑假方案。 |

> **也说实话**：单轮搜索一样会漏。比如在“多人离线编辑自动合并”测试里，它找到了 `conclave`、`mute` 等真实 CRDT 项目，但没在一轮内命中 `Automerge` 或 `Yjs`。它给的是**可核验的一手线索**，不是 100% 穷尽保证。完整测试与边界见 [docs/RESULTS.md](docs/RESULTS.md)。

## 和普通搜索有什么不一样

1. **先拆需求，再查东西**：剥掉“做个 Electron / 网页看板”这类外壳执念，先明确不可妥协的硬条件，再从相邻行业找思路。
2. **让低星真组件被看见**：单列 **≤300★ 活跃非 Fork 小项目**，标出许可与近期活跃状态，不再被几万星大仓盖死。
3. **追到依赖与源码行，只看不执行**：自动反查 npm / PyPI / crates.io 上游仓库，锁定提交号静态定位关键代码，把“文档提及”“计划中”“不支持”分开标清。
4. **零依赖、默认匿名**：只需 Node.js 20.11+，不装任何第三方包；外发查询先预览再发，不运行第三方代码。

## 三种用法

### 下载与准备（零依赖）
```bash
git clone https://github.com/mujian0086/stop-reinventing-the-wheel.git
cd stop-reinventing-the-wheel
# 需要 Node.js 20.11+，无需执行 npm install
```

### 1. 浏览器工作台（适合人直接用）
Windows 双击 [`Open Prior-Art Radar.cmd`](Open%20Prior-Art%20Radar.cmd)，或运行：
```bash
# 启动本机工作台（仅限本机回环，右上角一键切换 EN / 中文）
node bin/prior-art.mjs desk --open

# 或者全程离线生成并打开示例报告
node bin/prior-art.mjs demo --html demo.html
```
也可以直接用浏览器打开仓库里的 [`examples/microscopy.html`](examples/microscopy.html)。

### 2. 命令行（`prior-art` / `srw`）
```bash
# 本地拆解想法（不联网）
node bin/prior-art.mjs deanchor "Electron 桌面白板和多智能体卡片"

# 预览外发计划，确认后再联网检索
node bin/prior-art.mjs scout --brief examples/microscopy.json --dry-run
node bin/prior-art.mjs scout --brief examples/microscopy.json --out scan.json --html scan.html

# 拆解单个仓库的依赖链与源码线索
node bin/prior-art.mjs unwrap JaneliaSciComp/chunkmirage --deep
```

### 3. 接进你的 AI 编程助手（Skill / MCP）
- **Agent Skill**：[`skills/prior-art-radar/SKILL.md`](skills/prior-art-radar/SKILL.md)
- **MCP 服务**：运行 `node bin/prior-art.mjs mcp`（服务名 `prior-art-radar`，工具：`prior_art_deanchor`、`prior_art_plan`、`prior_art_retrieve`、`prior_art_expand_terms`、`prior_art_unwrap`）

---

<details>
<summary>命名映射与本地自检</summary>

- **GitHub 仓库**：`stop-reinventing-the-wheel`
- **CLI 命令**：`prior-art`（缩写 `srw`，兜底别名 `stop-reinventing-the-wheel`）
- **Skill / MCP**：`prior-art-radar`
- **本地验证**：`node --test`（101 项测试） · `node bench/replay.mjs`（离线回放） · `node bench/run-eval.mjs`（公开评测，可选 `--auth`）

</details>

## License

MIT

# Stop Reinventing the Wheel（SRTW）

**动手前，先用 SRTW 查轮子。** 找到可复用的项目，直接核对实现它的源码。

[English](README.md) · [完整测试记录](docs/RESULTS.md)

**[发现模式候选版](docs/DISCOVERY.md)** 把产品原址、讨论、论文和低星仓库放在一起复查。在本分支目录运行 `node bin/srtw.mjs scout --private -m "music discovery" -a "music recommendation" --sources hn,wiki --discover --show-hn --no-hop --budget 3 --dry-run`，先查看三个公开请求，确认后去掉 `--dry-run` 才会联网。用 `--object` 标出要处理的对象，`--action` 标出动作，两者只参与本地排序。下一轮需另选公开词、重新预览。

## 遇到了什么情况

做上一个项目时，我和 AI 一起搜了好久、做了好几轮调研，反复确认“市面上应该没有同类项目”，才决定自己从头写。结果快做成型时，偶然刷到好几个已经做得挺不错的开源项目。

后来复盘，并不是那些项目不存在，而是我和 AI 困在了同一套说法里：

- 我用自己熟悉的界面和叫法描述需求，AI 顺着这套词去搜，两边一起错过了其他领域里早已成熟的标准叫法。
- 常规搜索按 Star 排，不少把核心问题解得很干净的小项目只有几颗到几百颗星，根本翻不到。
- 光看仓库简介和标题，分不清哪些是真可用，哪些只是套壳、已停更，或者 README 里写着“未来计划”。

所以做了这个小工具，试着在动工前先把现有的方案、组件和源码线索理清楚。

## 原理

工具本身零依赖（只需要 Node.js 20.11+），不运行第三方代码，默认匿名查询，整体分四步：

1. **先拆需求，跳出原话**：把具体外壳（比如“做个 Electron 客户端”或某种界面形态）先剥离，保留不能妥协的硬条件，再映射到相邻领域的常用术语去查。
2. **多源一起查，单捞低星项目**：同时检索 GitHub、Hacker News、arXiv、Crossref、Wikipedia、npm、PyPI、crates.io，并把活跃、非 Fork、≤300★ 的小项目单独列出来，避免被高星大仓盖住。
3. **顺着依赖追到源码行**：自动反查 npm / PyPI / crates.io 对应的上游仓库，锁定提交号静态读取关键代码行，把“文档提及”“源码命中”“计划中”“有冲突”分开标出来。
4. **先预览再外发**：联网前先列出实际会发出去的查询词和来源；涉及私密想法时可以只发公开机制词，原句不离开本机。

## 怎么用

先拉取仓库（无需 `npm install`，只要 Node.js 20.11+）：

```bash
git clone https://github.com/mujian0086/stop-reinventing-the-wheel.git
cd stop-reinventing-the-wheel
```

### 1. 接进 AI 编程助手（推荐）

把 [`skills/srtw/`](skills/srtw/) 整个目录复制到对应的技能目录，保留原名和其中的 `scripts/`、`references/`。

| 助手 | 默认安装路径 | 显式调用 |
| --- | --- | --- |
| Codex | `~/.codex/skills/srtw/` | `$srtw` |
| Claude Code | `~/.claude/skills/srtw/` | `/srtw` |
| Antigravity | `~/.gemini/config/skills/srtw/` | `srtw` |

也可以直接说「用 SRTW 先查轮子，我想做离线编辑器。先预览准备公开的搜索词。」能否自动选中技能取决于助手。

- **MCP 服务**：配置 stdio 启动命令 `node bin/srtw.mjs mcp`
  - 服务名：`srtw`
  - 提供工具：`srtw_deanchor`（拆解需求）、`srtw_plan`（离线预览查询词）、`srtw_retrieve`（多源检索）、`srtw_expand_terms`（扩展术语）、`srtw_unwrap`（拆解单仓依赖与源码行）

### 2. 命令行（`srtw`）

想用短命令，可在克隆的仓库根目录执行 `npm install --global .`，再用 `srtw demo --compact` 离线试跑。下面的示例直接使用 Node，无需安装。

```bash
# 本地拆解需求（不联网）
node bin/srtw.mjs deanchor "Electron 桌面白板和多智能体卡片"

# 先预览外发词和来源（不联网），确认后再查
node bin/srtw.mjs scout --brief examples/microscopy.json --dry-run
node bin/srtw.mjs scout --brief examples/microscopy.json --out scan.json --html scan.html

# 拆解单个仓库的依赖链并定位源码行
node bin/srtw.mjs unwrap JaneliaSciComp/chunkmirage --deep
```

### 3. 演示与离线预览（可选）

仓库附带一个本机网页工作台和离线报告示例，主要用来演示流程或把结果导出成静态页面查看：

```bash
# 全程离线生成一份示例报告
node bin/srtw.mjs demo --html demo.html

# 或者启动本机演示工作台（仅回环访问，支持中英文切换）
node bin/srtw.mjs desk --open
```

也可以直接打开仓库里已生成的 [`examples/microscopy.html`](examples/microscopy.html)。

## 目前实测情况

下面是公开接口下的几组实际测试（查询词里都不带目标仓库名）：

| 输入的自然语言需求 | 实际结果 |
| :--- | :--- |
| 无限放大不卡顿的古地图标注浏览器 | 自动跳出中文字面，换用 `deep zoom` + `image annotation`，6.8 秒找到 [`openseadragon-annotations`](https://github.com/emigre/openseadragon-annotations)（102★）、[`ARTiledImageView`](https://github.com/dblock/ARTiledImageView)（233★）和 [`deepzoom.py`](https://github.com/openzoom/deepzoom.py)（187★）。 |
| 手写笔按压出粗细并导出矢量路径 | 7.4 秒把 [`perfect-freehand`](https://github.com/steveruizok/perfect-freehand)（5.9k★）排在第 1，同时带出 [`paperjs-offset`](https://github.com/glenzli/paperjs-offset)（123★），避开同名的 Rust LLVM 库 `inkwell`。 |
| 背单词忘了提前复习、记住的延后 | 6.7 秒命中 [`py-fsrs`](https://github.com/open-spaced-repetition/py-fsrs)、[`fsrs4anki`](https://github.com/open-spaced-repetition/fsrs4anki) 以及 48★ 轻量库 [`ebisu.js`](https://github.com/fasiha/ebisu.js)。 |
| 云端三维显微数据只读一小块，不拉全量 | 只有 **9★** 的 [`chunkmirage`](https://github.com/JaneliaSciComp/chunkmirage) 排在第 1；进一步查依赖追出 [`google/tensorstore`](https://github.com/google/tensorstore)，静态定位到切片读取源码行。 |
| 只凭文件名还原已彻底删除的文件内容 | 0 次联网，直接提示条件不可行并中止。 |
| 两人离线编辑同一文档，重连自动合并 | 捞出 `conclave`、`mute` 等真实 CRDT 仓库，但这一轮里漏掉了 `Automerge` 和 `Yjs`。 |

目前自动测试 101 项全部通过，单轮公开检索仍有漏查可能，适合作为开工前的一手线索排查工具，不能当作“全网一定没有同类”的证明。完整记录见 [docs/RESULTS.md](docs/RESULTS.md)。

<details>
<summary>命令别名与本地自检</summary>

- **仓库名**：`stop-reinventing-the-wheel`
- **CLI 命令**：`srtw`（兼容 `stop-reinventing-the-wheel`）
- **Skill / MCP**：`srtw`
- **自检命令**：`node --test`（101 项测试） · `node bench/replay.mjs`（离线回放） · `node bench/run-eval.mjs`（公开评测，可选 `--auth`）

</details>

## License

MIT

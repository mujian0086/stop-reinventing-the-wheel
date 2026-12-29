# Prior-Art Radar · 选型记录

> 离线实录 · 旧版 45 个候选重排，加读 1 份 README 和固定提交下的 2 份源码。节选已缩短，未运行第三方代码。

**需求** 云端三维显微数据只读一小块，不拉全量

## 先核实未解决的条件

JaneliaSciComp/chunkmirage 有相关线索，仍缺少可复查的完整适配证据。

**下一步** 取最小真实样本，验证「按切片只读选区」。记录版本、输入、实测结果和可复查位置。

**重新考虑的条件** 换方案前先找一条足以推翻首选的直接证据。

## 先读这几项

### 1. [JaneliaSciComp/chunkmirage](https://github.com/JaneliaSciComp/chunkmirage) · BSD-3-Clause

Serve virtual chunked arrays \(Zarr, N5, precomputed\) over HTTP: each chunk computed on request by a pipeline you can edit live.

- 多维分块 · 正文提及 · [原文 L9](https://github.com/JaneliaSciComp/chunkmirage/blob/HEAD/README.md?plain=1#L9) on disk. Each chunk is computed when a viewer
- 对象存储 · 正文提及 · [原文 L10](https://github.com/JaneliaSciComp/chunkmirage/blob/HEAD/README.md?plain=1#L10) source \(zarr, N5, precomputed, HDF5, GeoTIFF; local, S3, GCS
- 按切片只读选区 · 源码匹配 · [原文 L150](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L150) return self.\_decoded\(self.store\[box.slices\(\)\].read\(\).result\(\)\)

### 2. [pangeo-data/rechunker](https://github.com/pangeo-data/rechunker) · MIT

Disk-to-disk chunk transformation for chunked arrays.

- 多维分块 · 摘要线索
- 对象存储 · 缺证
- 按切片只读选区 · 缺证

### 3. [openweathermap/deker](https://github.com/openweathermap/deker) · GPL-3.0

Multidimensional arrays storage engine

- 多维分块 · 摘要线索
- 对象存储 · 缺证
- 按切片只读选区 · 缺证

### 4. [portugueslab/split\_dataset](https://github.com/portugueslab/split_dataset) · Other

A minimal package for saving and reading large HDF5-based chunked arrays.

注意 超过两年未推送，核实维护状态

- 多维分块 · 摘要线索
- 对象存储 · 缺证
- 按切片只读选区 · 缺证

### 5. [artnum/chunk-array](https://github.com/artnum/chunk-array) · MIT

A chunked array implementation

- 多维分块 · 摘要线索
- 对象存储 · 缺证
- 按切片只读选区 · 缺证

## 换一种解法

只拿到指定区域的多维数据

- **省掉界面** 先用文件或现成命令演示一条从输入到输出的完整路径。能完成就暂缓造新界面。
- **检查标准** 用 OME-Zarr 核对输入输出。二维瓦片可能丢失深度轴、时间轴或通道信息。
- **跨到邻域** 遥感影像和数字病理。先定位比例尺和坐标，再把选区映射为少数数据块。
- **试着推翻** 同一份数据各读一个块内选区和跨块选区，核对坐标、数值、请求数、下载字节和峰值内存。若仍下载全量，淘汰这条路线。
- [OME-Zarr](https://ngff.openmicroscopy.org/specifications/index.html) · multiscale array · 二维瓦片可能丢失深度轴、时间轴或通道信息。
固定条件　多维分块 / 对象存储 / 按切片只读选区
可补查　multiscale array / microscopy / multidimensional array / chunked storage / object storage
本机规则提出的假设，尚未检索。指定接口、平台或框架若是硬约束，请单独列为条件。

## 可补查的词

- chunked arrays fiji · [fiji microscopy n5 napari neuroglancer ome-zarr zarr](https://github.com/JaneliaSciComp/chunkmirage)
- chunked arrays microscopy · [fiji microscopy n5 napari neuroglancer ome-zarr zarr](https://github.com/JaneliaSciComp/chunkmirage)
- chunked arrays napari · [fiji microscopy n5 napari neuroglancer ome-zarr zarr](https://github.com/JaneliaSciComp/chunkmirage)
- chunked arrays neuroglancer · [fiji microscopy n5 napari neuroglancer ome-zarr zarr](https://github.com/JaneliaSciComp/chunkmirage)

## 源码线索 · JaneliaSciComp/chunkmirage

已抽样 2 个文件 · 8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d

- [tensorstore 导入 L15](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L15) [类型 L22](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L22) / [类型 L42](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L42) 
- [numpy 导入 L14](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L14) [类型 L139](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L139) / [类型 L149](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L149) [疑似使用 L78](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L78) / [疑似使用 L79](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L79) / [疑似使用 L98](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L98) / [疑似使用 L141](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L141)
- [worldarray 导入 L16](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L16) [类型 L31](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L31) / [类型 L36](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L36) [疑似使用 L28](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L28) / [疑似使用 L33](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L33) / [疑似使用 L46](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L46) / [疑似使用 L54](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L54)
- [src/chunkmirage/sources/tensorstore\_source.py L150](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L150) return self.\_decoded\(self.store\[box.slices\(\)\].read\(\).result\(\)\)
- [src/chunkmirage/sources/tensorstore\_source.py L153](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/src/chunkmirage/sources/tensorstore_source.py#L153) return self.\_decoded\(await self.store\[box.slices\(\)\].read\(\)\)
- [web/engine/src/chunks.ts L12](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/web/engine/src/chunks.ts#L12) let moving: Image, reader: RegionReader, fixedLevels: LevelGrid\[\], chunkShape: number\[\], Typed
- [web/engine/src/chunks.ts L65](https://github.com/JaneliaSciComp/chunkmirage/blob/8fd4a52dfb24d0ad5e64b5219dc06c8a9d5cf95d/web/engine/src/chunks.ts#L65) function fieldChunk\(grid: ControlGrid, fl: LevelGrid, start: number\[\], size: number\[\]\): ArrayB
静态文本抽样。导入与疑似调用只用于定位，未经运行验证。

## 值得关注的低星真组件 (≤300★)

- [JaneliaSciComp/chunkmirage](https://github.com/JaneliaSciComp/chunkmirage) · 9★ · BSD-3-Clause · 2026-12-18 · non-fork, BSD-3-Clause, active — Serve virtual chunked arrays \(Zarr, N5, precomputed\) over HTTP: each chunk computed on r
- [pangeo-data/rechunker](https://github.com/pangeo-data/rechunker) · 182★ · MIT · 2026-12-21 · non-fork, MIT, active — Disk-to-disk chunk transformation for chunked arrays.
- [asdf-format/asdf-zarr](https://github.com/asdf-format/asdf-zarr) · 3★ · BSD-3-Clause · 2026-07-07 · non-fork, BSD-3-Clause, active — An experimental asdf extension to support chunked arrays.
- [hypertidy/altarr](https://github.com/hypertidy/altarr) · 3★ · Other · 2026-11-19 · non-fork, Other, active — Lazy Chunked Arrays as ALTREP Vectors
- [openweathermap/deker](https://github.com/openweathermap/deker) · 38★ · GPL-3.0 · 2026-12-21 · non-fork, GPL-3.0, active — Multidimensional arrays storage engine
- [cylf-dev/chonkle](https://github.com/cylf-dev/chonkle) · 3★ · Apache-2.0 · 2026-07-14 · non-fork, Apache-2.0, active — Codec pipeline library for chunked array data \(Zarr, COG\) — mix Python codecs with WebAs

> 查到的公开仓库名可能来自包、讨论或目录。只会在已允许的 GitHub 中继续核对。
> 首轮优先用完 GitHub 页预算。本轮扩词仅供查看，不自动再搜。

**实际请求** 0 / 0 · 0.0 秒

- github · 快照 · 成功 6/6 · 空 0 · 截断 0 · 仅列本例补充取证记录，不含前轮采集。

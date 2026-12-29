// Curated analogies are reading prompts, never retrieved or verified matches.
// Each transfers a relation and specifies a failure of that transfer. Fixed
// reference links are never fetched by the planner.
import {clean,uniq,cjk,filterSecrets} from './common.mjs'
import {norm,concepts,tokens} from './language.mjs'

const examples=[
  [/显微|切片|三维分块|体数据|microscop|chunked array|subvolume|volumetric/i,
   '只拿到指定区域的多维数据','遥感影像和数字病理','multiscale array','OME-Zarr',
   '先定位比例尺和坐标，再把选区映射为少数数据块。','二维瓦片可能丢失深度轴、时间轴或通道信息。',
   '同一份数据各读一个块内选区和跨块选区，核对坐标、数值、请求数、下载字节和峰值内存。若仍下载全量，淘汰这条路线。','https://ngff.openmicroscopy.org/specifications/index.html'],
  [/长卷|长图|巨幅|千兆像素|超大图|深度缩放|deep zoom|gigapixel|image pyramid|tiled image/i,
   '在有限内存中浏览并精确定位大图局部','图书馆数字化','tiled image','IIIF Image API',
   '把可见窗口换算为原图区域和输出尺寸。','服务端可能要求预切片，原始格式也可能无法随机读取。',
   '从缩略图跳到三个有坐标的细节，记录空白时间、实际请求字节，并检验反向映射是否落回原点。','https://iiif.io/api/image/3.0/'],
  [/白板|多代理|多智能体|多\s*ai|大纲|任务交接|outliner|whiteboard|multi.?agent|spatial canvas/i,
   '让不同视图和参与者指向同一件事，并保留改动来历','档案编目与版本控制','event sourcing','Web Annotation',
   '先给对象稳定标识，让大纲、画布和卡片分别显示同一组记录。','稳定标识无法替代并发编辑、权限或自动调度。',
   '手写十条带标识的记录，做两种视图。把一条改名、移动并重放一次，核对引用、责任人和修改历史。如果数据已对，先省掉第二套存储。','https://www.w3.org/TR/2017/REC-annotation-model-20170223/'],
  [/协同|协作|同时改|各改|离线编辑|自动合并|冲突|crdt|collaborative edit|conflict resolution/i,
   '保留并发修改并知道何时需要人工介入','离线副本与版本控制','replicated data','Local-first software',
   '每端独立记录修改，再以同一套合并规则交换记录。','字节最终一致也可能覆盖作者意图。',
   '两端离线修改同一段，其中一端删除、另一端改写。交换顺序再重连，核对收敛、冲突提示、撤销和数据丢失。','https://www.inkandswitch.com/essay/local-first/'],
  [/同步|双向复制|断网后|同步目录|file sync|bidirectional sync|reconnection/i,
   '两份离线副本能在重连后安全对齐','分布式版本跟踪','replica reconciliation','Local-first software',
   '跟踪改动与删除的来源，区分新修改和迟到的旧副本。','双向复制可能传播误删，不能保证可恢复。',
   '断网后在两端改写、改名、删除同一份小文件，交换重连顺序，核对冲突副本、删除恢复和重复传输量。','https://www.inkandswitch.com/essay/local-first/'],
  [/手写|压感|手绘|笔迹|笔刷|pen pressure|freehand|stylus|pressure stroke/i,
   '用有限采样重现笔尖轨迹和压力变化','测量信号重建与矢量制图','stroke interpolation','Pointer Events',
   '把位置、压力、时间分开采样，用路径与轮廓重建笔迹。','设备可能只给恒定压力，平滑也可能让尖角失真。',
   '用相同轨迹分别输入恒压、变压、急转和丢帧片段。比较笔宽、端点、转角、延迟和导出后的轮廓。','https://www.w3.org/TR/pointerevents/'],
  [/访谈|语音识别|字幕|听写|录音|speech recognition|subtitle|transcription|forced alignment/i,
   '把文字和音频时间区间准确对齐','广播字幕制作','forced alignment','WebVTT',
   '把识别、时间对齐、字幕分段分开核验。','格式能容纳时间轴，不保证识别器给出的时间准确。',
   '选含静音、两人交替和专名的一分钟音频，标十个参考时间点。断网运行，检查漏词、最大时间偏差、分段重叠和导出回读。','https://www.w3.org/TR/webvtt/'],
  [/扫描件|文字识别|识别文字|文字层|文本层|\bocr\b|searchable pdf/i,
   '让原图中的字可检索，并回到正确位置','数字报刊和档案馆','document layout','ALTO',
   '把原图、文字和版面坐标分开保存。','版面交换格式不负责生成符合要求的成品文件。',
   '取一页双栏、一页旋转、一页无字扫描。检查搜索命中位置、复制顺序、原图像素及最终文件大小。','https://www.loc.gov/standards/alto/'],
  [/灰度|分流|逐步发布|放量|feature flag|feature toggle|gradual rollout/i,
   '同一对象在同一配置下始终得到稳定结果','分层试验和稳定抽样','deterministic bucketing','OpenFeature',
   '将对象标识与策略分开，再按稳定分组逐步放量。','有评估上下文接口不保证分组稳定或可以本地运行。',
   '为同一批虚构标识重复评估、重启并逐步放量，再回退配置。核对原成员保留、漂移、缺失标识和离线行为。','https://openfeature.dev/specification/sections/evaluation-context/'],
  [/时刻表|公交|换乘|行程规划|transit routing|journey planner|timetable/i,
   '在实际运行日和时间约束下找出可行换乘','带时间窗的作业调度','time dependent routing','GTFS Schedule',
   '把班次当成随时间可用的边，同时约束最短换乘时间。','静态最短路会选中赶不上的车。班表解析也不代表能做路径规划。',
   '构造跨午夜、节假日停运和只差一分钟的换乘，逐段人工核验到站、离站、步行时间和不可达结果。','https://gtfs.org/documentation/schedule/reference/'],
  [/复习|遗忘|记单词|背单词|记忆曲线|spaced repetition|flashcard|forgetting curve/i,
   '在有限时间内让未来回忆更可靠','可靠性维护与间隔练习','memory scheduling','Half-life regression',
   '把再次练习看作有成本的干预，优先安排最影响未来结果的项。','预测准确度和学习收益是两个结果，历史数据也有选择偏差。',
   '按时间划分历史练习，冻结每日时间预算，与固定间隔比较逾期量和留出回忆误差。若要声称学得更好，再做前瞻对照。','https://aclanthology.org/P16-1174/'],
  [/造轮子|已有方案|信息茧房|先例|选型|开工前|prior art|software reuse|retrieval diversity/i,
   '用固定阅读量找到能改变决定的已有路线','专利检索和多意图信息检索','diversified retrieval','TREC Web Track',
   '用不同术语找同一种作用，再按未覆盖的需求分配阅读名额。','不同入口可能指向同一项目，陌生不等于适用。',
   '预先列出相同阅读预算、已知参考项和不可接受的结果。隐藏项目名，记录新增可用路径与被替换掉的好结果。','https://trec.nist.gov/pubs/trec19/papers/WEB.OVERVIEW.pdf'],
  [/标注|批注|annotation|markup/i,
   '内容位置变化后仍能找回原标注','学术校勘与数字出版','annotation selector','Web Annotation',
   '把注释内容与目标分开，用位置和上下文定位原片段。','缩放、改版、同名段落可能让锚点指错。',
   '给两处同文片段做不同标注，插入一段并改版。检查重定位、歧义提示和导出后往返。','https://www.w3.org/TR/2017/REC-annotation-model-20170223/']
]
const shell=/\b(?:electron|tauri|desktop|mobile|webapp|react|vue|svelte|angular|dashboard|sidebar|modal|tabs?|cards?|button|plugins?|gui|chatbot|copilot|saas|app)\b|桌面端|网页版|桌面应用|插件|侧边栏|弹窗|按钮|卡片|仪表盘|小程序|操作面板/gi
export function reframe(v) {
  const text=clean(v.literal,1500)
  const privateText=v.private||filterSecrets(text)
  const removed=uniq(text.match(shell)||[])
  const plain=clean(text.replace(shell,' ').replace(/我想做(?:一个|个)?|做一个|基于|搭建一个/g,' ').replace(/^[\s、，+]+|[\s、，+]+$/g,''),400)
  const signal=[text,...(v.mechanisms||[]),...(v.needs||[])].join(' ')
  const matches=examples.filter(([re])=>re.test(signal)).slice(0,3).map(([,goal,field,seed,resource,mapping,limit,experiment,url])=>({goal,field,seed,resource,mapping,limit,experiment,url}))
  const lead=matches[0]
  const stated=(v.needs||[]).map(s=>clean(s.split(/[=|]/)[0],100))
  const primary=lead?.goal||stated.join('、')||(privateText?'请写下可公开的输入与预期结果':plain)
  const seeds=uniq([...matches.map(h=>h.seed),...concepts(text).map(c=>c.key),...(!privateText&&!cjk(plain)&&!lead?[tokens(plain).slice(0,3).join(' ')]:[])]).filter(Boolean).slice(0,6)
  const alternatives=[
    ['省掉界面','先用文件或现成命令演示一条从输入到输出的完整路径。能完成就暂缓造新界面。',null],
    ['检查标准',lead?'用 '+lead.resource+' 核对输入输出。'+lead.limit:'先写一份最小输入和期望输出，查清已有交换格式能否保留关键信息。',lead?.resource??null],
    ['跨到邻域',lead?lead.field+'。'+lead.mapping:'找一个在不同介质上也面对同一约束的行业，先核对失效条件。',lead?.seed??null],
    ['试着推翻',lead?.experiment||'找一份最小失败样本，写下预期输出、允许成本和淘汰条件。让现成方案与最小自建版本跑同一份输入。',null]
  ].map(([lens,prompt,searchSeed])=>({lens,prompt,searchSeed}))
  return {rung0_literal:privateText?'（本机原句已隐藏）':text,rung1_stripped:privateText?'（本机原句已隐藏）':plain,
    removedShell:removed,protectedNeeds:stated,goal:primary||'先说明可观察的结果',suggestedQueries:seeds,
    rung2_alternative_lenses:alternatives,routes:matches,experiment:alternatives[3].prompt,
    note:'本机规则提出的假设，尚未检索。指定接口、平台或框架若是硬约束，请单独列为条件。'}
}

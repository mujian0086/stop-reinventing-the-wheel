// A small, auditable bilingual vocabulary. Concepts are composable. No repository
// names, URLs, scores or candidate endorsements live here. Explicit tracks win.
const rows=[
 [/协同|编辑/,'editing','edit|editor|editable'],
 [/版本记录|版本历史/,'version history','revision history|versioning'],
 [/去中心|点对点/,'peer to peer','p2p|decentralized'],
 [/导出/,'export','exporting|exported'],
 [/时间轴|时间戳/,'timestamps','timestamp|time alignment|timecodes'],
 [/选区|区域读取|切块读取/,'range read','region of interest|roi|slice|slicing|subvolume|partial read'],
 [/断网|离线|没网|无网/,'offline','local first|offline first|offline mode|disconnected'],
 [/多人|协作|各改|共同编辑/,'collaborative editing','real time collaboration|coediting|collaborative editor'],
 [/冲突|自动合并|收敛/,'conflict resolution','crdt|conflict free|operational transformation|merge'],
 [/富文本|文档/,'document editor','rich text|text editor|collaborative text'],
 [/同步|重连|复制到/,'synchronization','sync|replication|replicated'],
 [/压感|压力感应|轻重/,'pen pressure','pressure sensitive|stylus pressure|pressure sensitivity|pressure driven'],
 [/手写|手绘|笔迹|笔画|粗细/,'freehand drawing','variable width|stroke|ink|brush'],
 [/矢量|贝塞尔/,'vector path','svg|outline|bezier|vector graphics'],
 [/无限画布|白板/,'infinite canvas','whiteboard|diagram editor'],
 [/深度缩放|无损放大|无限放大|古地图|超大图|千兆像素|巨幅/,'deep zoom','tiled image|image pyramid|gigapixel'],
 [/标注|批注/,'annotation','annotator|markup|highlighting'],
 [/显微|生物成像/,'microscopy','bioimaging|bioimage|microscope'],
 [/三维|多维|矩阵|张量/,'multidimensional array','n dimensional|ndarray|multidimensional|tensor|volumetric|3d'],
 [/分块|分片|一小块|局部读取|切片/,'chunked storage','chunk|chunked|chunking|slicing|slice|region of interest|subvolume|partial read'],
 [/云端|云上|对象存储|远端|异地/,'object storage','cloud|remote|s3|blob storage|gcs'],
 [/压缩/,'compression','codec|compressed'],
 [/备份|灾备|增量备/,'incremental backup','backup|backups|incremental'],
 [/变动块|块级|去重/,'deduplication','deduplicating|dedup|content defined chunking'],
 [/还原|快照/,'snapshot','restore|snapshots|recovery'],
 [/复习|记忆曲线|记单词|背单词/,'spaced repetition','spaced learning|interval repetition|flashcard'],
 [/遗忘|忘了|记住|记忆保持/,'forgetting curve','recall|retention|memory model'],
 [/调度|安排|排程|晚点再来/,'scheduling','scheduler|schedule|intervals'],
 [/触觉|力反馈/,'haptic feedback','tactile|haptics|haptic rendering|force feedback'],
 [/实时|延迟|低时延/,'low latency','real time|latency|realtime'],
 [/远程|远程控制/,'remote access','teleoperation|remote control'],
 [/手套|可穿戴/,'wearable','glove|wearables'],
 [/字幕/,'subtitling','subtitle|captions|timed text'],
 [/听写|转录|语音识别|语音转文字/,'speech recognition','transcription|speech to text|asr'],
 [/朗读|语音合成/,'speech synthesis','text to speech|tts'],
 [/音频|语音|人声/,'audio processing','audio|speech|voice'],
 [/翻译|双语/,'machine translation','translation|multilingual'],
 [/截屏|截图/,'screen capture','screenshot|screen recording'],
 [/识别文字|文字识别|扫描件/,'optical character recognition','ocr|text recognition'],
 [/搜索|检索|查找/,'information retrieval','search|retrieval|indexing'],
 [/语义|向量相似/,'semantic search','dense retrieval|embeddings|vector search'],
 [/全文/,'full text search','inverted index|fulltext'],
 [/推荐|信息茧房|偶遇/,'recommendation diversity','serendipity|recommender|diversification'],
 [/重复造轮子|现有工具|已有方案|开工前/,'prior art','software reuse|search before build'],
 [/去背景|抠图/,'image matting','segmentation|background removal'],
 [/仿真|模拟器/,'simulation','simulator|emulation'],
 [/脚本|自动化/,'automation','scripting|workflow'],
 [/自托管|私有部署|自己托管/,'self hosted','self hosting|on premises|selfhosted'],
 [/实时通信|视频通话/,'video conferencing','real time communication|webrtc'],
 [/轨迹|导航|路线规划|路径优化/,'route planning','pathfinding|routing|navigation'],
 [/地图|地理信息/,'mapping','geospatial|cartography|gis'],
 [/图谱|图数据库/,'knowledge graph','graph database|linked data'],
 [/事件溯源|事件回放/,'event sourcing','event log|replay'],
 [/逐帧|动画/,'animation','frame by frame|motion graphics'],
 [/笔记|随手记/,'note taking','notes|capture|notebook'],
 [/提醒|待办/,'reminder','todo|task management|notification'],
 [/数据清洗|脏数据/,'data cleaning','data quality|normalization'],
 [/表格/,'spreadsheet','tabular|table'],
 [/浏览器|网页/,'browser','web|client side'],
 [/不联网|本机|本地/,'local','offline|on device'],
 [/隐私|不上传/,'privacy preserving','privacy|private|local only'],
 [/嵌入|可集成/,'embeddable','library|sdk|embedded'],
 [/无障碍|视障|盲人/,'accessibility','assistive technology|accessible'],
 [/转格式|格式转换/,'file conversion','converter|convert'],
 [/档案|馆藏/,'digital archive','archives|collection'],
 [/同义词|术语/,'vocabulary','terminology|thesaurus']
]
const extra=[
 ['incremental','differential'],['distributed','decentralized'],['3d','volumetric'],
 ['spaced repetition','memory scheduling','flashcard scheduling'],['slicing','indexing','partial read'],
 ['freehand','handwriting'],['offline','offline first','local first'],['backup','backups'],
 ['dedup','deduplication','deduplicated','deduplicating'],['full text','fulltext'],
 ['local first','local-first'],['merge','merging'],['collaboration','collaborative'],
 ['recommendation','recommender'],['vector','vectorized'],['vector path','svg path'],
 ['chunked array','chunked arrays','chunked ndarray'],['search','retrieval'],
 ['fast','high performance'],['pressure','pen pressure','pressure sensitivity'],
 ['storage','store'],['random access','partial read'],['real time','realtime'],
 ['remote','remotely'],['latency','low latency'],['annotation','annotate']
]
export function concepts(text) {
  return rows.filter(([re])=>re.test(text)).map(([re,key,aliases])=>({name:text.match(re)[0],key,terms:[key,...aliases.split('|')]}))
}
export function norm(x) {
  return String(x??'').normalize('NFKC').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z])([A-Z][a-z])/g,'$1 $2').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu,' ').trim()
}
const stop=new Set('how i we it of a the an any by for to and are is or with my on as via can that am in from using use used at new do you want create build need vs versus but into based this these your software project projects source open awesome best system tool tools support supports application app applications framework library libraries code implementation data easy simple fast light lightweight small free only list collection make great using service development file files api other have should must help allow work works 编写 希望 可以 可以用 想要 实现'.split(' '))
export function tokens(x,generic=false){
  return [...new Set(norm(x).split(' ').filter(s=>s.length>=2&&(generic||!stop.has(s))))].slice(0,180)
}
export function has(haystack,t) {
  const q=norm(t)
  return q.length>0&&(/[\p{Script=Han}]/u.test(q)?haystack.includes(q):(' '+haystack+' ').includes(' '+q+' '))
}
export function alternatives(word) {
  const w=norm(word),alts=new Set([w])
  for(const group of extra)if(group.some(q=>norm(q)===w))group.forEach(t=>alts.add(norm(t)))
  if(/^[a-z]{4,}$/.test(w)){
    if(/ies$/.test(w))alts.add(w.slice(0,-3)+'y')
    else if(/[^su]s$/.test(w))alts.add(w.slice(0,-1))
    else alts.add(w+'s')
    if(w.endsWith('ing'))alts.add(w.slice(0,-3))
    if(w.endsWith('ed'))alts.add(w.slice(0,-2))
  }
  return [...alts].filter(Boolean)
}
// Morphology is for shortlisting only, never for accepted evidence.
// Compound phrase order survives normalization. Avoid stemming short words.
export function roots(s) {
  return norm(s).split(' ').map(w=>{
    if(!/^[a-z]{5,}$/.test(w))return w
    if(/i[sz](?:ation|ations|e|er|ers|es|ing|ed)$/.test(w))return w.replace(/i[sz](?:ation|ations|e|er|ers|es|ing|ed)$/,'iz')
    if(/ies$/.test(w))return w.slice(0,-3)+'y'
    if(/(?:ers|ings|ing|er|ed)$/.test(w)&&w.length>=7)return w.replace(/(?:ers|ings|ing|er|ed)$/,'')
    return /[^us]s$/.test(w)?w.slice(0,-1):w
  }).join(' ')
}
export function localMatches(text,need) {
  const direct=need.terms.filter(t=>has(text,t))
  if(direct.length||!need.compound?.length)return direct
  const groups=need.compound.map(g=>g.find(t=>has(text,t)))
  return groups.every(Boolean)?groups:[]
}
export function detectBoundary(s,stated) {
  const t=norm(s)
  const nameOnly=/只(?:凭|靠|知道|保留|根据|有).{0,4}文件名|仅.{0,3}文件名|file ?name (?:alone|only)|only (?:a |the )?file ?name/.test(t)
  const lost=/任意|彻底|没有副本|无副本|无备份|原文|arbitrary|no (?:copy|backup)|permanently/.test(t)
  if(nameOnly&&lost&&/恢复|找回|还原|重建|recover|reconstruct|restore/.test(t)&&!/副本可用|通过备份|可查|用哈希|从备份|包含内容|with backup/.test(t))
    return {state:'INFEASIBLE',why:'两个内容不同的文件可以同名。仅凭文件名，无法唯一确定原文。',next:'查找仍保留内容的副本、版本记录或介质。若有其中一种，再检索相应恢复工具。'}
  if(stated==='infeasible')return {state:'INFEASIBLE',why:'输入方标明条件相互冲突。',next:'指出需要放宽的约束或缺失的信息，再开始查找。'}
  if(stated==='unclear'||/^(?:帮我|做个|想做|做一个|我想要)?(?:工具|这个|那个|东西|新点子|好用的|app|tool)$/.test(t)||(t.length<26&&/(捡回来|弄一下|搞定它|帮我做|那个东西|给我整一个)/.test(t)&&!/(提醒|截图|文本|语音|按时|剪贴板|照片|文件|日历|录音|链接)/.test(t)))
    return {state:'CLARIFY',why:'输入和预期输出还不明确。',next:'给一个具体例子。起点是什么，经过什么动作，最终希望得到什么结果？'}
  return null
}

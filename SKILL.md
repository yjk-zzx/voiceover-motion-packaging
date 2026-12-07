---
name: voiceover-motion-packaging
description: "把真人口播视频做成短视频平台风格的动态包装成片：原片以多形态窗口（全幅/角窗/横条/顶幅）穿插出现，底层是跟着口播内容走的语义化演示动画（卡片、表格、时钟、引线标注），配关键词高亮字幕与顶部章节条；逐帧确定性渲染，输出高帧率成片，时长与音频和原片完全一致。当用户要求给口播视频加包装动效、做画中画或内容演示动画、按参考短视频风格改造、要求提高帧率、或要求成片时长与原片一致时使用。"
---

# 真人口播视频动态包装

## 产出定式

一条 1080×1920 竖屏成片，H.264 / 60fps，音频与原片**无损直拷**，容器时长与源**完全一致**。画面由四层叠成：

| 层 | 内容 | 作用 |
|---|---|---|
| 原片窗口 | 同一段原片，几何随段落变形（全幅 / 右上角窗 / 底部横条 / 顶部横幅） | 保留真人面孔与真实现场画面，作为可信度锚点 |
| 演示舞台 | DOM 元素（卡片、步骤、表格、时钟、引线标注） | 「讲什么就演什么」，承接口播里的动作与数字 |
| 字幕条 | 底部关键词高亮白字 | 阅读层，可静音观看 |
| 章节条 | 顶部编号 + 标题 | 位置感，长视频分段 |

动画**不是视频轨**，而是 `window.film.renderAt(秒)` 的纯函数：任意时刻画面唯一确定，因此可以逐帧截图、断点重渲、精确对齐口播时间码。

## 前置条件（一次性，跳过安装细节）

1. Windows（x64）/ macOS / Linux（glibc），Node 22 以上。Windows ARM64 的抠像依赖没有安装包，但本流程不做抠像，可绕开。
2. 本机已有 **agent-motion** 工程且完成 bootstrap（含 `serve.mjs`、`scripts/browser.mjs`、Playwright Chromium、`.runtime/media/.../ffmpeg.exe`）。未装则先按其 README 执行 `node scripts/bootstrap.mjs`，用 `node scripts/doctor.mjs` 验收。
3. 素材放进项目 `inputs/`：`source.mp4`（原片）、`source.srt`（字幕）。下文所有命令都在**项目根目录**执行。

## 流程

### Step 0　建工作目录

本文所有命令在 motion **项目根目录**执行；`scripts/` 指本包的脚本目录，按你实际放置位置替换成绝对路径。`myfilm` 换成你的项目短名（小写英文，无空格）。

```bash
bash /path/to/voiceover-motion-packaging/scripts/setup-workdir.sh myfilm
```

产出 `work/myfilm/` 内含 `index.html`、`film.js`、`render.mjs`、`subtitles.js`、`assets/fonts/`。`render.mjs` 与目录名无关，改目录名无需改代码。

### Step 1　读原片真实参数

```bash
.runtime/media/Library/bin/ffprobe.exe -v error -show_entries stream=width,height,r_frame_rate -show_entries format=duration -of default=nw=1 inputs/source.mp4
```

把 `format.duration` 写成 `film.js` 的 `DUR`，保留 3 位小数（例：84.54）。**必须实测，不能估**。竖屏非 1080×1920 时先确认是否需要等比缩放，不要直接改 W/H。

### Step 2　语义单元与时间码表

读 `references/content-analysis.md`。产出 7 个语义单元 U01–U07，每个写明：起止秒、原话要点、**这一句该演什么**。

这是全片成败点。抽象图形（能量环、粒子、3D 塔）与口播内容脱节，会被判定为"内容和背景对不上"。演示对象必须是口播里真实出现的东西：邮箱里的简历、四步操作链、生成出来的表格、16:00 这个时刻、谁做什么。

### Step 3　写字幕 CUES

SRT 是句级时间，转成 `subtitles.js`：

```js
export const CUES = [
  [0.500, 3.400, [['今天和大家分享一下', 0], ['WorkBuddy', 1]]],
];
```

每句只给 1–2 个关键词高亮（第二项 `1` 走强调色），整句高亮等于没有高亮。空档如实留空，不编口播。

### Step 4　写 film.js

复制 `templates/film.js`，按文件头注释改这 7 处：`DUR`、`SHAPES`、`SHAPE_SEQ`、`CHAPTERS`、`renderAt` 里 u1–u7 各段、各段 `band()` 时间点、`pip.src`。

演示元素**一律用 `el()` 创建**（自动注册进复位表 `S`，`renderAt` 每帧先全置 0 再按时间点亮）。手写 `document.createElement` 且不注册，元素会永久停留。入场一律 `enter(t, 起点, 时长)` 驱动 opacity + 位移，不要用 CSS animation（不受时间控制，逐帧渲染必错）。

### Step 5　样段验证（必做，不许直接全片）

```bash
node work/myfilm/render.mjs sample
```

看 `work/myfilm/samples/*.png`，每段至少 2 帧。检查项见 `references/verification.md` 的「样段阶段」。**全片渲染 5072 帧要 25–40 分钟，样段 26 帧只要 1 分钟，顺序不能反。**

### Step 6　全片渲染

```bash
node work/myfilm/render.mjs full 0 84.54 60
```

第三、四个参数是时间窗口，第五个是 fps。中途中断或改了一段，直接重跑窗口即可，帧号由绝对时间推导，不会错位：

```bash
node work/myfilm/render.mjs full 74.6 84.54 60
```

### Step 7　编码

```bash
bash /path/to/voiceover-motion-packaging/scripts/encode.sh \
  work/myfilm/frames inputs/source.mp4 60 work/myfilm/final.mp4
```

参数依次是：帧目录、原片（取其音轨）、输出 fps、成片路径。编码前会逐帧校验 JPEG 头尾，发现坏帧直接中止（坏帧会让 ffmpeg 中途截断成片）。用的是 `-c:a copy`（音频直拷）+ CRF18 + faststart。

### Step 8　验收

```bash
bash /path/to/voiceover-motion-packaging/scripts/verify.sh \
  work/myfilm/final.mp4 inputs/source.mp4 60
```

输出帧数、容器时长差、音频 MD5 三项，全绿才算交付。主观项（抽帧联系表、接缝帧）按 `references/verification.md` 做。

## 硬规则

违反任意一条都已在真实项目里产生过可见缺陷。

| 规则 | 不做会怎样 |
|---|---|
| 全幅形态下原片 `zIndex=0`、舞台 `zIndex=2` | 开场标题被原片整块盖住，样段看不出，全片才暴露 |
| 全幅形态启用 `bakedMask` 压掉原片自带硬字幕 | 原片字幕与新字幕条同时出现，双字幕 |
| `band()` 结束点 = 下一段起点 + 0.3s，淡入淡出距离 0.3s | 段间出现约 1.6s 空场，观感像卡住 |
| 形态过渡用 `MORPH` 在段边界前 0.9s 插值 | 窗口几何硬切，跳动明显 |
| 所有动画只依赖传入的 `time` | 用 CSS transition/animation 会与逐帧渲染冲突，成片抖动 |
| 视频定位量化到源帧栅格 `round(t*30)/30` | 60fps 输出时逐帧 seek 抖动 |
| 新增文字避让原片硬字幕带（通常画面中下部 y≈1150–1560） | 文字与硬字幕重叠，不可读 |
| 成片里不能出现的元素直接删掉 DOM 与渲染逻辑 | 只设 `opacity:0` 会残留，后续改层级时又冒出来 |
| 音频 `-c:a copy`，不做重编码 | 时长漂移、口型错位、音质损失 |

## 返工地图（用户原话 → 改哪里）

| 反馈 | 动作 |
|---|---|
| 内容与背景对不上 | 回 Step 2 重做语义映射，删掉所有抽象装饰图形 |
| 要可动的，不要静态图 | 检查每段是否只有淡入：补位移、数值滚动、逐行生成、指针转动、光点沿链路移动 |
| 过渡不好 / 生硬 | 加 `MORPH` 几何插值 + `band` 交叉溶解，两件事都要做 |
| 帧率不够 / 不流畅 | `OUT_FPS=60`；确认 `srcT` 量化生效 |
| 时长要和原片一致 | 视频帧数 = `DUR × fps`，音频 `-c:a copy`，禁止 `-shortest` 之外的重采样 |
| 这行内容要发出去，不能有 | 删元素 + 删渲染逻辑，重渲受影响窗口 |
| 原片窗口内容不对 | 窗口必须显示**当前时刻**原片画面（`currentTime` 跟随主时间轴），不是循环固定片段 |

## 参考文件

- `references/content-analysis.md`　SRT → 语义单元 → 时间码表的做法与判据
- `references/shapes-and-timing.md`　形态系统、插值、交叉溶解、层级的完整机制
- `references/pitfalls.md`　12 条已踩过的坑与定位方法
- `references/verification.md`　样段与成片两阶段验收清单
- `templates/`　已验证可跑的 film.js / index.html / render.mjs / subtitles.js + 三套字体（OFL）

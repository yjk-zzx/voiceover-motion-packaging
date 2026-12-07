# 口播视频包装 · 安装与执行说明

> **读者是 AI agent，不是人。** 人类用户只需要把本仓库地址发给你，说一句"按 README 装好"。
> 你负责探测环境、装依赖、自检、回报结果。**装完之前不要接"做一条视频"的活。**

最终目标：这台机器具备"把真人口播视频做成包装成片"的能力。

需要两样东西，缺一不可：

| 组件 | 作用 | 来源 |
|---|---|---|
| **agent-motion** | 渲染引擎：静态服务、无头浏览器、ffmpeg、逐帧渲染 | `github.com/erduo1998-cell/agent-motion` |
| **本仓库** | 方法、模板、三段脚本、踩坑记录 | 你自己 clone 的这份 |

本仓库不含渲染引擎。只有它，跑不起来。

---

## Step 0　先探测，不要直接开装

四条全过再往下。任一条不过，按"不通过时"处理，处理不了就停下来问人类。

| 检查 | 命令 | 通过条件 | 不通过时 |
|---|---|---|---|
| Node 版本 | `node -v` | 主版本 ≥ 22 | 让人类装 Node 22 LTS（nodejs.org），装完重开终端 |
| 平台 | `node -p "process.platform+'-'+process.arch"` | `win32-x64` / `darwin-arm64` / `darwin-x64` / `linux-x64` / `linux-arm64` | `win32-arm64` 装不了抠像依赖，但本流程不用抠像，可继续 |
| 磁盘余量 | Windows：`Get-PSDrive C,D`；macOS/Linux：`df -h` | 目标盘 ≥ 5GB | 换一个非系统盘放工程 |
| 网络 | `git ls-remote https://github.com/erduo1998-cell/agent-motion.git HEAD` | 返回一个 SHA | 稍后重试；连续失败问人类是否有代理 |

**磁盘别只看当下。** 工程本身约 1.5GB（含 Chromium、ffmpeg、Python），一条 80 秒成片的中间帧还要 2.5GB。系统盘剩不到 5GB 就换盘。

---

## Step 1　装渲染引擎 agent-motion

选一个**非系统盘**的目录，比如 `D:/agent-motion`。

```bash
git clone --depth 1 https://github.com/erduo1998-cell/agent-motion.git
cd agent-motion
node scripts/bootstrap.mjs
```

`bootstrap.mjs` 会依次准备：Node 依赖、本地 Python 环境、Chromium、ffmpeg / ffprobe、抠像模型，最后跑一次抠像测试。

**耗时 10–30 分钟，取决于网络。** 期间不要中断，不要并行开别的 npm 任务。

### 失败处理（按顺序试）

1. **clone 报 502 / 超时**：重试两遍 `git clone --depth 1`。仍失败改用 ZIP：`https://github.com/erduo1998-cell/agent-motion/archive/refs/heads/main.zip`，解压后确认 `scripts/bootstrap.mjs` 存在再继续。ZIP 有可能下载损坏，解压报错就重新下。
2. **`npm ci` 或下载被安全策略拦截**：把报错原文交给人类，请其放行；不要绕过策略，也不要手写脚本伪装成安装。
3. **Python 依赖下载卡住**：`bootstrap` 用 uv 拉 wheel，国内常卡在 conda-forge 或 PyPI。重跑一次通常能续上（已完成的步骤会跳过）。仍不通请人类配镜像。
4. **只在抠像那一步失败**：可以继续。本流程不做人物抠像，全程使用 DOM 演示层 + 原片窗口。但要确认后面的 doctor 里 `ffmpeg`、`ffprobe`、`h264-encoder`、Chromium 四项是 OK。
5. **`npm ci` 被删依赖包**：某些安全策略会删除 `node_modules` 里的文件。不要反复重装，先把报错告诉人类。

### 验收（三条都要跑）

```bash
npm run doctor          # 环境全项
npm test                # 单元测试
npm run smoke           # 真实渲染一次，出 H.264
```

判据：

- `doctor` 六项全 PASS：`node` / `python` / `ffmpeg` / `ffprobe` / `h264-encoder` / `chromium-webgl2`
- `test` 全通过，退出码 0
- `smoke` 产出视频文件且退出码 0

**`chromium-webgl2` 失败时先分开判定。** 这一项同时测"浏览器能起"和"WebGL2 可用"，两项混在一个结果里。用这条命令探一下：

```bash
node -e "import('./scripts/browser.mjs').then(async m=>{const b=await m.launchBrowser();const p=await b.newPage();await p.setContent('<h1>ok</h1>');await p.screenshot({path:'probe.png'});await b.close();console.log('browser-ok')})"
```

- 输出 `browser-ok`：浏览器正常，只是没有 WebGL。本流程是纯 DOM + 视频截图，不用 WebGL，**可以继续**。`smoke` 会因 Three.js 那步失败，忽略，但回报里必须写明。
- 报错：浏览器真没起来。回 Step 1 重跑 bootstrap——截图和渲染都依赖它，不能跳。

---

## Step 2　放置本仓库

先拿到本仓库（还在用 ZIP 解压的话，从这一步起改用 clone，后面才好更新）：

```bash
git clone https://github.com/yjk-zzx/voiceover-motion-packaging.git
```

然后把它整个目录放到当前运行时的技能目录。**目录名保持 `voiceover-motion-packaging`**，脚本靠相对路径找模板，改名不影响运行但会让文档对不上。

| 运行时 | 放置位置 |
|---|---|
| WorkBuddy / CodeBuddy | `~/.workbuddy/skills/voiceover-motion-packaging` |
| Claude Code | `~/.claude/skills/voiceover-motion-packaging` |
| Cursor / Windsurf | 任意位置，在 `.cursor/rules/` 写一条指向本目录 `SKILL.md` |
| Codex / 其他 CLI | 任意位置，在 `AGENTS.md` 写一条指向本目录 `SKILL.md` |
| 本机已有一份 | 用软链/junction 指过来，别放两份，会分叉 |

放任意位置也能用：三段脚本都用 `BASH_SOURCE` 定位自己的 `templates/`，不读环境变量，不依赖 cwd。

---

## Step 3　安装自检

在 agent-motion 根目录跑一次空铺设，确认模板、字体、脚本链路都在：

```bash
bash ~/.workbuddy/skills/voiceover-motion-packaging/scripts/setup-workdir.sh install-check .
```

期望：输出 `已创建 .\work\install-check`，目录里有 `film.js`、`index.html`、`render.mjs`、`subtitles.js`、`assets/fonts/`（4 个 ttf）。

再看字体是否完整：

```bash
ls -l work/install-check/assets/fonts/
```

`NotoSansSC.ttf` 应该约 17MB。是 0 字节就说明打包时丢了，重新拿一份。

自检完删掉这个目录，别留在 `work/` 里：

```bash
rm -rf work/install-check
```

---

## Step 4　汇报给人类

装完只报这四行，不要贴长日志：

```
1. agent-motion：装在 【路径】，doctor/test/smoke 全部通过（如有 WebGL 例外，注明）
2. 技能包：装在 【路径】
3. 自检：模板铺设成功，字体 4 个齐全
4. 下一步：给我原片 mp4 + 对应 srt，我按 SKILL.md 的八步做
```

如果任何一步没过，第一条写清楚卡在哪、报错原文、你试过什么。

---

## Step 5　接到制作任务之后

**先完整读 `SKILL.md`**，再读 `references/pitfalls.md`。不要凭记忆直接写代码。

顺序固定，不许跳：

1. 量原片时长 → 写进 `film.js` 的 `DUR`
2. SRT 拆语义单元 → 每段定"演什么"（`references/content-analysis.md`）
3. 写 `CUES` 字幕
4. 改 `film.js` 七处
5. **先跑 `sample` 出 26 帧样段**，逐帧看图
6. 样段过了才跑 `full`
7. `encode.sh` 编码，`verify.sh` 验收

第 5 步不可省。全片 5072 帧要 30 分钟，样段 26 帧 1 分钟，顺序反了就是把 30 分钟拿去试错。

判据写死在 `references/verification.md`：帧数、容器时长差、音频 MD5 三项必须 PASS；另外必须自己抽帧看一遍形态切换和接缝。

---

## 故障速查

| 症状 | 原因 | 处理 |
|---|---|---|
| `doctor` 报找不到 ffmpeg | bootstrap 未完成 | 重跑 `node scripts/bootstrap.mjs` |
| `h264-encoder` 不 OK | ffmpeg 不带 libx264 | 用项目自带的那份，别用系统里旧的 |
| 渲染脚本报 `ERR_MODULE_NOT_FOUND` | 不在 agent-motion 根目录跑，或依赖没装完 | `cd` 到项目根，重跑 bootstrap |
| 页面白屏、`window.__filmReady` 一直 false | 字体 404 或 JS 语法错 | 看 `render.mjs` 打印的 `PAGE ERRORS` |
| 帧渲染到一半 `ENOSPC` | 磁盘满 | 清 `frames/`，换盘，重跑该时间窗 |
| 成片比原片短 | 音频被重编码 | 必须 `-c:a copy`，用 `encode.sh`，别手写 ffmpeg |
| 双字幕 / 标题被盖住 | 层级与遮罩没按规则 | 见 `references/pitfalls.md` 第 1、2 条 |
| 段落之间空场 | `band` 区间没重叠 | 见 `references/pitfalls.md` 第 3 条 |
| Git Bash 里 `tar` 读不了 zip | Git Bash 带的是 GNU tar | 用 PowerShell 的 `tar.exe`，或 Python `zipfile` |
| PowerShell `Add-Type` 被拦 | 安全策略 | 改用 Python 或纯 cmdlet，不要绕过 |

---

## 附录：人类怎么用这份文档

把仓库地址发给你的 agent，加一句就够了：

> 读这个仓库的 README，按里面的步骤自己把环境装好，装完告诉我缺什么。
> 地址：https://github.com/yjk-zzx/voiceover-motion-packaging

agent 装完后，再给它原片和 SRT，它就会按 `SKILL.md` 往下做。

---

## 边界与许可

- 本仓库代码 MIT，文档 CC BY 4.0，字体 SIL OFL 1.1（见 `LICENSE`、`templates/assets/fonts/FONTS.md`）
- **渲染引擎 agent-motion 是另一份许可**：Motion Craft Community License 1.0，仅限非商业使用，商用需另行取得作者书面许可。你只是调用它，不改变它的许可
- 本仓库不包含、也不再分发 agent-motion 的任何代码
- 成片里的原片素材版权归原作者，包装效果不改变素材权属

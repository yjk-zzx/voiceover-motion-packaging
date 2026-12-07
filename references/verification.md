# 两阶段验收

样段阶段几分钟、全片阶段半小时以上。**顺序不能反**：全片渲染 5000 帧要 25–40 分钟，缺陷在成片首帧就暴露的话，等于白渲一遍。

## 阶段一：样段（26 帧，约 1 分钟）

```bash
node work/myfilm/render.mjs sample
```

看 `work/myfilm/samples/` 的 PNG。逐项打勾：

- [ ] **每段开头 1 秒**都有一帧：开场标题刚亮起时可见（曾被视频盖住）
- [ ] 全幅段落有一帧是「原片铺满 + 字幕条出现」：无双层字幕
- [ ] 每个形态至少一帧：全幅 / 角窗 / 横条 / 顶幅都出现过，且几何位置正确
- [ ] 窗口里的原片画面与该时刻口播一致（说到表格时画面是表格，不是人脸特写）
- [ ] 字幕条不与原片硬字幕带重叠；关键词高亮只有一个词
- [ ] 顶部章节条编号与标题对应当前段落
- [ ] 表格/步骤类元素在段落中段已全部出现，没有挤成一团
- [ ] 没有元素跨段残留
- [ ] 控制台无 `PAGE ERRORS`（`render.mjs` 会打印）

任一项不过，回到 `film.js` 改，重跑样段。**不要带病进全片。**

## 阶段二：全片

```bash
node work/myfilm/render.mjs full 0 84.54 60
bash scripts/encode.sh work/myfilm inputs/source.mp4 60 work/myfilm/final.mp4
bash scripts/verify.sh work/myfilm/final.mp4 inputs/source.mp4 60
```

### 自动校验（脚本输出必须全绿）

| 项 | 判据 |
|---|---|
| 帧数 | 帧目录文件数 = `round(DUR × fps)`，无缺口 |
| JPEG 完整性 | 每帧首尾为 `FFD8` / `FFD9` |
| 视频帧数 | `ffprobe -count_frames` 与帧目录数一致 |
| 容器时长 | 与源容器时长差值 < 0.01s |
| 视频流时长 | 与源视频流时长一致（60fps 时为源帧数的 2 倍整数关系） |
| 音频 MD5 | 成片音轨与源音轨 MD5 完全相同（证明 `-c:a copy` 生效） |

### 主观校验（必须做，脚本代替不了）

- **抽帧联系表**：每 2 秒一帧拼成网格图，一次看全片节奏。重点看形态切换处、段落接缝、结尾落定。
- **接缝帧**：局部重渲过的时间点（如 19.1s、74.6s）前后各抽一帧，确认连续无跳变。
- **结尾完整性**：最后一帧不是黑场，收束大字完整可读。

### 无法自动化、必须如实说明的限制

- 不能以正常速度连续播放观看（只能抽帧）
- 不能主观试听音轨（只能做 MD5 与响度测量）
- 开场 0–0.8s 若是视频层淡入，属设计性冷启动，不是缺陷
- 小窗内保留原片自带字幕，属"原片原貌"设计，不是双字幕 bug

交付说明里应写清这几条，不要声称"已完整观看"。

## 常用辅助命令

```bash
# 帧目录缺帧检查（对比最大帧号与应有帧数）
ls work/myfilm/frames/*.jpg | wc -l

# 单帧抽图（定位某一秒的画面）
ffmpeg -v error -ss 19.1 -i work/myfilm/final.mp4 -frames:v 1 check.png

# 联系表（每 2 秒一帧，横向 8 列）
ffmpeg -v error -i work/myfilm/final.mp4 -vf "fps=0.5,scale=270:480,tile=8x6" -frames:v 1 sheet.png

# 音频响度（确认未削波）
ffmpeg -v error -i work/myfilm/final.mp4 -af loudnorm=print_format=summary -f null -
```

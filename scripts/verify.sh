#!/usr/bin/env bash
# 成片验收：帧数 / 时长 / 音频 MD5 三项自动校验。
#
# 用法：bash scripts/verify.sh 【成片】 【原片】 【fps】
#   bash scripts/verify.sh work/myfilm/final.mp4 inputs/source.mp4 60
#
# ffmpeg / ffprobe 查找顺序：环境变量 FFMPEG_BIN、FFPROBE_BIN → 项目自带 runtime → PATH
# 项目根用环境变量 MOTION_ROOT 指定，默认当前目录。
set -euo pipefail

OUT="${1:-}"; SRC="${2:-}"; FPS="${3:-60}"
if [ -z "$OUT" ] || [ -z "$SRC" ]; then
  echo "用法: bash scripts/verify.sh 【成片】 【原片】 【fps】"
  exit 1
fi
[ -f "$OUT" ] || { echo "错误：找不到成片 $OUT"; exit 1; }
[ -f "$SRC" ] || { echo "错误：找不到原片 $SRC"; exit 1; }

ROOT="${MOTION_ROOT:-.}"
BIN="$ROOT/.runtime/media/Library/bin"

FF="${FFMPEG_BIN:-}"
FP="${FFPROBE_BIN:-}"
if [ -z "$FF" ]; then
  if [ -x "$BIN/ffmpeg.exe" ]; then FF="$BIN/ffmpeg.exe"; elif [ -x "$BIN/ffmpeg" ]; then FF="$BIN/ffmpeg"; else FF="ffmpeg"; fi
fi
if [ -z "$FP" ]; then
  if [ -x "$BIN/ffprobe.exe" ]; then FP="$BIN/ffprobe.exe"; elif [ -x "$BIN/ffprobe" ]; then FP="$BIN/ffprobe"; else FP="ffprobe"; fi
fi

q(){ "$FP" -v error -of default=nw=1 "$@" 2>/dev/null || true; }

fmt_dur(){ q -show_entries format=duration -i "$1" | sed -n 's/^duration=//p' | head -1; }
vid_dur(){ q -select_streams v:0 -show_entries stream=duration -i "$1" | sed -n 's/^duration=//p' | head -1; }
vid_frames(){ q -select_streams v:0 -count_frames -show_entries stream=nb_read_frames -i "$1" | sed -n 's/^nb_read_frames=//p' | head -1; }
vid_fps(){ q -select_streams v:0 -show_entries stream=r_frame_rate -i "$1" | sed -n 's/^r_frame_rate=//p' | head -1; }
a_md5(){ "$FF" -v error -i "$1" -map 0:a:0 -f md5 - 2>/dev/null | tr -d '\r\n' || true; }

SRC_FMT=$(fmt_dur "$SRC"); SRC_VD=$(vid_dur "$SRC"); SRC_FR=$(vid_frames "$SRC")
OUT_FMT=$(fmt_dur "$OUT"); OUT_VD=$(vid_dur "$OUT"); OUT_FR=$(vid_frames "$OUT"); OUT_FPS_RAW=$(vid_fps "$OUT")
SRC_MD5=$(a_md5 "$SRC"); OUT_MD5=$(a_md5 "$OUT")

# 期望输出帧数 = 源视频流时长 × 输出 fps
EXPECT_FR=$(awk -v d="${SRC_VD:-0}" -v f="$FPS" 'BEGIN{printf "%d", d*f+0.5}')
DUR_DIFF=$(awk -v a="${SRC_FMT:-0}" -v b="${OUT_FMT:-0}" 'BEGIN{d=a-b; if(d<0)d=-d; printf "%.6f", d}')

pass=0; fail=0
row(){ if [ "$1" = "1" ]; then echo "  [PASS] $2"; pass=$((pass+1)); else echo "  [FAIL] $2"; fail=$((fail+1)); fi; }

echo "源片   fmt=${SRC_FMT}s  视频流=${SRC_VD}s  帧数=${SRC_FR}"
echo "成片   fmt=${OUT_FMT}s  视频流=${OUT_VD}s  帧数=${OUT_FR}  帧率=${OUT_FPS_RAW}"
echo
echo "校验结果："
row "$(awk -v d="$DUR_DIFF" 'BEGIN{print (d<0.01)?1:0}')" "容器时长一致（差值 ${DUR_DIFF}s，阈值 0.01s）"
row "$([ "$OUT_FR" = "$EXPECT_FR" ] && echo 1 || echo 0)" "帧数 = 源时长×${FPS} = ${EXPECT_FR}（实测 ${OUT_FR}）"
row "$([ -n "$OUT_MD5" ] && [ "$OUT_MD5" = "$SRC_MD5" ] && echo 1 || echo 0)" "音频 MD5 与源一致（-c:a copy 无损直拷）"

echo
echo "  源音轨 MD5: ${SRC_MD5:-（无音频）}"
echo "  成音轨 MD5: ${OUT_MD5:-（无音频）}"
echo
if [ "$fail" -eq 0 ]; then
  echo "自动校验通过（$pass 项）。仍需人工抽帧联系表与接缝帧检查，见 references/verification.md"
  exit 0
else
  echo "有 $fail 项未通过。逐项排查见 references/pitfalls.md"
  exit 1
fi

#!/usr/bin/env bash
# 把渲染好的帧序列 + 原片音频编码成成片。
#
# 用法：bash scripts/encode.sh 【帧目录】 【原片】 【fps】 【成片路径】
#   bash scripts/encode.sh work/myfilm/frames inputs/source.mp4 60 work/myfilm/final.mp4
#
# ffmpeg 查找顺序：环境变量 FFMPEG_BIN → 项目自带 runtime → PATH
# 项目根用环境变量 MOTION_ROOT 指定，默认当前目录。
set -euo pipefail

FRAMES="${1:-}"; SRC="${2:-}"; FPS="${3:-60}"; OUT="${4:-}"
if [ -z "$FRAMES" ] || [ -z "$SRC" ] || [ -z "$OUT" ]; then
  echo "用法: bash scripts/encode.sh 【帧目录】 【原片】 【fps】 【成片路径】"
  exit 1
fi

ROOT="${MOTION_ROOT:-.}"

FF="${FFMPEG_BIN:-}"
if [ -z "$FF" ]; then
  for c in "$ROOT/.runtime/media/Library/bin/ffmpeg.exe" "$ROOT/.runtime/media/Library/bin/ffmpeg"; do
    if [ -x "$c" ]; then FF="$c"; break; fi
  done
fi
if [ -z "$FF" ]; then
  if command -v ffmpeg >/dev/null 2>&1; then FF="ffmpeg"; else
    echo "错误：找不到 ffmpeg。设置 FFMPEG_BIN，或先完成 motion 项目的 bootstrap。"
    exit 1
  fi
fi

[ -f "$SRC" ] || { echo "错误：找不到原片 $SRC"; exit 1; }

COUNT=$(ls "$FRAMES"/frame-*.jpg 2>/dev/null | wc -l | tr -d ' ')
[ "$COUNT" -eq 0 ] && { echo "错误：$FRAMES 下没有 frame-*.jpg，先跑 render.mjs full"; exit 1; }
[ -f "$FRAMES/frame-0000.jpg" ] || { echo "错误：帧号没有从 0000 开始，检查 $FRAMES"; exit 1; }

# 逐帧校验 JPEG 头尾：坏帧会让 ffmpeg 中途 EOI missing 并截断成片
echo "校验 $COUNT 帧完整性..."
BAD=0
for f in "$FRAMES"/frame-*.jpg; do
  HEAD=$(head -c 2 "$f" | od -An -tx1 | tr -d ' \n')
  TAIL=$(tail -c 2 "$f" | od -An -tx1 | tr -d ' \n')
  if [ "$HEAD" != "ffd8" ] || [ "$TAIL" != "ffd9" ]; then
    echo "  坏帧: $f (head=$HEAD tail=$TAIL)"
    BAD=$((BAD+1))
  fi
done
if [ "$BAD" -gt 0 ]; then
  echo "错误：$BAD 个坏帧。重跑对应时间窗口：node 【工程目录】/render.mjs full 【起】 【止】 $FPS"
  exit 1
fi
echo "帧完整性 OK"

echo "编码 -> $OUT (fps=$FPS, frames=$COUNT)"
"$FF" -y -framerate "$FPS" -start_number 0 -i "$FRAMES/frame-%04d.jpg" -i "$SRC" \
  -map 0:v:0 -map 1:a:0 \
  -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p \
  -c:a copy -movflags +faststart \
  "$OUT"

echo "完成：$OUT"
ls -la "$OUT"

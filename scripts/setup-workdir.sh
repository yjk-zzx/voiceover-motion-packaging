#!/usr/bin/env bash
# 在 motion 项目里创建一个新的包装工程目录，并铺好模板。
#
# 用法：bash scripts/setup-workdir.sh 【项目短名】 [motion 项目根]
#   bash scripts/setup-workdir.sh myfilm
#   bash scripts/setup-workdir.sh myfilm /path/to/agent-motion
#
# 项目根默认当前目录，必须包含 serve.mjs 与 scripts/browser.mjs。
set -euo pipefail

SLUG="${1:-}"
ROOT="${2:-.}"

if [ -z "$SLUG" ]; then
  echo "用法: bash scripts/setup-workdir.sh 【项目短名】 [motion 项目根]"
  echo "      项目短名用小写英文，无空格，例如 myfilm"
  exit 1
fi

if [ ! -f "$ROOT/serve.mjs" ] || [ ! -f "$ROOT/scripts/browser.mjs" ]; then
  echo "错误：$ROOT 不是 motion 项目根（缺少 serve.mjs 或 scripts/browser.mjs）"
  echo "      请把 motion 项目根作为第二个参数传入。"
  exit 1
fi

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TPL="$(dirname "$HERE")/templates"
[ -f "$TPL/film.js" ] || { echo "错误：找不到模板目录 $TPL"; exit 1; }

DEST="$ROOT/work/$SLUG"
if [ -e "$DEST" ]; then
  echo "错误：$DEST 已存在。换个短名，或先把它移走。"
  exit 1
fi

mkdir -p "$DEST/assets/fonts" "$ROOT/inputs"
cp "$TPL/film.js" "$TPL/index.html" "$TPL/render.mjs" "$TPL/subtitles.js" "$DEST/"
cp "$TPL/assets/fonts/"*.ttf "$DEST/assets/fonts/"

echo "已创建 $DEST"
ls -1 "$DEST"
echo
echo "下一步："
echo "  1. 原片与字幕放进 $ROOT/inputs/：source.mp4、source.srt"
echo "  2. 实测原片时长，写进 $DEST/film.js 的 DUR（保留 3 位小数）"
echo "  3. 按 film.js 文件头注释改 7 处"
echo "  4. cd $ROOT && node work/$SLUG/render.mjs sample"

#!/bin/bash
# 大脑巴士 · Mac 桌面版安装脚本
# 用法：curl -fsSL https://1569601841-cloud.github.io/brain-bus/download/install.sh | bash
set -euo pipefail

BASE="https://1569601841-cloud.github.io/brain-bus/download"
ZIP_URL="$BASE/brain-bus-mac.zip"
NAME="大脑巴士"

if [ "$(uname)" != "Darwin" ]; then
  echo "这个版本只支持 macOS。"
  exit 1
fi

VER=$(sw_vers -productVersion | cut -d. -f1)
if [ "$VER" -lt 12 ]; then
  echo "需要 macOS 12 或更新（你这台是 $(sw_vers -productVersion)）。"
  exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

echo "① 下载安装包（约 8 MB）…"
curl -fL --progress-bar "$ZIP_URL" -o "$TMP/bus.zip"
ditto -x -k "$TMP/bus.zip" "$TMP/x"

if [ -w /Applications ]; then
  DST="/Applications/$NAME.app"
else
  mkdir -p "$HOME/Applications"
  DST="$HOME/Applications/$NAME.app"
fi

pkill -f "DesktopBus" 2>/dev/null || true
sleep 1
rm -rf "$DST"
cp -R "$TMP/x/$NAME.app" "$DST"
# 去掉下载标记，避免第一次打开被系统拦
xattr -dr com.apple.quarantine "$DST" 2>/dev/null || true

echo "② 已安装到：$DST"
open "$DST"
echo "③ 开着了。以后从启动台或「应用程序」里打开就行。"
echo "   想升级就再跑一次这条命令。"

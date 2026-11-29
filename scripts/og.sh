#!/usr/bin/env bash
# Renders scripts/og.html to public/og.jpg (1200 x 630). Run after scripts/media.py, so the share
# image uses the same frame of the hero film as the page.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
google-chrome --headless=new --disable-gpu --hide-scrollbars --force-color-profile=srgb \
  --allow-file-access-from-files --window-size=1200,630 --virtual-time-budget=3000 \
  --screenshot="$tmp/og.png" "file://$PWD/scripts/og.html" >/dev/null 2>&1
python3 -c "from PIL import Image; Image.open('$tmp/og.png').convert('RGB').save('public/og.jpg', quality=86, optimize=True)"
rm -rf "$tmp"
echo "public/og.jpg"

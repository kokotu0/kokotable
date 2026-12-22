#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
pw="${TMPDIR:-/tmp}/koko-site-pw"
if [ ! -x "$pw/node_modules/.bin/playwright" ]; then
  npm install --prefix "$pw" --no-audit --no-fund playwright@1.66.0 >/dev/null
fi
"$pw/node_modules/.bin/playwright" install chromium >/dev/null 2>&1 || "$pw/node_modules/.bin/playwright" install --with-deps chromium
NODE_PATH="$pw/node_modules" node tests/perf/browser.mjs

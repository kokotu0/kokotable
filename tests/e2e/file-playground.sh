#!/usr/bin/env bash
set -euo pipefail
export SITE_BASE=/koko-table/
port=${PORT:-4478}
export BASE="http://127.0.0.1:$port${SITE_BASE}" KITS="${KITS:-mui,shadcn,tailwind,mantine}"
tools=$(mktemp -d)
cleanup() {
  if [[ -n ${server:-} ]]; then kill "$server" || true; fi
  rm -rf "$tools"
}
trap cleanup EXIT
export NODE_PATH=$tools/node_modules
npm install --prefix "$tools" --no-fund --no-audit playwright@1.66.0
"$tools/node_modules/.bin/playwright" install chromium
if [[ ${1:-} != --reuse ]]; then
  node scripts/prepare-renderers.mjs
  node_modules/.bin/vite build --config demo-site/vite.config.ts
fi
node_modules/.bin/vite preview --config demo-site/vite.config.ts --host 127.0.0.1 --port "$port" --strictPort &
server=$!
curl -fsS --retry 15 --retry-connrefused --retry-delay 1 "${BASE}drawdb/source.tar.gz" -o "$tools/source.tar.gz"
tar -tzf "$tools/source.tar.gz" | grep -x upstream.tar.gz
node tests/e2e/file-playground.mjs
if [[ $KITS == mui,* ]]; then
  npm run build
  bash tests/e2e/file-consumer.sh
fi

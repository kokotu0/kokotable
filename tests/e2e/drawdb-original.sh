#!/usr/bin/env sh
# 사이트의 drawDB 관계도(홈 데이터 모델 · 서울 · 음악)를 원본 drawDB 앱과 비교하고 읽기 전용 · 이동 · 확대 · 좁은 화면을 본다.
# 원본 앱은 demo-site/drawdb/.upstream 의 원본 설정으로 빌드하고, 사이트와 원본 앱 모두 127.0.0.1 에만 띄운다.
# 저장소 뿌리에서 `sh tests/e2e/drawdb-original.sh`. 사진은 KOKO_SHOTS(기본 /tmp/drawdb-shots)에 남는다.
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
[ -d node_modules ] || npm ci --no-audit --no-fund
pw="${TMPDIR:-/tmp}/koko-site-pw"
if [ ! -x "$pw/node_modules/.bin/playwright" ]; then
  npm install --prefix "$pw" --no-audit --no-fund playwright@1.66.0 >/dev/null
fi
"$pw/node_modules/.bin/playwright" install chromium >/dev/null 2>&1 || "$pw/node_modules/.bin/playwright" install --with-deps chromium
export NODE_PATH="$pw/node_modules"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
node scripts/prepare-renderers.mjs >/dev/null
node demo-site/drawdb/build.mjs
(cd demo-site/drawdb/.upstream && node_modules/.bin/vite build --outDir "$work/upstream-app" --emptyOutDir --logLevel error) \
  > "$work/upstream-build.log" 2>&1 || { tail -40 "$work/upstream-build.log"; exit 1; }
node tests/e2e/drawdb-original.mjs "$work"

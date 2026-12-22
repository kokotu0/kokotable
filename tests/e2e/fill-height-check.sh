#!/usr/bin/env sh
# `fillHeight` 표의 몸통이 정한 높이 안에서 스크롤하는지 진짜 브라우저로 잰다.
#
# jsdom 은 높이를 계산하지 않아 단위 시험은 스타일 사슬만 본다. 여기서는 Storybook 을 정적으로 빌드해
# 띄우고 Playwright 의 Chromium 으로 이야기 '묶음 머리' 를 열어, 표의 스크롤 상자가 화면(이야기의 틀)을
# 넘거나 페이지 자체가 스크롤하면 실패한다. Linux VM 에서 저장소 뿌리에서 `sh tests/e2e/fill-height-check.sh`.
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"

[ -d node_modules ] || npm ci --no-audit --no-fund

work=$(mktemp -d)
server_pid=""
cleanup() {
  [ -n "$server_pid" ] && kill "$server_pid" 2>/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT INT TERM

# 저장소의 의존에 없는 Playwright 는 따로 받아 둔다 — 저장소의 node_modules·lock 을 건드리지 않는다
mkdir -p "$work/pw"
(cd "$work/pw" && npm init -y >/dev/null && npm i --no-audit --no-fund playwright@1 >/dev/null)
(cd "$work/pw" && (npx playwright install --with-deps chromium || npx playwright install chromium))
cp "$root/tests/e2e/fill-height-check.mjs" "$work/pw/check.mjs"

npx storybook build -o "$work/sb" --quiet

port=$((20000 + $$ % 20000))
python3 -m http.server "$port" --bind 127.0.0.1 --directory "$work/sb" >/dev/null 2>&1 &
server_pid=$!

node "$work/pw/check.mjs" "http://127.0.0.1:$port"

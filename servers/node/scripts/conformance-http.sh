#!/usr/bin/env sh
# 공통 시험 묶음의 HTTP 실행기(tests/conformance/conformance.mjs)를 Node 백엔드의 Express 예제(examples/express.ts)에 돌린다.
#
#   sh servers/node/scripts/conformance-http.sh                                   # 씨앗을 넣은 SQLite(메모리)
#   sh tests/conformance/conformance-pg.sh -- sh servers/node/scripts/conformance-http.sh   # 같은 것을 Postgres 위에서
#
# 앱은 늘 127.0.0.1 의 빈 포트에만 연다(밖에서 닿지 않게). 뒤에 준 인자는 실행기로 넘긴다(--area text 등).
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$here/../.." && pwd)

if [ ! -d "$here/node_modules/kysely" ]; then
  echo "servers/node 의존을 깐다 (npm ci)" >&2
  (cd "$here" && npm ci --no-audit --no-fund >/dev/null)
fi

port=$(node -e "const s = require('net').createServer(); s.listen(0, '127.0.0.1', () => { console.log(s.address().port); s.close(); })")
log=$(mktemp "${TMPDIR:-/tmp}/koko-conformance-node.XXXXXX")

# tsx 를 로더로 붙여 node 한 프로세스로 띄운다 — 멈출 때 신호가 곧장 앱에 닿게
if [ -n "${KOKO_CONFORMANCE_PG_URL:-}" ]; then
  (cd "$here" && exec node --import tsx examples/express.ts --port "$port" --pg "$KOKO_CONFORMANCE_PG_URL") >"$log" 2>&1 &
else
  (cd "$here" && exec node --import tsx examples/express.ts --port "$port") >"$log" 2>&1 &
fi
app=$!
stop() {
  kill "$app" 2>/dev/null || true
  wait "$app" 2>/dev/null || true
  rm -f "$log"
}
trap stop EXIT INT TERM

# 씨앗을 넣고 포트를 열 때까지 기다린다(최대 60초)
tries=0
until node -e "fetch('http://127.0.0.1:$port/customers/query', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; do
  tries=$((tries + 1))
  if ! kill -0 "$app" 2>/dev/null || [ "$tries" -ge 120 ]; then
    echo "examples/express.ts 가 뜨지 않았다:" >&2
    cat "$log" >&2
    exit 1
  fi
  sleep 0.5
done

node "$root/tests/conformance/conformance.mjs" "http://127.0.0.1:$port" --without lists "$@"

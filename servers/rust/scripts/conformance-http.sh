#!/usr/bin/env sh
# 공통 시험 묶음의 HTTP 실행기를 Rust 백엔드(examples/server.rs)에 돌린다.
#
#   sh servers/rust/scripts/conformance-http.sh                                       # SQLite 임시 파일
#   sh tests/conformance/conformance-pg.sh -- sh servers/rust/scripts/conformance-http.sh       # 같은 것을 Postgres 위에서
#
# 본보기는 늘 127.0.0.1 의 빈 포트에만 연다(밖에서 닿지 않게). 뒤에 준 인자는 tests/conformance/conformance.mjs 로 넘긴다(--area text 등).
set -eu
crate=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$crate/../.." && pwd)

if ! command -v cargo >/dev/null 2>&1 && [ -f "$HOME/.cargo/env" ]; then
  . "$HOME/.cargo/env"
fi

(cd "$crate" && cargo build --quiet --features axum --example server)
server="${CARGO_TARGET_DIR:-$crate/target}/debug/examples/server"

port=$(node -e "const s = require('net').createServer(); s.listen(0, '127.0.0.1', () => { console.log(s.address().port); s.close(); })")
log=$(mktemp "${TMPDIR:-/tmp}/koko-conformance-rs.XXXXXX")

if [ -n "${KOKO_CONFORMANCE_PG_URL:-}" ]; then
  "$server" --port "$port" --url "$KOKO_CONFORMANCE_PG_URL" >"$log" 2>&1 &
else
  "$server" --port "$port" >"$log" 2>&1 &
fi
app=$!
stop() {
  kill "$app" 2>/dev/null || true
  wait "$app" 2>/dev/null || true
  rm -f "$log"
}
trap stop EXIT INT TERM

# 씨앗을 넣고 포트를 열 때까지 기다린다(최대 60초) — 없는 경로의 404 도 떴다는 뜻이다
tries=0
until node -e "fetch('http://127.0.0.1:$port/').then(() => process.exit(0), () => process.exit(1))" 2>/dev/null; do
  tries=$((tries + 1))
  if ! kill -0 "$app" 2>/dev/null || [ "$tries" -ge 120 ]; then
    echo "Rust 본보기가 뜨지 않았다:" >&2
    cat "$log" >&2
    exit 1
  fi
  sleep 0.5
done

cd "$root"
node tests/conformance/conformance.mjs "http://127.0.0.1:$port" --without lists "$@"

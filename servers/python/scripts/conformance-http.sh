#!/usr/bin/env sh
# 공통 시험 묶음의 HTTP 실행기를 Python 기준 백엔드(servers/python/examples/conformance/app.py)에 돌린다 — HTTP 실행기 자체의 시험.
#
#   sh servers/python/scripts/conformance-http.sh                                   # SQLite 임시 파일
#   sh tests/conformance/conformance-pg.sh -- sh servers/python/scripts/conformance-http.sh   # 같은 것을 Postgres 위에서
#
# 앱은 늘 127.0.0.1 의 빈 포트에만 연다(밖에서 닿지 않게). 뒤에 준 인자는 tests/conformance/conformance.mjs 로 넘긴다(--area text 등).
set -eu
root=$(cd "$(dirname "$0")/../../.." && pwd)

# servers/python/.venv 가 dev 의존(uvicorn · fastapi · psycopg)보다 오래됐으면 servers/python[dev] 를 다시 깐다
ensure_server_deps() {
  if "$root/scripts/server-python.sh" -c "import uvicorn, fastapi, psycopg" >/dev/null 2>&1; then
    return
  fi
  py=$("$root/scripts/server-python.sh" -c "import sys; print(sys.executable)")
  echo "servers/python[dev] 의존을 깐다 ($py)" >&2
  if command -v uv >/dev/null 2>&1; then
    uv pip install --quiet --python "$py" -e "$root/servers/python[dev]"
  else
    "$py" -m pip install --quiet -e "$root/servers/python[dev]"
  fi
}
ensure_server_deps

port=$("$root/scripts/server-python.sh" -c "import socket; s = socket.socket(); s.bind(('127.0.0.1', 0)); print(s.getsockname()[1])")
log=$(mktemp "${TMPDIR:-/tmp}/koko-conformance-app.XXXXXX")

if [ -n "${KOKO_CONFORMANCE_PG_URL:-}" ]; then
  (cd "$root/servers/python" && exec "$root/scripts/server-python.sh" -m examples.conformance.app --port "$port" --url "$KOKO_CONFORMANCE_PG_URL") >"$log" 2>&1 &
else
  (cd "$root/servers/python" && exec "$root/scripts/server-python.sh" -m examples.conformance.app --port "$port") >"$log" 2>&1 &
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
until node -e "fetch('http://127.0.0.1:$port/openapi.json').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; do
  tries=$((tries + 1))
  if ! kill -0 "$app" 2>/dev/null || [ "$tries" -ge 120 ]; then
    echo "conformance.app 이 뜨지 않았다:" >&2
    cat "$log" >&2
    exit 1
  fi
  sleep 0.5
done

node "$root/tests/conformance/conformance.mjs" "http://127.0.0.1:$port" "$@"

#!/usr/bin/env sh
# 버리는 PostgreSQL 을 띄워 공통 시험 묶음을 돌린다 — VM 용. 다른 언어의 실행기도 같은 Postgres 준비를 쓴다.
#
#   sh tests/conformance/conformance-pg.sh                 # Python 서버 pytest(servers/python/tests 의 test_conformance.py · test_records.py · test_connect_examples.py)
#   sh tests/conformance/conformance-pg.sh -- <명령> ...   # 그 명령을 대신 돌린다 (Node · Rust 실행기, conformance-python.sh …)
#
# 명령에는 KOKO_CONFORMANCE_PG_URL=postgresql://postgres@127.0.0.1:<포트>/koko_conformance 가 넘어간다(비밀번호 없음, trust).
# DB 는 비어 있다 — 씨앗(tests/conformance/seed/schema.postgres.sql + rows.json)은 실행기가 넣는다.
# Postgres 는 /tmp 의 새 데이터 폴더에 띄우고 127.0.0.1 의 빈 포트에만 연다. 끝나면 멈추고 지운다.
# initdb 가 없으면 apt 로 postgresql 을 깐다(sudo 가 비밀번호 없이 될 때).
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)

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

if [ "${1:-}" = "--" ]; then
  shift
fi

find_bin() {
  if command -v initdb >/dev/null 2>&1; then
    dirname "$(command -v initdb)"
    return
  fi
  for dir in $(ls -d /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql*/bin /usr/local/opt/postgresql*/bin 2>/dev/null | sort -r); do
    if [ -x "$dir/initdb" ]; then
      echo "$dir"
      return
    fi
  done
}

bin=$(find_bin)
if [ -z "$bin" ] && command -v apt-get >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
  echo "initdb 가 없어 postgresql 을 깐다 (apt)" >&2
  sudo -n apt-get update -qq >/dev/null 2>&1
  sudo -n env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq postgresql >/dev/null 2>&1
  bin=$(find_bin)
fi
if [ -z "$bin" ]; then
  echo "PostgreSQL 의 initdb · pg_ctl 을 찾지 못했다 — postgresql 을 깔거나 PATH 에 넣는다" >&2
  exit 1
fi

# initdb 는 root 로 돌지 않는다 — root 면 postgres 사용자로 돌린다
as_pg() {
  if [ "$(id -u)" = "0" ]; then
    runuser -u postgres -- "$@"
  else
    "$@"
  fi
}

port=$(node -e "const s = require('net').createServer(); s.listen(0, '127.0.0.1', () => { console.log(s.address().port); s.close(); })")
work=$(mktemp -d "${TMPDIR:-/tmp}/koko-pg.XXXXXX")
chmod 755 "$work"
if [ "$(id -u)" = "0" ]; then
  chown postgres "$work"
fi

cleanup() {
  as_pg "$bin/pg_ctl" -D "$work/data" stop -m fast >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT INT TERM

if ! as_pg "$bin/initdb" -D "$work/data" -U postgres --auth=trust --encoding=UTF8 --locale=C >"$work/initdb.log" 2>&1; then
  cat "$work/initdb.log" >&2
  exit 1
fi
# 시험용이라 디스크 동기화를 끈다 — 버리는 DB 다
if ! as_pg "$bin/pg_ctl" -D "$work/data" -l "$work/server.log" -w \
  -o "-c listen_addresses=127.0.0.1 -p $port -k $work -c fsync=off -c full_page_writes=off -c max_connections=200" start >/dev/null; then
  cat "$work/server.log" >&2
  exit 1
fi
as_pg "$bin/createdb" -h 127.0.0.1 -p "$port" -U postgres koko_conformance

KOKO_CONFORMANCE_PG_URL="postgresql://postgres@127.0.0.1:$port/koko_conformance"
export KOKO_CONFORMANCE_PG_URL
echo "PostgreSQL $("$bin/postgres" --version | awk '{print $3}') — $KOKO_CONFORMANCE_PG_URL" >&2

if [ "$#" -gt 0 ]; then
  status=0
  "$@" || status=$?
  exit "$status"
fi

ensure_server_deps
cd "$root/servers/python"
status=0
# 일꾼마다 연결을 몇 개씩 연다 — 일꾼 수를 묶어 max_connections 안에 둔다
"$root/scripts/server-python.sh" -m pytest tests/test_conformance.py tests/test_records.py tests/test_connect_examples.py -n 8 || status=$?
exit "$status"

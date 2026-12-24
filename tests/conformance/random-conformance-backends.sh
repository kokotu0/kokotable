#!/usr/bin/env bash
# random-conformance.sh 가 연 임시 클러스터 안에 서버별 DB 를 만든다.
set -euo pipefail
full=false
pivot=false
whole=false
if [[ ${1:-} == --whole && $# == 1 ]]; then
  whole=true
elif [[ ${1:-} == --full ]]; then
  full=true
  shift
elif [[ ${1:-} == --pivot-full ]]; then
  if (( $# != 1 )); then
    echo "--pivot-full은 단독으로 사용하세요." >&2
    exit 2
  fi
  pivot=true
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/koko-random.XXXXXX")
export TMPDIR="$work"
declare -a apps=()
declare -A tasks=()
cleanup() {
  for pid in "${!tasks[@]}" "${apps[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait || true
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Python 과 Rust 는 시작할 때 public 스키마를 초기화하므로 HTTP 서버와 단위 시험도 분리한다.
pg=${KOKO_CONFORMANCE_PG_URL%/*}/koko_$$
unset KOKO_CONFORMANCE_PG_URL
servers/python/.venv/bin/python - "$pg" "$full" "$whole" <<'PY'
import sys
import psycopg
from psycopg import sql

prefix, full, whole = sys.argv[1:]
url, name = prefix.rsplit("/", 1)
with psycopg.connect(url + "/koko_conformance", autocommit=True) as conn:
    names = ["python", "node", "rust"]
    if whole == "true":
        names.append("java")
        names += ["pivot_" + name for name in names]
    if full == "true":
        names += ["pytest", "vitest", "cargo"]
    for suffix in names:
        conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name + "_" + suffix)))
PY

task() {
  local name=$1
  shift
  "$@" >"$work/$name.log" 2>&1 &
  tasks[$!]=$name
}

start() {
  local name=$1 dir=$2 port pid url probe=customers
  if [[ $name == live ]]; then probe=orders; fi
  shift 2
  port=$(python3 -c "import socket; s=socket.socket(); s.bind(('127.0.0.1',0)); print(s.getsockname()[1])")
  url=http://127.0.0.1:$port
  (cd "$dir" && exec "$@" --port "$port") >"$work/$name.log" 2>&1 &
  pid=$!
  apps+=("$pid")
  for ((i=0; i<200; i++)); do
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    if curl -fs --max-time 3 -H 'content-type: application/json' -d '{}' "$url/$probe/query" >/dev/null; then
      base=$url
      return
    fi
    sleep 0.15
  done
  echo "$name 시작 실패" >&2
  tail -100 "$work/$name.log" >&2
  exit 1
}

if $pivot; then
  declare -A targets=()
  export KOKO_FRONTEND_ROOT="$work/pivot"
  node tests/conformance/pivot-seed.mjs "$KOKO_FRONTEND_ROOT"
  export KOKO_PIVOT_ROWS="$KOKO_FRONTEND_ROOT/tests/conformance/seed/rows.json"
fi

start_db() {
  local db=$1 pg=$2 java_dir=$3
  java=()
  python=()
  node=()
  rust=()
  if [[ $db == *postgres ]]; then
    java=(--pg "jdbc:${pg/postgres@/}_java?user=postgres")
    python=(--url "${pg}_python")
    node=(--pg "${pg}_node")
    rust=(--url "${pg}_rust")
  fi
  start "$db-python" servers/python .venv/bin/python -m examples.conformance.app "${python[@]}"
  export PYTHON_URL=$base
  start "$db-node" servers/node node --import tsx examples/express.ts "${node[@]}"
  export NODE_URL=$base
  start "$db-rust" . "${CARGO_TARGET_DIR:-servers/rust/target}/debug/examples/server" "${rust[@]}"
  export RUST_URL=$base
  if $whole; then
    start "$db-java" "$java_dir" java -XX:ActiveProcessorCount=2 -cp "$root/servers/java/target/classes:$root/servers/java/target/dependency/*" examples.conformance.Main "${java[@]}"
    JAVA_URL=$base
  fi
}

root=$PWD
if $whole; then
  node tests/conformance/pivot-seed.mjs "$work/pivot"
  mkdir -p "$work/pivot/servers/java"
  urls=()
fi
for db in sqlite postgres; do
  start_db "$db" "$pg" servers/java
  if $whole; then
    for engine in python node rust java; do
      var=${engine^^}_URL
      urls+=("$db-$engine=${!var}")
      without=(--without lists)
      [ "$engine" = python ] && without=()
      task "$db-$engine" node tests/conformance/conformance.mjs "${!var}" "${without[@]}" --responses "$work/$db-$engine.json"
    done
    KOKO_FRONTEND_ROOT="$work/pivot" KOKO_PIVOT_ROWS="$work/pivot/tests/conformance/seed/rows.json" \
      start_db "pivot-$db" "${pg}_pivot" "$work/pivot/servers/java"
    task "pivot-$db" env KOKO_PIVOT_OUTPUT="$work/pivot-$db.json" node tests/conformance/pivot-full.mjs \
      "python=$PYTHON_URL" "node=$NODE_URL" "rust=$RUST_URL" "java=$JAVA_URL"
    continue
  fi
  if $full; then
    task "fixed-$db-python" node tests/conformance/conformance.mjs "$PYTHON_URL"
    task "fixed-$db-node" node tests/conformance/conformance.mjs "$NODE_URL" --without lists
    task "fixed-$db-rust" node tests/conformance/conformance.mjs "$RUST_URL" --without lists
  fi
  if $pivot; then
    targets[$db-python]=$PYTHON_URL
    targets[$db-node]=$NODE_URL
    targets[$db-rust]=$RUST_URL
  else
    task "random-$db" env DIALECT="$db" npx tsx tests/conformance/random/run.ts "$@"
  fi
done

if $pivot; then
  for db in sqlite postgres; do
    output=${KOKO_PIVOT_OUTPUT:+$KOKO_PIVOT_OUTPUT.$db.json}
    task "pivot-$db" env KOKO_PIVOT_OUTPUT="$output" node tests/conformance/pivot-full.mjs \
      "python=${targets[$db-python]}" "node=${targets[$db-node]}" "rust=${targets[$db-rust]}"
  done
fi

if $full; then
  task demo bash tests/e2e/custom-demo.sh
  task types bash -ec 'npm run typecheck:tests && npm run site:typecheck && npm run typecheck'
  task links node scripts/check-doc-links.mjs demo-site/docs/guides/conformance.md demo-site/docs/guides/aggregation.md demo-site/docs/client-server-parity.md tests/conformance/README.md
  start live servers/python .venv/bin/python -m uvicorn examples.demo_app:app --host 127.0.0.1
  task frontend env KOKO_LIVE_URL="$base" npm test -- --maxWorkers=4 --testTimeout=30000
  task server env KOKO_CONFORMANCE_PG_URL="${pg}_pytest" bash -ec 'npm run server:lint && npm run server:test'
  task node env KOKO_CONFORMANCE_PG_URL="${pg}_vitest" bash -ec 'cd servers/node && npm run typecheck && npm test'
  task rust env KOKO_CONFORMANCE_PG_URL="${pg}_cargo" cargo test --manifest-path servers/rust/Cargo.toml --all-features
fi

status=0
summary=""
for pid in "${!tasks[@]}"; do
  name=${tasks[$pid]}
  code=0
  wait "$pid" || code=$?
  unset 'tasks[$pid]'
  summary+=" $name=$code"
  echo "$name (exit $code)"
  if (( code != 0 )); then
    status=1
    cat "$work/$name.log"
  elif [[ $name == random-* ]]; then
    cat "$work/$name.log"
  else
    tail -n 8 "$work/$name.log"
  fi
done
echo "$summary"
if $whole; then
  node tests/conformance/whole.mjs "$work" "${urls[@]}" || status=1
  exit "$status"
fi
if (( status )); then
  for file in "$work"/{sqlite,postgres}-python.log; do
    grep -E 'Error:|Exception:' "$file" | cut -c1-200 | sort -u | head -5 || true
  done
  if [[ -e "$work/demo.log" ]]; then
    grep -E 'Error:|진단|Timeout|에러|^Expected|^Received|^  - |^python |^node |^rust ' "$work/demo.log" | cut -c1-280 | tail -8 || true
  fi
  for name in server types frontend rust node; do
    if [[ -e "$work/$name.log" ]]; then
      grep -E '^E |error TS| FAIL |^FAILED|^error|AssertionError|^F[0-9]|^I[0-9]|^E[0-9]' "$work/$name.log" | cut -c1-220 | head -8 || true
    fi
  done
  if $pivot; then exit "$status"; fi
  grep -hE '^원인' "$work"/random-*.log | cut -c1-206 | head -8 || true
  grep -hE '"replay".*응답 오류' "$work"/random-*.log | head -1 | cut -c1-1150 || true
elif ! $pivot; then
  # 두 DB 에서 같은 요청을 같은 횟수로 검사했는지도 확인한다.
  sed 's/^sqlite //' "$work/random-sqlite.log" >"$work/sqlite.txt"
  sed 's/^postgres //' "$work/random-postgres.log" >"$work/postgres.txt"
  diff -u "$work/sqlite.txt" "$work/postgres.txt"
  cat "$work/sqlite.txt"
fi
exit "$status"

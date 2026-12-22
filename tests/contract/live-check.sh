#!/usr/bin/env bash
# 실 백엔드에 koko-table 요청을 그대로 쏴 보는 점검 스크립트.
#
#   BASE=http://127.0.0.1:8765 ENDPOINT=/orders/query \
#     tests/contract/live-check.sh [요청 JSON 디렉터리]
#
# - 기본 대상은 servers/python/examples/demo_app.py 의 주문 조회다.
# - 인증이 필요한 서버에는 TOKEN 으로 발급받은 Bearer 토큰을 넘긴다.
# - 요청 파일: 기본 tests/contract/requests/*.json (vitest contract.test.ts 가 덤프한 것).
# - 출력: 파일마다 HTTP 상태 · meta.total_count · data 건수 · groups.nodes 건수.
#
# 서버가 안 떠 있으면 연결 실패로 끝난다 (타임아웃 5초). 성공/실패 개수로 exit code 를 정한다.
set -u

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BASE="${BASE:-http://127.0.0.1:8765}"
ENDPOINT="${ENDPOINT:-/orders/query}"
TIMEOUT="${TIMEOUT:-5}"
DIR="${1:-$ROOT/tests/contract/requests}"

if [ ! -d "$DIR" ]; then
  echo "요청 디렉터리가 없다: $DIR (먼저 npx vitest run packages/core/src/server/contract.test.ts 로 덤프)" >&2
  exit 2
fi

echo "BASE=$BASE ENDPOINT=$ENDPOINT DIR=$DIR"

headers=(-H 'Content-Type: application/json')
if [ -n "${TOKEN:-}" ]; then
  headers+=(-H "Authorization: Bearer $TOKEN")
fi

# ── 요청 전송 ──
ok=0
bad=0
for file in "$DIR"/*.json; do
  [ -e "$file" ] || continue
  name=$(basename "$file")
  body=$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(json.dumps(d.get("request", d)))' "$file")
  out=$(curl -sS --max-time "$TIMEOUT" -w '\n%{http_code}' \
    "${headers[@]}" \
    -d "$body" "$BASE$ENDPOINT" 2>&1)
  rc=$?
  if [ $rc -ne 0 ]; then
    echo "FAIL $name: 연결 실패 (curl rc=$rc) $out"
    bad=$((bad + 1))
    continue
  fi
  code=$(printf '%s' "$out" | tail -n1)
  json=$(printf '%s' "$out" | sed '$d')
  summary=$(printf '%s' "$json" | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception as e:
    print(f"(JSON 아님: {e})"); sys.exit()
meta = d.get("meta") or {}
groups = d.get("groups") or {}
nodes = groups.get("nodes") or []
headers = groups.get("headers") or []
data = d.get("data") or []
print("total_count={} data={} nodes={} headers={} success={}".format(
    meta.get("total_count"), len(data), len(nodes), len(headers), d.get("success")))
' 2>/dev/null)
  if [ "$code" = "200" ]; then
    echo "PASS $name: HTTP $code $summary"
    ok=$((ok + 1))
  else
    echo "FAIL $name: HTTP $code $(printf '%s' "$json" | head -c 300)"
    bad=$((bad + 1))
  fi
done

echo "passed $ok / failed $bad"
[ "$bad" -eq 0 ]

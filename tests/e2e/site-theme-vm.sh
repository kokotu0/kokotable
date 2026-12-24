#!/usr/bin/env sh
# VM 에서 `npm run site:theme`(문서 · 랜딩 테마와 데모 설정)과 `-- --runtimes`(Python · Node · Rust 백엔드)를
# 한 번에 돌린다. 실행마다 새 DB · 데모 서버 · 사이트 빌드를 127.0.0.1 에만 띄우고(tests/e2e/site-theme.py) 끝나면 닫는다.
# 저장소 뿌리에서 `sh tests/e2e/site-theme-vm.sh`.
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"

. tests/e2e/site-vm-setup.sh
# 두 묶음이 함께 돌아 서버 답이 늦을 수 있다 — 기다리는 한도만 늘리고 확인하는 내용은 같다
export KOKO_SITE_WAIT="${KOKO_SITE_WAIT:-20000}"

log=$(mktemp -d)
export KOKO_SITE_LOCK="$log/building"
npm run site:theme > "$log/theme.log" 2>&1 &
theme=$!
npm run site:theme -- --runtimes > "$log/runtimes.log" 2>&1 &
runtimes=$!
status=0
wait "$theme" || status=1
echo "===== site:theme ($( [ $status = 0 ] && echo 통과 || echo 실패))"
cat "$log/theme.log"
rt=0
wait "$runtimes" || rt=1
echo "===== site:theme -- --runtimes ($( [ $rt = 0 ] && echo 통과 || echo 실패))"
cat "$log/runtimes.log"
[ $status = 0 ] && [ $rt = 0 ]

#!/usr/bin/env sh
# VM 에서 문서 사이트의 라이브 예제를 사람처럼 전부 눌러 본다(tests/e2e/click-all.mjs). 피벗 예제는 `--pivot` 으로 따로 돌린다.
# 버리는 데모 서버와 사이트 빌드를 127.0.0.1 에 띄우고 끝나면 닫는다(tests/e2e/site-theme.py).
#   sh tests/e2e/click-all-vm.sh --kits mui --modes server,client --widths 1280,390 [--only 정규식] [--parts cells,filters] [--out 폴더]
set -eu
cd "$(dirname "$0")/../.."
. tests/e2e/site-vm-setup.sh
KOKO_SITE_SCRIPT=tests/e2e/click-all.mjs npm run site:theme --silent -- "$@"

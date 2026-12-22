#!/usr/bin/env bash
# bash tests/conformance/random-conformance.sh [--full] [무작위 실행기 인자...]
# 서버 빌드와 의존 설치는 두 DB 가 공유한다. 이전 실행이 남긴 DB 주소는 쓰지 않는다.
set -euo pipefail
cd "$(dirname "$0")/../.."
source tests/conformance/prepare-conformance.sh
if [[ ${1:-} == --whole ]]; then
  (cd servers/java && mvn -q -B package && node tests/layout.mjs)
fi
exec sh tests/conformance/conformance-pg.sh -- bash tests/conformance/random-conformance-backends.sh "$@"

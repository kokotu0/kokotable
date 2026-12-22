#!/usr/bin/env bash
# random-conformance.sh 와 같은 의존·빌드가 준비된 VM에서 실행한다.
set -eu
cd "$(dirname "$0")/../.."
export TZ=Asia/Seoul KOKO_FRONTEND_ROOT="$PWD"
exec sh tests/conformance/conformance-pg.sh -- servers/python/.venv/bin/python tests/perf/server.py

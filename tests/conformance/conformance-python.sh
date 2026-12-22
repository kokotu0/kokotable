#!/usr/bin/env sh
# 기존 공통 시험 명령도 서버별 실행기를 사용한다.
exec sh "$(dirname "$0")/../../servers/python/scripts/conformance-http.sh" "$@"

#!/usr/bin/env sh
# servers/python/ 의 의존(pydantic·sqlmodel·pytest)이 깔린 파이썬을 찾아 인자를 그대로 넘긴다.
#
# 찾는 순서: $KOKO_SERVER_PYTHON → servers/python/.venv → 활성 venv($VIRTUAL_ENV) → python3.
# CI 는 servers/python/.venv 를 만들어 두므로 첫 두 개에서 끝난다. 못 찾으면 만드는 법을 말해 준다.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)

if [ -n "$KOKO_SERVER_PYTHON" ]; then
  py="$KOKO_SERVER_PYTHON"
elif [ -x "$here/servers/python/.venv/bin/python" ]; then
  py="$here/servers/python/.venv/bin/python"
elif [ -n "$VIRTUAL_ENV" ] && [ -x "$VIRTUAL_ENV/bin/python" ]; then
  py="$VIRTUAL_ENV/bin/python"
else
  py=python3
fi

if ! "$py" -c 'import sys, pathlib, kokotable_server
sys.exit(pathlib.Path(kokotable_server.__file__).resolve() != pathlib.Path(sys.argv[1]).resolve())' \
    "$here/servers/python/src/kokotable_server/__init__.py" >/dev/null 2>&1; then
  echo "이 저장소의 kokotable_server 개발용 설치를 찾지 못했다 (python: $py)." >&2
  echo "  servers/python/ 환경을 만든다:" >&2
  echo "    cd servers/python && uv venv --python 3.13 .venv && uv pip install -e '.[dev]' --python .venv/bin/python" >&2
  echo "  다른 인터프리터를 쓰려면 KOKO_SERVER_PYTHON 을 준다." >&2
  exit 1
fi

exec "$py" "$@"

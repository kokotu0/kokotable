#!/usr/bin/env bash
# 피벗 설정 패널 예제를 Python 데모 서버(새 DB, 127.0.0.1)에 붙여 브라우저로 쓴다 — tests/e2e/pivot-panel.e2e.mjs.
# VM 에서 저장소 뿌리에서 `bash tests/e2e/pivot-panel.sh`.
set -eu
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export DEMO_DATA_DIR="$work"
[ -d node_modules ] || npm ci --no-audit --no-fund
if ! servers/python/.venv/bin/python -c "import koko_table_server, fastapi, uvicorn" >/dev/null 2>&1; then
  uv venv --python 3.13 servers/python/.venv
  uv pip install -e "./servers/python[fastapi]" uvicorn --python servers/python/.venv/bin/python
fi
pw="${TMPDIR:-/tmp}/koko-site-pw"
if [ ! -x "$pw/node_modules/.bin/playwright" ]; then
  npm install --prefix "$pw" --no-audit --no-fund playwright@1.66.0 >/dev/null
fi
"$pw/node_modules/.bin/playwright" install chromium >/dev/null 2>&1 || "$pw/node_modules/.bin/playwright" install --with-deps chromium
export KOKO_PANEL_OUT="$work/site"
export NODE_PATH="$pw/node_modules"
servers/python/.venv/bin/python - <<'PY'
from multiprocessing import get_context
from pathlib import Path
import os, runpy, socket, subprocess, sys

sys.path.insert(0, str(Path("servers/python").resolve()))
runtime = runpy.run_path("tests/e2e/site-theme.py")
with socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    os.environ["VITE_DEMO_API"] = f"http://127.0.0.1:{listener.getsockname()[1]}"
    server = get_context("fork").Process(target=runtime["demo_shop"], args=(listener,))
    server.start()
    listener.close()
    try:
        sys.exit(subprocess.call(["node", "tests/e2e/pivot-panel.e2e.mjs"]))
    finally:
        server.terminate()
        server.join()
PY

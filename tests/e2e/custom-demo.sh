#!/usr/bin/env bash
# random-conformance.sh --full 이 준비한 의존성과 demo_shop 실행 파일을 쓴다.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
npm install --prefix "$work" --no-audit --no-fund playwright@1.66.0
"$work/node_modules/.bin/playwright" install chromium >/dev/null 2>&1 || "$work/node_modules/.bin/playwright" install --with-deps chromium
export NODE_PATH="$work/node_modules"
export DEMO_DATA_DIR="$work"
servers/python/.venv/bin/python - <<'PY'
import os
import runpy
import socket
import subprocess
import sys
from contextlib import ExitStack
from multiprocessing import get_context
from pathlib import Path

sys.path.insert(0, str(Path("servers/python").resolve()))
from examples.demo_shop.app import DB_PATH

runtime = runpy.run_path("tests/e2e/site-theme.py")
backend = runtime["shop_backend"]
target = Path(os.getenv("CARGO_TARGET_DIR", "servers/rust/target")).resolve()
with ExitStack() as services, socket.socket() as listener:
    os.environ["VITE_DEMO_NODE_API"] = services.enter_context(
        backend(["node", "--import", "tsx", "examples/demo-shop.ts"], DB_PATH, "servers/node")
    )
    os.environ["VITE_DEMO_RUST_API"] = services.enter_context(
        backend([str(target / "debug/examples/demo_shop")], DB_PATH, "servers/rust")
    )
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    os.environ["VITE_DEMO_API"] = f"http://127.0.0.1:{listener.getsockname()[1]}"
    server = get_context("fork").Process(target=runtime["demo_shop"], args=(listener,))
    server.start()
    listener.close()
    try:
        subprocess.run(["node", "tests/e2e/custom-demo.mjs"], check=True)
    finally:
        server.terminate()
        server.join()
PY

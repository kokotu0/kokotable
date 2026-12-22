#!/usr/bin/env bash
# 네 쇼핑몰 서버가 같은 새 DB를 읽도록 하고 브라우저와 클라이언트 엔진으로 대조한다.
set -eu
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export DEMO_DATA_DIR="$work"
: "${NODE_PATH:=$work/node_modules}"
export NODE_PATH
if ! node -e 'require("playwright/test")' 2>/dev/null; then
  npm install --prefix "$work" --no-audit --no-fund playwright@1.66.0
  export NODE_PATH="$work/node_modules"
fi
"$NODE_PATH/.bin/playwright" install chromium
servers/python/.venv/bin/python - <<'PY'
from contextlib import ExitStack
from multiprocessing import get_context
from pathlib import Path
import os, runpy, socket, subprocess, sys

sys.path.insert(0, str(Path("servers/python").resolve()))
from examples.demo_shop.app import DB_PATH

runtime = runpy.run_path("tests/e2e/site-theme.py")
with ExitStack() as services, socket.socket() as listener:
    for lang, command in {
        "node": ["node", "--import", "tsx", "examples/demo-shop.ts"],
        "rust": ["target/debug/examples/demo_shop"],
        "java": ["java", "-cp", "target/classes:target/dependency/*", "koko.examples.demo_shop.Main"],
    }.items():
        os.environ[f"VITE_DEMO_{lang.upper()}_API"] = services.enter_context(
            runtime["shop_backend"](command, DB_PATH, f"servers/{lang}")
        )
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    os.environ["VITE_DEMO_API"] = f"http://127.0.0.1:{listener.getsockname()[1]}"
    server = get_context("fork").Process(target=runtime["demo_shop"], args=(listener,))
    server.start()
    listener.close()
    try:
        commands = ["node tests/e2e/pivot-parity.mjs", "node tests/e2e/pivot.e2e.mjs"]
        checks = [subprocess.Popen(cmd.split()) for cmd in commands]
        sys.exit(any([check.wait() for check in checks]))
    finally:
        server.terminate()
        server.join()
PY

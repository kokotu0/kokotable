#!/usr/bin/env bash
# prepare-conformance.sh와 Java package를 마친 VM에서 실행한다.
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
npm install --prefix "$work" --no-audit --no-fund playwright@1.66.0
"$work/node_modules/.bin/playwright" install chromium
export NODE_PATH="$work/node_modules"
copy=$work/copy
mkdir -p "$copy/servers/java" "$copy/servers/rust"
cp -r scripts package.json contract "$copy/"
mkdir -p "$copy/demo-site/public"
cp -r demo-site/public/real-data "$copy/demo-site/public/"
mkdir "$copy/servers/node"
cp -r servers/node/{src,examples,node_modules,package.json,tsconfig.json} "$copy/servers/node/"
cp -r servers/java/target "$copy/servers/java/"
cp "${CARGO_TARGET_DIR:-servers/rust/target}/debug/examples/demo_shop" "$copy/servers/rust/"
unset DEMO_DATA_DIR
db=$(cd "$work/copy" && test ! -e servers/python && test ! -e .demo-data && node scripts/demo-db.mjs)
export DEMO_DATA_DIR=${db%/*}
node scripts/prepare-renderers.mjs
servers/python/.venv/bin/python - "$db" "$copy" <<'PY'
import os, runpy, socket, subprocess, sys
from contextlib import ExitStack
from multiprocessing import get_context
from pathlib import Path

runtime = runpy.run_path("tests/e2e/site-theme.py")
db = Path(sys.argv[1])
with ExitStack() as services, socket.socket() as listener:
    for engine, command in {
        "node": ["node", "--import", "tsx", "examples/demo-shop.ts"],
        "rust": ["./demo_shop"],
        "java": ["java", "-cp", "target/classes:target/dependency/*", "examples.demo_shop.Main"],
    }.items():
        os.environ[f"VITE_DEMO_{engine.upper()}_API"] = services.enter_context(
            runtime["shop_backend"](command, db, f"{sys.argv[2]}/servers/{engine}")
        )
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    os.environ["VITE_DEMO_API"] = f"http://127.0.0.1:{listener.getsockname()[1]}"
    server = get_context("fork").Process(target=runtime["demo_shop"], args=(listener,))
    server.start()
    listener.close()
    try:
        subprocess.run(["node", "servers/java/tests/demo.mjs", os.environ["VITE_DEMO_JAVA_API"], db], check=True)
        subprocess.run(["node", "tests/conformance/java-live.mjs"], check=True)
    finally:
        server.terminate()
        server.join()
PY

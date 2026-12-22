#!/usr/bin/env sh
# 재적용 뒤의 클라이언트·세 백엔드·실제 브라우저 검사를 VM 한 번에 모은다.
set -eu
cd "$(dirname "$0")/../.."
npm ci --no-audit --no-fund
npm ci --prefix servers/node --no-audit --no-fund
if [ ! -x servers/python/.venv/bin/python ]; then
  uv venv --python 3.13 servers/python/.venv
fi
uv pip install --quiet --python servers/python/.venv/bin/python -e './servers/python[dev]'
pw="${TMPDIR:-/tmp}/koko-multi-runtime-playwright"
npm install --prefix "$pw" --no-audit --no-fund playwright
"$pw/node_modules/.bin/playwright" install --with-deps chromium
NODE_PATH="$pw/node_modules${NODE_PATH:+:$NODE_PATH}"
export NODE_PATH
if ! command -v cargo >/dev/null 2>&1 && [ -f "$HOME/.cargo/env" ]; then
  . "$HOME/.cargo/env"
fi
logs=$(mktemp -d "${TMPDIR:-/tmp}/koko-multi-runtime-check.XXXXXX")
export KOKO_MULTI_RUNTIME_SHOTS="${KOKO_MULTI_RUNTIME_SHOTS:-/tmp/koko-multi-runtime-shots}"

(
  npm test
  npm run typecheck:tests
  node tests/e2e/multi-runtime.e2e.mjs
) >"$logs/frontend.log" 2>&1 &
frontend=$!
(
  npm run contract:verify
  sh tests/conformance/conformance-python.sh
  sh tests/conformance/conformance-pg.sh -- sh -c 'scripts/server-python.sh -m pytest servers/python/tests/test_conformance.py -n 8 && sh tests/conformance/conformance-python.sh'
) >"$logs/python.log" 2>&1 &
python=$!
(
  npm test --prefix servers/node
  sh servers/node/scripts/conformance-http.sh
  sh tests/conformance/conformance-pg.sh -- sh -c 'npm test --prefix servers/node && sh servers/node/scripts/conformance-http.sh'
) >"$logs/node.log" 2>&1 &
node=$!
(
  cargo test --manifest-path servers/rust/Cargo.toml
  sh servers/rust/scripts/conformance-http.sh
  sh tests/conformance/conformance-pg.sh -- sh -c 'cargo test --manifest-path servers/rust/Cargo.toml && sh servers/rust/scripts/conformance-http.sh'
) >"$logs/rust.log" 2>&1 &
rust=$!

status=0
for entry in "frontend:$frontend" "python:$python" "node:$node" "rust:$rust"; do
  name=${entry%:*}
  pid=${entry#*:}
  code=0
  wait "$pid" || code=$?
  echo "$name: exit $code ($logs/$name.log)"
  if [ "$code" -ne 0 ]; then
    status=1
    cat "$logs/$name.log"
  else
    tail -n 35 "$logs/$name.log"
  fi
done
echo "브라우저 사진: $KOKO_MULTI_RUNTIME_SHOTS"
exit "$status"

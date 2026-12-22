#!/usr/bin/env bash
set -eu
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run renderers:prepare
pw="${TMPDIR:-/tmp}/koko-site-pw"
[ -x "$pw/node_modules/.bin/playwright" ] || npm install --prefix "$pw" playwright@1.66.0
"$pw/node_modules/.bin/playwright" install chromium
export NODE_PATH="$pw/node_modules"
(cd servers/rust && cargo build --features axum --example demo_shop)
work=$(mktemp -d)
db=$(node scripts/demo-db.mjs "$work/orders.db")
: > "$work/url"
"${CARGO_TARGET_DIR:-servers/rust/target}/debug/examples/demo_shop" --db "$db" --port 0 > "$work/url" &
pid=$!
trap 'kill "$pid" || true; rm -rf "$work"' EXIT
for _ in {1..150}; do grep -q 'http://127.0.0.1:' "$work/url" && break; sleep .1; done
export VITE_DEMO_RUST_API=$(grep -oE 'http://127.0.0.1:[0-9]+' "$work/url" | head -1)
test -n "$VITE_DEMO_RUST_API"
node tests/e2e/renderer-look.mjs "$work/site"

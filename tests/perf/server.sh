#!/usr/bin/env bash
# Python · Node · Rust 서버의 응답 시간, SQL 시간, 메모리를 주문 3만 건으로 잰다. SQLite 와 임시 PostgreSQL 에서 차례로 돈다.
# 먼저: servers/python/.venv, servers/node 의 npm ci,
#       cargo build --manifest-path servers/rust/Cargo.toml --features axum --example server
# release 로 만든 Rust 는 PERF_RUST_PROFILE=release, 반복 횟수는 PERF_ROUNDS(기본 7).
set -eu
cd "$(dirname "$0")/../.."
export TZ=Asia/Seoul KOKO_FRONTEND_ROOT="$PWD"
exec sh tests/conformance/conformance-pg.sh -- servers/python/.venv/bin/python tests/perf/server.py

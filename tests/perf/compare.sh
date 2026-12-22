#!/usr/bin/env bash
# VM에는 이력이 없다. 로컬에서 만든 기준 소스 묶음과 전송된 소스를 같은 설치로 차례로 측정한다.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
source tests/conformance/prepare-conformance.sh
export PERF_ROUNDS=${PERF_ROUNDS:-9}
export PERF_RUST_PROFILE=release
export CARGO_TARGET_DIR=${CARGO_TARGET_DIR:-$root/servers/rust/target}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

node -v
servers/python/.venv/bin/python -V
rustc -V
for version in before after; do
  echo "===== $version"
  # 빌드 설정과 검사 스크립트는 같게 두고 제품 소스만 바꾼다.
  mkdir "$work/$version"
  tar --exclude=node_modules --exclude=target --exclude=.venv --exclude=__pycache__ --exclude=dist \
    -cf - packages demo-site stories scripts contract tests servers package.json tsconfig.json \
    | tar -C "$work/$version" -xf -
  (
    cd "$work/$version"
    if [[ $version == before ]]; then
      # 이전 MUI와 화면 훅은 원래 위치에서 표 엔진을 상대 경로로 읽는다.
      tar --transform='s,^server\(/\|$\),servers/python\1,' \
        --transform='s,^registry/shadcn/,packages/renderers/shadcn/,' -xzmf "$root/perf-base.tar.gz"
      if [[ -d packages/headless/src ]]; then
        mv packages/renderers/core/src packages/renderers/core/src-current
        ln -s ../../headless/src packages/renderers/core/src
        sed -i 's|kokotable/headless|kokotable/renderers/core|g' packages/renderers/shadcn/components/kokotable/*.tsx
      fi
      if [[ -d packages/mui/src ]]; then
        mv packages/renderers/mui/src packages/renderers/mui/src-current
        ln -s ../../mui/src packages/renderers/mui/src
      fi
    fi
    ln -s "$root/node_modules" .
    ln -s "$root/servers/node/node_modules" servers/node/
    ln -s "$root/servers/python/.venv" servers/python/
    export PYTHONPATH="$PWD/servers/python"
    # 같은 target을 쓰더라도 서로 다른 소스의 실행 파일을 다시 쓰면 안 된다.
    touch servers/rust/src/lib.rs
    cargo build --release --manifest-path servers/rust/Cargo.toml --features axum --example server
    node --expose-gc --import tsx packages/core/bench/clientPipeline.bench.ts
    sh tests/perf/browser.sh
    bash tests/perf/server.sh
  ) | tee "$work/$version.log"
done
for version in before after; do
  grep '^CORE ' "$work/$version.log" | sed 's/^.*"hash"://' >"$work/$version.hash"
  grep '^DB .*"hash"' "$work/$version.log" >>"$work/$version.hash"
done
diff -u "$work/before.hash" "$work/after.hash"

#!/usr/bin/env bash
# 공통 시험과 성능 비교가 같은 의존성과 서버 빌드를 사용한다. 저장소 루트에서 source 한다.
set -euo pipefail
export TZ=Asia/Seoul
unset KOKO_CONFORMANCE_PG_URL
if ! command -v cargo >/dev/null && [[ -f "$HOME/.cargo/env" ]]; then
  source "$HOME/.cargo/env"
fi

install_node_deps() (
  cd "$1"
  key=$(node -v && sha256sum package-lock.json)
  if [[ ! -f node_modules/.random-deps || $(cat node_modules/.random-deps) != "$key" ]]; then
    npm ci --no-audit --no-fund
    echo "$key" >node_modules/.random-deps
  fi
)
install_node_deps .
install_node_deps servers/node
if [[ ! -x servers/python/.venv/bin/python ]]; then
  uv venv --python 3.13 servers/python/.venv
fi
uv pip install --quiet --python servers/python/.venv/bin/python -e './servers/python[dev]'
cargo build --manifest-path servers/rust/Cargo.toml --features axum --examples

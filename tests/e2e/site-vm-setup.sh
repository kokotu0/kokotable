# 사이트 브라우저 시험의 준비 — `site-theme-vm.sh` · `click-all-vm.sh` 가 저장소 뿌리에서 `. tests/e2e/site-vm-setup.sh` 로 읽는다.
# Playwright 는 저장소 의존이 아니라 임시 폴더에 받는다(ci.yml 과 같은 판).
[ -d node_modules ] || npm ci --no-audit --no-fund
[ -d servers/node/node_modules ] || (cd servers/node && npm ci --no-audit --no-fund)
# 새 작업 트리 사본은 원래 폴더의 .venv 를 물고 온다 — 개발용 설치가 이 저장소를 가리키는지까지 본다
if ! sh scripts/server-python.sh -c "import fastapi, uvicorn" >/dev/null 2>&1; then
  uv venv --allow-existing --python 3.13 servers/python/.venv
  uv pip install -e "./servers/python[fastapi]" uvicorn --python servers/python/.venv/bin/python
fi

pw="${TMPDIR:-/tmp}/koko-site-pw"
if [ ! -x "$pw/node_modules/.bin/playwright" ]; then
  npm install --prefix "$pw" --no-audit --no-fund playwright@1.66.0 >/dev/null
fi
"$pw/node_modules/.bin/playwright" install chromium >/dev/null 2>&1 || "$pw/node_modules/.bin/playwright" install --with-deps chromium
export NODE_PATH="$pw/node_modules"

#!/usr/bin/env sh
# shadcn 레지스트리를 빈 shadcn 앱 둘에 실제로 들여와 본다 (계획 multi-runtime 차례 3).
#
#  1. kokotable 을 `npm pack` 묶음으로 만들고, 레지스트리를 127.0.0.1 주소로 묶는다(registry:build --base)
#  2. 빈 앱 둘을 만든다 — Vite(React, radix 판)와 Next.js App Router(base 판). shadcn ui 의 두 판을 다 받는지 본다
#  3. 작은 서버(127.0.0.1)가 /r/*.json 과 서버 모드의 가짜 백엔드(POST /api/table)를 낸다
#  4. `npx shadcn add <주소>` 로 레지스트리 항목 전부를 들여오고, 표 화면(클라이언트 · 서버 모드)을 넣어 `npm run build`
#     — Next.js 는 서버 컴포넌트 페이지가 'use client' 인 KokoTable 을 부른다
#  5. 두 앱을 127.0.0.1 에 띄우고 Playwright Chromium 으로 행 · 정렬 · 필터 · 쪽 넘김 · 콘솔 오류를 본다
#
# 사진은 packages/registry/shadcn/smoke-shots/ 에 남는다. 저장소 뿌리에서 `sh scripts/registry-smoke.sh` (npm · npx 가 망에 닿아야 한다).
# KOKO_SMOKE_KEEP=1 이면 만든 앱 폴더를 지우지 않고 경로를 알린다.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

[ -d node_modules ] || npm ci --no-audit --no-fund

# 레지스트리를 묶는 쪽(registry-build.mjs)과 같은 판 — 판마다 init 이 묻는 것 · 만드는 앱이 다르다
SHADCN="shadcn@4.24.1"
work=$(mktemp -d)
shots="$root/packages/registry/shadcn/smoke-shots"
pids=""
cleanup() {
  for pid in $pids; do kill "$pid" 2>/dev/null || true; done
  if [ "${KOKO_SMOKE_KEEP:-}" = "1" ]; then echo "앱 폴더를 남겼다: $work"; else rm -rf "$work"; fi
}
trap cleanup EXIT INT TERM

base_port=$((20000 + $$ % 20000))
api_port=$base_port
vite_port=$((base_port + 1))
next_port=$((base_port + 2))
api="http://127.0.0.1:$api_port"

wait_url() {
  i=0
  until curl -fsS -o /dev/null "$1"; do
    i=$((i + 1))
    if [ "$i" -gt 120 ]; then echo "뜨지 않았다: $1"; return 1; fi
    sleep 0.5
  done
}

echo "── 1. kokotable 묶음 · 레지스트리 ($work)"
npm pack --silent --pack-destination "$work" >/dev/null
tgz=$(ls "$work"/kokotable-*.tgz)
node scripts/registry-build.mjs --base "$api/r" --out "$work/r"
items=$(node -e 'console.log(require("./packages/registry/shadcn/registry.json").items.map((i) => i.name).join(" "))')
urls=""
for item in $items; do urls="$urls $api/r/$item.json"; done

echo "── 2. 빈 shadcn 앱 둘"
# init 은 판(-b) · 모양(-p)을 묻는다 — 둘 다 주어야 묻지 않고 지나간다
(cd "$work" && npx -y "$SHADCN" init -y -t vite -b radix -p nova -n vite-app --no-monorepo < /dev/null)
(cd "$work" && npx -y "$SHADCN" init -y -t next -b base -p nova -n next-app --no-monorepo < /dev/null)
for app in vite-app next-app; do
  (cd "$work/$app" && npm i --no-audit --no-fund "$tgz" "@tanstack/react-table@^8" "@tanstack/react-virtual@^3")
done

echo "── 3. 레지스트리 · 가짜 백엔드 서버 ($api)"
node scripts/registry-smoke-server.mjs "$api_port" "$work/r" "$work/vite-app" &
pids="$pids $!"
wait_url "$api/health"

echo "── 4. shadcn add · 화면 넣기 · 빌드"
for app in vite-app next-app; do
  # shellcheck disable=SC2086
  (cd "$work/$app" && npx -y "$SHADCN" add -y -o $urls < /dev/null)
  # 항목의 dependencies 에 적힌 kokotable 을 add 가 npm 레지스트리 판으로 깔았을 수 있다 — 시험할 묶음으로 되돌린다
  (cd "$work/$app" && npm i --no-audit --no-fund "$tgz")
  # 예제가 직접 쓰지 않는 항목도 설치 이름과 상대 import 가 맞아야 한다.
  node --input-type=module - "$work/$app" <<'EOF'
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { registry } from "./scripts/registry-stage.mjs";
import { surface, compare } from "./scripts/renderer-api.mjs";

const app = process.argv[2];
const src = fs.existsSync(path.join(app, "src")) ? path.join(app, "src") : app;
const targets = new Set(registry.items.flatMap(item => item.files.map(f => f.target)));
for (const target of targets) {
  const text = fs.readFileSync(path.join(src, target), "utf8");
  for (const { fileName } of ts.preProcessFile(text).importedFiles) {
    if (!fileName.startsWith(".")) continue;
    const dep = path.posix.join(path.posix.dirname(target), fileName) + ".tsx";
    if (!targets.has(dep)) throw new Error(`${target}: 설치되지 않은 경로 ${fileName}`);
  }
}
const cli = entry => path.join(src, "components/kokotable", entry + ".tsx");
// CLI 로 받은 파일 ↔ 같은 이름을 내는 npm 진입점
const npmOf = { index: "table/index", virtual: "table/virtual", "shadcn-renderer": "renderers/shadcn/src/index" };
const npm = entry => path.join(app, "node_modules/kokotable/dist", npmOf[entry] + ".d.ts");
const entries = Object.keys(npmOf);
const program = ts.createProgram(entries.flatMap(entry => [cli(entry), npm(entry)]), {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true, skipLibCheck: true, jsx: ts.JsxEmit.ReactJSX, paths: { "@/*": [path.join(src, "*")] },
});
for (const entry of entries) {
  const expected = surface(program, npm(entry));
  const actual = surface(program, cli(entry));
  compare(expected, actual, program.getTypeChecker(), entry, "npm ↔ CLI");
  console.log(entry, actual.size, "개 공개 이름과 타입 npm ↔ CLI");
}
console.log(`${app}: 부품 ${targets.size}개 설치 경로와 상대 import 확인`);
EOF
done

rows_json="$root/packages/registry/shadcn/smoke/smoke-rows.json"
write_data() {
  node -e '
    const fs = require("fs");
    const [src, rows, out] = process.argv.slice(1);
    const text = fs.readFileSync(src, "utf8").replace("/* @rows */ []", fs.readFileSync(rows, "utf8").trim());
    fs.writeFileSync(out, text);
  ' "$root/packages/registry/shadcn/smoke/smoke-data.ts" "$rows_json" "$1"
}

vite="$work/vite-app"
cp "$root/packages/registry/shadcn/smoke/vite/App.tsx" "$vite/src/App.tsx"
write_data "$vite/src/smoke-data.ts"
# 같은 안내서 코드를 설치된 CLI 경로에서도 컴파일하고 그린다.
sed -n '/^\/\/ src\/Orders.tsx$/,/^```$/p' demo-site/docs/guides/shadcn.md | sed '$d;s|kokotable/renderers/shadcn|@/components/kokotable/shadcn-renderer|g;s|kokotable/table/virtual|@/components/kokotable/virtual|g;s|kokotable/table|@/components/kokotable|g' > "$vite/src/Orders.tsx"
(cd "$vite" && npm run build)

next="$work/next-app"
if [ -d "$next/src/app" ]; then next_src="$next/src"; else next_src="$next"; fi
cp "$root/packages/registry/shadcn/smoke/next/page.tsx" "$next_src/app/page.tsx"
mkdir -p "$next_src/app/server-mode"
cp "$root/packages/registry/shadcn/smoke/next/server-page.tsx" "$next_src/app/server-mode/page.tsx"
write_data "$next_src/smoke-data.ts"
(cd "$next" && NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_KOKO_API="$api" npm run build)

echo "── 5. 띄우고 브라우저로 보기"
(cd "$vite" && exec npx vite preview --host 127.0.0.1 --port "$vite_port" --strictPort) &
pids="$pids $!"
(cd "$next" && NEXT_TELEMETRY_DISABLED=1 exec npx next start -H 127.0.0.1 -p "$next_port") &
pids="$pids $!"
wait_url "http://127.0.0.1:$vite_port/"
wait_url "http://127.0.0.1:$next_port/"

# 저장소의 의존에 없는 Playwright 는 따로 받아 둔다 — 저장소의 node_modules · lock 을 건드리지 않는다
mkdir -p "$work/pw"
(cd "$work/pw" && npm init -y >/dev/null && npm i --no-audit --no-fund playwright@1 >/dev/null)
(cd "$work/pw" && (npx playwright install chromium >/dev/null || npx playwright install --with-deps chromium))
cp "$root/scripts/registry-smoke-check.mjs" "$work/pw/check.mjs"

rm -rf "$shots"
node "$work/pw/check.mjs" "$shots" \
  "vite-client=http://127.0.0.1:$vite_port/?mode=client" \
  "vite-server=http://127.0.0.1:$vite_port/?mode=server&api=$api" \
  "next-client=http://127.0.0.1:$next_port/" \
  "next-server=http://127.0.0.1:$next_port/server-mode" \
  "next-client@390=http://127.0.0.1:$next_port/"
echo "사진: $shots"

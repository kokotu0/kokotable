#!/usr/bin/env bash
# 저장소 경로 별칭과 상위 node_modules가 없는 별도 앱에서 배포물을 읽는다.
set -eu
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
archive="kokotable-$(node -p 'require("./package.json").version').tgz"
npm pack --silent --pack-destination "$work"
test -f "$work/$archive"
cp tests/consumer/*.tsx "$work"
cd "$work"
echo '{"private":true,"type":"module"}' >package.json
export npm_config_audit=false npm_config_fund=false
npm install "./$archive" react@19.2 react-dom@19.2 @tanstack/react-table@8 @types/react@19 @types/react-dom@19 @types/node@24 typescript@5
check() {
  npx tsc --strict --skipLibCheck --target es2022 --module nodenext --jsx react-jsx "$1.tsx"
  node "$1.js"
}
check generic
# MUI 앱의 설치 — demo-site/docs/install.md 의 표와 같다. Tailwind 는 설치하지 않는다
npm install jsdom@26 @types/jsdom@21 @tanstack/react-virtual@3 @mui/material@7 @emotion/react@11 @emotion/styled@11
test ! -e node_modules/tailwindcss
check adapter
# 모든 기본 진입점을 한 번에 묶어 트리 셰이킹 전의 의존성까지 확인한다.
cat >entries.js <<'JS'
import "kokotable/styles.css";
import { filterKinds } from "kokotable/engine";
export * as entry0 from "kokotable/engine";
export * as entry1 from "kokotable/table";
export * as entry2 from "kokotable/table/virtual";
export * as entry5 from "kokotable/renderers/mui";
export * as entry4 from "kokotable/renderers/core";
if (!filterKinds.get("enum")) throw Error("내장 필터 등록 누락");
if (filterKinds.get("commonCode")) throw Error("기본 등록");
JS
"$root/node_modules/.bin/esbuild" entries.js --bundle --platform=node --metafile=graph.json --outfile=entries.cjs
node entries.cjs
# Tailwind 없는 앱이 묶은 표 화면 CSS — 툴바 · 팝오버 유틸리티와 koko-* 안쪽 초기화만 있고 앱 전체 Preflight 는 없다
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const css = readFileSync("entries.css", "utf8");
for (const name of [".flex-wrap", ".gap-x-3", ".truncate", ".bg-popover", ".text-muted-foreground", "[class*=koko-]"]) assert(css.includes(name), name);
assert(!/text-size-adjust|file-selector-button|(^|[},])\s*(html|body)\s*[,{]/.test(css), "Preflight");
JS
node -e 'if (Object.keys(require("./graph.json").inputs).some(p => /kokotable\/dist\/erp[./]/.test(p))) throw Error("기본 진입점에서 ERP를 가져옴")'
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import pkg from "kokotable/package.json" with { type: "json" };
assert(!("./erp" in pkg.exports));
assert.deepEqual(readdirSync("node_modules/kokotable", { recursive: true })
  .filter(path => /(^|\/)erp([./]|$)/i.test(path)), []);
await assert.rejects(import("kokotable/erp"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
JS
echo '기본 표, 앱 확장, Tailwind 없는 MUI 앱의 CSS, 삭제한 진입점과 파일 부재 확인'

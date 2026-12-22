#!/usr/bin/env bash
# 파일 실습에서 복사한 그대로 패키지 공개 진입점과 함께 검사한다.
set -euo pipefail
app=$(mktemp -d .file-consumer-XXXXXX)
trap 'rm -rf "$app"' EXIT
mkdir -p "$app/node_modules/kokotable"
archive=$(npm pack --silent --ignore-scripts --pack-destination "$app")
tar -xzf "$app/$archive" --strip-components=1 -C "$app/node_modules/kokotable"
if tar -tzf "$app/$archive" | grep -Ei 'drawdb|playground|upstream.tar.gz'; then exit 1; fi
cp "${KOKO_SHOTS:-/tmp/fp-shots}/MyTable.tsx" "$app/"
cat > "$app/main.tsx" <<'TSX'
import { createRoot } from "react-dom/client";
import MyTable, { joinFiles } from "./MyTable";
const rows = joinFiles({
  "주문.csv": [{ 주문번호: "A1", 고객번호: "001", 상태: "완료", 금액: 1000 }],
  "고객.xlsx / 고객": [{ 번호: "001", 등급: "VIP" }],
});
if (rows[0].c5 !== "VIP" || rows[0].c3 !== 1000) throw new Error("연결 오류");
createRoot(document.getElementById("app")!).render(
  <MyTable rows={rows}/>);
TSX
echo '<meta charset="utf-8"><div id="app"></div><script type="module" src="/main.tsx"></script>' > "$app/index.html"
node_modules/.bin/tsc --skipLibCheck --strict --noEmit --target es2022 --module esnext --moduleResolution bundler --jsx react-jsx "$app/main.tsx"
APP="$app" node --input-type=module <<'JS'
import { build, preview } from "vite";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const config = { root: process.env.APP, configFile: false, esbuild: { jsx: "automatic" }, logLevel: "error" };
await build(config);
const server = await preview({ ...config, preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port);
  await page.getByText("조건에 맞는 행 1건").waitFor({ timeout: 10000 });
  await page.getByText("VIP", { exact: true }).first().waitFor({ timeout: 10000 });
  console.log("consumer OK");
} finally {
  await browser.close();
  server.httpServer.close();
}
JS

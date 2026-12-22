// 데모 서버의 조회 응답을 파일로 받는다 — 서버 없이 올리는 사이트(VITE_DEMO_STATIC=1)가 같은 주소로 읽는다.
// 쓰는 법: node scripts/demo-data.mjs http://127.0.0.1:8765 site-dist/demo-data
//
// 확장자가 .html 인 까닭: GitHub Pages 는 `/orders/all` 에 `orders/all.html` 을 압축해서 준다.
// 그래서 예제 코드와 복사한 코드가 서버가 있을 때와 같은 주소를 쓴다. 내용은 JSON 이다.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [api, out] = process.argv.slice(2);
if (!api || !out) throw new Error("쓰는 법: node scripts/demo-data.mjs <데모 서버 주소> <폴더>");

const paths = [
  "schema",
  ...["orders", "order_items", "customers", "products"].map((name) => `${name}/all`),
  ...["regions", "categories", "products", "customers"].map((name) => `lookups/${name}`),
];
for (const path of paths) {
  const response = await fetch(`${api}/${path}`);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  const text = await response.text();
  JSON.parse(text);
  const file = join(out, `${path}.html`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  console.log(path, `${(text.length / 1024).toFixed(0)}K`);
}

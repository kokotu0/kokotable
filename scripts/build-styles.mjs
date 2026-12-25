// Tailwind 없는 앱이 불러오는 dist/styles.css 를 만든다. 원본은 scripts/styles.css, 훑는 곳은 theme.css 의 @source(dist/renderers · dist/table).
import { build } from "vite";
import tailwind from "@tailwindcss/vite";
import { readFileSync } from "node:fs";

await build({
  configFile: false,
  logLevel: "warn",
  plugins: [tailwind()],
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: false,
    rollupOptions: { input: "scripts/styles.css", output: { assetFileNames: "styles.css" } },
  },
});
const css = readFileSync("dist/styles.css", "utf8");
// 표 화면 유틸리티와 koko-* 안쪽 초기화가 들어 있고, 앱 전체를 바꾸는 Preflight 는 없어야 한다
for (const name of [".flex-col", ".gap-x-3", ".contents{", ".bg-popover", ".text-muted-foreground", "[class*=koko-] *):before"]) {
  if (!css.includes(name)) throw Error("dist/styles.css 에 " + name + " 없음");
}
if (/text-size-adjust|file-selector-button|(^|[},])\s*(html|body)\s*[,{]/.test(css)) throw Error("dist/styles.css 에 Preflight");
// 소스의 낱말일 뿐인 이름이 class 로 나가면 앱의 같은 이름 요소를 숨기거나 바꾼다
const leaked = css.match(/\.(collapse|visible|table|filter|blur|transition|outline|inline)(?=[{,])/g);
if (leaked) throw Error("dist/styles.css 에 앱과 겹치는 class " + leaked.join(" "));
console.log("dist/styles.css", css.length, "bytes");

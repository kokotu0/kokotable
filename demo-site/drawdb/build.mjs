// drawDB 원본 소스를 풀고 원본의 package-lock.json 그대로 의존성을 설치한 뒤,
// 원본 Vite · React 플러그인 · Tailwind로 편집기(index.html)와 읽기 전용 관계도(viewer.html)를 dist에 만든다.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const up = root + ".upstream/";
const commit = "drawdb-19e1dc4fb8baf5972f5023f0f3b7f57a1b73d0f9";
const sources = ["upstream.tar.gz", "SimpleCanvas.jsx", "editor.jsx", "index.html", "editor.css",
  "viewer.html", "viewer.jsx", "viewer.css", "build.mjs", "LICENSE.txt", "README.md"];
const hash = (...files) => {
  const h = createHash("sha256");
  for (const file of files) h.update(file + "\0").update(readFileSync(file));
  return h.digest("hex");
};
const stamp = (file, value) => existsSync(file) && readFileSync(file, "utf8") === value;

const archive = hash(root + "upstream.tar.gz");
if (!stamp(up + ".koko-source", archive)) {
  rmSync(up, { recursive: true, force: true });
  mkdirSync(up, { recursive: true });
  execFileSync("tar", ["-xzf", "upstream.tar.gz", "-C", ".upstream", "--strip-components=1", commit], { cwd: root });
  writeFileSync(up + ".koko-source", archive);
}
const lock = hash(up + "package-lock.json");
if (!stamp(up + "node_modules/.koko-lock", lock)) {
  execFileSync("npm", ["ci", "--include=dev", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: up, stdio: "inherit" });
  writeFileSync(up + "node_modules/.koko-lock", lock);
}
// 이 폴더의 파일도 원본과 같은 React · Semi UI를 쓰도록 원본 의존성 폴더를 가리킨다.
const link = root + "node_modules";
if (!existsSync(link) || !lstatSync(link).isSymbolicLink() || readlinkSync(link) !== ".upstream/node_modules") {
  rmSync(link, { recursive: true, force: true });
  symlinkSync(".upstream/node_modules", link, "dir");
}

// 사이트 개발 서버가 부를 때도(NODE_ENV=development) 배포용 React 로 묶는다.
process.env.NODE_ENV = "production";
const inputs = hash(...sources.map(name => root + name)) + lock + "production";
if (!stamp(root + "dist/.koko-build", inputs)) {
  const { build } = await import("vite");
  const { default: react } = await import("@vitejs/plugin-react");
  const { default: tailwindcss } = await import("@tailwindcss/postcss");
  await build({
    root, mode: "production", configFile: false, envFile: false, publicDir: false, base: "./", logLevel: "warn",
    plugins: [react()],
    css: { postcss: { plugins: [tailwindcss({ base: up })] } },
    build: {
      assetsDir: "", emptyOutDir: true, chunkSizeWarningLimit: 4000,
      rollupOptions: { input: { index: root + "index.html", viewer: root + "viewer.html" } },
    },
  });
  copyFileSync(root + "LICENSE.txt", root + "dist/LICENSE.txt");
  execFileSync("tar", ["-czf", "dist/source.tar.gz", ...sources], { cwd: root });
  writeFileSync(root + "dist/.koko-build", inputs);
}

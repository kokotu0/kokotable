import { demoKits } from "../scripts/renderers.mjs";
import { existsSync } from "node:fs";

// 문서 사이트에 보이는 서버. 여기에 "node", "rust", "java" 를 더하면 그 안내서 · API · 고르는 칸 · 서버 코드가 다시 나온다.
// VITE_DEMO_NODE_API 같은 주소를 적어 띄우면 그 서버는 이 목록에 없어도 나온다(siteMode.ts endpoint).
// 다시 보이게 할 때는 tests/site/site-static.mjs 의 "옛 Node 주소는 Python 글을 연다"도 함께 고친다.
// 공통 글에서 언어를 견주던 문장과 표는 따로 지웠다 — 이 목록을 줄인 커밋에 있다.
const shown = ["python"];
export const servers = shown.filter(name =>
  existsSync(new URL(`../servers/${name}/src/`, import.meta.url))
);

const labels = {
  mui: "MUI", shadcn: "shadcn", tailwind: "Tailwind CSS", mantine: "Mantine",
  python: "Python", node: "Node", rust: "Rust", java: "Java",
};

/** @type {import("vite").Plugin} */
export const kitsPlugin = {
  name: "installed-kits",
  enforce: "pre",
  transformIndexHtml(html) {
    return html
      .replace("{{kits}}", demoKits.map(name => "·" + labels[name]).join(""))
      .replace("{{servers}}", servers.length ? "와 " + servers.map(name => labels[name]).join("·") + " 백엔드" : "");
  },
  transform(code, id) {
    if (id.endsWith("/src/kits.tsx")) {
      if (!demoKits.length) throw new Error("데모를 열려면 화면 키트 하나와 필요한 패키지를 설치하세요.");
      return code.replace('"./kits/*.tsx"', JSON.stringify(demoKits.map(k => "./kits/" + k + ".tsx")));
    }
  },
};

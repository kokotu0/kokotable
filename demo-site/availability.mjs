import { demoKits } from "../scripts/renderers.mjs";
import { existsSync } from "node:fs";

export const servers = ["python", "node", "rust", "java"].filter(name =>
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

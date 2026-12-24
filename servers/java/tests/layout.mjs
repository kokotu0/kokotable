import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../src/io/kokotable/server/", import.meta.url));
const roles = {
  "": "request table limits serialize errors",
  query: "builder expression scope sorting pagination",
  "query/filters": "common column global_search boolean date linear list number relation text",
  "query/grouping": "aggregate group",
  pivot: "builder types transforms date number",
};
const expected = new Set(Object.entries(roles).flatMap(([directory, names]) =>
  names.split(" ").map(name => directory ? directory + "/" + name : name)));
const api = new Set(["Options.java", "TableQuery.java"]);
const found = new Map();
const errors = [];

function role(directory, file) {
  let name = file.slice(0, -5).replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  if (directory === "query/filters") name = name.replace(/_filter$/, "");
  if (directory === "pivot") name = name.replace(/^(date|number)_transform$/, "$1");
  return directory ? directory + "/" + name : name;
}

function implemented(path) {
  // 주석이나 문자열 안에 적힌 예시 선언은 구현으로 세지 않는다.
  const code = readFileSync(join(source, path), "utf8")
    .replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
      token => token.startsWith("/") ? " " : "literal");
  // 자료형 외에는 메서드 선언이나 예외만 던지는 임시 본문을 구현으로 세지 않는다.
  if (["Options.java", "pivot/Types.java"].includes(path) && /\brecord\s+\w+\s*\(\s*\w+/.test(code)) return true;
  const bodies = code.replace(/\bthrow\b[^;]*;/g, "");
  return /\)\s*(?:throws\s+[\w.,\s]+)?\{[\s\S]*?\b(?:return\s+(?!null\s*;)[^;]+|\w+\.\w+\s*\([^;{}]*\))\s*;/.test(bodies);
}

function inspect(directory = "") {
  for (const entry of readdirSync(join(source, directory), { withFileTypes: true })) {
    const path = directory ? directory + "/" + entry.name : entry.name;
    if (entry.isDirectory() && Object.hasOwn(roles, path)) {
      inspect(path);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith(".java")) {
      errors.push("예상 밖 경로 " + path);
      continue;
    }
    if (!implemented(path)) errors.push("빈 구현 " + path);
    if (api.has(path)) continue;
    const key = role(directory, entry.name);
    if (!expected.has(key)) errors.push("예상 밖 역할 " + path);
    if (found.has(key)) errors.push("역할 중복 " + found.get(key) + ", " + path);
    found.set(key, path);
  }
}

inspect();
for (const key of expected) if (!found.has(key)) errors.push("역할 누락 " + key);
if (errors.length) throw new Error(errors.join("\n"));
console.log("Java 소스 역할 " + expected.size + "개 일치");

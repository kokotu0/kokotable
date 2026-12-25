import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../packages/table/", import.meta.url));
export const registry = JSON.parse(fs.readFileSync(path.join(root, "../registry/shadcn/registry.json"), "utf8"));

// 레지스트리판만 따로 둔 파일 — 패키지판 화면 부품(packages/table/ui.tsx)은 앱의 @/components/ui/* 를 쓰는 판으로 바꾼다
const registryOnly = fileURLToPath(new URL("../packages/registry/shadcn/", import.meta.url));
export const OVERRIDES = { "ui.tsx": "ui.tsx", "shadcn-renderer.tsx": "shadcn-renderer.tsx" };
export const sourceOf = file => OVERRIDES[file] ? path.join(registryOnly, OVERRIDES[file]) : path.join(root, file);

/** 앱에 없는 패키지 안쪽 경로를 앱의 경로로 — `cn` 은 shadcn 앱의 @/lib/utils 에 있다 */
export function rewriteSpec(spec) {
  return /^(\.\.\/)+renderers\/core\/src\/elements\/controls$/.test(spec) ? "@/lib/utils" : spec;
}

function imports(file) {
  const text = fs.readFileSync(sourceOf(file), "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  const specs = source.statements
    .filter(s => ts.isImportDeclaration(s) || ts.isExportDeclaration(s))
    .flatMap(s => s.moduleSpecifier ? [s.moduleSpecifier] : []);
  return { text, source, specs };
}

export function importsOf(file) {
  return imports(file).specs.map(s => rewriteSpec(s.text));
}

// 저장소의 기능별 경로를 앱의 기존 공개 경로로 옮긴다. 주석과 일반 문자열은 건드리지 않는다.
export function stageRegistry(work) {
  const files = registry.items.flatMap(item => item.files);
  const targets = new Map(files.map(file => [file.path, file.target]));
  for (const file of files) {
    const { text, source, specs } = imports(file.path);
    let output = text;
    for (const spec of specs.reverse()) {
      if (rewriteSpec(spec.text) !== spec.text) {
        output = output.slice(0, spec.getStart(source)) + JSON.stringify(rewriteSpec(spec.text)) + output.slice(spec.end);
        continue;
      }
      if (!spec.text.startsWith(".")) continue;
      const dependency = path.posix.join(path.posix.dirname(file.path), spec.text) + ".tsx";
      const target = targets.get(dependency);
      if (!target) throw new Error(`${file.path}: ${dependency} 설치 경로가 없다`);
      const rel = path.posix.relative(path.posix.dirname(file.target), target).replace(/\.tsx$/, "");
      output = output.slice(0, spec.getStart(source)) + JSON.stringify(rel.startsWith(".") ? rel : "./" + rel) + output.slice(spec.end);
    }
    const dest = path.join(work, file.target);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, output);
  }
}

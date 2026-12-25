/**
 * `kokotable/renderers/core` 는 MUI 없는 화면 키트(shadcn …)가 들여오는 곳이다 — 하나라도 MUI · emotion 을 끌고 오면
 * 그 앱은 쓰지도 않는 MUI 를 깔아야 하고, 깔지 않았으면 import 에서 깨진다.
 * 진입점에서 상대 import 를 따라 닿는 모든 모듈을 훑어 막는다.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ENTRY = path.join(ROOT, "packages/renderers/core/src/index.ts");
const SPEC = /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g;

function resolveFile(from: string, spec: string): string | undefined {
  const base = path.resolve(path.dirname(from), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return undefined;
}

/** 진입점에서 닿는 모듈 파일과 바깥 패키지 이름 */
function moduleGraph(entry: string) {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    // 주석 속 예시 코드(`import … from "kokotable"`)는 import 가 아니다
    // 타입만 가져오는 import(`import type` · `typeof import(…)`)는 실행 때 모듈을 불러오지 않는다
    const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
      .replace(/(?:import|export)\s+type\s[^;]*?from\s*["'][^"']+["']/g, "").replace(/typeof\s+import\s*\(\s*["'][^"']+["']\s*\)/g, "");
    for (const match of text.matchAll(SPEC)) {
      const spec = match[1] ?? match[2] ?? match[3];
      if (!spec) continue;
      if (spec.startsWith(".")) {
        const next = resolveFile(file, spec);
        if (next) queue.push(next);
      } else {
        packages.add(spec);
      }
    }
  }
  return { files: [...files], packages: [...packages] };
}

describe("kokotable/renderers/core 의 모듈 그래프", () => {
  const graph = moduleGraph(ENTRY);

  it("훅 모듈까지 닿는다 (훑기가 비어 통과하지 않게)", () => {
    expect(graph.files).toContain(path.join(ROOT, "packages/renderers/core/src/provider.tsx"));
    expect(graph.files.length).toBeGreaterThan(30);
  });

  it("@mui · @emotion 을 import 하지 않는다", () => {
    expect(graph.packages.filter((p) => /^@(mui|emotion)\//.test(p))).toEqual([]);
  });

  it("기본 HTML과 훅은 특정 키트나 공통 화면의 UI 부품을 불러오지 않는다", () => {
    const files = graph.files.map(f => path.relative(ROOT, f).replaceAll("\\", "/"));
    expect(files.filter(f => /^packages\/renderers\/(?!core\/)|^packages\/renderers\/core\/src\/elements\/|^packages\/table\//.test(f))).toEqual([]);
  });

  it("바깥 패키지는 React · TanStack 뿐이다", () => {
    const allowed = /^(react|react-dom|react\/jsx-runtime|@tanstack\/react-table|@tanstack\/react-virtual)$/;
    expect(graph.packages.filter((p) => !allowed.test(p))).toEqual([]);
  });
});

import type { ExampleFile } from "../_shared/contract";

/**
 * 예제 파일 목록 — `<guide>/<name>` → 모듈 · 소스 로더.
 * 둘 다 lazy 라 예제가 없는 글은 예제 코드를 받지 않고, 예제가 있는 글도 그 예제만 받는다.
 */
export type ExampleModule = ExampleFile<any>;

const modules = import.meta.glob<ExampleModule>("../*/*.example.tsx");
const sources = import.meta.glob<string>("../*/*.example.tsx", { query: "?raw", import: "default" });

const pathOf = (name: string) => `../${name}.example.tsx`;

/** `<guide>/<name>` 꼴만 받는다 — 경로를 벗어나는 이름(`../x`)은 목록에 없으니 '찾을 수 없음' 으로 간다 */
export function hasExample(name: string): boolean {
  return Object.hasOwn(modules, pathOf(name));
}

export function loadExample(name: string): Promise<ExampleModule> {
  const load = Object.hasOwn(modules, pathOf(name)) ? modules[pathOf(name)] : undefined;
  return load ? load() : Promise.reject(new Error(`예제 ${name} 이 없습니다`));
}

export function loadExampleSource(name: string): Promise<string> {
  const load = Object.hasOwn(sources, pathOf(name)) ? sources[pathOf(name)] : undefined;
  return load ? load() : Promise.resolve("");
}

/** 있는 예제 이름 전부 — '찾을 수 없음' 상자가 고를 거리를 보여 준다 */
export const EXAMPLE_NAMES: string[] = Object.keys(modules)
  .map((p) => p.replace(/^\.\.\//, "").replace(/\.example\.tsx$/, ""))
  .sort();

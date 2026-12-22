import { demoKits } from "../scripts/renderers.mjs";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/**
 * 안내서의 스토리 지도(`서버 모드 › 목록조회`)를 Storybook 링크로 만들려고, 빌드할 때 stories/*.stories.tsx 를 읽어
 * 제목 → 스토리(export 이름 · 보이는 이름 · id) 표를 `virtual:koko-story-index` 로 낸다.
 * 사이트 묶음에 이야기 소스를 싣지 않으려고 글을 읽지 않고 이 작은 표만 싣는다.
 * id 는 Storybook(CSF) 규칙을 그대로 따른다: toId(id ?? title, storyNameFromExport(exportName)).
 */
const VIRTUAL = "virtual:koko-story-index";
const RESOLVED = `\0${VIRTUAL}`;

/** Storybook `toStartCaseStr` 과 같은 규칙 — export 이름에서 스토리 이름을 만든다 */
export function storyNameFromExport(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/-/g, " ")
    .replace(/\./g, " ")
    .replace(/([^\n])([A-Z])([a-z])/g, (_m, r, o, i) => `${r} ${o}${i}`)
    .replace(/([a-z])([A-Z])/g, (_m, r, o) => `${r} ${o}`)
    .replace(/([a-z])([0-9])/gi, (_m, r, o) => `${r} ${o}`)
    .replace(/([0-9])([a-z])/gi, (_m, r, o) => `${r} ${o}`)
    .replace(/(\s|^)(\w)/g, (_m, r, o) => `${r}${String(o).toUpperCase()}`)
    .replace(/ +/g, " ")
    .trim();
}

/** Storybook `sanitize` */
export function sanitize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ ’–—―′¿'`~!@#$%^&*()_|+\-=?;:'",.<>{}[\]\\/]/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "");
}

export interface StoryEntry {
  /** 스토리 id — `?path=/story/<id>` */
  id: string;
  /** export 이름에서 만든 이름과 `name:` 으로 준 이름 */
  names: string[];
}

function storyFiles(dir: string) {
  const files = readdirSync(dir).filter(f => f.endsWith(".stories.tsx"));
  return [...files, ...demoKits.map(kit => "kits/" + kit + ".stories.tsx").filter(f => existsSync(path.join(dir, f)))].sort();
}

export function readStoryIndex(dir: string): Record<string, StoryEntry[]> {
  const out: Record<string, StoryEntry[]> = {};
  for (const file of storyFiles(dir)) {
    const src = readFileSync(path.join(dir, file), "utf8");
    const title = /\btitle:\s*"([^"]+)"/.exec(src)?.[1];
    if (!title) continue;
    // 제목을 바꿔도 공유한 주소를 유지하는 스토리는 meta.id를 우선한다.
    const id = /const meta: Meta\s*=\s*\{[^}]*?\bid:\s*"([^"]+)"/.exec(src)?.[1] ?? title;
    const exclude = new Set(
      [.../excludeStories:\s*\[([^\]]*)\]/.exec(src)?.[1]?.matchAll(/"([^"]+)"/g) ?? []].map((m) => m[1]!),
    );
    const exports = [...src.matchAll(/^export const ([\p{L}\p{N}_$]+)/gmu)];
    const stories: StoryEntry[] = [];
    exports.forEach((m, i) => {
      const key = m[1]!;
      if (exclude.has(key)) return;
      const body = src.slice(m.index, exports[i + 1]?.index ?? src.length);
      const given = /^\s{2}name:\s*"([^"]+)"/m.exec(body)?.[1];
      const name = storyNameFromExport(key);
      stories.push({ id: `${sanitize(id)}--${sanitize(name)}`, names: given ? [name, given, key] : [name, key] });
    });
    if (stories.length) out[title] = [...(out[title] ?? []), ...stories];
  }
  return out;
}

export function storyIndexPlugin(storiesDir: string): Plugin {
  return {
    name: "koko-story-index",
    resolveId: (id) => (id === VIRTUAL ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return undefined;
      for (const f of storyFiles(storiesDir)) this.addWatchFile(path.join(storiesDir, f));
      return `export default ${JSON.stringify(readStoryIndex(storiesDir))};`;
    },
  };
}

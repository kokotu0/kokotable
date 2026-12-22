/**
 * 공개 이름 목록(`tests/api/*.txt`)과 진입점이 실제로 내보내는 이름이 같은지.
 *
 * 이름을 더하거나 빼거나 바꾸면 이 시험이 깨진다 — 의도한 변경이면 `npm run api:surface` 로 목록을 다시 쓰고
 * 목록의 diff 를 함께 낸다. 공개 표면이 몰래 늘지 않게 하려는 것이다.
 *
 * 목록의 이름이 모두 문서 'API 목록'(`demo-site/docs/api.md`)에 있는지도 본다.
 * 공개 이름마다 설명(JSDoc 첫 문장)이 있는지, 참조 글(`demo-site/docs/api-*.md`)이 지금 코드와 같은지도 본다.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  API_DOC, DOCS_DIR, ENTRIES,
  collectApiDetails,
  diffApi,
  missingDescriptions,
  readApiList,
  renderApiReferenceFiles,
} from "../../scripts/api-surface.mjs";

describe("공개 이름 목록", () => {
  // 컴파일러로 진입점 일곱을 한 번에 읽는다 — 몇 초 걸린다
  const details = collectApiDetails();
  const surface = Object.fromEntries(Object.entries(details.entries).map(([entry, items]) => [entry, items.map((i) => i.name)]));

  for (const { entry, list } of ENTRIES) {
    it(`${entry} 가 tests/api/${list} 와 같다`, () => {
      const listed = readApiList(list);
      expect(listed, `tests/api/${list} 가 없음 — npm run api:surface`).toBeDefined();
      expect(diffApi(listed!, surface[entry]!)).toEqual({ added: [], removed: [] });
    });
  }

  it("목록의 이름이 모두 demo-site/docs/api.md 에 있다", () => {
    const doc = readFileSync(API_DOC, "utf8");
    const missing: string[] = [];
    for (const { entry, list } of ENTRIES) {
      for (const name of readApiList(list) ?? []) {
        if (!new RegExp(`\\b${name.replace(/[$]/g, "\\$")}\\b`).test(doc)) missing.push(`${entry}: ${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("공개 이름마다 설명(JSDoc 첫 문장)이 있다", () => {
    expect(missingDescriptions(details).map((m) => `${m.name} (${m.file})`)).toEqual([]);
  });

  it("참조 글 demo-site/docs/api-*.md 가 지금 코드와 같다 — 다르면 npm run api:surface", () => {
    const { files } = renderApiReferenceFiles(details);
    const stale = Object.entries(files)
      .filter(([file, text]) => {
        const p = path.join(DOCS_DIR, file);
        return !existsSync(p) || readFileSync(p, "utf8") !== text;
      })
      .map(([file]) => file);
    expect(stale).toEqual([]);
  }, 30_000);
});

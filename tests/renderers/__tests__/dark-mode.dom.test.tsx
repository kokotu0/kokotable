/// <reference types="vite/client" />
// 다크 모드 회귀 — 라이브러리는 컬러 스킴을 안 따라가는 고정 색조(grey.50 · primary.50)나 밝은 화면의 고정 색을 쓰지 않는다.
// 그런 값은 다크에서 흰 띠로 남고, 앱이 primary 를 { main } 만으로 덮으면 라이트에서도 undefined 다.
import { describe, expect, it } from "vitest";

describe("고정 색이 코드에 다시 들어오지 않는다", () => {
  // 색을 만드는 곳(palette.ts)과 알파만 쓰는 마스크는 뺀다
  const ALLOWED = [
    "palette.ts:",
    "backgroundColor: theme.palette.background.paper",
    'maskImage: "linear-gradient(to right, #000',
  ];
  const PATTERNS: Array<[string, RegExp]> = [
    ["rgb()/rgba() 숫자", /rgba?\(\s*\d/],
    ["#hex", /#[0-9a-f]{3,8}\b/i],
    ["숫자 색조(warning.50 …)", /["'](?:primary|secondary|error|warning|info|success|grey)\.(?:50|[1-9]00|A[1-7]00)["']/],
    ["JS 팔레트 직접 읽기", /\b\w+\.palette\.\w+/],
  ];
  // jsdom 의 URL 은 file: 을 모르므로 문자열로 푼다
  // Vite 가 렌더러 소스를 글로 읽어 준다(시험 파일은 뺌) — 키는 이 파일에서 본 경로("../content/pinning.ts")
  const SOURCES = import.meta.glob(["../../../packages/renderers/core/src/view/**/*.tsx", "../../../packages/renderers/mui/src/{primitives.tsx,palette.ts}"], {
    query: "?raw", import: "default", eager: true,
  }) as Record<string, string>;

  it("렌더러 소스에 밝은 화면의 고정 색·숫자 색조·팔레트 직접 읽기가 없다", () => {
    const hits: string[] = [];
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
    for (const [key, text] of Object.entries(SOURCES)) {
      const file = key.split("/src/").pop()!;
      text.split("\n").forEach((line, index) => {
        const code = line.trim();
        if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/*")) return;
        const where = `${file}:${index + 1}`;
        for (const [label, pattern] of PATTERNS) {
          if (!pattern.test(code)) continue;
          if (ALLOWED.some((allow) => where.startsWith(allow) || code.includes(allow))) continue;
          hits.push(`${where} (${label}) ${code}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });
});

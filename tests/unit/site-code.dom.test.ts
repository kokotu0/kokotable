import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { codeTextOf, handleCodeCopyClick, renderCodeHtml, tokenLines } from "../../demo-site/src/code/render";
import { grammarOf } from "../../demo-site/src/code/languages";
import { appFiles } from "../../demo-site/src/examples/landing/appFiles.mjs";
import { lines, ownCode, readInput, sample } from "../../demo-site/src/examples/quick/ownData";

/** 낱말 → 남은 갈래. 같은 낱말이 여럿이면 처음 것 */
function typesOf(code: string, lang: string) {
  const found = new Map<string, string>();
  for (const token of tokenLines(code, lang).flat()) {
    const text = token.content.trim();
    if (text && !found.has(text)) found.set(text, token.types.join("."));
  }
  return found;
}

describe("문서 코드", () => {
  it.each(["tsx", "typescript", "bash", "python", "rust", "sql", "toml", "graphql", "css", "json", "markdown"])("%s 문법을 등록한다", (lang) => {
    expect(grammarOf(lang)).toBe(lang);
  });

  it("md 펜스는 마크다운으로 칠한다", () => {
    expect(grammarOf("md")).toBe("markdown");
    const types = typesOf("# 제목\n**굵게** `code` [링크](https://x.y)", "md");
    expect(types.get("제목")).toBe("title.important");
    expect(types.get("`code`")).toBe("code-snippet");
  });

  it("태그 안의 스타일 값은 태그 색이 아니라 글자 · 숫자 · 속성 색이다", () => {
    const types = typesOf('<span style={{ display: "inline-flex", gap: 5 }} className="x">\n  <StatusIcon value={row} />{label}\n</span>', "tsx");
    expect(Object.fromEntries(types)).toMatchObject({
      "<": "tag.punctuation", span: "tag", style: "attr-name", display: "plain", ":": "operator",
      '"inline-flex"': "string", "5": "number", "{": "punctuation", className: "attr-name", '"': "attr-value", x: "attr-value",
      StatusIcon: "tag.class-name", value: "attr-name", row: "plain", label: "plain", "/>": "tag.punctuation",
    });
  });

  it("템플릿의 식과 타입 인자 안쪽도 제 색이다", () => {
    const types = typesOf('const a = `합 ${total * 2}원`;\nconst b = useState<string | "x">();\nconst c = /^\\d+$/i;', "tsx");
    expect(Object.fromEntries(types)).toMatchObject({
      "`": "string", 합: "string", "${": "interpolation-punctuation", total: "plain", "*": "operator", "2": "number", 원: "string",
      useState: "function", string: "builtin", '"x"': "string", "/": "regex", "^": "regex", i: "regex",
    });
  });

  it("요청 JSON 과 SQL 은 이름 · 값 · 예약어를 가른다", () => {
    expect(Object.fromEntries(typesOf('{ "a": 1, "b": "x", "c": true, "d": null }', "json"))).toMatchObject({
      '"a"': "property", "1": "number", '"x"': "string", true: "boolean", null: "null.keyword",
    });
    expect(Object.fromEntries(typesOf("SELECT idx FROM orders WHERE status IN ('대기') LIMIT 10", "sql"))).toMatchObject({
      SELECT: "keyword", "'대기'": "string", "10": "number", IN: "operator",
    });
  });

  it.each([
    ["ts check", 'const tag = "<script>";\n\n  // &amp;\n'],
    ["sh", 'npm i kokotable@1.1.0 && echo "$HOME"'],
    ["constructor", "<img src=x onerror=alert()>\n" + " ".repeat(5000)],
    ["unknown", ""],
  ])("클립보드에 %s 원문만 보낸다", (lang, code) => {
    const root = document.createElement("div");
    root.innerHTML = renderCodeHtml(code, lang);
    expect(root.querySelector("script,img")).toBeNull();
    expect(codeTextOf(root.querySelector("pre")!)).toBe(code);
    if (lang === "sh") {
      expect(root.querySelector(".code-label")?.textContent).toBe("터미널");
      expect(root.querySelector(".token.function")?.textContent).toBe("npm");
    }
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    root.addEventListener("click", handleCodeCopyClick);
    root.querySelector("button")!.click();
    Reflect.deleteProperty(navigator, "clipboard");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(code);
  });
});

describe("첫 예시의 앱 파일", () => {
  const read = (file: string) => readFileSync(`demo-site/src/examples/landing/app/${file}`, "utf8");
  const files = (opts?: Parameters<typeof appFiles>[4]) => Object.fromEntries(appFiles(read, "server", "shadcn", "http://127.0.0.1:9", opts).map(([, name, code]) => [name, code]));

  it("컨트롤 값을 표 선언에 싣는다", () => {
    expect(files({ selection: true, rowNumbers: true, grouping: true, presets: true, columnSet: "basic" })["table.tsx"])
      .toContain('opts: Options = { rowNumbers: true, selection: true, grouping: true, columnSet: "basic" }');
    const off = files({ selection: false, rowNumbers: false, grouping: true, presets: true, columnSet: "advanced" });
    expect(off["table.tsx"]).toContain('opts: Options = { rowNumbers: false, selection: false, grouping: true, columnSet: "advanced" }');
    expect(off["App.tsx"]).toContain("<PresetBar");
    expect(off["data.ts"]).toContain('API = "http://127.0.0.1:9"');
    expect(off["App.tsx"]).toContain("shadcnRenderer");
  });

  it.each([{ presets: false, grouping: true }, { presets: true, grouping: false }])("프리셋이 안 보이면 프리셋 코드를 뺀다 %o", (opts) => {
    const app = files(opts)["App.tsx"]!;
    expect(app).not.toMatch(/Preset|usePresets|store/);
    expect(app.includes("showEmptyGroupingBar")).toBe(opts.grouping);
  });

  it("값을 주지 않으면 앱 파일 그대로다", () => {
    expect(files()["table.tsx"]).toBe(read("table.tsx"));
  });
});

describe("내 데이터", () => {
  it("제목과 값을 문자열로만 코드에 넣고 빈 행 목록을 허용한다", () => {
    const value = '"\n</script>${amount}';
    const fields = [{ key: "주소", header: value, type: "text" as const }];
    const data = { fields, rows: [{ 주소: value }] };
    expect(readInput(lines(fields), lines(data.rows))).toEqual(data);
    expect(ownCode(data, "mui", "auto").split(JSON.stringify(value))).toHaveLength(3);
    expect(readInput(lines(fields), "[]")).toEqual({ fields, rows: [] });
  });

  it.each(["prototype", "constructor", "__proto__", "a.b", "order_no", ""])("키 %s는 거절한다", (key) => {
    expect(readInput(lines([...sample.fields, { key, header: "열", type: "text" }]), "[]")).toMatchObject({ field: "열" });
  });

  it.each([{ amount: "2" }, { amount: null }, {}, { amount: 1, other: "?" }])("잘못된 두 번째 행을 짚는다", (row) => {
    expect(readInput(lines(sample.fields), lines([sample.rows[0], { order_no: "A", ...row }]))).toMatchObject({
      field: "행", message: expect.stringContaining("2행"),
    });
  });
});

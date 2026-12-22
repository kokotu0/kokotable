import { describe, expect, it } from "vitest";
import { matchText, matchTextTerm, parseTextLogic, trimTerm, OP_SYMBOLS } from "./text";

const { or, and, not } = OP_SYMBOLS;

describe("matchTextTerm — 백엔드 TextFilter._apply_term 대응", () => {
  it("fuzzy 는 양쪽 공백을 제거하고 비교한다", () => {
    expect(matchTextTerm("도 담 상사", "도담", "fuzzy")).toBe(true);
    expect(matchTextTerm("도담상사", "도 담", "fuzzy")).toBe(true);
    expect(matchTextTerm("도담상사", "담도", "fuzzy")).toBe(false);
  });

  it("fuzzy 는 대소문자를 무시한다", () => {
    expect(matchTextTerm("ACME Corp", "acme", "fuzzy")).toBe(true);
  });

  it("equals 는 대소문자를 구분한다 (SQL column_str == value)", () => {
    expect(matchTextTerm("ACME", "ACME", "equals")).toBe(true);
    expect(matchTextTerm("ACME", "acme", "equals")).toBe(false);
  });

  it("contains/startsWith/endsWith 는 소문자 비교", () => {
    expect(matchTextTerm("ACME Corp", "me co", "contains")).toBe(true);
    expect(matchTextTerm("ACME Corp", "acme", "startsWith")).toBe(true);
    expect(matchTextTerm("ACME Corp", "corp", "endsWith")).toBe(true);
    expect(matchTextTerm("ACME Corp", "acme", "endsWith")).toBe(false);
  });

  it("notContains", () => {
    expect(matchTextTerm("ACME", "xyz", "notContains")).toBe(true);
    expect(matchTextTerm("ACME", "acm", "notContains")).toBe(false);
  });

  it("NULL 은 어떤 조건에도 걸리지 않는다", () => {
    expect(matchTextTerm(null, "x", "contains")).toBe(false);
    expect(matchTextTerm(null, "x", "notContains")).toBe(false);
    expect(matchTextTerm(undefined, "x", "notEquals")).toBe(false);
  });
});

describe("empty / notEmpty — NULL, 빈 문자열, 공백만 셋 다 비어 있음", () => {
  it("empty", () => {
    expect(matchText(null, true, "empty")).toBe(true);
    expect(matchText("", true, "empty")).toBe(true);
    expect(matchText("   ", true, "empty")).toBe(true);
    expect(matchText("x", true, "empty")).toBe(false);
  });

  it("empty 에 false 를 주면 방향이 뒤집힌다", () => {
    expect(matchText("x", false, "empty")).toBe(true);
    expect(matchText("  ", false, "empty")).toBe(false);
  });

  it('문자열 "false"/"0" 도 뒤집기로 읽는다 (백엔드와 동일)', () => {
    expect(matchText("x", "false", "empty")).toBe(true);
    expect(matchText("x", "0", "empty")).toBe(true);
  });

  it("notEmpty 는 방향이 고정", () => {
    expect(matchText("x", undefined, "notEmpty")).toBe(true);
    expect(matchText("  ", undefined, "notEmpty")).toBe(false);
  });
});

describe("parseTextLogic — 백엔드 파서와 같은 문법", () => {
  it("글리프가 없으면 평문", () => {
    expect(parseTextLogic("배추")).toBeNull();
  });

  it("or 체인", () => {
    const parsed = parseTextLogic(`배추 ${or} 김치`);
    expect(parsed).toEqual({ chain: "or", terms: [{ text: "배추", not: false }, { text: "김치", not: false }] });
  });

  it("and 체인 + 부정 항", () => {
    const parsed = parseTextLogic(`배추 ${and} ${not}김치`);
    expect(parsed?.chain).toBe("and");
    expect(parsed?.terms[1]).toEqual({ text: "김치", not: true });
  });

  it("체인 혼합은 문법 위반 — 평문 취급 (서버는 400)", () => {
    expect(parseTextLogic(`a ${or} b ${and} c`)).toBeNull();
  });

  it("빈 항은 문법 위반", () => {
    expect(parseTextLogic(`배추 ${or} `)).toBeNull();
    expect(parseTextLogic(`${or} 배추`)).toBeNull();
  });

  it("항 중간의 부정 글리프는 문법 위반", () => {
    expect(parseTextLogic(`배${not}추 ${or} 김치`)).toBeNull();
  });

  it("항 수 상한(20)을 넘으면 평문 취급", () => {
    const many = Array.from({ length: 21 }, (_, i) => `t${i}`).join(` ${or} `);
    expect(parseTextLogic(many)).toBeNull();
    const exact = Array.from({ length: 20 }, (_, i) => `t${i}`).join(` ${or} `);
    expect(parseTextLogic(exact)?.terms).toHaveLength(20);
  });

  it("trimTerm 은 BOM 과 NEL 도 지운다 (Python strip 과 JS trim 의 합집합)", () => {
    expect(trimTerm("﻿ 배추 ")).toBe("배추");
  });
});

describe("matchText — 논리식 결합", () => {
  it("or 는 하나라도 맞으면 통과", () => {
    expect(matchText("배추김치", `배추 ${or} 무`, "contains")).toBe(true);
    expect(matchText("깍두기", `배추 ${or} 무`, "contains")).toBe(false);
  });

  it("and 는 모두 맞아야 통과", () => {
    expect(matchText("배추김치", `배추 ${and} 김치`, "contains")).toBe(true);
    expect(matchText("배추무침", `배추 ${and} 김치`, "contains")).toBe(false);
  });

  it("부정 항은 결과를 뒤집는다", () => {
    expect(matchText("배추무침", `배추 ${and} ${not}김치`, "contains")).toBe(true);
    expect(matchText("배추김치", `배추 ${and} ${not}김치`, "contains")).toBe(false);
  });

  it("NULL 셀은 부정 항으로도 살아나지 않는다 (서버의 부정 조건이 NULL 을 거른다)", () => {
    expect(matchText(null, `${not}김치`, "contains")).toBe(false);
  });

  it("논리식에도 연산자가 항별로 적용된다", () => {
    expect(matchText("도 담", `도담 ${or} 없는값`, "fuzzy")).toBe(true);
    expect(matchText("도 담", `도담 ${or} 없는값`, "equals")).toBe(false);
  });
});

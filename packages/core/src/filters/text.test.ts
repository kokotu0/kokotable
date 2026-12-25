import { describe, expect, it } from "vitest";
import { matchText, parseTextLogic, trimTerm, OP_SYMBOLS } from "./text";

const { or, and, not } = OP_SYMBOLS;

describe("empty", () => {
  it('문자열 "false"/"0" 도 뒤집기로 읽는다 (백엔드와 동일)', () => {
    expect(matchText("x", "false", "empty")).toBe(true);
    expect(matchText("x", "0", "empty")).toBe(true);
    expect([matchText("x", 0, "empty"), matchText(null, 0, "empty")]).toEqual([true, false]);
    // 서버의 `trim` 은 빈칸만 지운다
    expect(["  ", "\t", "\n"].map((cell) => matchText(cell, true, "empty"))).toEqual([true, false, false]);
  });
});

describe("parseTextLogic — 백엔드 파서와 같은 문법", () => {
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

/**
 * 텍스트 논리식 파서 조각 — 두 모드가 같은 행 · 같은 400 을 내는지는 공통 시험 묶음(tests/conformance/cases/text.json ·
 * number.json, 실행기 `conformance.test.ts` · servers/python/tests/test_conformance.py)이 본다. 여기는 파서 하나의 규칙만.
 */
import { describe, expect, it } from "vitest";
import { readTextLogic, textLogicError, TextLogicError } from "./text";

describe("텍스트 논리식 — 코어 파서 하나", () => {
  it("readTextLogic 은 문법 위반을 TextLogicError 로 던지고, textLogicError 는 그 사유를 돌려준다", () => {
    expect(() => readTextLogic("배추 ∨ ")).toThrow(TextLogicError);
    expect(textLogicError("배추 ∨ ")).toContain("빈 항");
    expect(textLogicError("배추 ∨ 김치")).toBeUndefined();
    expect(textLogicError("배추")).toBeUndefined();
  });

  it("항 수 상한(20)을 넘으면 서버와 같은 사유", () => {
    const many = Array.from({ length: 21 }, (_, i) => `t${i}`).join(" ∨ ");
    expect(textLogicError(many)).toBe("논리식의 항은 최대 20 개까지 허용한다 (받은 항 수: 21)");
  });

  it("양끝 트림은 서버 TEXT_LOGIC_TRIM 과 같다 — U+001C 도 지운다", () => {
    expect(readTextLogic("\u001C배추 ∨ 김치\u001F")?.terms.map((term) => term.text)).toEqual(["배추", "김치"]);
  });
});

import { describe, expect, it } from "vitest";
import { matchDate, matchDateEmpty, parseDateValue } from "./date";
import { DATE_OPERATORS, offeredOperators } from "./operators";

describe("parseDateValue", () => {
  it("시각 표기가 없으면 날짜만으로 읽는다", () => {
    expect(parseDateValue("2025-01-31")?.dateOnly).toBe(true);
    expect(parseDateValue("2025-01-31T00:00:00")?.dateOnly).toBe(false);
    expect(parseDateValue("2025-01-31 00:00:00")?.dateOnly).toBe(false);
  });

  it("날짜만인 값은 로컬 자정으로 읽는다 (UTC 파싱이면 KST 에서 하루 밀린다)", () => {
    const parsed = parseDateValue("2025-01-31");
    expect(parsed?.date.getFullYear()).toBe(2025);
    expect(parsed?.date.getMonth()).toBe(0);
    expect(parsed?.date.getDate()).toBe(31);
    expect(parsed?.date.getHours()).toBe(0);
  });

  it("파싱 불가 값은 null", () => {
    expect(parseDateValue("어제")).toBeNull();
    expect(parseDateValue("")).toBeNull();
  });
});

describe("한쪽 경계만 있는 구간", () => {
  it("하한만 있으면 그 날 자정부터 포함", () => {
    expect(matchDate("2025-01-01T00:00:00", ["2025-01-01", null], "betweenInclusive")).toBe(true);
    expect(matchDate("2024-12-31T23:59:59", ["2025-01-01", null], "betweenInclusive")).toBe(false);
  });
});

describe("inPeriod — 반열림 [start, end)", () => {
  const now = new Date(2025, 5, 17, 13, 45);

  it("모르는 토큰은 필터를 적용하지 않는다 (서버는 400)", () => {
    expect(matchDate("2025-06-17T00:00:00", "nextCentury", "inPeriod", now)).toBe(true);
  });
});

describe("isEmpty — 출고일이 아직 없는 주문처럼 날짜가 빈 행", () => {
  it("null · undefined · 빈 글자만 비었다고 보고, false 면 뒤집는다", () => {
    for (const value of [null, undefined, ""]) {
      expect(matchDateEmpty(value, true)).toBe(true);
      expect(matchDateEmpty(value, false)).toBe(false);
    }
    expect(matchDateEmpty("2025-01-31", true)).toBe(false);
    expect(matchDateEmpty(new Date(2025, 0, 31), false)).toBe(true);
  });

  it("날짜 · 일시 열의 메뉴에 나온다. 백엔드의 날짜 필터 목록은 그대로다(열 종류와 상관없이 먼저 처리한다)", () => {
    expect(offeredOperators("date")).toContain("isEmpty");
    expect(offeredOperators("datetime")).toContain("isEmpty");
    expect(DATE_OPERATORS).not.toContain("isEmpty");
  });
});

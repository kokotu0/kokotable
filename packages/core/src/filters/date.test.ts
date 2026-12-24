import { describe, expect, it } from "vitest";
import { matchDate, matchDateEmpty, parseDateValue, resolvePeriod, dayAfter } from "./date";
import { DATE_OPERATORS, offeredOperators } from "./operators";

/**
 * 백엔드 `DateFilter` 와의 의미 일치 검증.
 *
 * 여기 있는 케이스는 대부분 **기존 클라이언트 구현이 틀렸던** 지점이다.
 * 기존 `dateBetween` 은 닫힌 구간(`cellDate > maxDate` 면 탈락)이라
 * 상한이 날짜만일 때 그 날의 시각이 붙은 행을 전부 잃었다.
 */

const LAST_DAY_AFTERNOON = "2025-01-31T14:30:00";
const LAST_DAY_MIDNIGHT = "2025-01-31T00:00:00";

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

describe("dayAfter", () => {
  it("월말을 넘긴다", () => {
    const next = dayAfter(new Date(2025, 0, 31));
    expect(next.getMonth()).toBe(1);
    expect(next.getDate()).toBe(1);
  });
});

describe("betweenInclusive — 상한이 날짜만이면 그 날 전체를 포함한다", () => {
  const range = ["2025-01-01", "2025-01-31"];

  it("마지막 날 오후 행이 포함된다 (기존 구현의 유실 지점)", () => {
    expect(matchDate(LAST_DAY_AFTERNOON, range, "betweenInclusive")).toBe(true);
  });

  it("마지막 날 자정 행이 포함된다", () => {
    expect(matchDate(LAST_DAY_MIDNIGHT, range, "betweenInclusive")).toBe(true);
  });

  it("다음 날 자정은 제외된다", () => {
    expect(matchDate("2025-02-01T00:00:00", range, "betweenInclusive")).toBe(false);
  });

  it("하한 당일 자정은 포함된다", () => {
    expect(matchDate("2025-01-01T00:00:00", range, "betweenInclusive")).toBe(true);
  });

  it("하한 전날은 제외된다", () => {
    expect(matchDate("2024-12-31T23:59:59", range, "betweenInclusive")).toBe(false);
  });
});

describe("between (열림) — 경계가 하루 단위로 대칭 이동한다", () => {
  const range = ["2025-01-01", "2025-01-31"];

  it("하한 당일은 제외 (1/1 초과 = 1/2 이상)", () => {
    expect(matchDate("2025-01-01T23:59:59", range, "between")).toBe(false);
    expect(matchDate("2025-01-02T00:00:00", range, "between")).toBe(true);
  });

  it("상한 당일은 제외 (1/31 미만 = 1/31 00:00 미만)", () => {
    expect(matchDate(LAST_DAY_MIDNIGHT, range, "between")).toBe(false);
    expect(matchDate("2025-01-30T23:59:59", range, "between")).toBe(true);
  });
});

describe("한쪽 경계만 있는 구간", () => {
  it("상한만 있으면 그 날까지 포함", () => {
    expect(matchDate(LAST_DAY_AFTERNOON, [null, "2025-01-31"], "betweenInclusive")).toBe(true);
    expect(matchDate("2025-02-01T00:00:00", [null, "2025-01-31"], "betweenInclusive")).toBe(false);
  });

  it("하한만 있으면 그 날 자정부터 포함", () => {
    expect(matchDate("2025-01-01T00:00:00", ["2025-01-01", null], "betweenInclusive")).toBe(true);
    expect(matchDate("2024-12-31T23:59:59", ["2025-01-01", null], "betweenInclusive")).toBe(false);
  });

  it("양쪽 다 비면 전행 통과", () => {
    expect(matchDate(LAST_DAY_AFTERNOON, [null, null], "betweenInclusive")).toBe(true);
  });
});

describe("단일 비교 — 날짜만 값의 하루 구간 규칙", () => {
  it("equals 는 그 날 전체", () => {
    expect(matchDate(LAST_DAY_AFTERNOON, "2025-01-31", "equals")).toBe(true);
    expect(matchDate("2025-02-01T00:00:00", "2025-01-31", "equals")).toBe(false);
  });

  it("lessThanOrEqualTo 는 그 날을 포함 (= 다음 날 미만)", () => {
    expect(matchDate(LAST_DAY_AFTERNOON, "2025-01-31", "lessThanOrEqualTo")).toBe(true);
  });

  it("greaterThan 은 그 날을 제외 (= 다음 날 이상)", () => {
    expect(matchDate(LAST_DAY_AFTERNOON, "2025-01-31", "greaterThan")).toBe(false);
    expect(matchDate("2025-02-01T00:00:00", "2025-01-31", "greaterThan")).toBe(true);
  });

  it("lessThan 은 그 날 자정 미만", () => {
    expect(matchDate(LAST_DAY_MIDNIGHT, "2025-01-31", "lessThan")).toBe(false);
    expect(matchDate("2025-01-30T23:59:59", "2025-01-31", "lessThan")).toBe(true);
  });

  it("notEquals 는 그 날 전체를 제외", () => {
    expect(matchDate(LAST_DAY_AFTERNOON, "2025-01-31", "notEquals")).toBe(false);
    expect(matchDate("2025-01-30T14:30:00", "2025-01-31", "notEquals")).toBe(true);
  });

  it("시각이 붙은 값은 손대지 않는다", () => {
    expect(matchDate(LAST_DAY_MIDNIGHT, LAST_DAY_MIDNIGHT, "equals")).toBe(true);
    expect(matchDate(LAST_DAY_AFTERNOON, LAST_DAY_MIDNIGHT, "equals")).toBe(false);
  });

  it("NULL 셀은 어떤 조건에도 걸리지 않는다", () => {
    expect(matchDate(null, "2025-01-31", "equals")).toBe(false);
    expect(matchDate(null, "2025-01-31", "notEquals")).toBe(false);
  });
});

describe("inPeriod — 반열림 [start, end)", () => {
  const now = new Date(2025, 5, 17, 13, 45); // 2025-06-17 (화)

  it("today", () => {
    expect(matchDate("2025-06-17T00:00:00", "today", "inPeriod", now)).toBe(true);
    expect(matchDate("2025-06-17T23:59:59", "today", "inPeriod", now)).toBe(true);
    expect(matchDate("2025-06-18T00:00:00", "today", "inPeriod", now)).toBe(false);
  });

  it("thisWeek 는 월요일에 시작한다", () => {
    const [start, end] = resolvePeriod("thisWeek", now)!;
    expect(start.getDate()).toBe(16); // 월요일
    expect(end.getDate()).toBe(23);
  });

  it("lastMonth", () => {
    const [start, end] = resolvePeriod("lastMonth", now)!;
    expect(start.getMonth()).toBe(4);
    expect(end.getMonth()).toBe(5);
    expect(matchDate("2025-05-31T23:00:00", "lastMonth", "inPeriod", now)).toBe(true);
    expect(matchDate("2025-06-01T00:00:00", "lastMonth", "inPeriod", now)).toBe(false);
  });

  it("last7days 는 오늘을 포함한 7일", () => {
    const [start, end] = resolvePeriod("last7days", now)!;
    expect(start.getDate()).toBe(11);
    expect(end.getDate()).toBe(18);
  });

  it("thisQuarter", () => {
    const [start] = resolvePeriod("thisQuarter", now)!;
    expect(start.getMonth()).toBe(3); // 2분기 = 4월
  });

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

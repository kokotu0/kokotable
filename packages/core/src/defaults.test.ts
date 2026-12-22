// 숫자·날짜 포맷 캐시 — `toLocaleString` 과 같은 글을 내고, 잘못된 통화는 전처럼 RangeError 를 던진다
import { describe, expect, it } from "vitest";
import { formatLocaleDate, formatLocaleNumber } from "./defaults";
import { tableLocaleOf, TABLE_LOCALE_META } from "./tableLocale";
import { formatNumberText } from "./columns/cellDecor";

const OPTION_SETS: Array<Intl.NumberFormatOptions | undefined> = [
  undefined,
  {},
  { maximumFractionDigits: 2 },
  { maximumFractionDigits: 1 },
  { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  { style: "currency", currency: "KRW" },
  { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 },
  { style: "percent" },
];
const VALUES = [0, -0, 1, 1234.5, -9876543.21, 0.005, 1e21, NaN, Infinity];

describe("formatLocaleNumber · formatLocaleDate", () => {
  it("로캘 · 옵션마다 toLocaleString 과 같은 글 — 두 번째(캐시) 호출도 같다", () => {
    for (const locale of [undefined, "ko-KR", "en-US", "de-DE", "ja-JP"]) {
      for (const options of OPTION_SETS) {
        for (const value of VALUES) {
          const expected = value.toLocaleString(locale ?? "ko-KR", options);
          expect(formatLocaleNumber(value, options, locale)).toBe(expected);
          expect(formatLocaleNumber(value, options && { ...options }, locale)).toBe(expected);
        }
      }
    }
  });

  it("날짜는 toLocaleDateString / toLocaleString 과 같고, 잘못된 날짜는 전처럼 'Invalid Date'", () => {
    const date = new Date(2025, 0, 31, 14, 30, 5);
    for (const locale of ["ko-KR", "en-US", "de-DE"]) {
      expect(formatLocaleDate(date, false, locale)).toBe(date.toLocaleDateString(locale));
      expect(formatLocaleDate(date, true, locale)).toBe(date.toLocaleString(locale));
    }
    expect(formatLocaleDate(date)).toBe(date.toLocaleDateString("ko-KR"));
    expect(formatLocaleDate(new Date("x"))).toBe("Invalid Date");
  });

  it("잘못된 통화 코드는 RangeError — formatNumberText 는 잡아서 통화 없이 그린다", () => {
    expect(() => formatLocaleNumber(1, { style: "currency", currency: "원화" })).toThrow(RangeError);
    expect(() => formatLocaleNumber(1, { style: "currency", currency: "원화" })).toThrow(RangeError);
    expect(formatNumberText(1234, { currency: "원화" })).toBe("1,234");
    expect(formatNumberText(1234.5, { currency: "USD", decimals: 2 }, "en-US")).toBe("$1,234.50");
  });

  it("tableLocaleOf 는 table.options.meta 의 로캘만 읽는다", () => {
    expect(tableLocaleOf({ options: { meta: { [TABLE_LOCALE_META]: "en-US" } } })).toBe("en-US");
    expect(tableLocaleOf({ options: {} })).toBeUndefined();
    expect(tableLocaleOf(undefined)).toBeUndefined();
  });
});

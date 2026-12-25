import { describe, expect, it } from "vitest";
import { formatLocaleNumber } from "./defaults";
import { formatNumberText } from "./columns/cellDecor";

describe("formatLocaleNumber", () => {
  it("잘못된 통화 코드는 RangeError — formatNumberText 는 잡아서 통화 없이 그린다", () => {
    expect(() => formatLocaleNumber(1, { style: "currency", currency: "원화" })).toThrow(RangeError);
    expect(() => formatLocaleNumber(1, { style: "currency", currency: "원화" })).toThrow(RangeError);
    expect(formatNumberText(1234, { currency: "원화" })).toBe("1,234");
    expect(formatNumberText(1234.5, { currency: "USD", decimals: 2 }, "en-US")).toBe("$1,234.50");
  });
});

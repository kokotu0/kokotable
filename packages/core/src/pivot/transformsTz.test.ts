// 서쪽 시간대에서도 날짜만인 값이 그날로 — 필터(parseDateValue)와 같은 읽기여야 칸 조건이 칸의 행을 다 고른다
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyTransform, transformedLabel } from "./transforms";
import { pivotCellStages } from "./cellFilter";

const original = process.env.TZ;
beforeAll(() => { process.env.TZ = "America/New_York"; });
afterAll(() => { process.env.TZ = original; });

describe("날짜만인 값 — 로컬 자정", () => {
  it("2026-01-01 은 뉴욕에서도 2026년 1월 1일", () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBeGreaterThan(0); // 정말 서쪽 시간대에서 돈다
    expect(applyTransform("2026-01-01", "year").value).toBe(2026);
    expect(applyTransform("2026-01-01", "year_month").value).toBe(202601);
    expect(applyTransform("2026-01-01", "year_quarter").value).toBe(20261);
    expect(applyTransform("2026-01-01", "date").value).toBe("2026-01-01");
  });

  it("칸 조건이 그 해의 첫날을 고른다", () => {
    const stages = pivotCellStages([[{ source: "at", transform: "year" }], [{ source: "ch" }]], [2026], ["온라인"])!;
    const range = stages.flatMap((s) => s.columnFilters).filter((f) => f.id === "at").map((f) => f.value);
    expect(range).toContain("2026-01-01");
  });
});

describe("transformedLabel — 값만 있을 때의 라벨", () => {
  it("applyTransform 의 라벨과 같다", () => {
    for (const [raw, transform] of [["2026-11-30", "year"], ["2026-11-30", "year_month"], ["2026-11-30", "year_quarter"], ["2026-11-30", "quarter"], ["2026-11-30", "month"], [123456, "range_100k"]] as const) {
      const { value, label } = applyTransform(raw, transform);
      expect(transformedLabel(value, transform)).toBe(label);
    }
    expect(transformedLabel("서울", "none")).toBeUndefined();
    expect(transformedLabel(null, "year")).toBe("(비어 있음)");
  });
});

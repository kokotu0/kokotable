import type { FilterStage } from "../contract";
import type { PivotColumnSpec } from "./runClientPivot";

/** 한 축 값의 조건 — 같은 열에 두 조건(이상 · 미만)이 걸려도 되게 조건마다 한 단계 */
type Condition = { id: string; operator: "equals" | "greaterThanOrEqualTo" | "lessThan"; value: unknown };

const RANGE_UNITS: Record<string, number> = {
  range_10k: 10_000, range_100k: 100_000, range_1m: 1_000_000, range_10m: 10_000_000, range_100m: 100_000_000,
};

const ymd = (y: number, m: number, d = 1) => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
};

/** 수는 수로, 날짜 글자(YYYY-MM-DD)는 글자로 견준다 */
const order = (a: unknown, b: unknown) => typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));

/** 축 값 하나 → 원본 행 조건. 해 없는 주기 값(월 · 분기 · 주 · 요일)과 빈 값은 조건으로 못 적어 `null` */
function conditionsOf(axis: PivotColumnSpec, value: unknown): Condition[] | null {
  if (value === null || value === undefined || value === "") return null;
  const id = axis.source;
  const range = (from: unknown, to: unknown): Condition[] => [
    { id, operator: "greaterThanOrEqualTo", value: from }, { id, operator: "lessThan", value: to },
  ];
  const n = Number(value);
  switch (axis.transform ?? "none") {
    case "none": return [{ id, operator: "equals", value }];
    case "year": return range(ymd(n, 1), ymd(n + 1, 1));
    case "year_month": return range(ymd(Math.floor(n / 100), n % 100), ymd(Math.floor(n / 100), n % 100 + 1));
    case "year_quarter": {
      const y = Math.floor(n / 10), q = n % 10;
      return range(ymd(y, q * 3 - 2), ymd(y, q * 3 + 1));
    }
    case "date": {
      const [y, m, d] = String(value).split("-").map(Number);
      return range(ymd(y!, m!, d!), ymd(y!, m!, d! + 1));
    }
    default: {
      const unit = RANGE_UNITS[axis.transform ?? ""];
      return unit ? range(n, n + unit) : null;
    }
  }
}

/**
 * 피벗 칸 하나의 원본 행 조건 — 행 · 열 축의 맨 위 단계부터의 값으로 요청 꼴 `filterStages` 를 만든다.
 * 표의 지금 조건 **뒤에** 거는 단계라 두 모드 같은 행이 남는다(계약 그대로).
 * 연도 · 연-월 · 날짜 · 금액 구간은 "이상 · 미만" 범위로 적는다. 조건으로 못 적는 값이 끼거나 8단계를 넘으면 `null`.
 * @param axes - 깊이를 자르기 전의 축(경로 단계 포함).
 * @param rowValues - 행 축 맨 위부터의 값(합계 칸이면 빈 배열).
 * @param columnValues - 열 축 맨 위부터의 값(행 합계 칸이면 빈 배열).
 */
export function pivotCellStages(
  axes: readonly [readonly PivotColumnSpec[], readonly PivotColumnSpec[]],
  rowValues: readonly unknown[],
  columnValues: readonly unknown[],
): FilterStage[] | null {
  const all: Condition[] = [];
  for (const [axis, values] of [[axes[0], rowValues], [axes[1], columnValues]] as const) {
    for (let i = 0; i < values.length; i++) {
      const spec = axis[i];
      if (!spec) return null;
      const found = conditionsOf(spec, values[i]);
      if (!found) return null;
      all.push(...found);
    }
  }
  // 같은 열 같은 연산자가 겹치면(연도 › 연-월) 좁은 쪽만 — 범위 안의 범위다
  const merged = new Map<string, Condition>();
  for (const c of all) {
    const key = `${c.id}\u0000${c.operator}`;
    const prev = merged.get(key);
    if (!prev || (c.operator === "greaterThanOrEqualTo" ? order(c.value, prev.value) > 0 : c.operator === "lessThan" ? order(c.value, prev.value) < 0 : true)) merged.set(key, c);
  }
  const conditions = [...merged.values()];
  if (conditions.length === 0 || conditions.length > 8) return null;
  return conditions.map((c) => ({ columnFilters: [{ id: c.id, value: c.value }], columnFilterFns: { [c.id]: c.operator } }));
}

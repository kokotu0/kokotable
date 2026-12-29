import { pivotColumnRef, resolvePivotLeaf, withPivotColumnOrder } from "./analysis";
import { sanitizePivotSpec } from "../addons/preset";
import { describe, expect, it } from "vitest";
import { applyTransform, formatKoreanAmount } from "./transforms";
import { runClientPivot, transposePivot, type PivotSpec } from "./runClientPivot";
import type { TableColumnDefs } from "../types/column";

interface Sale {
  channel: string;
  region: string;
  ordered_at: string;
  amount: number;
}

const sales: Sale[] = [
  { channel: "쿠팡", region: "서울", ordered_at: "2025-01-15", amount: 1000 },
  { channel: "쿠팡", region: "서울", ordered_at: "2025-02-20", amount: 2000 },
  { channel: "쿠팡", region: "부산", ordered_at: "2025-01-05", amount: 500 },
  { channel: "네이버", region: "서울", ordered_at: "2025-02-10", amount: 3000 },
  { channel: "네이버", region: "부산", ordered_at: "2025-03-01", amount: 700 },
];

describe("변환 — 백엔드 transforms 와 값·라벨 일치", () => {
  it("연/분기/월/요일", () => {
    expect(applyTransform("2025-05-17", "year")).toEqual({ value: 2025, label: "2025년" });
    expect(applyTransform("2025-05-17", "quarter")).toEqual({ value: 2, label: "Q2" });
    expect(applyTransform("2025-05-17", "month")).toEqual({ value: 5, label: "5월" });
    // 2025-05-17 은 토요일
    expect(applyTransform("2025-05-17", "day_of_week")).toEqual({ value: 6, label: "토" });
  });

  it("숫자 범위는 하한으로 묶고 한국식으로 라벨링", () => {
    expect(applyTransform(125_000, "range_100k")).toEqual({ value: 100_000, label: "10만~20만" });
    expect(applyTransform(3_500_000, "range_1m")).toEqual({ value: 3_000_000, label: "300만~400만" });
    expect(applyTransform(250_000_000, "range_100m")).toEqual({ value: 200_000_000, label: "2억~3억" });
  });

  it("한국식 금액 표기", () => {
    expect(formatKoreanAmount(0)).toBe("0");
    expect(formatKoreanAmount(120_000_000)).toBe("1억2000만");
    expect(formatKoreanAmount(10_000)).toBe("1만");
  });

  it("변환 불가 값은 비어 있음으로", () => {
    expect(applyTransform(null, "month")).toEqual({ value: null, label: "(비어 있음)" });
    expect(applyTransform("어제", "year")).toEqual({ value: null, label: "(비어 있음)" });
  });
});

describe("1.11.0에서 저장한 열별 순위와 정렬", () => {
  const rows = [
    { region: "A", customer: { grade: "null" }, amount: 100 }, { region: "A", customer: null, amount: 1 },
    { region: "B", customer: { grade: "null" }, amount: 1 }, { region: "B", customer: null, amount: 100 },
  ];
  const base: PivotSpec = { axes: [[{ source: "region" }], [{ source: "customer.grade" }]], values: [{ source: "amount", agg: "sum" }] };
  function restore(leafKey: string, column?: Record<string, string | null>) {
    const target = { valueKey: "amount_SUM", leafKey, column };
    return [{ topN: { ...target, count: 1 } }, { rowSort: { ...target, direction: "desc" } }].map(condition => {
      const spec = sanitizePivotSpec(JSON.parse(JSON.stringify({ ...base, ...condition })))!;
      return runClientPivot(rows, spec).rows.map(row => row.value);
    });
  }
  it("문자열 null과 누락 값에 붙었던 키를 각각 복원한다", () => {
    expect(restore("null")).toEqual([["A"], ["A", "B"]]);
    expect(restore("undefined")).toEqual([["B"], ["B", "A"]]);
  });
  it("원본 경로가 있으면 열 키가 달라져도 경로가 우선이다", () => {
    expect(restore("null", { "customer.grade": "null" })).toEqual([["A"], ["A", "B"]]);
    expect(restore("~null", { "customer.grade": null })).toEqual([["B"], ["B", "A"]]);
  });
  it("빈 두 갈래가 합쳐지면 옛 키만으로 순위를 매기지 않고 원본 경로를 다시 고를 수 있다", () => {
    const data = [...rows, { region: "A", customer: { grade: null }, amount: 5 }];
    for (const leafKey of ["null", "undefined"]) {
      const topN = { leafKey, valueKey: "amount_SUM", count: 1 };
      const unresolved = runClientPivot(data, { ...base, topN });
      expect(unresolved.rows.map(r => r.value)).toEqual(["A", "B"]);
      expect(runClientPivot(data, { ...base, topN: { ...topN, column: { "customer.grade": null } } }).rows.map(r => r.value)).toEqual(["B"]);
    }
  });
  it("여러 단계의 열에서 형제별로 이전 키를 복원하고 같은 글자의 다른 갈래와 섞지 않는다", () => {
    const data = rows.map(row => ({ ...row, zone: "east" }));
    const nested: PivotSpec = { ...base, axes: [base.axes[0], [{ source: "zone" }, ...base.axes[1]]] };
    const by = (leafKey: string) => runClientPivot(data, { ...nested, topN: { leafKey, valueKey: "amount_SUM", count: 1 } });
    expect(by("east|null").rows.map(r => r.value)).toEqual(["A"]);
    expect(by("east|undefined").rows.map(r => r.value)).toEqual(["B"]);
  });
  it("접힌 열의 이름과 원본 경로는 보이는 단계만 쓰고 열 재배치는 막는다", () => {
    const nested: PivotSpec = { ...base, axes: [base.axes[0], [...base.axes[1], { source: "amount" }]] };
    const collapsed = { ...nested, depth: { columns: 1 } };
    const result = runClientPivot(rows, collapsed);
    const column = pivotColumnRef(result, nested, "null");
    expect(column).toEqual({ "customer.grade": null });
    expect(withPivotColumnOrder(result, nested, result.leafKeys)).toBeUndefined();
    const target = { valueKey: "amount_SUM", leafKey: "null", column };
    expect(resolvePivotLeaf(result, nested, target)).toBe("null");
    expect(runClientPivot(rows, { ...collapsed, topN: { ...target, count: 1 } }).rows[0]?.value).toBe("B");
    expect(runClientPivot(rows, { ...collapsed, rowSort: { ...target, direction: "desc" } }).rows[0]?.value).toBe("B");
  });
  it("이전 JSON에서 undefined만 빠진 경로는 남은 값도 일치해야 복구한다", () => {
    const data = rows.map(row => ({ ...row, zone: "east" }));
    const nested: PivotSpec = { ...base, axes: [base.axes[0], [{ source: "zone" }, ...base.axes[1]]] };
    const restore = (zone: string) => runClientPivot(data, sanitizePivotSpec({ ...nested,
      rowSort: { direction: "desc", valueKey: "amount_SUM", leafKey: "east|undefined", column: { zone } },
    })!);
    expect(restore("east").rows.map(r => r.value)).toEqual(["B", "A"]);
    expect(restore("west").rowSort).toBeUndefined();
  });
  it("하위 열의 짧아진 JSON 경로는 접으면 쉬고 다시 펼치면 복구한다", () => {
    const data = [{ region: "A", zone: "east", customer: null, amount: 100 },
      { region: "B", zone: "east", customer: null, amount: 1 },
      { region: "B", zone: "east", customer: { grade: "gold" }, amount: 200 }];
    const nested: PivotSpec = { ...base, axes: [base.axes[0], [{ source: "zone" }, ...base.axes[1]]] };
    const rowSort = { valueKey: "amount_SUM", direction: "desc" as const, leafKey: "east|undefined", column: { zone: "east" } };
    const by = (columns: number, leafKey = rowSort.leafKey) => runClientPivot(data, { ...nested, depth: { columns }, rowSort: { ...rowSort, leafKey } });
    expect(by(2).rows[0]?.value).toBe("A");
    expect(by(1).rowSort).toBeUndefined();
    expect(by(1).rows[0]?.value).toBe("A");
    expect(by(1, "east").rows[0]?.value).toBe("B");
    expect(by(2).rowSort?.column).toEqual({ zone: "east", "customer.grade": null });
  });
  it("복원한 정렬을 결과에서 다시 저장해도 대상이 바뀌지 않는다", () => {
    for (const [leafKey, winner] of [["undefined", "B"], ["null", "A"]] as const) {
      const result = runClientPivot(rows, { ...base, rowSort: { valueKey: "amount_SUM", leafKey, direction: "desc" } });
      expect(result.rows[0]?.value).toBe(winner);
      const restored = sanitizePivotSpec(JSON.parse(JSON.stringify({ ...base, rowSort: result.rowSort })))!;
      expect(runClientPivot(rows, restored).rows[0]?.value).toBe(winner);
      expect(restored.rowSort?.column).toEqual({ "customer.grade": winner === "A" ? "null" : null });
    }
  });
  it("날짜 객체 아래에서 이전 순위와 정렬을 실행하되 다시 저장할 때는 처음 키를 유지한다", () => {
    const day = new Date("2026-01-01");
    const data = rows.map(row => ({ ...row, day }));
    const nested: PivotSpec = { ...base, axes: [base.axes[0], [{ source: "day" }, ...base.axes[1]]] };
    for (const [suffix, winner] of [["undefined", "B"], ["null", "A"]] as const) {
      const target = { valueKey: "amount_SUM", leafKey: `${day}|${suffix}` };
      expect(runClientPivot(data, { ...nested, topN: { ...target, count: 1 } }).rows.map(r => r.value)).toEqual([winner]);
      for (const column of [undefined, { day: day.toISOString(), ...(suffix === "null" && { "customer.grade": "null" }) }]) {
        const rowSort = { ...target, column, direction: "desc" as const };
        const result = runClientPivot(data, { ...nested, rowSort });
        expect(result.rows[0]?.value).toBe(winner);
        expect(result.rowSort).toEqual(rowSort);
        expect(runClientPivot(data, { ...nested, rowSort: result.rowSort }).rows[0]?.value).toBe(winner);
      }
    }
    const wrong = { valueKey: "amount_SUM", leafKey: `${day}|undefined`, column: { day: "다른 날짜" }, count: 1 };
    expect(runClientPivot(data, { ...nested, topN: wrong }).rows).toHaveLength(2);
  });
  it("날짜 객체와 ISO 문자열이 함께 있으면 입력 순서 대신 검증된 저장 키로 구별한다", () => {
    const day = new Date("2026-01-01"), iso = day.toISOString();
    const data = [{ region: "B", day: iso, amount: 1 }, { region: "A", day, amount: 100 }];
    const spec: PivotSpec = { ...base, axes: [base.axes[0], [{ source: "day" }]] };
    for (const input of [data, [...data].reverse()]) {
      for (const [leafKey, expected] of [[String(day), "A"], [iso, "B"]] as const) {
        const target = { valueKey: "amount_SUM", leafKey, column: { day: iso } };
        const sorted = runClientPivot(input, { ...spec, rowSort: { ...target, direction: "desc" } });
        expect(sorted.rows[0]?.value).toBe(expected);
        expect(runClientPivot(input, { ...spec, rowSort: sorted.rowSort }).rows[0]?.value).toBe(expected);
        expect(runClientPivot(input, { ...spec, topN: { ...target, count: 1 } }).rows.map(r => r.value)).toEqual([expected]);
        expect(resolvePivotLeaf(sorted, spec, { leafKey, column: { day: "다른 날짜" } })).toBeNull();
      }
    }
  });
  it("대상 열이 없으면 다른 열이나 앞 행을 임의로 뽑지 않는다", () => {
    expect(restore("없음")).toEqual([["A", "B"], ["A", "B"]]);
    expect(restore("null", { "customer.grade": "없음" })).toEqual([["A", "B"], ["A", "B"]]);
  });
});

describe("runClientPivot — 다중 축", () => {
  it("관계가 없는 행과 관계 열이 null인 행은 같은 빈 축으로 묶고 문자열은 구별한다", () => {
    const rows = [
      { customer: null, amount: 10 },
      { customer: { grade: null }, amount: 20 },
      { customer: { grade: "null" }, amount: 40 },
      { customer: { grade: "undefined" }, amount: 80 },
    ];
    const axis = [{ source: "customer.grade" }];
    const values = [{ source: "amount", agg: "sum" }] as const;
    const byRow = runClientPivot(rows, { axes: [axis, []], values: [...values] });
    expect(byRow.rows.map(r => [r.value, r.count, r.total.amount_SUM])).toEqual([
      ["null", 1, 40], ["undefined", 1, 80], [null, 2, 30],
    ]);
    const byColumn = runClientPivot(rows, { axes: [[], axis], values: [...values] });
    expect(byColumn.columns.map(c => [c.value, byColumn.rows[0]!.cells[c.key]?.amount_SUM])).toEqual([
      ["null", 40], ["undefined", 80], [null, 30],
    ]);
    expect(byColumn.grandTotal.amount_SUM).toBe(150);
  });

  it("같은 날짜의 분기와 월을 따로 계산하고 편집 뒤에도 축과 합계가 맞는다", () => {
    const data = sales.slice(0, 2).map((row) => ({ ...row, ordered_at: "2025-05-15T00:00:00" }));
    let reads = 0;
    let labels = 0;
    const columns: TableColumnDefs<Sale> = [
      { id: "date", header: "주문일", accessorFn: (row) => { reads++; return row.ordered_at; } },
      { id: "double", header: "두 배", accessorFn: (row) => row.amount * 2 },
    ];
    const run = () => runClientPivot(data, {
      axes: [[{ source: "channel" }], [{ source: "date", transform: "quarter" }, { source: "date", transform: "month" }]],
      values: [{ source: "double", agg: "SUM" }],
    }, {
      columns,
      labelOf: (_source, value) => {
        labels++;
        // 다른 표를 조회한 뒤에도 바깥 표의 계산 열이 유지되어야 한다.
        runClientPivot(sales, {
          axes: [[{ source: "channel" }], [{ source: "region" }]],
          values: [{ source: "amount", agg: "AVG" }],
        });
        return String(value);
      },
    });
    const before = run();
    expect(before.leafKeys).toEqual(["2|5"]);
    expect(before.rows[0]!.cells["2|5"]!.double_SUM).toBe(6000);
    expect(reads).toBe(4);
    expect(labels).toBe(2);
    data[1]!.ordered_at = "2025-07-15T00:00:00";
    data[1]!.amount = 25;
    const after = run();
    expect(after.leafKeys).toEqual(["2|5", "3|7"]);
    expect(after.colTotals["3|7"]!.double_SUM).toBe(50);
    expect(after.grandTotal.double_SUM).toBe(2050);
    expect(reads).toBe(8);
    expect(labels).toBe(4);
  });

  it("계산 열이 같은 Date 객체를 고쳐 돌려줘도 읽을 때마다 변환한다", () => {
    const date = new Date();
    const result = runClientPivot(sales.slice(0, 2), {
      axes: [[{ source: "channel" }], [{ source: "date", transform: "month" }]],
      values: [{ source: "amount", agg: "SUM" }],
    }, { columns: [{
      id: "date", header: "주문일", accessorFn: (row) => {
        date.setTime(Date.parse(row.ordered_at));
        return date;
      },
    }] });
    expect(result.leafKeys).toEqual(["1", "2"]);
    expect(result.colTotals["2"]!.amount_SUM).toBe(2000);
  });
});

describe("runClientPivot — having / 상한 / transpose", () => {
  it("having 은 말단 행을 거른다", () => {
    const result = runClientPivot(sales, {
      axes: [[{ source: "channel" }], [{ source: "region" }]],
      values: [{ agg: "SUM", source: "amount" }],
      having: [{ agg: "SUM", source: "amount", operator: "gte", value: 3600 }],
    });
    expect(result.rows.map((r) => r.label)).toEqual(["네이버"]);
  });

  it("maxPivotValues 를 넘는 열은 잘리고 몇 개인지 알려준다", () => {
    const result = runClientPivot(sales, {
      axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
      maxPivotValues: 2,
    });
    expect(result.leafKeys).toEqual(["1", "2"]);
    expect(result.droppedColumns).toBe(1);
  });

  it("transpose 는 축 swap 이면 끝난다", () => {
    const spec: PivotSpec = {
      axes: [[{ source: "channel" }], [{ source: "region" }]],
      values: [{ agg: "SUM", source: "amount" }],
    };
    const flipped = runClientPivot(sales, transposePivot(spec));
    expect(flipped.rows.map((r) => r.label)).toEqual(["부산", "서울"]);
    expect(flipped.columns.map((c) => c.label)).toEqual(["네이버", "쿠팡"]);
  });

  it("빈 축은 전체 하나로 세고 값은 하나 이상이어야 한다", () => {
    const result = runClientPivot(sales, { axes: [[], []], values: [{ agg: "SUM", source: "amount" }, { agg: "COUNT", source: "amount" }] });
    expect(result.rows).toHaveLength(1);
    expect(result.columns).toHaveLength(1);
    expect(result.rows[0]!.cells[""]).toEqual(result.grandTotal);
    expect(result.grandTotal.amount_COUNT).toBe(sales.length);
    expect(() =>
      runClientPivot(sales, { axes: [[{ source: "channel" }], [{ source: "region" }]], values: [] }),
    ).toThrow(/values/);
  });
});

/**
 * 선택지 축은 셀에 idx 가 들어 있다. 그룹핑(`groupRows`)이 컬럼 선택지에서
 * 이름을 찾는 것과 **같은 해석기**를 써야 한다 — 안 그러면 같은 컬럼이
 * 그룹 헤더에서는 "완료", 피벗 축에서는 "3" 으로 나온다.
 */
describe("축 라벨 — 그룹핑과 같은 해석기", () => {
  interface CodeRow { status_idx: number; region: string; amount: number }

  const codeRows: CodeRow[] = [
    { status_idx: 1, region: "서울", amount: 100 },
    { status_idx: 2, region: "부산", amount: 200 },
  ];

  const codeColumns: TableColumnDefs<CodeRow> = [
    {
      id: "status_idx", header: "상태",
      meta: {
        selectOptions: [
          { label: "완료", value: "1" },
          { label: "진행", value: "2" },
        ],
      },
    },
  ];

  const spec: PivotSpec = {
    axes: [[{ source: "status_idx" }], [{ source: "region" }]],
    values: [{ agg: "SUM", source: "amount" }],
  };

  it("컬럼 선택지에서 이름을 찾는다", () => {
    const result = runClientPivot(codeRows, spec, { columns: codeColumns });
    expect(result.rows.map((r) => r.label)).toEqual(["완료", "진행"]);
  });

  it("변환이 걸린 축은 변환 라벨을 유지한다", () => {
    const result = runClientPivot(sales, {
      axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
      values: [{ agg: "SUM", source: "amount" }],
      // 월 값 1,2,3 이 선택지의 "1","2" 와 겹쳐도 변환 라벨이 이겨야 한다
    }, {
      labelOf: (_source, value) => `잘못된라벨${String(value)}`,
    });
    expect(result.columns.map((c) => c.label)).toEqual(["1월", "2월", "3월"]);
  });
});

describe("runClientPivot — 열 합계 (PV06)", () => {
  const spec: PivotSpec = {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: [{ agg: "SUM", source: "amount" }, { agg: "AVG", source: "amount", alias: "평균" }],
  };

  it("AVG 는 셀 평균의 평균이 아니라 원본 행의 평균이다 (반올림 없음)", () => {
    const result = runClientPivot(sales, spec);
    expect(result.colTotals["1"]!["평균"]).toBe(750);
    expect(result.colTotals["2"]!["평균"]).toBe(2500);
  });

  it("상한으로 잘린 열은 합계에도 없다", () => {
    const result = runClientPivot(sales, { ...spec, maxPivotValues: 1 });
    expect(Object.keys(result.colTotals)).toEqual(["1"]);
  });
});

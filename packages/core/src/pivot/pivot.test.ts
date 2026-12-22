import { describe, expect, it } from "vitest";
import { applyTransform, formatKoreanAmount, isoWeek } from "./transforms";
import { runClientPivot, transposePivot, type PivotSpec } from "./runClientPivot";
import { applyGroupingTransform, groupingTransformLabel } from "../grouping/transforms";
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

  it("연-월 · 연-분기 — 행 묶기 year_month · year_quarter 와 같은 값 · 라벨", () => {
    for (const raw of ["2026-11-30T23:59:59", "2025-12-31T23:30:00", "2026-01-01"]) {
      for (const transform of ["year_month", "year_quarter"] as const) {
        const { value, label } = applyTransform(raw, transform);
        expect(value).toBe(applyGroupingTransform(raw, transform));
        expect(label).toBe(groupingTransformLabel(value, transform));
      }
    }
    expect(applyTransform("2026-11-30T23:59:59", "year_month")).toEqual({ value: 202611, label: "2026년 11월" });
    expect(applyTransform("2026-11-30T23:59:59", "year_quarter")).toEqual({ value: 20264, label: "2026년 4분기" });
    expect(applyTransform(null, "year_month")).toEqual({ value: null, label: "(비어 있음)" });
  });

  it("연 › 연-월 축은 해를 넘어 시간 순서로 선다", () => {
    const rows = [
      { at: "2026-01-10", amount: 1 }, { at: "2025-12-31", amount: 2 }, { at: "2026-11-02", amount: 3 },
    ];
    const result = runClientPivot(rows, {
      axes: [[{ source: "at", transform: "year" }, { source: "at", transform: "year_month" }], [{ source: "amount" }]],
      values: [{ source: "amount", agg: "SUM" }],
    });
    expect(result.rows.map((year) => [year.label, year.children!.map((month) => month.label)])).toEqual([
      ["2025년", ["12월"]],
      ["2026년", ["1월", "11월"]],
    ]);
  });

  it("날짜만 추출", () => {
    expect(applyTransform("2025-05-17T13:45:00", "date")).toEqual({
      value: "2025-05-17", label: "2025-05-17",
    });
  });

  it("ISO 주차는 월요일 시작", () => {
    // 2025-01-01 은 수요일 → ISO 1주차
    expect(isoWeek(new Date(2025, 0, 1))).toBe(1);
    expect(applyTransform("2025-01-06", "week")).toEqual({ value: 2, label: "2주차" });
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

  it("none 은 값을 그대로", () => {
    expect(applyTransform("쿠팡", "none")).toEqual({ value: "쿠팡", label: "쿠팡" });
  });
});

describe("runClientPivot — 기본", () => {
  const spec: PivotSpec = {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: [{ agg: "SUM", source: "amount" }],
  };

  it("행 축과 열 축이 생긴다", () => {
    const result = runClientPivot(sales, spec);
    expect(result.rows.map((r) => r.label)).toEqual(["네이버", "쿠팡"]);
    expect(result.columns.map((c) => c.label)).toEqual(["1월", "2월", "3월"]);
    expect(result.leafKeys).toEqual(["1", "2", "3"]);
  });

  it("셀 값이 교차 집계된다", () => {
    const result = runClientPivot(sales, spec);
    const coupang = result.rows.find((r) => r.label === "쿠팡")!;
    expect(coupang.cells["1"]!.amount_SUM).toBe(1500);
    expect(coupang.cells["2"]!.amount_SUM).toBe(2000);
    expect(coupang.cells["3"]).toBeUndefined(); // 해당 조합에 행이 없음
  });

  it("행 총계와 전체 총계", () => {
    const result = runClientPivot(sales, spec);
    expect(result.rows.find((r) => r.label === "쿠팡")!.total.amount_SUM).toBe(3500);
    expect(result.grandTotal.amount_SUM).toBe(7200);
  });

  it("행 건수가 실린다", () => {
    const result = runClientPivot(sales, spec);
    expect(result.rows.find((r) => r.label === "네이버")!.count).toBe(2);
  });
});

describe("runClientPivot — 다중 축", () => {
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

  it("행 축 2단계면 트리가 된다", () => {
    const result = runClientPivot(sales, {
      axes: [
        [{ source: "channel" }, { source: "region" }],
        [{ source: "ordered_at", transform: "month" }],
      ],
      values: [{ agg: "SUM", source: "amount" }],
    });
    const coupang = result.rows.find((r) => r.label === "쿠팡")!;
    expect(coupang.children?.map((c) => c.label)).toEqual(["부산", "서울"]);
    expect(coupang.children?.find((c) => c.label === "서울")!.total.amount_SUM).toBe(3000);
  });

  it("열 축 2단계면 헤더가 중첩되고 leaf 키가 합쳐진다", () => {
    const result = runClientPivot(sales, {
      axes: [
        [{ source: "channel" }],
        [
          { source: "ordered_at", transform: "year" },
          { source: "ordered_at", transform: "month" },
        ],
      ],
      values: [{ agg: "SUM", source: "amount" }],
    });
    expect(result.columns).toHaveLength(1);
    expect(result.columns[0]!.label).toBe("2025년");
    expect(result.columns[0]!.children?.map((c) => c.label)).toEqual(["1월", "2월", "3월"]);
    expect(result.leafKeys).toEqual(["2025|1", "2025|2", "2025|3"]);
    expect(result.leafLabels["2025|1"]).toEqual(["2025년", "1월"]);
  });
});

describe("runClientPivot — 집계 함수", () => {
  const base = (agg: PivotSpec["values"][number]["agg"]): PivotSpec => ({
    axes: [[{ source: "channel" }], [{ source: "region" }]],
    values: [{ agg, source: "amount" }],
  });

  it("COUNT 는 NULL 이 아닌 행 수", () => {
    const result = runClientPivot(sales, base("COUNT"));
    expect(result.grandTotal.amount_COUNT).toBe(5);
  });

  it("AVG / MIN / MAX", () => {
    expect(runClientPivot(sales, base("AVG")).grandTotal.amount_AVG).toBe(1440);
    expect(runClientPivot(sales, base("MIN")).grandTotal.amount_MIN).toBe(500);
    expect(runClientPivot(sales, base("MAX")).grandTotal.amount_MAX).toBe(3000);
  });

  it("COUNT_DISTINCT", () => {
    const result = runClientPivot(sales, {
      axes: [[{ source: "channel" }], [{ source: "region" }]],
      values: [{ agg: "COUNT_DISTINCT", source: "region" }],
    });
    expect(result.grandTotal.region_COUNT_DISTINCT).toBe(2);
  });

  it("여러 값을 동시에", () => {
    const result = runClientPivot(sales, {
      axes: [[{ source: "channel" }], [{ source: "region" }]],
      values: [
        { agg: "SUM", source: "amount" },
        { agg: "COUNT", source: "amount", alias: "건수" },
      ],
    });
    expect(result.valueKeys).toEqual(["amount_SUM", "건수"]);
    expect(result.grandTotal).toEqual({ amount_SUM: 7200, 건수: 5 });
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

  it("컬럼을 안 주면 raw 값 그대로 (하위 호환)", () => {
    const result = runClientPivot(codeRows, spec);
    expect(result.rows.map((r) => r.label)).toEqual(["1", "2"]);
  });

  it("labelOf 가 컬럼보다 우선한다", () => {
    const result = runClientPivot(codeRows, spec, {
      columns: codeColumns,
      labelOf: (_source, value) => `#${String(value)}`,
    });
    expect(result.rows.map((r) => r.label)).toEqual(["#1", "#2"]);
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

  it("열 축도 같은 해석기를 쓴다", () => {
    const result = runClientPivot(codeRows, transposePivot(spec), { columns: codeColumns });
    expect(result.columns.map((c) => c.label)).toEqual(["완료", "진행"]);
  });
});

describe("runClientPivot — 열 합계 (PV06)", () => {
  const spec: PivotSpec = {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: [{ agg: "SUM", source: "amount" }, { agg: "AVG", source: "amount", alias: "평균" }],
  };

  it("열 leaf 별 합계가 원본 행 기준으로 계산된다", () => {
    const result = runClientPivot(sales, spec);
    // 1월: 1000 + 500, 2월: 2000 + 3000, 3월: 700
    expect(result.colTotals["1"]!.amount_SUM).toBe(1500);
    expect(result.colTotals["2"]!.amount_SUM).toBe(5000);
    expect(result.colTotals["3"]!.amount_SUM).toBe(700);
  });

  it("AVG 는 셀 평균의 평균이 아니라 원본 행의 평균이다 (반올림 없음)", () => {
    const result = runClientPivot(sales, spec);
    expect(result.colTotals["1"]!["평균"]).toBe(750);
    expect(result.colTotals["2"]!["평균"]).toBe(2500);
  });

  it("열 합계의 값 합은 grandTotal 과 같다", () => {
    const result = runClientPivot(sales, spec);
    const sum = Object.values(result.colTotals).reduce((acc, cell) => acc + Number(cell.amount_SUM), 0);
    expect(sum).toBe(result.grandTotal.amount_SUM);
  });

  it("상한으로 잘린 열은 합계에도 없다", () => {
    const result = runClientPivot(sales, { ...spec, maxPivotValues: 1 });
    expect(Object.keys(result.colTotals)).toEqual(["1"]);
  });
});

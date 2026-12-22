import { describe, expect, it } from "vitest";
import type { PivotResult, PivotRowNode, PivotSpec } from "../pivot/runClientPivot";
import { runClientPivot } from "../pivot/runClientPivot";
import {
  serverPivotResult, serverPivotResultFromLong,
  type ServerPivotFact, type ServerPivotLongResponse, type ServerPivotResponse,
} from "./serverPivot";

/** 서버 `PivotBuilder` 응답 모양 — 행 축 값 + `열키|값키` 셀이 한 객체에 섞여 있다 */
const response: ServerPivotResponse = {
  data: [
    { channel: "쿠팡", "1|amount_SUM": 1500, "2|amount_SUM": 2000, amount_SUM: 3500 },
    { channel: "네이버", "2|amount_SUM": 3000, "3|amount_SUM": 700, amount_SUM: 3700 },
  ],
  columns: [
    { key: "channel", label: "채널", type: "row" },
    { key: "1", label: "1월", type: "group" },
    { key: "2", label: "2월", type: "group" },
    { key: "3", label: "3월", type: "group" },
    { key: "amount_SUM", label: "합계", type: "value" },
  ],
  rowKeys: ["channel"],
  valueKeys: ["amount_SUM"],
};

describe("serverPivotResult — 열 합계 (PV06)", () => {
  it("열 leaf 별로 응답 행을 합산한다", () => {
    const result = serverPivotResult(response);
    expect(result.colTotals["1"]!.amount_SUM).toBe(1500);
    expect(result.colTotals["2"]!.amount_SUM).toBe(5000);
    expect(result.colTotals["3"]!.amount_SUM).toBe(700);
  });

  it("행 총계·전체 총계는 그대로", () => {
    const result = serverPivotResult(response);
    expect(result.rows.find((r) => r.label === "쿠팡")!.total.amount_SUM).toBe(3500);
    expect(result.grandTotal.amount_SUM).toBe(7200);
  });

  it("어느 행에도 없는 열은 키가 없다", () => {
    const result = serverPivotResult({
      ...response,
      columns: [...response.columns, { key: "4", label: "4월", type: "group" }],
    });
    expect(result.leafKeys).toContain("4");
    expect(result.colTotals["4"]).toBeUndefined();
  });
});

/** 값 두 개, 행 합계 필드 없음, 응답 순서는 값 순서와 다르고 NULL 행이 가운데에 있다 */
const twoValues: ServerPivotResponse = {
  data: [
    { region: "서울", "완료|amount_SUM": 13500, "완료|amount_COUNT": 2, "대기|amount_SUM": 3000, "대기|amount_COUNT": 1 },
    { region: null, "취소|amount_SUM": 500, "취소|amount_COUNT": 1 },
    { region: "부산", "완료|amount_SUM": 800, "완료|amount_COUNT": 1 },
  ],
  columns: [
    { key: "region", label: "지역", type: "row" },
    { key: "대기", label: "대기", type: "group" },
    { key: "완료", label: "완료", type: "group" },
    { key: "취소", label: "취소", type: "group" },
  ],
  rowKeys: ["region"],
  valueKeys: ["amount_SUM", "amount_COUNT"],
};

describe("serverPivotResult — 값이 여럿일 때 행 합계와 행 순서", () => {
  it("행 합계는 값 키마다 그 행의 모든 열 칸을 더한다", () => {
    const result = serverPivotResult(twoValues);
    const seoul = result.rows.find((r) => r.value === "서울")!;
    expect(seoul.total).toEqual({ amount_SUM: 16500, amount_COUNT: 3 });
    expect(result.rows.find((r) => r.value === "부산")!.total).toEqual({ amount_SUM: 800, amount_COUNT: 1 });
    expect(result.grandTotal).toEqual({ amount_SUM: 17800, amount_COUNT: 5 });
  });

  it("응답에 행 합계 필드가 있으면 그것을 쓴다", () => {
    const result = serverPivotResult(response);
    expect(result.rows.find((r) => r.value === "네이버")!.total.amount_SUM).toBe(3700);
  });

  it("행은 값 오름차순, NULL 은 맨 뒤 — 클라이언트 피벗과 같다", () => {
    const result = serverPivotResult(twoValues);
    expect(result.rows.map((r) => r.value)).toEqual(["부산", "서울", null]);
    expect(result.rows.at(-1)!.label).toBe("(비어 있음)");
  });

  it("rowOrder: \"response\" 면 응답 순서를 지킨다 (서버 정렬)", () => {
    const result = serverPivotResult(twoValues, { rowOrder: "response" });
    expect(result.rows.map((r) => r.value)).toEqual(["서울", null, "부산"]);
  });
});

// ── long 형식 ──

interface Order { channel: string; region: string | null; status: string; amount: number }

const ORDERS: Order[] = [
  { channel: "쿠팡", region: "서울", status: "완료", amount: 1500 },
  { channel: "쿠팡", region: "부산", status: "완료", amount: 800 },
  { channel: "네이버", region: "서울", status: "대기", amount: 3000 },
  { channel: "쿠팡", region: "서울", status: "완료", amount: 12000 },
  { channel: "네이버", region: null, status: "취소", amount: 500 },
  { channel: "네이버", region: "서울", status: "완료", amount: 700 },
  { channel: "쿠팡", region: "서울", status: "대기", amount: 4100 },
];

const LONG_SPEC: PivotSpec = {
  axes: [[{ source: "channel" }, { source: "region" }], [{ source: "status" }]],
  values: [{ agg: "SUM", source: "amount" }, { agg: "AVG", source: "amount" }, { agg: "MAX", source: "amount" }],
};

/**
 * 서버 `execute_long` 이 내는 모양 — 모든 축으로 GROUP BY 하고 값마다 타입의 집계를 전부 싣는다.
 * fact 순서는 서버가 정하지 않으므로 일부러 거꾸로 둔다.
 */
function toLong(rows: Order[], dims: Array<keyof Order>): ServerPivotLongResponse {
  const groups = new Map<string, Order[]>();
  for (const row of rows) {
    const key = JSON.stringify(dims.map((d) => row[d]));
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const facts: ServerPivotFact[] = [...groups.values()].map((group) => {
    const amounts = group.map((r) => r.amount);
    const sum = amounts.reduce((a, b) => a + b, 0);
    return {
      dim_values: Object.fromEntries(dims.map((d) => [d, group[0]![d]])),
      values: {
        "amount@@SUM": sum,
        "amount@@COUNT": amounts.length,
        "amount@@AVG": sum / amounts.length,
        "amount@@MIN": Math.min(...amounts),
        "amount@@MAX": Math.max(...amounts),
        "amount@@COUNT_DISTINCT": new Set(amounts).size,
      },
    };
  }).reverse();
  return {
    dimensions: dims.map((d) => ({
      source: d,
      label: d,
      type: "text",
      values: [...new Set(facts.map((f) => f.dim_values[d]))].map((raw) => ({
        raw, label: raw === null ? "NULL" : String(raw),
      })),
    })),
    values_meta: [{ source: "amount", label: "amount", available_aggs: ["SUM", "COUNT", "AVG", "MIN", "MAX", "COUNT_DISTINCT"] }],
    facts,
    total_source_rows: rows.length,
    total_row_groups: null,
  };
}

/** `count` 는 뜻이 다르다(원본 행 수 ↔ fact 수) — 나머지가 같은지 본다 */
function withoutCount(result: PivotResult): PivotResult {
  const strip = (nodes: PivotRowNode[]): PivotRowNode[] =>
    nodes.map((node) => ({ ...node, count: 0, children: node.children && strip(node.children) }));
  return { ...result, rows: strip(result.rows) };
}

describe("serverPivotResultFromLong — long 형식 응답", () => {
  const long = toLong(ORDERS, ["channel", "region", "status"]);

  it("같은 원본의 클라이언트 피벗과 같은 결과를 낸다 (상위 행·합계의 AVG·MAX 포함)", () => {
    const fromServer = serverPivotResultFromLong(long, LONG_SPEC);
    const fromClient = runClientPivot(ORDERS, LONG_SPEC);
    expect(withoutCount(fromServer)).toEqual(withoutCount(fromClient));
  });

  it("집계를 열 agg 와 같은 소문자(sum)로 적어도 대문자(SUM)와 같은 결과 · 같은 값 키다 — 클라이언트 · 서버 모두", () => {
    const lower: PivotSpec = {
      ...LONG_SPEC,
      values: [{ agg: "sum", source: "amount" }, { agg: "avg", source: "amount" }, { agg: "max", source: "amount" }],
      having: [{ agg: "count", source: "amount", operator: "gte", value: 1 }],
    };
    const upper: PivotSpec = { ...LONG_SPEC, having: [{ agg: "COUNT", source: "amount", operator: "gte", value: 1 }] };
    expect(runClientPivot(ORDERS, lower)).toEqual(runClientPivot(ORDERS, upper));
    expect(serverPivotResultFromLong(long, lower)).toEqual(serverPivotResultFromLong(long, upper));
    expect(runClientPivot(ORDERS, lower).valueKeys).toEqual(["amount_SUM", "amount_AVG", "amount_MAX"]);
  });

  it("AVG 합계는 SUM·COUNT 로 낸 가중 평균이다 (평균의 평균이 아니다)", () => {
    const result = serverPivotResultFromLong(long, LONG_SPEC);
    const coupang = result.rows.find((r) => r.value === "쿠팡")!;
    expect(coupang.total.amount_AVG).toBe((1500 + 800 + 12000 + 4100) / 4);
    expect(result.grandTotal.amount_AVG).toBe(ORDERS.reduce((a, r) => a + r.amount, 0) / ORDERS.length);
  });

  it("NULL 축 값은 맨 뒤, 라벨은 \"(비어 있음)\"", () => {
    const result = serverPivotResultFromLong(long, LONG_SPEC);
    const naver = result.rows.find((r) => r.value === "네이버")!;
    expect(naver.children!.map((c) => c.value)).toEqual(["서울", null]);
    expect(naver.children!.at(-1)!.label).toBe("(비어 있음)");
  });

  it("같은 응답을 wide 로 편 것과 같은 칸·합계를 낸다 (SUM)", () => {
    const sumSpec: PivotSpec = { axes: [[{ source: "region" }], [{ source: "status" }]], values: [{ agg: "SUM", source: "amount" }] };
    const regionLong = toLong(ORDERS, ["region", "status"]);
    const fromLong = serverPivotResultFromLong(regionLong, sumSpec);
    const wide = serverPivotResult({
      data: [...new Set(regionLong.facts.map((f) => f.dim_values.region))].map((region) => {
        const row: Record<string, unknown> = { region };
        for (const fact of regionLong.facts.filter((f) => f.dim_values.region === region)) {
          row[`${String(fact.dim_values.status)}|amount_SUM`] = fact.values["amount@@SUM"];
        }
        return row;
      }),
      columns: [
        { key: "region", label: "region", type: "row" },
        ...fromLong.leafKeys.map((key) => ({ key, label: key, type: "group" as const })),
      ],
      rowKeys: ["region"],
      valueKeys: ["amount_SUM"],
    });
    expect(fromLong.rows.map((r) => [r.key, r.cells, r.total])).toEqual(wide.rows.map((r) => [r.key, r.cells, r.total]));
    expect(fromLong.colTotals).toEqual(wide.colTotals);
    expect(fromLong.grandTotal).toEqual(wide.grandTotal);
  });

  it("rowOrder: \"response\" 면 fact 순서를 지킨다", () => {
    const result = serverPivotResultFromLong(long, LONG_SPEC, { rowOrder: "response" });
    expect(result.rows.map((r) => r.value)).toEqual(["쿠팡", "네이버"]);
  });

  it("열 상한과 having 은 클라이언트 피벗과 같은 자리에서 걸린다", () => {
    const spec: PivotSpec = {
      ...LONG_SPEC,
      maxPivotValues: 2,
      having: [{ agg: "SUM", source: "amount", operator: "gte", value: 1000 }],
    };
    const fromServer = serverPivotResultFromLong(long, spec);
    expect(fromServer.droppedColumns).toBe(1);
    expect(withoutCount(fromServer)).toEqual(withoutCount(runClientPivot(ORDERS, spec)));
  });

  it("변환 없는 축의 라벨은 labelOf 가 먼저, 없으면 서버 라벨", () => {
    const labeled: ServerPivotLongResponse = {
      ...long,
      dimensions: long.dimensions.map((d) =>
        d.source === "status" ? { ...d, values: d.values.map((v) => ({ ...v, label: `상태 ${String(v.raw)}` })) } : d),
    };
    const result = serverPivotResultFromLong(labeled, LONG_SPEC, {
      labelOf: (source, value) => (source === "channel" ? `${String(value)}몰` : undefined),
    });
    expect(result.rows[0]!.label).toBe("네이버몰");
    expect(result.leafLabels["완료"]).toEqual(["상태 완료"]);
  });

  it("스펙의 축이 응답에 없으면 알린다", () => {
    expect(() => serverPivotResultFromLong(long, { ...LONG_SPEC, axes: [[{ source: "nope" }], [{ source: "status" }]] }))
      .toThrow(/nope/);
  });
});

it("빈 문자열을 지난 열 좌표를 유지하고 COUNT가 0인 셀과 실제 0을 구별한다", () => {
  const spec: PivotSpec = {
    axes: [[{ source: "channel" }], [{ source: "region" }, { source: "status" }]],
    values: [...LONG_SPEC.values, { source: "amount", agg: "MIN" }, { source: "amount", agg: "COUNT" }],
  };
  const rows = [
    { channel: "매장", region: "", status: "미정", amount: 0 },
    { channel: "전화", region: "", status: "미정", amount: 0 },
    { channel: "매장", region: "서울", status: "완료", amount: 5 },
  ];
  const long = toLong(rows, ["channel", "region", "status"]);
  const missing = long.facts.find((f) => f.dim_values.channel === "매장" && f.dim_values.region === "")!;
  missing.values["amount@@COUNT"] = 0;
  missing.values["amount@@COUNT_DISTINCT"] = 0;
  const client = runClientPivot(rows.map((row, i) => i === 0 ? { ...row, amount: null } : row), spec);
  const result = serverPivotResultFromLong(long, spec);
  expect(result.rows).toEqual(client.rows);
  expect(result.colTotals).toEqual(client.colTotals);
  expect(result.grandTotal).toEqual(client.grandTotal);
});

describe("serverPivotResultFromLong — 소계 꼭짓점 fact(subtotals)", () => {
  const ROWS: Array<keyof Order> = ["channel", "region"];
  const COLS: Array<keyof Order> = ["status"];
  /** 서버가 `subtotals: true` 로 내는 모양 — 맨 아래 칸 뒤에 꼭짓점 (r, c) 마다 원본에서 다시 센 fact */
  function withVertices(rows: Order[], rowDims: Array<keyof Order>, colDims: Array<keyof Order>): ServerPivotLongResponse {
    const long = toLong(rows, [...rowDims, ...colDims]);
    const all = [...rowDims, ...colDims];
    for (let r = rowDims.length; r >= 0; r--) {
      for (let c = colDims.length; c >= 0; c--) {
        if (r === rowDims.length && c === colDims.length) continue;
        const kept = [...rowDims.slice(0, r), ...colDims.slice(0, c)];
        const rolledUp = all.filter((dim) => !kept.includes(dim));
        long.facts.push(...toLong(rows, kept).facts.map((fact) => ({ ...fact, rolled_up: rolledUp })));
      }
    }
    return long;
  }
  const DISTINCT_SPEC: PivotSpec = {
    axes: [[{ source: "channel" }, { source: "region" }], [{ source: "status" }]],
    values: [{ agg: "count_distinct", source: "amount" }, { agg: "AVG", source: "amount" }, { agg: "SUM", source: "amount" }],
  };
  // 금액이 겹쳐야 고유 개수가 칸 합과 달라진다
  const DUPED: Order[] = [...ORDERS, { channel: "쿠팡", region: "부산", status: "대기", amount: 1500 }, { channel: "네이버", region: "서울", status: "완료", amount: 3000 }];

  it("고유 개수 상위 행 · 행 합계 · 열 합계 · 총계가 원본에서 다시 센 클라이언트 피벗과 같다", () => {
    const fromServer = serverPivotResultFromLong(withVertices(DUPED, ROWS, COLS), DISTINCT_SPEC);
    const fromClient = runClientPivot(DUPED, DISTINCT_SPEC);
    expect(withoutCount(fromServer)).toEqual(withoutCount(fromClient));
    expect(fromServer.grandTotal.amount_COUNT_DISTINCT).toBe(new Set(DUPED.map((r) => r.amount)).size);
  });

  it("having 고유 개수 — 행의 꼭짓점 값으로 걸러 클라이언트와 같은 행이 남는다(칸이 둘 이상인 행 포함)", () => {
    for (const having of [
      [{ source: "amount", agg: "count_distinct" as const, operator: "gte" as const, value: 2 }],
      [{ source: "amount", agg: "count_distinct" as const, operator: "lt" as const, value: 2 }],
    ]) {
      const spec: PivotSpec = { ...DISTINCT_SPEC, having };
      const fromServer = serverPivotResultFromLong(withVertices(DUPED, ROWS, COLS), spec);
      const fromClient = runClientPivot(DUPED, spec);
      expect(withoutCount(fromServer)).toEqual(withoutCount(fromClient));
    }
  });

  it("꼭짓점 fact 가 없으면 지금처럼 — 칸이 둘 이상인 고유 개수 합계는 빈칸", () => {
    const result = serverPivotResultFromLong(toLong(DUPED, [...ROWS, ...COLS]), DISTINCT_SPEC);
    expect(result.grandTotal.amount_COUNT_DISTINCT).toBeNull();
    expect(result.rows[0]!.total.amount_COUNT_DISTINCT).toBeNull();
    expect(result.grandTotal.amount_SUM).toBe(DUPED.reduce((a, r) => a + r.amount, 0));
  });

  it("빈 결과의 총계 — 고유 개수는 0(클라이언트와 같다), 칸이 없어 꼭짓점도 없다", () => {
    const empty = { ...toLong([], [...ROWS, ...COLS]), dimensions: [...ROWS, ...COLS].map((d) => ({ source: d, label: d, values: [] })) };
    expect(serverPivotResultFromLong(empty, DISTINCT_SPEC).grandTotal).toEqual(runClientPivot([] as Order[], DISTINCT_SPEC).grandTotal);
  });

  it("들어가기 경로 — 경로 축을 접은 꼭짓점은 버리고, 남긴 것은 그 갈래 값만", () => {
    const spec: PivotSpec = { ...DISTINCT_SPEC, path: { rows: ["쿠팡"] } };
    const fromServer = serverPivotResultFromLong(withVertices(DUPED, ROWS, COLS), spec);
    expect(withoutCount(fromServer)).toEqual(withoutCount(runClientPivot(DUPED, spec)));
  });

  it("깊이로 자른 축 — 서버는 자른 축의 꼭짓점을 준다", () => {
    const spec: PivotSpec = { ...DISTINCT_SPEC, depth: { rows: 1 } };
    const fromServer = serverPivotResultFromLong(withVertices(DUPED, ["channel"], COLS), spec);
    expect(withoutCount(fromServer)).toEqual(withoutCount(runClientPivot(DUPED, spec)));
  });

  it("열 축 두 단계 — 열 상한으로 뺀 열의 꼭짓점은 쓰지 않는다", () => {
    const spec: PivotSpec = { ...DISTINCT_SPEC, axes: [[{ source: "channel" }], [{ source: "region" }, { source: "status" }]], maxPivotValues: 3 };
    const fromServer = serverPivotResultFromLong(withVertices(DUPED, ["channel"], ["region", "status"]), spec);
    expect(withoutCount(fromServer)).toEqual(withoutCount(runClientPivot(DUPED, spec)));
  });
});

it("평평한 응답도 비어 있는 축은 전체 한 칸으로 읽는다", () => {
  const result = serverPivotResult({
    data: [{ amount_SUM: 7200 }],
    columns: [{ key: "amount_SUM", label: "합계", type: "value" }],
  });
  expect(result.leafKeys).toEqual([""]);
  expect(result.rows[0]?.cells[""]).toEqual({ amount_SUM: 7200 });
  expect(result.rows[0]?.label).toBe("전체");
});

it("전체 긴 응답과 원본 자료는 열별 비율 조건·복합 정렬과 평균·총계가 같다", () => {
  const spec: PivotSpec = {
    ...LONG_SPEC, axes: [[{ source: "channel" }], [{ source: "status" }]],
    prioritySort: [{ valueKey: "amount_SUM", column: { status: "완료" }, direction: "desc" }, { axis: "channel", direction: "asc" }],
    columnOrder: [{ status: "완료" }, { status: "취소" }],
    valueFilters: [{ valueKey: "amount_AVG", column: { status: "대기" }, operator: "top_pct", value: 50 }],
  };
  const result = serverPivotResultFromLong(toLong(ORDERS, ["channel", "status"]), spec);
  const client = runClientPivot(ORDERS, spec);
  expect(result.rows.map(r => r.value)).toEqual(["쿠팡"]);
  expect(result.rows[0]!.count).toBe(2);
  expect(client.rows[0]!.count).toBe(4);
  expect(withoutCount(result)).toEqual(withoutCount(client));
});

it("전체 긴 응답과 원본에서 첫 축의 기준값 통과 그룹만 비율 순위의 모집단으로 쓴다", () => {
  const orders = [100, 90, 80, 70, 60].flatMap((amount, i) => [
    { channel: String(i), region: "서울", status: "완료", amount: amount - 1 },
    { channel: String(i), region: "부산", status: "완료", amount: 1 },
    { channel: String(i), region: "서울", status: "대기", amount: i + 1 },
  ]);
  const spec: PivotSpec = {
    ...LONG_SPEC,
    valueFilters: [
      { valueKey: "amount_SUM", column: { status: "완료" }, operator: "top_pct", value: 50 },
      { valueKey: "amount_MAX", column: { status: "대기" }, operator: "gte", value: 2 },
      { valueKey: "amount_SUM", operator: "lte", value: 80 },
    ],
  };
  // 3, 4만 기준값을 통과한다. 둘 중 상위 절반인 3의 하위 지역은 모두 남는다.
  for (const result of [serverPivotResultFromLong(toLong(orders, ["channel", "region", "status"]), spec), runClientPivot(orders, spec)]) {
    expect(result.rows.map(r => r.value)).toEqual(["3"]);
    expect(result.rows[0]!.children!.map(row => row.value)).toEqual(["부산", "서울"]);
    expect(result.rows[0]!.total.amount_SUM).toBe(74);
  }
});

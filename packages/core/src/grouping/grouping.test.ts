import { describe, expect, it } from "vitest";
import {
  AGG_LABELS, ENUM_AGG_KEYS, NUMERIC_AGG_KEYS, SERVER_AGG_KEYS,
  aggregateRows, aggregateValues, aggregationKeysFor, aggregationLabel, aggregationLabels, aggregations,
  defineAggregation, deriveAggregation, isServerAggregation, serverAggregationKeys,
} from "./aggregate";
import { allGroupPaths, flattenGroups, groupDepth, groupRows, paginateTopGroups, pathsToDepth } from "./groupRows";
import { isPathWithin, pathKey } from "./grouping";
import type { TableColumnDefs } from "../types/column";

interface Row {
  idx: number;
  dept: string;
  team: string | null;
  amount: number | null;
  done: boolean;
}

const rows: Row[] = [
  { idx: 1, dept: "영업", team: "A", amount: 100, done: true },
  { idx: 2, dept: "영업", team: "A", amount: 300, done: false },
  { idx: 3, dept: "영업", team: "B", amount: 200, done: true },
  { idx: 4, dept: "개발", team: null, amount: null, done: true },
  { idx: 5, dept: "개발", team: "C", amount: 500, done: false },
];

describe("집계 — 백엔드 AGG_FUNCS 대응", () => {
  it("sum / avg / min / max 는 NULL 을 무시한다", () => {
    const values = [100, null, 300, undefined, "200"];
    expect(aggregateValues(values, "sum")).toBe(600);
    expect(aggregateValues(values, "avg")).toBe(200);
    expect(aggregateValues(values, "min")).toBe(100);
    expect(aggregateValues(values, "max")).toBe(300);
  });

  it("값이 하나도 없으면 null", () => {
    expect(aggregateValues([null, undefined], "sum")).toBeNull();
    expect(aggregateValues([], "avg")).toBeNull();
  });

  it("count_distinct 는 고유 개수", () => {
    expect(aggregateValues(["a", "b", "a", null], "count_distinct")).toBe(2);
  });

  it("count_true 는 참인 행의 개수", () => {
    expect(aggregateValues([true, false, "true", 1, null], "count_true")).toBe(3);
  });

  it("median 은 짝수 개면 가운데 둘의 평균", () => {
    expect(aggregateValues([1, 2, 3, 4], "median")).toBe(2.5);
    expect(aggregateValues([1, 2, 3], "median")).toBe(2);
  });

  it("stddev 은 표본 표준편차 (n-1), 한 개면 null", () => {
    expect(aggregateValues([2, 4, 4, 4, 5, 5, 7, 9], "stddev")).toBeCloseTo(2.138, 3);
    expect(aggregateValues([5], "stddev")).toBeNull();
  });

  it("mode 는 최빈값", () => {
    expect(aggregateValues(["a", "b", "b", null], "mode")).toBe("b");
  });

  it("ratio 는 전체 대비 비율", () => {
    expect(aggregateValues([1, 2, null], "ratio", { totalCount: 4 })).toBe(0.5);
    expect(aggregateValues([1], "ratio", { totalCount: 0 })).toBeNull();
  });

  it("min/max 는 숫자가 없으면 문자열 비교로 떨어진다", () => {
    expect(aggregateValues(["나", "가", "다"], "min")).toBe("가");
    expect(aggregateValues(["나", "가", "다"], "max")).toBe("다");
  });

  it("aggregateRows 는 컬럼별로 여러 함수를 적용한다", () => {
    const result = aggregateRows(rows, { amount: ["sum", "avg"], dept: ["count_distinct"] });
    expect(result.amount).toEqual({ sum: 1100, avg: 275 });
    expect(result.dept).toEqual({ count_distinct: 2 });
  });
});

describe("groupRows — 트리 구성", () => {
  it("단일 레벨", () => {
    const tree = groupRows(rows, { grouping: ["dept"] });
    expect(tree.map((n) => n.groupValue)).toEqual(["개발", "영업"]);
    expect(tree.map((n) => n.count)).toEqual([2, 3]);
    expect(tree[0]!.rows?.map((r) => r.idx)).toEqual([4, 5]);
  });

  it("다중 레벨 — 하위 트리가 생기고 말단에만 행이 붙는다", () => {
    const tree = groupRows(rows, { grouping: ["dept", "team"] });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.rows).toBeUndefined();
    expect(sales.children?.map((n) => n.groupValue)).toEqual(["A", "B"]);
    expect(sales.children?.[0]!.rows?.map((r) => r.idx)).toEqual([1, 2]);
  });

  it("NULL 그룹은 뒤로 간다 (정렬 규약과 동일)", () => {
    const tree = groupRows(rows, { grouping: ["team"] });
    expect(tree[tree.length - 1]!.groupValue).toBeNull();
  });

  it("집계가 그룹마다 계산된다", () => {
    const tree = groupRows(rows, { grouping: ["dept"], aggregation: { amount: ["sum"] } });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.aggregates?.amount?.sum).toBe(600);
  });

  it("ratio 의 기준은 그룹이 아니라 전체 건수다", () => {
    const tree = groupRows(rows, { grouping: ["dept"], aggregation: { amount: ["ratio"] } });
    const dev = tree.find((n) => n.groupValue === "개발")!;
    // 개발 그룹의 amount 비어있지 않은 행 1개 / 전체 5행
    expect(dev.aggregates?.amount?.ratio).toBe(0.2);
  });

  it("컬럼 선택지에서 라벨을 찾는다", () => {
    const columns: TableColumnDefs<Row> = [
      {
        id: "dept", header: "부서",
        meta: { selectOptions: [{ label: "영업본부", value: "영업" }] },
      },
    ];
    const tree = groupRows(rows, { grouping: ["dept"], columns });
    expect(tree.find((n) => n.groupValue === "영업")!.label).toBe("영업본부");
    expect(tree.find((n) => n.groupValue === "개발")!.label).toBeUndefined();
  });

  it("그룹 컬럼이 없으면 빈 트리", () => {
    expect(groupRows(rows, { grouping: [] })).toEqual([]);
  });

  it("경로는 루트부터 누적된다", () => {
    const tree = groupRows(rows, { grouping: ["dept", "team"] });
    const leaf = tree.find((n) => n.groupValue === "영업")!.children![0]!;
    expect(pathKey(leaf.path)).toBe("dept=영업/team=A");
  });

  it("빈 값(null · 없음 · 빈 글자)은 한 그룹으로 맨 뒤에 모이고, 글자 \"null\" 과 섞이지 않는다", () => {
    const blanks = [{ team: "" }, { team: "null" }, { team: null }, {}, { team: "B" }];
    const shape = (list: typeof blanks) => groupRows(list, { grouping: ["team"] }).map((n) => [n.groupValue, n.count]);
    expect(shape(blanks)).toEqual([["B", 1], ["null", 1], [null, 3]]);
    expect(paginateTopGroups(blanks, "team").groupCount).toBe(3);
    // 빈 글자에 이름을 붙인 선택지는 그 이름을 그대로 쓴다
    const columns: TableColumnDefs<{ team?: string | null }> = [{ id: "team", header: "팀", meta: { selectOptions: [{ label: "미지정", value: "" }] } }];
    expect(groupRows(blanks, { grouping: ["team"], columns }).at(-1)!.label).toBe("미지정");
    // 값이 글자 "null" 인 선택지의 이름은 그 그룹만 쓴다
    const both: typeof columns = [{ id: "team", header: "팀", meta: { selectOptions: [{ label: "미지정", value: "" }, { label: "코드 N", value: "null" }] } }];
    expect(groupRows(blanks, { grouping: ["team"], columns: both }).map((node) => node.label)).toEqual([undefined, "코드 N", "미지정"]);
  });

  it("값에 구분자가 들어도 그룹마다 경로 키가 다르다", () => {
    const tree = groupRows([
      { a: "식품/b=음료", b: "x" }, { a: "식품", b: "음료/b=x" }, { a: "식품", b: "음료" }, { a: "식품\\", b: "음료" },
      { a: null, b: "null" }, { a: "null", b: null }, { a: null, b: null },
    ], { grouping: ["a", "b"] });
    const paths = tree.flatMap((node) => [node.path, ...node.children!.map((child) => child.path)]);
    expect(new Set(paths.map(pathKey)).size).toBe(paths.length);
    expect(pathKey([{ key: "a", value: "b=c" }])).not.toBe(pathKey([{ key: "a=b", value: "c" }]));
    // 다른 가지의 그룹을 자기 아래로 보지 않는다
    for (const node of tree) expect(paths.filter((path) => isPathWithin(path, node.path))).toHaveLength(1 + node.children!.length);
  });
});

describe("그룹 행 집계 — 묶은 열은 집계하지 않는다 (서버 AggMixin 과 같은 규칙)", () => {
  // 서버 짝: servers/python/tests/test_sqlite_roundtrip.py `test_aggregation_skips_only_the_column_grouped_at_that_level`
  const aggregation = {
    dept: ["count"], team: ["count"], amount: ["sum"], idx: ["count"], deleted: ["count"],
  };

  it("그 단계에서 묶은 열과 idx · deleted 는 노드 집계에 없다 — 그 칸은 그룹 값이다", () => {
    const tree = groupRows(rows, { grouping: ["dept"], aggregation });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.aggregates).toEqual({ team: { count: 3 }, amount: { sum: 600 } });
  });

  it("두 단계 — 하위 노드는 자기 단계의 그룹 열만 빼고, 윗 단계 그룹 열은 집계한다", () => {
    const tree = groupRows(rows, { grouping: ["dept", "team"], aggregation });
    const sales = tree.find((n) => n.groupValue === "영업")!;
    expect(sales.aggregates).toEqual({ team: { count: 3 }, amount: { sum: 600 } });
    const teamA = sales.children!.find((n) => n.groupValue === "A")!;
    expect(teamA.aggregates).toEqual({ dept: { count: 2 }, amount: { sum: 400 } });
  });

  it("aggregateRows 자체는 명세를 그대로 계산한다 — 빼는 것은 그룹 노드의 일이다", () => {
    expect(aggregateRows(rows, { dept: ["count"], idx: ["count"] })).toEqual({ dept: { count: 5 }, idx: { count: 5 } });
  });
});

describe("flattenGroups — 화면 순서 평탄화", () => {
  const tree = groupRows(rows, { grouping: ["dept", "team"] });

  it("접혀 있으면 최상위 그룹만 나온다", () => {
    const items = flattenGroups(tree, { expanded: new Set() });
    expect(items).toHaveLength(2);
    expect(items.every((i) => i.type === "group")).toBe(true);
  });

  it("펼치면 하위 그룹이 따라 나온다", () => {
    const items = flattenGroups(tree, { expanded: new Set(["dept=영업"]) });
    expect(items.map((i) => (i.type === "group" ? i.node.groupValue : "leaf"))).toEqual([
      "개발", "영업", "A", "B",
    ]);
  });

  it("limitOf 를 주면 펼친 그룹의 하위를 그만큼만 보이고 남은 수를 '더 보기' 로 둔다(클라이언트 배치)", () => {
    const flat = groupRows(rows, { grouping: ["dept"] });
    const kind = (limit: number) => flattenGroups(flat, { expanded: new Set(["dept=영업"]), limitOf: () => limit })
      .map((i) => (i.type === "group" ? i.node.groupValue : i.type === "loadMore" ? `more ${i.loaded}/${i.total}` : "leaf"));
    expect(kind(2)).toEqual(["개발", "영업", "leaf", "leaf", "more 2/3"]);
    // 다 보이면 '더 보기' 가 없다
    expect(kind(4)).toEqual(["개발", "영업", "leaf", "leaf", "leaf"]);
  });

  it("말단까지 펼치면 행이 나온다", () => {
    const items = flattenGroups(tree, { expanded: new Set(allGroupPaths(tree)) });
    const leaves = items.filter((i) => i.type === "leaf");
    expect(leaves).toHaveLength(5);
    // leafIndex 는 그룹 행을 건너뛴 순번이다 (행 번호 표시용)
    expect(leaves.map((l) => (l.type === "leaf" ? l.leafIndex : -1))).toEqual([0, 1, 2, 3, 4]);
  });

  it("parentIndex 로 조상을 O(depth) 에 역추적할 수 있다", () => {
    const items = flattenGroups(tree, { expanded: new Set(allGroupPaths(tree)) });
    const leaf = items.find((i) => i.type === "leaf")!;
    const parent = items[leaf.parentIndex!]!;
    expect(parent.type).toBe("group");
    // 개발 그룹의 하위는 [C, null] 순서 — NULL 이 뒤라 첫 말단의 부모는 "C"
    expect(parent.type === "group" && parent.node.groupValue).toBe("C");
  });

  it("includeLeaves: false 면 그룹 헤더만", () => {
    const items = flattenGroups(tree, {
      expanded: new Set(allGroupPaths(tree)), includeLeaves: false,
    });
    expect(items.every((i) => i.type === "group")).toBe(true);
  });
});

describe("깊이 계산", () => {
  it("groupDepth", () => {
    expect(groupDepth(groupRows(rows, { grouping: ["dept"] }))).toBe(1);
    expect(groupDepth(groupRows(rows, { grouping: ["dept", "team"] }))).toBe(2);
  });

  it("pathsToDepth 는 지정 깊이까지만", () => {
    const tree = groupRows(rows, { grouping: ["dept", "team"] });
    expect(pathsToDepth(tree, 1)).toEqual(["dept=개발", "dept=영업"]);
    expect(pathsToDepth(tree, 2).length).toBe(allGroupPaths(tree).length);
  });
});

describe("집계 레지스트리 — 사용자 집계 등록", () => {
  const p90 = defineAggregation({
    id: "p90", label: "90분위", shortLabel: "P90",
    applies: (dataType) => dataType === "number",
    compute: (values) => {
      const nums = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
      return nums.length === 0 ? null : nums[Math.min(nums.length - 1, Math.floor(nums.length * 0.9))];
    },
  });

  it("내장 세트가 같은 API 로 등록돼 있고 예전 상수는 레지스트리에서 파생된다", () => {
    expect(aggregations.list().map((d) => d.id)).toEqual([
      "sum", "avg", "median", "min", "max", "stddev", "count", "count_distinct", "count_true", "ratio", "mode",
    ]);
    expect(NUMERIC_AGG_KEYS).toEqual(aggregationKeysFor("number"));
    expect(ENUM_AGG_KEYS).toEqual(aggregationKeysFor("enum"));
    expect(SERVER_AGG_KEYS).toEqual(serverAggregationKeys());
    expect(AGG_LABELS.sum).toBe("합계");
    expect(aggregationLabels(aggregations, "shortLabel").ratio).toBe("점유");
  });

  it("with() 로 파생한 레지스트리를 groupRows 에 넘기면 p90 이 그룹마다 계산되고 후보·라벨에 뜬다", () => {
    const registry = aggregations.with({ add: [p90] });
    expect(aggregations.has("p90")).toBe(false);
    expect(aggregationKeysFor("number", registry)).toContain("p90");
    expect(aggregationKeysFor("enum", registry)).not.toContain("p90");
    expect(aggregationLabel("p90", registry)).toBe("90분위");
    expect(aggregateValues([5, 1, 9, 3], "p90", {}, registry)).toBe(9);
    // 등록 안 된 함수는 null
    expect(aggregateValues([1, 2], "p90")).toBeNull();

    const tree = groupRows(rows, { grouping: ["dept"], aggregation: { amount: ["p90", "sum"] }, aggregations: registry });
    // 개발: [null, 500] → 500 / 영업: [100, 300, 200] → 300
    expect(tree.map((node) => node.aggregates?.amount?.p90)).toEqual([500, 300]);
    expect(tree.map((node) => node.aggregates?.amount?.sum)).toEqual([500, 600]);
  });

  it("전역 register 는 기본 경로(레지스트리 미지정)에 바로 반영된다", () => {
    aggregations.register(p90);
    try {
      expect(aggregateRows(rows, { amount: ["p90"] }).amount).toEqual({ p90: 500 });
      expect(isServerAggregation("p90")).toBe(false);
    } finally {
      // 다른 테스트에 새지 않게 되돌린다
      expect(aggregations.unregister("p90")).toBe(true);
      expect(aggregations.has("p90")).toBe(false);
    }
  });
});

describe("count / count_true — 타입에 맞는 개수", () => {
  it("count 는 NULL 아닌 행 수이고 어떤 타입에서든 뜬다", () => {
    expect(aggregateValues(["가", "", null, undefined, 0, false], "count")).toBe(4);
    expect(aggregationKeysFor("enum")).toContain("count");
    expect(aggregationKeysFor("number")).toContain("count");
    expect(aggregationKeysFor("boolean")).toContain("count");
    expect(serverAggregationKeys()).toContain("count");
  });

  it("최소 · 최대는 숫자와 날짜 컬럼에 뜨고, 빈 글자는 빼고 센다", () => {
    for (const fn of ["min", "max"]) {
      expect(aggregationKeysFor("date")).toContain(fn);
      expect(aggregationKeysFor("datetime")).toContain(fn);
      expect(aggregationKeysFor("enum")).not.toContain(fn);
      expect(aggregationKeysFor("text")).not.toContain(fn);
    }
    const days = ["2026-11-30", "", "2026-01-02", null];
    expect(aggregateValues(days, "min")).toBe("2026-01-02");
    expect(aggregateValues(days, "max")).toBe("2026-11-30");
    expect(aggregateValues(["", null], "min")).toBeNull();
  });

  it("count_true 는 boolean 컬럼에만 뜬다 — 텍스트에 걸면 서버가 캐스팅에 실패한다", () => {
    expect(aggregateValues([true, false, "true", 1, null], "count_true")).toBe(3);
    expect(aggregationKeysFor("boolean")).toContain("count_true");
    expect(aggregationKeysFor("enum")).not.toContain("count_true");
    expect(aggregationKeysFor("text")).not.toContain("count_true");
    expect(aggregationKeysFor("number")).not.toContain("count_true");
    expect(AGG_LABELS.count).toBe("개수");
    expect(AGG_LABELS.count_true).toBe("참 개수");
  });
});

describe("deriveAggregation", () => {
  const columns: TableColumnDefs<Row> = [
    { id: "name", header: "이름" },
    { id: "cascade", header: "분류", meta: { sortExpandsTo: ["channel_type", "channel"] } },
    { id: "amount", header: "금액", meta: { enableAgg: true, aggregations: ["sum", "avg"] } },
    { id: "qty", header: "수량", meta: { enableAgg: false, aggregations: ["sum"] } },
    { id: "memo", header: "메모", meta: { enableAgg: true } },
  ];

  it("deriveAggregation 은 enableAgg 이고 함수가 있는 컬럼만 모은다", () => {
    expect(deriveAggregation(columns)).toEqual({ amount: ["sum", "avg"] });
    expect(deriveAggregation([{ id: "x", header: "x" }])).toBeUndefined();
  });
});

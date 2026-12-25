import { describe, expect, it } from "vitest";
import {
  aggregateValues, aggregationKeysFor, aggregationLabel, aggregations, defineAggregation,
  deriveAggregation,
} from "./aggregate";
import { allGroupPaths, flattenGroups, groupRows, paginateTopGroups } from "./groupRows";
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

describe("집계 — 클라이언트에만 있는 함수", () => {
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
});

describe("groupRows — 트리 구성", () => {
  it("ratio 의 기준은 그룹이 아니라 전체 건수다", () => {
    const tree = groupRows(rows, { grouping: ["dept"], aggregation: { amount: ["ratio"] } });
    const dev = tree.find((n) => n.groupValue === "개발")!;
    // 개발 그룹의 amount 비어있지 않은 행 1개 / 전체 5행
    expect(dev.aggregates?.amount?.ratio).toBe(0.2);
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

describe("flattenGroups — 화면 순서 평탄화", () => {
  const tree = groupRows(rows, { grouping: ["dept", "team"] });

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
});

describe("count / count_true — 타입에 맞는 개수", () => {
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
  });
});

describe("deriveAggregation", () => {
  const columns: TableColumnDefs<Row> = [
    { id: "name", header: "이름" },
    { id: "amount", header: "금액", meta: { enableAgg: true, aggregations: ["sum", "avg"] } },
    { id: "qty", header: "수량", meta: { enableAgg: false, aggregations: ["sum"] } },
    { id: "memo", header: "메모", meta: { enableAgg: true } },
  ];

  it("deriveAggregation 은 enableAgg 이고 함수가 있는 컬럼만 모은다", () => {
    expect(deriveAggregation(columns)).toEqual({ amount: ["sum", "avg"] });
    expect(deriveAggregation([{ id: "x", header: "x" }])).toBeUndefined();
  });
});

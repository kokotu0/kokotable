import { describe, expect, it } from "vitest";
import { defineColumns } from "./defineColumns";
import { deriveOperators, resolveOperatorOptions, resolveVariant } from "../filters/deriveOperators";
import {
  aggregationOf, columnDataType, defaultAggregationsFor, flattenColumnDefs, hasSelectOptions,
  selectOptionsOf,
} from "./read";
import { formatByDataType } from "./cellDecor";
import { sortExpandsToOf } from "../sorting/sortMeta";
import { offeredOperators } from "../filters/operators";
import { ALL_FILTER_VALUE } from "../filters/list";
import type { TableColumnDefs } from "../types/column";

interface Row {
  idx: number;
  name: string;
  amount: number | null;
  active: boolean;
  ordered_at: string;
  supplier?: { name: string };
  category?: string;
  planned?: string;
  items?: unknown[];
  hidden_key?: string;
}

const read = (column: any, row: Row) => column.accessorFn(row);

describe("열 정의 — accessor", () => {
  it("점 표기 key 를 안전하게 읽는다 (중간 객체가 없어도 경고 없이 undefined)", () => {
    const column = defineColumns<Row>([{ type: "text", key: "supplier.name", header: "공급사" }])[0]!;
    expect(read(column, { idx: 1, name: "a", amount: 1, active: true, ordered_at: "", supplier: { name: "가나" } })).toBe("가나");
    expect(read(column, { idx: 1, name: "a", amount: 1, active: true, ordered_at: "" })).toBeUndefined();
  });

  it("number 도 원값 그대로 (null 은 null)", () => {
    const column = defineColumns<Row>([{ type: "number", key: "amount", header: "금액" }])[0]!;
    expect(read(column, { idx: 1, name: "", amount: 1500, active: true, ordered_at: "" })).toBe(1500);
    expect(read(column, { idx: 1, name: "", amount: null, active: true, ordered_at: "" })).toBeNull();
  });
});

describe("열 정의 — 기본 포맷", () => {
  it("파싱 불가 날짜는 원본을 그대로", () => {
    expect(formatByDataType("어제", "date")).toBe("어제");
  });
});

describe("열 정의 — 필터 선언", () => {
  it("첫 연산자가 기본값이다", () => {
    const columns: TableColumnDefs<Row> = defineColumns<Row>([
      { type: "text", key: "name", header: "이름" },
      { type: "number", key: "amount", header: "금액" },
      { type: "date", key: "ordered_at", header: "주문일" },
    ]);
    expect(deriveOperators(columns)).toEqual({
      name: "fuzzy",
      amount: "betweenInclusive",
      ordered_at: "betweenInclusive",
    });
  });

  it("filter 로 연산자 후보와 기본값을 바꾼다", () => {
    const column = defineColumns<Row>([{ type: "number", key: "amount", header: "금액", filter: { operators: ["equals"], defaultOperator: "equals" } }])[0]!;
    expect(deriveOperators([column])).toEqual({ amount: "equals" });
  });
});

describe("열 정의 — hidden · filter: false", () => {
  it('hidden: true 는 표에서만 숨기고 필터는 남는다 (토글로 되살릴 수 있다)', () => {
    const column = defineColumns<Row>([{ type: "text", key: "name", header: "이름", hidden: true }])[0]!;
    expect(column.meta?.visibility).toBe("hidden");
    expect(column.filter?.hidden).toBe(false);
  });

  it('hidden: "always" + filter: false — 표에도 필터에도 없다 (고스트 필터 방지)', () => {
    const column = defineColumns<Row>([{ type: "text", key: "hidden_key", header: "", hidden: "always", filter: false }])[0]!;
    expect(column.meta?.visibility).toBe("never");
    expect(column.filter?.hidden).toBe(true);
  });

  it('hidden: "always" — 표에는 없고 필터만 남는다', () => {
    const column = defineColumns<Row>([{ type: "text", key: "category", header: "분류", hidden: "always" }])[0]!;
    expect(column.meta?.visibility).toBe("never");
    expect(column.filter?.hidden).toBe(false);
  });

  it('filter: false 는 필터 구역에서만 뺀다', () => {
    const column = defineColumns<Row>([{ type: "text", key: "name", header: "이름", filter: false }])[0]!;
    expect(column.meta?.visibility).toBe("visible");
    expect(column.filter?.hidden).toBe(true);
  });
});

describe("열 정의 — filter 가 kind·variant 를 함께 맡는다 / sort · group", () => {
  it("variant 를 바꾸면 내장 kind 와 연산자 후보가 그 종류로 바뀌고, 같은 variant 면 병합만 한다", () => {
    const relation = defineColumns<Row>([{ type: "text", key: "items", header: "품목", filter: { variant: "relation" } as never }])[0]!;
    expect(resolveVariant(relation)).toBe("relation");
    expect(resolveOperatorOptions(relation)).toEqual(offeredOperators("relation"));
    const custom = defineColumns<Row>([{ type: "text", key: "name", header: "이름", filter: { variant: "text", operators: ["equals"] } }])[0]!;
    expect(resolveOperatorOptions(custom)).toEqual(["equals"]);
  });

  it("sort: false / sort: { expandsTo } / group: false", () => {
    const column = defineColumns<Row>([{ type: "text", key: "name", header: "이름", sort: false, group: false }])[0]!;
    expect(column.enableSorting).toBe(false);
    expect(column.enableGrouping).toBe(false);
    const virtual = defineColumns<Row>([{ type: "text", key: "planned", header: "예정일", sort: { expandsTo: ["planned_start"], descFirst: true } }])[0]!;
    expect(sortExpandsToOf(virtual)).toEqual(["planned_start"]);
    expect(virtual.sortDescFirst).toBe(true);
    expect(virtual.enableSorting).toBeUndefined();
  });
});

describe("columns/read 접근자", () => {
  const options = [{ label: "완료", value: "1" }, { label: "대기", value: "2" }];
  const bare: TableColumnDefs<Row>[number] = { id: "x", header: "x" };

  it("columnDataType — 열 종류 그대로, 손으로 쓴 정의에 없으면 \"text\"", () => {
    expect(columnDataType(defineColumns<Row>([{ type: "number", key: "amount", header: "금액" }])[0]!)).toBe("number");
    expect(columnDataType(defineColumns<Row>([{ type: "text", key: "name", header: "이름" }])[0]!)).toBe("text");
    expect(columnDataType(bare)).toBe("text");
    expect(columnDataType(undefined)).toBe("text");
    // TanStack 인스턴스의 `column.columnDef` 처럼 meta 만 가진 객체도 받는다
    expect(columnDataType({ meta: { dataType: "date" } })).toBe("date");
  });

  it("selectOptionsOf / hasSelectOptions — options 가 확정한 그대로(기본 '전체' 항목 포함), 빈 배열도 선언으로 본다", () => {
    const column = defineColumns<Row>([{ type: "text", key: "name", header: "상태", options }])[0]!;
    expect(selectOptionsOf(column)).toEqual([{ label: "전체", value: ALL_FILTER_VALUE, labelKey: "allOption" }, ...options]);
    expect(hasSelectOptions(column)).toBe(true);
    const plain = defineColumns<Row>([{ type: "text", key: "name", header: "상태", options, filter: { allOption: false } }])[0]!;
    expect(selectOptionsOf(plain)).toEqual(options);
    expect(selectOptionsOf(bare)).toBeUndefined();
    expect(hasSelectOptions(bare)).toBe(false);
    expect(hasSelectOptions({ meta: { selectOptions: [] } })).toBe(true);
  });

  it("aggregationOf — agg 에 적은 함수 하나 · 목록이 그대로 간다. 종류의 기본 함수는 숫자 sum, 그 외 count_distinct", () => {
    expect(defaultAggregationsFor("number")).toEqual(["sum"]);
    expect(defaultAggregationsFor("text")).toEqual(["count_distinct"]);
    expect(defaultAggregationsFor("enum")).toEqual(["count_distinct"]);
    expect(aggregationOf(defineColumns<Row>([{ type: "number", key: "amount", header: "금액", agg: "sum" }])[0]!))
      .toEqual({ enabled: true, disabled: false, functions: ["sum"] });
    expect(aggregationOf(defineColumns<Row>([{ type: "text", key: "name", header: "이름", agg: "count_distinct" }])[0]!))
      .toEqual({ enabled: true, disabled: false, functions: ["count_distinct"] });
    expect(aggregationOf(defineColumns<Row>([{ type: "number", key: "amount", header: "금액", agg: ["sum", "avg"] }])[0]!).functions)
      .toEqual(["sum", "avg"]);
  });

  it("aggregationOf — enableAgg: false 는 '집계 대상 아님' 명시(disabled), 미지정은 둘 다 아니다", () => {
    expect(aggregationOf(defineColumns<Row>([{ type: "number", key: "idx", header: "번호", agg: false }])[0]!))
      .toEqual({ enabled: false, disabled: true, functions: [] });
    // 꺼져 있으면 선언된 함수가 있어도 비운다 (deriveAggregation 이 안 싣는다)
    expect(aggregationOf({ meta: { enableAgg: false, aggregations: ["sum"] } }))
      .toEqual({ enabled: false, disabled: true, functions: [] });
    expect(aggregationOf(defineColumns<Row>([{ type: "number", key: "amount", header: "금액" }])[0]!))
      .toEqual({ enabled: false, disabled: false, functions: [] });
    expect(aggregationOf(undefined)).toEqual({ enabled: false, disabled: false, functions: [] });
  });

  it("aggregationOf — 함수 목록은 선언값 그대로: 손으로 enableAgg 만 넣으면 켜져 있어도 함수가 없고, 빈 문자열은 거른다", () => {
    expect(aggregationOf({ meta: { enableAgg: true } })).toEqual({ enabled: true, disabled: false, functions: [] });
    expect(aggregationOf({ meta: { enableAgg: true, aggregations: ["sum", "", "p90"] } }).functions).toEqual(["sum", "p90"]);
  });
});

// 선언 배열을 읽는 쪽이 한 겹만 돌아서, 중첩 `columns`(다단 헤더) 안의 컬럼이
// 타입 오류 없이 조용히 빠졌다. TanStack ColumnDef 유니온에 GroupColumnDef 가 있어 통과하고,
// 렌더는 getAllFlatColumns() 를 쓰니 멀쩡해서 더 늦게 드러난다.
describe("컬럼 선언 트리 평탄화", () => {
  const nested = () => defineColumns<Row>([
    { type: "text", key: "name", header: "이름" },
    {
      header: "금액 정보",
      columns: [
        { type: "number", key: "amount", header: "금액" },
        { type: "date", key: "ordered_at", header: "주문일" },
      ],
    },
  ]);

  it("중첩 columns 안의 열도 정의로 바뀐다 — 앱이 적은 객체가 TanStack 에 들어가지 않는다", () => {
    const built = nested();
    expect(built).toHaveLength(2);
    const group = built[1] as unknown as { header: string; columns: Array<{ id?: string }> };
    expect(group.header).toBe("금액 정보");
    expect(group.columns.map((c) => c.id)).toEqual(["amount", "ordered_at"]);
    for (const leaf of group.columns) expect(leaf).not.toHaveProperty("type");
    expect(columnDataType(group.columns[0] as never)).toBe("number");
  });

  it("중첩이 없으면 입력 배열을 그대로 돌려준다 — 참조가 같아 메모가 깨지지 않는다", () => {
    const flat = defineColumns<Row>([{ type: "text", key: "name", header: "이름" }]);
    expect(flattenColumnDefs(flat)).toBe(flat);
  });

  it("여러 겹 중첩도 끝까지 내려간다", () => {
    const deep = defineColumns<Row>([
      {
        header: "바깥",
        columns: [
          { header: "안쪽", columns: [{ type: "text", key: "name", header: "이름" }] },
          { type: "number", key: "amount", header: "금액" },
        ],
      },
    ]);
    expect(flattenColumnDefs(deep).map((c) => c.id)).toEqual(["name", "amount"]);
  });

  it("연산자 파생이 그룹 안 컬럼까지 간다 — 필터 패널에서 사라지던 자리다", () => {
    const ops = deriveOperators(nested());
    expect(Object.keys(ops).sort()).toEqual(["amount", "name", "ordered_at"]);
    // 타입별 기본 연산자도 제대로 — 평탄화가 정의를 그대로 넘긴다
    expect(ops.amount).toBe("betweenInclusive");
  });
});

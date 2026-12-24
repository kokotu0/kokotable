/**
 * 열 정의 props — props 의 칸 하나는 같은 이름 메서드를 한 번 부른 것과 같은 정의를 내는가, 순서·병합 규칙,
 * 선택지가 필터·칸·그룹 행에 닿는가, `cascade` 두 꼴, `load(fn)`, 딸린 숨김 열의 순서 (demo-site/docs/column-definition.md).
 */
import { describe, expect, it } from "vitest";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import { cascade, load } from "../index";
import type { TableColumnDef } from "../types/column";
import { aggregationOf, columnValueKind, hasSelectOptions, isFilterHidden, selectOptionsOf } from "./read";
import { createLabelResolver } from "./labels";
import { cellText } from "./cellDecor";
import { cascadeLevelsOf } from "./presets/cascade";
import { dependentFilterOf } from "../columnFilters/dependentFilter";
import { pruneCascadeValues, resolveCascadeOptions } from "../columnFilters/cascade";
import { sortExpandsToOf } from "../sorting/sortMeta";
import { optionsLoadingOf, startOptionsLoad } from "./options";
import { headerMetaOf } from "./headerMeta";
import { createTable, getCoreRowModel } from "@tanstack/react-table";
import { filterSourceFromTable } from "../adapters/sources";

interface Row {
  idx: number;
  customer: string;
  status: string;
  grade: number | null;
  ordered_at: string;
  paid: boolean;
  team_id: number;
  part_id: number;
}

const h = createColumnHelper<Row>();

/** 함수는 비교하지 않는다(매번 새로 만든다) — 모양만 */
function shape(column: TableColumnDef<Row>): unknown {
  return JSON.parse(JSON.stringify(column, (_key, value) => (typeof value === "function" ? "fn" : value)));
}

const STATUS = [{ value: "wait", label: "대기" }, { value: "done", label: "완료" }];

describe("props 의 칸 하나 = 같은 이름 메서드 한 번", () => {
  const cases: Array<[string, () => TableColumnDef<Row>, () => TableColumnDef<Row>]> = [
    ["header 글자", () => h.text({ key: "customer", header: "거래처" }).build(),
      () => h.text({ key: "customer", header: "x" }).setHeader("거래처").build()],
    ["header 묶음", () => h.text({ key: "customer", header: { label: "거래처", tooltip: "정식 명칭", def: "compact" } }).build(),
      () => h.text({ key: "customer", header: "x" }).setHeader({ label: "거래처", tooltip: "정식 명칭", def: "compact" }).build()],
    ["폭", () => h.text({ key: "customer", header: "거래처", size: 160, minSize: 80 }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setSizing({ size: 160, minSize: 80 }).build()],
    ["visibility", () => h.text({ key: "customer", header: "거래처", visibility: { column: "never", filter: "visible" } }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setVisibility({ column: "never", filter: "visible" }).build()],
    ["filter", () => h.text({ key: "customer", header: "거래처", filter: { defaultOperator: "equals", layout: "inline" } }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setFilter({ defaultOperator: "equals", layout: "inline" }).build()],
    ["filter.dateMode", () => h.date({ key: "ordered_at", header: "주문일", filter: { dateMode: "month" } }).build(),
      () => h.date({ key: "ordered_at", header: "주문일" }).setFilter({ dateMode: "month" }).build()],
    ["sort", () => h.text({ key: "customer", header: "거래처", sort: { expandsTo: ["a", "b"], descFirst: true } }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setSort({ expandsTo: ["a", "b"], descFirst: true }).build()],
    ["group", () => h.text({ key: "customer", header: "거래처", group: true }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setGroup(true).build()],
    ["agg", () => h.number({ key: "grade", header: "등급", agg: { aggregations: ["avg"] } }).build(),
      () => h.number({ key: "grade", header: "등급" }).setAgg({ aggregations: ["avg"] }).build()],
    ["options", () => h.text({ key: "status", header: "상태", options: STATUS }).build(),
      () => h.text({ key: "status", header: "상태" }).setOptions(STATUS).build()],
    ["custom", () => h.text({ key: "customer", header: "거래처", custom: { a: 1 } as never }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setCustom({ a: 1 } as never).build()],
    ["cell", () => h.number({ key: "grade", header: "등급", cell: { format: { decimals: 1 }, chip: true } }).build(),
      () => h.number({ key: "grade", header: "등급" }).setCell({ format: { decimals: 1 }, chip: true }).build()],
    ["edit", () => h.text({ key: "customer", header: "거래처", edit: { variant: "chip" } }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setEdit({ variant: "chip" }).build()],
    ["align", () => h.text({ key: "customer", header: "거래처", align: { cell: "right", header: "center" } }).build(),
      () => h.text({ key: "customer", header: "거래처" }).setAlign({ cell: "right", header: "center" }).build()],
  ];
  for (const [name, byProps, byMethod] of cases) {
    it(name, () => expect(shape(byProps())).toEqual(shape(byMethod())));
  }

  it("머리글 묶음의 tooltip · def 는 헤더 슬라이스로", () => {
    const column = h.text({ key: "customer", header: { label: "거래처", tooltip: "정식 명칭" } }).build();
    expect(column.header).toBe("거래처");
    expect(headerMetaOf(column)).toEqual({ headerTooltip: "정식 명칭" });
  });
});

describe("순서와 병합 규칙", () => {
  it("options 가 filter 보다 먼저 — 앱이 준 filter.variant 가 이긴다", () => {
    const column = h.text({ key: "status", header: "상태", options: STATUS, filter: { variant: "multiSelect" } }).build();
    expect(column.filter?.variant).toBe("multiSelect");
  });

  it("props 위에 부른 메서드가 이긴다", () => {
    const column = h.text({ key: "customer", header: "거래처", size: 100 }).setSizing({ size: 200 }).build();
    expect(column.size).toBe(200);
  });

  it("객체를 받는 메서드는 준 키만 바꾼다 — setVisibility 만 통째로", () => {
    const sized = h.text({ key: "customer", header: "거래처", size: 100, minSize: 50 }).setSizing({ size: 200 }).build();
    expect([sized.size, sized.minSize]).toEqual([200, 50]);
    const visible = h.text({ key: "customer", header: "거래처", visibility: { column: "hidden", filter: "hidden" } })
      .setVisibility({ column: "hidden" }).build();
    expect(isFilterHidden(visible)).toBe(false);
  });

  it("setAgg(true) 는 앞서 준 함수 목록을 지우지 않는다", () => {
    const column = h.number({ key: "grade", header: "등급", agg: { aggregations: ["avg", "max"] } }).setAgg(true).build();
    expect(aggregationOf(column)).toEqual({ enabled: true, disabled: false, functions: ["avg", "max"] });
    expect(aggregationOf(h.number({ key: "grade", header: "등급", agg: true }).build()).functions).toEqual(["sum"]);
    expect(aggregationOf(h.text({ key: "customer", header: "거래처", agg: true }).build()).functions).toEqual(["count_distinct"]);
  });

  it("setOptions 는 목록을 통째로 바꾼다", () => {
    const column = h.text({ key: "status", header: "상태", options: STATUS }).setOptions([{ value: "x", label: "X" }]).build();
    expect(selectOptionsOf(column)?.slice(1)).toEqual([{ value: "x", label: "X" }]);
  });

  it("'전체' 는 options 와 filter.allOption 이 따로 들어와도 맞게 붙는다", () => {
    const before = h.text({ key: "status", header: "상태", filter: { allOption: false } }).setOptions(STATUS).build();
    expect(selectOptionsOf(before)).toEqual(STATUS);
    const after = h.text({ key: "status", header: "상태", options: STATUS }).setFilter({ allOption: false }).build();
    expect(selectOptionsOf(after)).toEqual(STATUS);
    const withAll = h.text({ key: "status", header: "상태", options: STATUS }).build();
    expect(selectOptionsOf(withAll)?.[0]?.labelKey).toBe("allOption");
  });
});

describe("선택지 — 어느 열에나", () => {
  it("글자 열: 필터가 고르기, 칸·그룹 행이 라벨, 데이터 종류는 글자(선택지까지 보면 enum)", () => {
    const column = h.text({ key: "status", header: "상태", options: STATUS }).build();
    expect(column.meta?.dataType).toBe("text");
    expect(columnValueKind(column)).toBe("enum");
    expect(column.filter?.variant).toBe("select");
    expect(cellText(column, "done")).toBe("완료");
    expect(createLabelResolver([column])("status", "wait")).toBe("대기");
  });

  it("숫자 열: 숫자 범위가 고르기로, 값은 글자로 저장, 칸은 라벨", () => {
    const column = h.number({ key: "grade", header: "등급", options: [{ value: 1, label: "A" }, { value: 2, label: "B" }] }).build();
    expect(column.meta?.dataType).toBe("number");
    expect(column.filter?.variant).toBe("select");
    expect(selectOptionsOf(column)?.slice(1)).toEqual([{ value: "1", label: "A" }, { value: "2", label: "B" }]);
    expect(cellText(column, 2)).toBe("B");
  });

  it("참거짓 열: 참·거짓이 기본, options 로 두 라벨을 바꾼다", () => {
    const plain = h.boolean({ key: "paid", header: "입금" }).build();
    expect(cellText(plain, true)).toBe("참");
    const named = h.boolean({ key: "paid", header: "입금", options: [{ value: true, label: "입금" }, { value: false, label: "미입금" }] }).build();
    expect(named.filter?.variant).toBe("boolean");
    expect(cellText(named, false)).toBe("미입금");
  });
});

describe("cascade 두 꼴", () => {
  it("levels — 한 열이 단계 필드마다 inArray, 정렬은 단계 필드로", () => {
    const column = h.text({
      key: "customer", header: "지역",
      options: cascade({ levels: ["sido", "sigungu"], items: [{ value: "11", label: "서울" }] }),
    }).build();
    expect(cascadeLevelsOf(column)?.map((l) => [l.key, l.operator])).toEqual([["sido", "inArray"], ["sigungu", "inArray"]]);
    expect(sortExpandsToOf(column)).toEqual(["sido", "sigungu"]);
    expect(column.filter?.operators).toEqual(["inArray", "notInArray"]);
    expect(cellText(column, "11")).toBe("서울");
  });

  it("dependsOn — 상위 열에서 고른 값의 자식만, 상위가 바뀌면 무효해진 값을 지운다(숫자 값도 글자로 비교)", () => {
    const columns = buildColumns<Row>([
      h.number({ key: "team_id", header: "팀", options: [{ value: 1, label: "가" }, { value: 2, label: "나" }] }),
      h.number({
        key: "part_id", header: "부품",
        options: cascade({ dependsOn: "team_id", items: [
          { value: 11, label: "가-1", parent: 1 }, { value: 21, label: "나-1", parent: 2 },
        ] }),
        filter: { variant: "multiSelect" },
      }),
    ]);
    expect(dependentFilterOf(columns[1])?.dependsOn).toBe("team_id");
    expect(resolveCascadeOptions(columns, []).get("part_id")?.slice(1)).toEqual([]);
    expect(resolveCascadeOptions(columns, [{ id: "team_id", value: ["1"] }]).get("part_id")?.slice(1))
      .toEqual([{ value: "11", label: "가-1" }]);
    const filters = [{ id: "team_id", value: [2] }, { id: "part_id", value: ["11", "21"] }];
    expect(pruneCascadeValues(filters, resolveCascadeOptions(columns, filters)))
      .toEqual([{ id: "team_id", value: [2] }, { id: "part_id", value: ["21"] }]);
  });

  it("levels 와 dependsOn 을 같이 주면 던진다", () => {
    expect(() => cascade({ levels: ["a"], dependsOn: "b", items: [] } as never)).toThrow();
  });
});

describe("load(fn) — 표가 처음 그려질 때 한 번", () => {
  it("불러오기 전에는 선택지가 없고(칸은 비움 — 코드 번호가 잠깐 보였다 바뀌지 않게) '불러오는 중', 불러온 뒤 라벨", async () => {
    let calls = 0;
    const loader = load(async () => { calls += 1; return [{ value: 7, label: "생산팀" }]; });
    const column = h.number({ key: "team_id", header: "팀", options: loader }).build();
    expect(hasSelectOptions(column)).toBe(true);
    expect(column.filter?.variant).toBe("select");
    expect(selectOptionsOf(column)).toBeUndefined();
    expect(optionsLoadingOf(column)).toBe(true);
    expect(cellText(column, 7)).toBe("");

    startOptionsLoad(loader);
    startOptionsLoad(loader); // 도는 중이면 다시 부르지 않는다
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toBe(1);
    expect(optionsLoadingOf(column)).toBe(false);
    expect(selectOptionsOf(column)?.slice(1)).toEqual([{ value: "7", label: "생산팀" }]);
    expect(cellText(column, 7)).toBe("생산팀");
  });

  it("다른 표가 같은 목록을 다시 부르는 동안, 그리고 그것이 실패해도 이미 아는 라벨을 그대로 보인다", async () => {
    const answers: Array<() => Promise<Array<{ value: number; label: string }>>> = [
      async () => [{ value: 7, label: "생산팀" }],
      () => Promise.reject(new Error("끊김")),
      () => { throw new Error("바로 실패"); },
      async () => [],
    ];
    const loader = load(() => answers.shift()!());
    const column = h.number({ key: "team_id", header: "팀", options: loader }).build();
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    startOptionsLoad(loader);
    await settle();

    startOptionsLoad(loader);
    expect(optionsLoadingOf(column)).toBe(true);
    expect(cellText(column, 7)).toBe("생산팀");
    await settle();
    expect(optionsLoadingOf(column)).toBe(false);
    expect(cellText(column, 7)).toBe("생산팀");
    startOptionsLoad(loader);
    expect(cellText(column, 7)).toBe("생산팀");

    // 새 목록이 오면 비었어도 그것으로 바꾼다
    startOptionsLoad(loader);
    await settle();
    expect(selectOptionsOf(column)?.slice(1)).toEqual([]);
    expect(cellText(column, 7)).toBe("7");
  });

  it("cascade 의 items 자리에도", async () => {
    const loader = load(() => [{ value: 11, label: "가-1", parent: 1 }]);
    const columns = buildColumns<Row>([
      h.number({ key: "team_id", header: "팀" }),
      h.number({ key: "part_id", header: "부품", options: cascade({ dependsOn: "team_id", items: loader }) }),
    ]);
    expect(resolveCascadeOptions(columns, [{ id: "team_id", value: [1] }]).has("part_id")).toBe(false);
    startOptionsLoad(loader);
    expect(resolveCascadeOptions(columns, [{ id: "team_id", value: [1] }]).get("part_id")?.slice(1))
      .toEqual([{ value: "11", label: "가-1" }]);
  });
});

describe("딸린 숨김 열 — 빌더 하나, buildColumns 가 지금 순서로 펼침", () => {
  it("합성은 보이는 열 앞, 필터 숨김·정렬 끔", () => {
    const columns = buildColumns<Row>([
      h.composite({ key: "total", header: "합", components: [{ key: "a", agg: "sum" }, { key: "b", agg: "avg" }], cell: () => "-" }),
    ]);
    expect(columns.map((c) => c.id)).toEqual(["a", "b", "total"]);
    expect(aggregationOf(columns[1]).functions).toEqual(["avg"]);
    expect(isFilterHidden(columns[2]!)).toBe(true);
    expect(columns[2]!.enableSorting).toBe(false);
  });

  it("관계·선형 — 맨 위가 아니라 filter.operators, 렌더러가 없거나 null 이면 \"-\"", () => {
    const relation = h.relation({ key: "customer", header: "품목", innerColumns: [], filter: { operators: ["hasAny"] } }).build();
    expect(relation.filter?.operators).toEqual(["hasAny"]);
    expect(relation.enableSorting).toBe(false);
    const linear = h.linear({ key: "customer", header: "구성", config: {}, cell: () => null }).build();
    const render = linear.cell as (ctx: unknown) => unknown;
    expect(render({ getValue: () => [], row: { original: {}, index: 0 } })).toBe("-");
  });
});

describe("setProps — 이름 붙은 메서드가 없는 TanStack 칸", () => {
  it("setProps({ filterLabel }) 은 필터 필드의 이름표가 된다(안내서의 말대로)", () => {
    const columns = buildColumns<Row>([h.text({ key: "customer", header: "거래처" }).setProps({ filterLabel: "거래처명" })]);
    expect(columns[0]!.filterLabel).toBe("거래처명");
    const table = createTable<Row>({
      data: [], columns, getCoreRowModel: getCoreRowModel(), state: {}, onStateChange: () => {}, renderFallbackValue: null,
    });
    table.setOptions((prev) => ({ ...prev, state: table.initialState }));
    expect(filterSourceFromTable(table).getFilterFields().map((f) => f.header)).toEqual(["거래처명"]);
  });
});

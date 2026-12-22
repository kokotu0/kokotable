import { describe, expect, it } from "vitest";
import { buildColumns, formatByDataType, isColumnBuilder } from "./ColumnBuilder";
import { createColumnHelper } from "./helper";
import { cascade } from "./props";
import { deriveOperators, resolveOperatorOptions, resolveVariant } from "../columnFilters/deriveOperators";
import {
  aggregationOf, columnDataType, customOf, defaultAggregationsFor, flattenColumnDefs,
  hasSelectOptions, isColumnGroupDef, selectOptionsOf,
} from "./read";
import { headerMetaOf } from "./headerMeta";
import { selectOptionLabel } from "./labels";
import { cellDecorOf } from "./cellDecor";
import { editKindOf, editOf } from "./editMeta";
import { sortExpandsToOf } from "../sorting/sortMeta";
import { dateFilterModeOf } from "./dateMeta";
import { linkOf } from "./presets/link";
import { relationColumnsOf } from "./presets/relation";
import { linearConfigOf } from "./presets/linear";
import { aggRenderOf } from "./presets/composite";
import { cascadeLevelsOf } from "./presets/cascade";
import { dependentFilterOf } from "../columnFilters/dependentFilter";
import { numberFormatOf } from "./cellDecor";
import { offeredOperators } from "../filters/operators";
import { numberKind } from "../filters/kinds";
import { ALL_FILTER_VALUE } from "../filters/list";
import { runClientQuery } from "../client/runClientQuery";
import type { TableColumnDefs } from "../types/column";

interface Row {
  idx: number;
  name: string;
  amount: number | null;
  active: boolean;
  ordered_at: string;
  supplier?: { name: string };
}

const h = createColumnHelper<Row>();

const read = (column: any, row: Row) => column.accessorFn(row);
const renderCell = (column: any, row: Row, index = 0) =>
  column.cell({ getValue: () => column.accessorFn(row), row: { original: row, index } });

describe("ColumnBuilder — accessor", () => {
  it("점 표기 key 를 안전하게 읽는다 (중간 객체가 없어도 경고 없이 undefined)", () => {
    const column = h.text({ key: "supplier.name", header: "공급사" }).build();
    expect(read(column, { idx: 1, name: "a", amount: 1, active: true, ordered_at: "", supplier: { name: "가나" } })).toBe("가나");
    expect(read(column, { idx: 1, name: "a", amount: 1, active: true, ordered_at: "" })).toBeUndefined();
  });

  it("boolean 은 원값 그대로다 — 필터·정렬(원값)과 셀이 같은 값을 본다", () => {
    const column = h.boolean({ key: "active", header: "사용" }).build();
    expect(read(column, { idx: 1, name: "", amount: null, active: true, ordered_at: "" })).toBe(true);
    expect(read(column, { idx: 1, name: "", amount: null, active: false, ordered_at: "" })).toBe(false);
  });

  it("number 도 원값 그대로 (null 은 null)", () => {
    const column = h.number({ key: "amount", header: "금액" }).build();
    expect(read(column, { idx: 1, name: "", amount: 1500, active: true, ordered_at: "" })).toBe(1500);
    expect(read(column, { idx: 1, name: "", amount: null, active: true, ordered_at: "" })).toBeNull();
  });

  it("date 는 문자열 원값 그대로 — 표시 포맷은 formatByDataType 이 맡는다", () => {
    const column = h.date({ key: "ordered_at", header: "주문일" }).build();
    const value = read(column, { idx: 1, name: "", amount: null, active: true, ordered_at: "2025-01-31" });
    expect(value).toBe("2025-01-31");
    expect(formatByDataType(value, "date")).toBe("2025-01-31");
  });
});

describe("ColumnBuilder — 기본 포맷", () => {
  it("숫자는 천 단위 구분", () => {
    expect(formatByDataType(1234567, "number")).toBe("1,234,567");
    expect(formatByDataType(null, "number")).toBe("");
  });

  it("날짜와 일시", () => {
    expect(formatByDataType(new Date(2025, 0, 31, 14, 30), "date")).toBe("2025-01-31");
    expect(formatByDataType(new Date(2025, 0, 31, 14, 30), "datetime")).toBe("2025-01-31 14:30");
  });

  it("파싱 불가 날짜는 원본을 그대로", () => {
    expect(formatByDataType("어제", "date")).toBe("어제");
  });

  it("setCell 이 기본 포맷터를 대체한다", () => {
    const column = h.number({ key: "amount", header: "금액" })
      .setCell(({ renderedValue }) => `₩${renderedValue}`)
      .build();
    expect(renderCell(column, { idx: 1, name: "", amount: 1000, active: true, ordered_at: "" })).toBe("₩1,000");
  });
});

describe("ColumnBuilder — 필터 선언", () => {
  it("dataType 이 필터 variant 와 연산자 후보를 정한다", () => {
    const text = h.text({ key: "name", header: "이름" }).build();
    expect(resolveVariant(text)).toBe("text");
    expect(resolveOperatorOptions(text)).toEqual(["fuzzy", "equals", "empty"]);

    const number = h.number({ key: "amount", header: "금액" }).build();
    expect(resolveOperatorOptions(number)).toEqual(["betweenInclusive", "outsideRange", "isEmpty"]);
  });

  it("첫 연산자가 기본값이다", () => {
    const columns: TableColumnDefs<Row> = [
      h.text({ key: "name", header: "이름" }).build(),
      h.number({ key: "amount", header: "금액" }).build(),
      h.date({ key: "ordered_at", header: "주문일" }).build(),
    ];
    expect(deriveOperators(columns)).toEqual({
      name: "fuzzy",
      amount: "betweenInclusive",
      ordered_at: "betweenInclusive",
    });
  });

  it("setFilter 로 연산자 후보와 기본값을 바꾼다", () => {
    const column = h.number({ key: "amount", header: "금액" })
      .setFilter({ operators: ["equals"], defaultOperator: "equals" })
      .build();
    expect(deriveOperators([column])).toEqual({ amount: "equals" });
  });

  it("선택지를 주면 text 컬럼이 select 로 승격된다", () => {
    // 라벨과 저장값이 다른 컬럼에 자유 텍스트 입력을 두면
    // 화면의 라벨을 쳐서 조용히 0건이 된다
    const column = h.text({ key: "name", header: "이름" })
      .setOptions([{ label: "가", value: "1" }])
      .build();
    expect(resolveVariant(column)).toBe("select");
    expect(column.meta?.selectOptions?.[0]).toEqual({ label: "전체", value: "_ALL_SELECTED", labelKey: "allOption" });
  });

  it("boolean 은 선택지를 자동으로 갖는다", () => {
    const column = h.boolean({ key: "active", header: "사용" }).build();
    expect(column.meta?.selectOptions?.map((o) => o.value)).toEqual(["_ALL_SELECTED", "true", "false"]);
  });
});

describe("ColumnBuilder — setVisibility", () => {
  it('column: "hidden" 은 표에서만 숨기고 필터는 남는다 (토글로 되살릴 수 있다)', () => {
    const column = h.text({ key: "name", header: "이름" })
      .setVisibility({ column: "hidden" })
      .build();
    expect(column.meta?.visibility).toBe("hidden");
    expect(column.filter?.hidden).toBe(false);
  });

  it('column: "never" 는 영구 숨김 — filter 미지정이면 필터까지 끈다 (고스트 필터 방지)', () => {
    const column = h.text({ key: "hidden_key", header: "" })
      .setVisibility({ column: "never" })
      .build();
    expect(column.meta?.visibility).toBe("never");
    expect(column.filter?.hidden).toBe(true);
  });

  it('column: "never" + filter: "visible" — 표에는 없고 필터만 남는다', () => {
    const column = h.text({ key: "category", header: "분류" })
      .setVisibility({ column: "never", filter: "visible" })
      .build();
    expect(column.meta?.visibility).toBe("never");
    expect(column.filter?.hidden).toBe(false);
  });

  it('filter: "hidden" 은 필터 구역에서만 뺀다', () => {
    const column = h.text({ key: "name", header: "이름" }).setVisibility({ filter: "hidden" }).build();
    expect(column.meta?.visibility).toBe("visible");
    expect(column.filter?.hidden).toBe(true);
  });
});

describe("ColumnBuilder — setEdit / setHeader / setFilter 편의", () => {
  it("setEdit(true) 는 켜기만, 입력 종류는 그릴 때 dataType 에서(editKindOf). 객체는 enabled 생략 가능", () => {
    const num = h.number({ key: "amount", header: "금액" }).setEdit(true).build();
    expect(num.meta?.edit).toEqual({ enabled: true });
    expect(editKindOf(num)).toBe("number");
    const sel = h.text({ key: "name", header: "이름" }).setEdit({ kind: "select", variant: "chip", options: [] }).build();
    expect(sel.meta?.edit).toMatchObject({ enabled: true, kind: "select", variant: "chip" });
  });

  it("setHeader({ label, tooltip }) 로 툴팁, setAlign 은 셀(과 헤더) 정렬", () => {
    const column = h.text({ key: "name", header: "이름" })
      .setHeader({ label: "이름", tooltip: "정식 명칭" })
      .setAlign({ cell: "left", header: "center" })
      .build();
    expect(column.header).toBe("이름");
    expect(column.meta).toMatchObject({ headerTooltip: "정식 명칭", headerAlign: "center", align: "left" });
  });

  it("setFilter 의 dateMode 는 meta.dateFilterMode 로, allOption: false 면 전체 항목이 없다", () => {
    const date = h.date({ key: "ordered_at", header: "주문일" }).setFilter({ dateMode: "month" }).build();
    expect(date.meta?.dateFilterMode).toBe("month");
    const sel = h.text({ key: "name", header: "이름" }).setOptions([{ label: "가", value: "1" }]).setFilter({ allOption: false }).build();
    expect(sel.meta?.selectOptions).toEqual([{ label: "가", value: "1" }]);
    // 선택지보다 먼저 꺼도 같다
    const first = h.text({ key: "name", header: "이름" }).setFilter({ allOption: false }).setOptions([{ label: "가", value: "1" }]).build();
    expect(first.meta?.selectOptions).toEqual([{ label: "가", value: "1" }]);
  });
});

describe("createColumnHelper — 프리셋", () => {
  const helper = createColumnHelper<Row>();

  it("number 는 소수 자릿수를 지킨다", () => {
    const column = helper.number({ key: "amount", header: "금액", cell: { format: { decimals: 2 } } }).build();
    expect(renderCell(column, { idx: 1, name: "", amount: 1234.5, active: true, ordered_at: "" })).toBe("1,234.50");
  });

  // size 만 받고 minSize/maxSize 는 받지 않아 setSizing 으로 체인해야만 했다
  it("props 의 폭 묶음(size·minSize·maxSize)이 컬럼 정의로 간다", () => {
    const custom = helper.display({
      id: "customer", header: "진척", size: 180, minSize: 140, maxSize: 240, cell: () => null,
    }).build();
    expect(custom).toMatchObject({ size: 180, minSize: 140, maxSize: 240 });

    // setSizing 으로 체인한 것과 같은 결과다 — 경로가 하나다
    const chained = helper.display({ id: "customer", header: "진척", cell: () => null })
      .setSizing({ size: 180, minSize: 140, maxSize: 240 }).build();
    expect(custom.size).toBe(chained.size);
    expect(custom.minSize).toBe(chained.minSize);
    expect(custom.maxSize).toBe(chained.maxSize);
  });

  it("display 만이 아니라 열 전부가 같은 경로다 — ellipsis 는 cell 로 meta 에 간다", () => {
    const text = helper.text({ key: "customer", header: "거래처", minSize: 90, cell: { ellipsis: true } }).build();
    expect(text).toMatchObject({ minSize: 90 });
    expect(text.meta?.ellipsis).toBe(true);
    // size 를 안 주면 예전처럼 폭을 박지 않는다
    expect(text.size).toBeUndefined();
  });

  it("아무 폭도 안 주면 컬럼 정의에 폭 키가 생기지 않는다", () => {
    const plain = helper.text({ key: "customer", header: "거래처" }).build();
    for (const k of ["size", "minSize", "maxSize", "grow"]) expect(plain).not.toHaveProperty(k);
  });

  it("composite 는 빌더 하나 — buildColumns 가 표시 컬럼 앞에 숨김 집계 컬럼을 펼친다", () => {
    const builder = helper.composite({
      key: "summary", header: "요약",
      components: [{ key: "amount", agg: "sum" }],
      cell: () => "합계",
    });
    expect(builder.build().id).toBe("summary");
    const built = buildColumns<Row>([builder]);
    expect(built).toHaveLength(2);
    expect(built[0]!.meta?.enableAgg).toBe(true);
    expect(built[0]!.meta?.aggregations).toEqual(["sum"]);
    expect(built[0]!.meta?.visibility).toBe("never");
    expect(built[1]!.id).toBe("summary");
  });

  it("options: cascade({ levels }) 는 레벨 필드를 메타에 남긴다", () => {
    const column = helper.text({
      key: "category", header: "분류", options: cascade({ levels: ["cat1", "cat2", "cat3"], items: [] }),
    }).build();
    expect(column!.meta?.cascadeFilterLevels?.map((l) => l.key)).toEqual(["cat1", "cat2", "cat3"]);
    // 레벨 키도 서버 연산자를 받는다 — 고스트 컬럼 없이
    expect(deriveOperators([column!])).toEqual({
      category: "inArray", cat1: "inArray", cat2: "inArray", cat3: "inArray",
    });
  });
});

describe("createColumnHelper — .extend()", () => {
  const helper = createColumnHelper<Row>()
    .extend((self) => ({
      money: (p: { key: string; header: string }) =>
        self.number({ ...p, cell: { format: { currency: "KRW", decimals: 0 } } }),
    }))
    .extend((self) => ({
      net: (p: { key: string; header: string }) => self.money(p),
    }));

  it("확장 메서드가 동작한다", () => {
    const column = helper.money({ key: "amount", header: "금액" }).build();
    expect(numberFormatOf(column).currency).toBe("KRW");
  });

  it("확장 위에 확장이 쌓인다", () => {
    expect(numberFormatOf(helper.net({ key: "amount", header: "순금액" }).build()).currency).toBe("KRW");
  });

  it("원본 열도 그대로 남는다", () => {
    expect(helper.text({ key: "name", header: "이름" }).build().id).toBe("name");
  });

  it("확장은 원본 헬퍼를 오염시키지 않는다", () => {
    const bare = createColumnHelper<Row>();
    expect((bare as Record<string, unknown>).money).toBeUndefined();
  });
});

describe("빌더로 만든 컬럼이 실제 조회에 그대로 쓰인다", () => {
  const helper = createColumnHelper<Row>();
  const columns = buildColumns<Row>([
    helper.text({ key: "name", header: "이름" }),
    helper.number({ key: "amount", header: "금액" }),
    helper.date({ key: "ordered_at", header: "주문일" }),
  ]);

  const rows: Row[] = [
    { idx: 1, name: "도 담 상사", amount: 1000, active: true, ordered_at: "2025-01-05T09:00:00" },
    { idx: 2, name: "ACME", amount: 5000, active: true, ordered_at: "2025-01-31T14:30:00" },
    { idx: 3, name: "무진", amount: null, active: false, ordered_at: "2025-02-01T00:00:00" },
  ];

  it("텍스트 기본 연산자(fuzzy)로 공백 무시 검색", () => {
    const result = runClientQuery(rows, columns, {
      columnFilters: [{ id: "name", value: "도담" }],
      columnFilterFns: deriveOperators(columns),
    });
    expect(result.rows.map((r) => r.idx)).toEqual([1]);
  });

  it("숫자 기본 연산자(betweenInclusive)로 범위 검색", () => {
    const result = runClientQuery(rows, columns, {
      columnFilters: [{ id: "amount", value: [1000, 4000] }],
      columnFilterFns: deriveOperators(columns),
    });
    expect(result.rows.map((r) => r.idx)).toEqual([1]);
  });

  it("날짜 기본 연산자로 반열림 경계가 적용된다", () => {
    const result = runClientQuery(rows, columns, {
      columnFilters: [{ id: "ordered_at", value: ["2025-01-01", "2025-01-31"] }],
      columnFilterFns: deriveOperators(columns),
    });
    expect(result.rows.map((r) => r.idx)).toEqual([1, 2]);
  });
});

describe("ColumnBuilder — setFilter 가 kind·variant 를 함께 맡는다 / setSort · setGroup", () => {
  it("variant 를 바꾸면 내장 kind 와 연산자 후보가 그 종류로 바뀌고, 같은 variant 면 병합만 한다", () => {
    const relation = h.text({ key: "items", header: "품목" }).setFilter({ variant: "relation" }).build();
    expect(resolveVariant(relation)).toBe("relation");
    expect(resolveOperatorOptions(relation)).toEqual(offeredOperators("relation"));
    const custom = h.text({ key: "name", header: "이름" })
      .setFilter({ variant: "text", operators: ["equals"] })
      .build();
    expect(resolveOperatorOptions(custom)).toEqual(["equals"]);
  });

  it("kind 를 주면 kind 의 후보(offered)·힌트 variant 가 붙고, spec 이 우선한다", () => {
    const column = h.number({ key: "amount", header: "금액" })
      .setFilter({ kind: numberKind, defaultOperator: "between" })
      .build();
    expect(column.filter?.kind).toBe(numberKind);
    expect(column.filter?.defaultOperator).toBe("between");
    expect(resolveOperatorOptions(column)).toEqual(numberKind.offered ?? numberKind.operatorNames);
  });

  it("setSort(false) / setSort({ expandsTo }) / setGroup(false)", () => {
    const column = h.text({ key: "name", header: "이름" }).setSort(false).setGroup(false).build();
    expect(column.enableSorting).toBe(false);
    expect(column.enableGrouping).toBe(false);
    const virtual = h.text({ key: "planned", header: "예정일" }).setSort({ expandsTo: ["planned_start"], descFirst: true }).build();
    expect(sortExpandsToOf(virtual)).toEqual(["planned_start"]);
    expect(virtual.sortDescFirst).toBe(true);
    expect(virtual.enableSorting).toBeUndefined();
  });

  it("setCustom 은 여러 번 불러도 얕게 합쳐진다", () => {
    const column = h.text({ key: "name", header: "이름" })
      .setCustom({ a: 1 })
      .setCustom({ b: 2 })
      .build();
    expect(customOf(column)).toEqual({ a: 1, b: 2 });
  });
});

describe("프리셋 모듈 — 쓰기와 읽기가 한 모듈", () => {
  const helper = createColumnHelper<Row>();

  it("builder 에는 setMeta 가 없다 — 슬라이스는 이름 붙은 메서드나 프리셋만 쓴다", () => {
    expect((helper.text({ key: "name", header: "이름" }) as unknown as Record<string, unknown>).setMeta).toBeUndefined();
  });

  it("cell.link → linkOf · placeholder 는 cellDecorOf", () => {
    const column = helper.text({ key: "name", header: "이름", cell: { link: { to: (p) => `/x/${p.value}` }, placeholder: "없음" } }).build();
    expect(linkOf(column)?.to({ value: "a" })).toBe("/x/a");
    expect(cellDecorOf(column)).toEqual({ placeholder: "없음" });
    expect(linkOf(helper.text({ key: "name", header: "이름" }).build())).toBeUndefined();
  });

  it("relation → relationColumnsOf · linear → linearConfigOf", () => {
    const relation = helper.relation({ key: "name", header: "품목", innerColumns: [{ key: "q", label: "수량", type: "number" }] }).build();
    expect(relationColumnsOf(relation)).toEqual([{ key: "q", label: "수량", type: "number" }]);
    const linear = helper.linear({ key: "name", header: "구성", config: { relation: "parts" } }).build();
    expect(linearConfigOf(linear)).toEqual({ relation: "parts" });
  });

  // 셀은 저장값(3), 그룹 행은 라벨(완료) 로 갈라져 보였다
  it("선택지가 있는 enum 컬럼의 기본 셀은 라벨을 그린다 — 그룹 행·피벗 축과 같은 규칙", () => {
    const column = helper.text({
      key: "status", header: "상태",
      options: [{ label: "완료", value: "3" }, { label: "대기", value: "1" }],
    }).build();
    const cell = column.cell as (ctx: { getValue: () => unknown }) => unknown;
    expect(cell({ getValue: () => "3" })).toBe("완료");
    // 목록에 없는 값·빈 값은 기존 포맷 그대로 — 조용히 사라지지 않는다
    expect(cell({ getValue: () => "9" })).toBe("9");
    expect(cell({ getValue: () => null })).toBe("");
    // 같은 해석기를 쓴다
    expect(selectOptionLabel(column, "1")).toBe("대기");
  });

  it("선택지를 안 준 text 컬럼은 손대지 않는다 — 선택지를 주면 데이터 종류와 상관없이 라벨(셀 정의)", () => {
    const plain = helper.text({ key: "customer", header: "거래처" }).build();
    const cell = plain.cell as (ctx: { getValue: () => unknown }) => unknown;
    expect(cell({ getValue: () => "ACME" })).toBe("ACME");
    // 선택지가 있으면 dataType 이 text 여도 칸은 라벨을 그린다 — 그룹 행·필터와 같은 글
    const promoted = helper.text({ key: "customer", header: "거래처" })
      .setOptions([{ label: "에이콤", value: "ACME" }]).build();
    expect(columnDataType(promoted)).toBe("text");
    expect((promoted.cell as (c: { getValue: () => unknown }) => unknown)({ getValue: () => "ACME" })).toBe("에이콤");
  });

  it("composite → aggRenderOf, cascade → cascadeLevelsOf", () => {
    const aggRender = () => "합계";
    const composite = helper.composite({ key: "amount", header: "합성", components: [{ key: "a", agg: "sum" }], cell: () => null, aggRender });
    expect(aggRenderOf(composite.build())).toBe(aggRender);

    const leveled = helper.text({ key: "category", header: "분류", options: cascade({ levels: ["major", "minor"], items: [] }) }).build();
    expect(cascadeLevelsOf(leveled)?.map((l) => l.key)).toEqual(["major", "minor"]);
  });

  it("number 의 cell.format → numberFormatOf", () => {
    const number = helper.number({ key: "amount", header: "금액", cell: { format: { decimals: 2, currency: "KRW" } } }).build();
    expect(numberFormatOf(number)).toEqual({ decimals: 2, currency: "KRW" });
  });

  it("setCell({ chip, placeholder }) → cellDecorOf, 따로 부른 setCell({ ellipsis }) 도 같은 슬라이스에 합쳐진다", () => {
    const column = h.text({ key: "name", header: "이름" })
      .setCell({ chip: true, placeholder: "-" })
      .setCell({ ellipsis: true })
      .build();
    expect(cellDecorOf(column)).toEqual({ chip: true, placeholder: "-", ellipsis: true });
    expect(cellDecorOf(h.text({ key: "name", header: "이름" }).build())).toEqual({});
  });

  it("setCell({ render, chip }) 은 렌더러도 함께 바꾼다", () => {
    const column = h.text({ key: "name", header: "이름" })
      .setCell({ render: ({ value }) => `[${String(value)}]`, chip: true })
      .build();
    const render = column.cell as (ctx: unknown) => unknown;
    expect(render({ getValue: () => "a", row: { original: {}, index: 0 } })).toBe("[a]");
    expect(cellDecorOf(column).chip).toBe(true);
  });

  it("setHeader({ label, def, tooltip }) + setAlign({ cell, header }) → headerMetaOf", () => {
    const column = h.text({ key: "name", header: "이름" })
      .setHeader({ label: "x", def: "compact", tooltip: "t" })
      .setAlign({ cell: "right", header: "center" })
      .build();
    expect(column.header).toBe("x");
    expect(headerMetaOf(column)).toEqual({ header: "compact", headerTooltip: "t", headerAlign: "center", align: "right" });
    const def = { id: "custom", rules: {} };
    expect(headerMetaOf(h.text({ key: "name", header: "이름" }).setHeader({ label: "y", def }).build()).header).toBe(def);
  });

  it("setEdit → editOf, setFilter({ dateMode }) → dateFilterModeOf, setCustom → customOf<Ext>", () => {
    expect(editOf(h.number({ key: "amount", header: "금액" }).setEdit(true).build())).toMatchObject({ enabled: true });
    expect(editOf(h.number({ key: "amount", header: "금액" }).build())).toBeUndefined();
    expect(dateFilterModeOf(h.date({ key: "name", header: "주문일" }).setFilter({ dateMode: "quarter" }).build())).toBe("quarter");
    const column = h.text({ key: "name", header: "이름" }).setCustom({ permission: "sales.read" }).build();
    expect(customOf<{ permission: string }>(column)?.permission).toBe("sales.read");
    expect(customOf(h.text({ key: "name", header: "이름" }).build())).toBeUndefined();
  });

  it("접근자는 FilterField 처럼 meta 만 가진 것도 받는다", () => {
    const column = helper.relation({ key: "name", header: "품목", innerColumns: [{ key: "q", label: "수량" }] }).build();
    expect(relationColumnsOf({ meta: column.meta })).toEqual([{ key: "q", label: "수량" }]);
    expect(relationColumnsOf(undefined)).toBeUndefined();
  });
});

describe("columns/read 접근자", () => {
  const options = [{ label: "완료", value: "1" }, { label: "대기", value: "2" }];
  const bare: TableColumnDefs<Row>[number] = { id: "x", header: "x" };

  it("columnDataType — 생성자 값 그대로, 손으로 쓴 정의에 없으면 \"text\"", () => {
    expect(columnDataType(h.number({ key: "amount", header: "금액" }).build())).toBe("number");
    expect(columnDataType(h.text({ key: "name", header: "이름" }).build())).toBe("text");
    expect(columnDataType(bare)).toBe("text");
    expect(columnDataType(undefined)).toBe("text");
    // TanStack 인스턴스의 `column.columnDef` 처럼 meta 만 가진 객체도 받는다
    expect(columnDataType({ meta: { dataType: "date" } })).toBe("date");
  });

  it("selectOptionsOf / hasSelectOptions — options 가 확정한 그대로(기본 '전체' 항목 포함), 빈 배열도 선언으로 본다", () => {
    const column = h.text({ key: "name", header: "상태", options }).build();
    expect(selectOptionsOf(column)).toEqual([{ label: "전체", value: ALL_FILTER_VALUE, labelKey: "allOption" }, ...options]);
    expect(hasSelectOptions(column)).toBe(true);
    const plain = h.text({ key: "name", header: "상태", options, filter: { allOption: false } }).build();
    expect(selectOptionsOf(plain)).toEqual(options);
    expect(selectOptionsOf(bare)).toBeUndefined();
    expect(hasSelectOptions(bare)).toBe(false);
    expect(hasSelectOptions({ meta: { selectOptions: [] } })).toBe(true);
  });

  it("aggregationOf — setAgg(true) 는 dataType 기본 함수(숫자 sum, 그 외 count_distinct)를 정의 시점에 채운다", () => {
    expect(defaultAggregationsFor("number")).toEqual(["sum"]);
    expect(defaultAggregationsFor("text")).toEqual(["count_distinct"]);
    expect(defaultAggregationsFor("enum")).toEqual(["count_distinct"]);
    expect(aggregationOf(h.number({ key: "amount", header: "금액" }).setAgg(true).build()))
      .toEqual({ enabled: true, disabled: false, functions: ["sum"] });
    expect(aggregationOf(h.text({ key: "name", header: "이름" }).setAgg(true).build()))
      .toEqual({ enabled: true, disabled: false, functions: ["count_distinct"] });
    expect(aggregationOf(h.number({ key: "amount", header: "금액" }).setAgg({ aggregations: ["sum", "avg"] }).build()).functions)
      .toEqual(["sum", "avg"]);
    // 목록 없이 다시 켜면 앞서 준 목록을 지킨다 — props 의 agg 위에 setAgg(true) 를 체인해도 목록이 기본값으로 돌아가지 않는다
    expect(aggregationOf(h.number({ key: "amount", header: "금액", agg: { aggregations: ["avg"] } }).setAgg(true).build()).functions)
      .toEqual(["avg"]);
  });

  it("aggregationOf — enableAgg: false 는 '집계 대상 아님' 명시(disabled), 미지정은 둘 다 아니다", () => {
    expect(aggregationOf(h.number({ key: "idx", header: "번호" }).setAgg(false).build()))
      .toEqual({ enabled: false, disabled: true, functions: [] });
    // 꺼져 있으면 선언된 함수가 있어도 비운다 (deriveAggregation 이 안 싣는다)
    expect(aggregationOf({ meta: { enableAgg: false, aggregations: ["sum"] } }))
      .toEqual({ enabled: false, disabled: true, functions: [] });
    expect(aggregationOf(h.number({ key: "amount", header: "금액" }).build()))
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
  const helper = createColumnHelper<Row>();
  const nested = () => buildColumns<Row>([
    helper.text({ key: "name", header: "이름" }),
    {
      header: "금액 정보",
      columns: [
        helper.number({ key: "amount", header: "금액" }),
        helper.date({ key: "ordered_at", header: "주문일" }),
      ],
    },
  ]);

  it("중첩 columns 안의 ColumnBuilder 도 build 된다 — 빌더 인스턴스가 TanStack 에 들어가지 않는다", () => {
    const built = nested();
    expect(built).toHaveLength(2);
    const group = built[1] as unknown as { header: string; columns: Array<{ id?: string }> };
    expect(group.header).toBe("금액 정보");
    expect(group.columns.map((c) => c.id)).toEqual(["amount", "ordered_at"]);
    // 빌더가 아니라 평범한 정의다
    for (const leaf of group.columns) expect(isColumnBuilder(leaf)).toBe(false);
    expect(columnDataType(group.columns[0] as never)).toBe("number");
  });

  it("flattenColumnDefs 가 leaf 만 돌려준다 — 그룹 노드는 빼고", () => {
    const flat = flattenColumnDefs(nested());
    expect(flat.map((c) => c.id)).toEqual(["name", "amount", "ordered_at"]);
    expect(flat.some((c) => isColumnGroupDef(c))).toBe(false);
  });

  it("중첩이 없으면 입력 배열을 그대로 돌려준다 — 참조가 같아 메모가 깨지지 않는다", () => {
    const flat = buildColumns<Row>([helper.text({ key: "name", header: "이름" })]);
    expect(flattenColumnDefs(flat)).toBe(flat);
  });

  it("여러 겹 중첩도 끝까지 내려간다", () => {
    const deep = buildColumns<Row>([
      {
        header: "바깥",
        columns: [
          { header: "안쪽", columns: [helper.text({ key: "name", header: "이름" })] },
          helper.number({ key: "amount", header: "금액" }),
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

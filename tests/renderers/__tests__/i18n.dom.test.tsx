import { choices, closeSelect, openSelect, selectedLabel } from "./selectMenu";
// 영문 라벨 팩 · 앱 로캘 — 문구(labels)와 숫자 표기(locale)는 따로 바꾼다
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { configureTableDefaults, getTableDefaults } from "../../../packages/core/src/defaults";
import { createColumnHelper } from "../../../packages/core/src/columns/helper";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { useTableSearch, type FilterField } from "kokotable/engine";
import { KokoProvider } from "#kit";
import { DEFAULT_UI_LABELS, EN_LABELS, EN_UI_LABELS } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { FilterArea } from "#kit";
import { DateFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/DateFilterInput";
import { NumberFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/NumberFilterInput";
import { SelectFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/SelectFilterInput";
import { TextFilterInput } from "../../../packages/renderers/core/src/view/filter/inputs/TextFilterInput";
import { makeColumns, makeRows, type Row } from "./fixture";

const columns = makeColumns();
const many = makeRows(1234);
const definition = tableOptions<Row>({ key: "i18n", columns, data: many, row: { id: (row) => String(row.idx) } });

function Screen() {
  const bundle = useClientTable(definition);
  return <KokoTableScreen bundle={bundle} />;
}

describe("EN_LABELS · locale", () => {
  const original = getTableDefaults().locale;
  afterEach(() => { configureTableDefaults({ locale: original }); });

  it("영문 팩은 한국어 기본 라벨과 같은 키를 전부 채운다", () => {
    expect(Object.keys(EN_UI_LABELS).sort()).toEqual(Object.keys(DEFAULT_UI_LABELS).sort());
  });

  it("기본은 지금과 같다 — 한국어 문구 + ko-KR 숫자", () => {
    render(<Screen />);
    expect(screen.getByRole("button", { name: /검색/ })).toBeTruthy();
    expect(screen.getByText("1–30 / 1,234건")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "전역검색" })).toBeTruthy();
    expect(screen.getByLabelText("페이지당 행 수")).toBeTruthy();
  });

  it("Provider labels={EN_LABELS} 면 검색 바·페이지네이션·전역검색이 영문이 된다", () => {
    configureTableDefaults({ locale: "en-US" });
    render(
      <KokoProvider labels={EN_LABELS}>
        <Screen />
      </KokoProvider>,
    );
    expect(screen.getByRole("button", { name: /^Search$/ })).toBeTruthy();
    expect(screen.getByText("1–30 / 1,234 rows")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Search all" })).toBeTruthy();
    expect(screen.getByLabelText("Rows per page")).toBeTruthy();
  });

  it("locale 은 숫자 표기만 바꾼다 — de-DE 면 1.234", () => {
    configureTableDefaults({ locale: "de-DE" });
    render(<Screen />);
    expect(screen.getByText("1–30 / 1.234건")).toBeTruthy();
  });

  it("코어가 써넣은 선택지(참·거짓·전체)도 EN_LABELS 를 따른다 — 기본은 한국어 그대로", () => {
    const fieldOf = (column: { meta?: unknown }): FilterField => ({
      id: "flag", header: "flag", variant: "select", operator: "equals", operatorOptions: ["equals"],
      value: undefined, onChange: () => {}, onOperatorChange: () => {}, meta: column.meta,
    } as unknown as FilterField);
    const flag = fieldOf(createColumnHelper<{ flag: boolean }>().boolean({ key: "flag", header: "flag" }).build());
    const status = fieldOf(
      createColumnHelper<{ status: string }>().text({ key: "status", header: "status", options: [{ label: "Open", value: "open" }] }).build(),
    );

    const ko = render(<><SelectFilterInput field={status} /><SelectFilterInput field={flag} /></>);
    const [koStatus, koFlag] = screen.getAllByLabelText("flag");
    expect(selectedLabel(koStatus!)).toBe("전체");
    openSelect(koFlag!);
    expect(choices().map(option => option.textContent)).toContain("참");
    expect(choices().map(option => option.textContent)).toContain("거짓");
    ko.unmount();

    render(
      <KokoProvider labels={EN_LABELS}>
        <SelectFilterInput field={status} />
        <SelectFilterInput field={flag} />
      </KokoProvider>,
    );
    const [enStatus, enFlag] = screen.getAllByLabelText("flag");
    expect(selectedLabel(enStatus!)).toBe("All");
    openSelect(enFlag!);
    expect(choices().map(option => option.textContent)).toContain("True");
    expect(choices().map(option => option.textContent)).toContain("False");
  });
});

// ── EN_LABELS 아래 필터 입력에 한국어가 남지 않는다 ──
// 머리말 · 선택지는 영어로 준다 — 남는 한국어는 라이브러리 문구뿐이어야 한다.

const KOREAN = /[가-힣]/;

/** 화면(포털 포함)의 글자 · 자리표시자 · 접근명 · 툴팁 가운데 한국어가 든 것 */
function koreanLeft(): string[] {
  const found = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    if (KOREAN.test(text)) found.add(text.trim());
  }
  for (const el of Array.from(document.body.querySelectorAll("*"))) {
    for (const attr of ["placeholder", "aria-label", "title"]) {
      const value = el.getAttribute(attr);
      if (value && KOREAN.test(value)) found.add(`${attr}="${value}"`);
    }
  }
  return [...found];
}

interface EnRow { idx: number; name: string; amount: number; ordered: string; active: boolean; status: string; month: string; quarter: string; items: unknown[] }
const en = createColumnHelper<EnRow>();
const enColumns: TableColumnDefs<EnRow> = buildColumns<EnRow>([
  en.text({ key: "name", header: "Name" }),
  en.number({ key: "amount", header: "Amount" }),
  en.date({ key: "ordered", header: "Ordered" }),
  en.boolean({ key: "active", header: "Active" }),
  en.text({ key: "status", header: "Status", options: [{ label: "Open", value: "open" }, { label: "Closed", value: "closed" }], filter: { variant: "multiSelect" } }),
  en.date({ key: "month", header: "Month" }).setFilter({ dateMode: "month" }),
  en.date({ key: "quarter", header: "Quarter" }).setFilter({ dateMode: "quarter" }),
  en.relation({
    key: "items", header: "Items", cell: () => null,
    innerColumns: [
      { key: "sku", label: "SKU", type: "string" },
      { key: "price", label: "Price", type: "number" },
      { key: "used", label: "Used", type: "boolean" },
      { key: "note", label: "Note", operators: ["equals", "isNull"] as Array<"equals" | "isNull"> },
    ],
  }),
]);

function EnFilterArea() {
  const search = useTableSearch<EnRow>({ columns: enColumns });
  return <FilterArea source={search} direction="grid" />;
}

/** 연산자 하나를 고정한 필드 — 입력 부품을 직접 그릴 때 */
const fieldWith = (patch: Partial<FilterField>): FilterField => ({
  id: "field", header: "Field", variant: "text", operator: "contains", operatorOptions: ["contains", "equals"],
  value: undefined, onChange: () => {}, onOperatorChange: () => {}, ...patch,
} as unknown as FilterField);

const withEn = (node: ReactNode) => render(<KokoProvider labels={EN_LABELS}>{node}</KokoProvider>);

describe("EN_LABELS — 필터 입력에 한국어가 남지 않는다", () => {
  it("필드 이름으로 입력칸과 같은 문구의 연산자 버튼을 구분한다", () => {
    withEn(<EnFilterArea />);
    const name = within(screen.getByRole("group", { name: "Name" }));
    const amount = within(screen.getByRole("group", { name: "Amount" }));
    expect(name.getByRole("button", { name: "Change filter mode" })).toBeTruthy();
    expect(amount.getByRole("button", { name: "Change filter mode" })).toBeTruthy();
    expect(name.getByRole("textbox", { name: "Name" })).toBeTruthy();
    expect(amount.getByRole("textbox", { name: "Amount Min" })).toBeTruthy();
    expect(amount.getByRole("textbox", { name: "Amount Max" })).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Active" })).getByLabelText("Active")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Status" })).toBeTruthy();
  });

  it("필터 구역 전체(텍스트 · 숫자 · 날짜 · 불리언 · 고르기 · 월/분기 · 관계)와 그 팝오버", async () => {
    withEn(<EnFilterArea />);
    expect(koreanLeft()).toEqual([]);

    // 고르기 목록 — 「(비어 있음)」 선택지까지
    const trigger = within(screen.getByRole("group", { name: "Active" })).getByLabelText("Active");
    openSelect(trigger);
    expect(koreanLeft()).toEqual([]);
    await closeSelect(trigger);

    // 텍스트 결합 메뉴
    act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "Name Add combination" }), { key: "Enter" }); });
    expect(koreanLeft()).toEqual([]);
    act(() => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });

    // 범위 달력 — 요일 머리 · 지름길 칩
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "Date range calendar" })[0]!); });
    expect(screen.getByText("This month")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("관계 필터 편집기 — 조건 줄 · 단추 · 값 칸", () => {
    withEn(<EnFilterArea />);
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Items Edit condition" })); });
    act(() => { fireEvent.click(screen.getByText("Add condition group")); });
    act(() => { fireEvent.click(screen.getByText("Add condition (AND within group)")); });
    expect(screen.getByRole("button", { name: "Remove condition group" })).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("연산자마다 — 숫자 한 칸 · 범위 · 목록 · 값 없는 연산자, 텍스트 경고", () => {
    withEn(
      <>
        <NumberFilterInput field={fieldWith({ variant: "number", operator: "equals" })} />
        <NumberFilterInput field={fieldWith({ variant: "number", operator: "between" })} />
        <NumberFilterInput field={fieldWith({ variant: "number", operator: "inArray" })} />
        <NumberFilterInput field={fieldWith({ variant: "number", operator: "empty" })} />
        <NumberFilterInput field={fieldWith({ variant: "number", operator: "notEmpty" })} />
        <TextFilterInput field={fieldWith({ operator: "notEmpty" })} />
        <TextFilterInput field={fieldWith({ id: "mixed", value: "a ∨ b ∧ c" })} />
        <TextFilterInput field={fieldWith({ id: "broken", value: "a ∨" })} />
      </>,
    );
    expect(screen.getByPlaceholderText("Min")).toBeTruthy();
    expect(screen.getByPlaceholderText("Numbers (comma-separated)")).toBeTruthy();
    expect(screen.getByText("Only empty values")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
  });

  it("날짜 — 상대 기간 목록, 한 달 달력의 일 · 월 · 연 보기", async () => {
    withEn(
      <>
        <DateFilterInput field={fieldWith({ id: "period", variant: "date", operator: "inPeriod" })} />
        <DateFilterInput field={fieldWith({ id: "day", header: "Ordered", variant: "date", operator: "equals", value: "2026-03-10" })} />
      </>,
    );
    const trigger = screen.getByLabelText("Field");
    openSelect(trigger);
    expect(screen.getByText("Last 12 months")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
    await closeSelect(trigger);

    act(() => { fireEvent.click(screen.getByRole("button", { name: "Ordered calendar" })); });
    expect(screen.getByText("Mar 2026")).toBeTruthy();
    expect(koreanLeft()).toEqual([]);
    act(() => { fireEvent.click(screen.getByRole("button", { name: /^Mar 2026 — click to pick a month$/ })); });
    expect(koreanLeft()).toEqual([]);
    act(() => { fireEvent.click(screen.getByRole("button", { name: /^2026 — click to pick a year$/ })); });
    expect(koreanLeft()).toEqual([]);
  });
});

import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { defineColumns, useKokoTable, usePivot, type PivotSpec } from "kokotable";
import { PivotConfigPanel, PivotView } from "kokotable/table";
import { runClientPivot } from "kokotable/engine";
import { PivotResultConditions } from "../../packages/table/pivot/PivotResultConditions";

const data = [
  { region: "서울", item: "홍차", channel: "온라인", amount: 10 },
  { region: "서울", item: "홍차", channel: "매장", amount: 40 },
  { region: "서울", item: "녹차", channel: "온라인", amount: 25 },
  { region: "부산", item: "홍차", channel: "온라인", amount: 20 },
  { region: "부산", item: "녹차", channel: "온라인", amount: 60 },
];
const base: PivotSpec = {
  axes: [[{ source: "region" }, { source: "item" }], [{ source: "channel", alias: "shop" }]],
  values: [{ source: "amount", agg: "sum", alias: "sales" }],
};
const fields = [
  { id: "region", label: "지역", type: "text" }, { id: "item", label: "상품", type: "text" },
  { id: "channel", label: "판매처", type: "text" }, { id: "amount", label: "금액", type: "number" },
] as const;

function setup(initial = base) {
  let spec = initial;
  const change = vi.fn((next: PivotSpec) => {
    spec = next;
    view.rerender(editor());
  });
  const result = () => runClientPivot(data, spec);
  const editor = () => <PivotResultConditions spec={spec} fields={fields} result={result()} valueLabels={{ sales: "매출" }} onSpecChange={change} />;
  const view = render(editor());
  return { change, result, spec: () => spec, rows: () => result().rows.map(row => [row.label, row.children?.map(child => child.label)]) };
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const input = () => screen.getByRole("textbox", { name: "조건 입력" });
const type = (value: string) => fireEvent.change(input(), { target: { value } });
function choose(label: string, name: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), { key: "ArrowDown" });
  fireEvent.keyDown(screen.getByRole("option", { name }), { key: "Enter" });
}

it("지역 안에서 추가한 조건은 보이는 상품에 걸리고 시작 위치를 바꾸지 않는다", () => {
  const columns = defineColumns<typeof data[number]>([
    { key: "region", header: "지역", type: "text" }, { key: "item", header: "상품", type: "text" },
  ]);
  function Report() {
    const table = useKokoTable({ rows: data, columns });
    const pivot = usePivot(table, base);
    return <>
      <button onClick={() => pivot.setPath("rows", [{ value: "서울", label: "서울" }])}>서울만 보기</button>
      <output>{JSON.stringify([pivot.spec?.path ?? null, pivot.path.rows.map(step => step.value), pivot.result?.rows.map(row => row.label)])}</output>
      <PivotView pivot={pivot} fields={fields} resultConditions />
    </>;
  }
  const { container } = render(<Report />);
  click("서울만 보기");
  click("조건 추가");
  type("1");
  click("적용");
  expect(container.querySelector("output")?.textContent).toBe(JSON.stringify([null, ["서울"], ["홍차"]]));
});

it.each(["panel", "result"])("%s: 서울에서 상품 순위와 수치 조건을 걸고 나가도 지역 조건으로 바뀌지 않는다", mode => {
  const columns = defineColumns<typeof data[number]>([
    { key: "region", header: "지역", type: "text" }, { key: "item", header: "상품", type: "text" },
  ]);
  const initial: PivotSpec = { ...base, depth: { rows: 2 }, path: { rows: [] } };
  let applied = initial;
  function Report() {
    const table = useKokoTable({ rows: data, columns });
    const pivot = usePivot(table, initial);
    applied = pivot.spec!;
    return <>
      <button onClick={() => pivot.setPath("rows", [{ value: "서울", label: "서울" }])}>서울만 보기</button>
      <button onClick={() => pivot.setPath("rows", [])}>지역으로</button>
      <button onClick={() => pivot.setDepth({ rows: 1 })}>지역만 보기</button>
      <output>{JSON.stringify(pivot.result?.rows.map(row => [row.label, row.children?.map(child => child.label)]))}</output>
      {mode === "panel" ? <PivotConfigPanel spec={applied} onSpecChange={pivot.setSpec!} pivot={pivot} mode="manual" conditions="panel" fields={fields} />
        : <PivotView pivot={pivot} fields={fields} resultConditions />}
    </>;
  }
  const { container } = render(<Report />);
  const run = () => { if (mode === "panel") click("실행"); };
  click("서울만 보기");
  click("조건 추가");
  type("1");
  click("적용");
  if (mode === "panel") expect(applied).toEqual(initial);
  run();
  expect(applied.axes[0][0]?.filter).toBeUndefined();
  expect(applied.axes[0][1]?.filter?.topN?.count).toBe(1);
  expect(container.querySelector("output")?.textContent).toBe(JSON.stringify([["홍차", null]]));
  click("조건 추가");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "조건 연산" }), { key: "ArrowDown" });
  expect(screen.queryByRole("option", { name: "상위 %" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("option", { name: "이상" }), { key: "Enter" });
  expect(screen.queryByRole("combobox", { name: "기준 열" })).toBeNull();
  type("55");
  click("적용");
  run();
  expect(applied.having?.[0]).toMatchObject({ valueKey: "sales", value: 55, operator: "gte" });
  expect(applied.valueFilters).toBeUndefined();
  expect(applied.path).toEqual(initial.path);
  expect(applied.depth).toEqual(initial.depth);
  expect(container.querySelector("output")?.textContent).toBe("[]");
  click("지역으로");
  expect(container.querySelector("output")?.textContent).toBe(JSON.stringify([["부산", ["녹차"]]]));
  click("지역만 보기");
  expect(button(/지역별 상품 \(집계 결과: 지역\).*55 이상$/).disabled).toBe(true);
  click(/55 이상 빼기$/);
  run();
  expect(applied.having).toBeUndefined();
});

it("수동 실행 전에 자동 연도에 순위를 걸고 조건을 더해도 서울 안에서 고른다", () => {
  const rows = [{ region: "서울", date: "2025-03-01", amount: 10 }, { region: "서울", date: "2026-01-01", amount: 20 }];
  const columns = defineColumns<typeof rows[number]>([
    { key: "region", header: "지역", type: "text" }, { key: "date", header: "날짜", type: "date" },
  ]);
  const initial: PivotSpec = { ...base, axes: [[{ source: "region" }, { source: "date", transform: "year_month" }], []] };
  const change = vi.fn<(next: PivotSpec) => void>();
  function Report() {
    const table = useKokoTable({ rows, columns });
    const pivot = usePivot(table, initial);
    return <>
      <button onClick={() => pivot.setPath("rows", [{ value: "서울", label: "서울" }])}>서울만 보기</button>
      <PivotConfigPanel spec={initial} onSpecChange={change} pivot={pivot} mode="manual" conditions="panel"
        fields={[...fields, { id: "date", label: "날짜", type: "date" }]} />
    </>;
  }
  render(<Report />);
  click("서울만 보기");
  click("조건 추가");
  type("1");
  click("적용");
  click("조건 추가");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "조건 대상" }), { key: "ArrowDown" });
  expect(screen.queryByRole("option", { name: "행 · 지역" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("option", { name: "행 · 지역별 날짜(연도)" }), { key: "Escape" });
  type("2026");
  click("적용");
  expect(change).not.toHaveBeenCalled();
  click("실행");
  const next = change.mock.lastCall![0];
  expect(next.axes[0][0]?.filter).toBeUndefined();
  expect(next.axes[0][1]).toMatchObject({ transform: "year", filter: { topN: { count: 1 }, text: "2026" } });
  expect(next.path).toBeUndefined();
});

it("갈래 안의 중간 단계에는 이름과 순위만 허용하고 기존 첫 단계 조건은 삭제만 허용한다", () => {
  const { spec } = setup({ ...base, axes: [[...base.axes[0], { source: "channel" }], []],
    path: { rows: ["서울"] }, depth: { rows: 2 }, valueFilters: [{ valueKey: "sales", operator: "gte", value: 20 }] });
  expect(button(/지역 \(집계 결과: 지역별 상품\).*20 이상$/).disabled).toBe(true);
  click("조건 추가");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "조건 연산" }), { key: "ArrowDown" });
  expect(screen.getAllByRole("option").map(option => option.textContent)).toEqual(["상위", "하위"]);
  fireEvent.keyDown(screen.getByRole("option", { name: "상위" }), { key: "Escape" });
  click("취소");
  click(/20 이상 빼기$/);
  expect(spec().valueFilters).toBeUndefined();
});

it("각 지역 안에서 상품을 매출 순으로 남기고 개수와 순위를 고치거나 취소한다", () => {
  const { change, rows, spec } = setup();
  click("조건 추가");
  choose("조건 대상", "행 · 지역별 상품");
  for (const value of ["", "0", "-1", "1.5", "9007199254740992"]) {
    type(value);
    expect(button("적용").disabled).toBe(true);
    fireEvent.keyDown(input(), { key: "Enter" });
  }
  expect(change).not.toHaveBeenCalled();
  type("1");
  fireEvent.keyDown(input(), { key: "Enter" });
  expect(rows()).toEqual([["부산", ["녹차"]], ["서울", ["홍차"]]]);
  click(/지역별 상품 · 매출 상위 1개$/);
  choose("조건 연산", "하위");
  click("취소");
  expect(change).toHaveBeenCalledTimes(1);
  click(/지역별 상품 · 매출 상위 1개$/);
  choose("조건 연산", "하위");
  click("적용");
  expect(rows()).toEqual([["부산", ["홍차"]], ["서울", ["녹차"]]]);
  click(/매출 하위 1개 빼기$/);
  expect(spec()).toEqual(base);
});

it("같은 단계의 순위를 덮어쓰지 않고 행 이름과 열 이름을 함께 거른다", () => {
  const topN = { valueKey: "sales", count: 1 };
  const { result, spec, rows } = setup({ ...base, axes: [[{ source: "region" }, { source: "item", filter: { topN } }], base.axes[1]] });
  click("조건 추가");
  choose("조건 대상", "행 · 지역별 상품");
  choose("조건 기준", "상품 이름");
  type("   ");
  expect(button("적용").disabled).toBe(true);
  type(" 홍 ");
  click("적용");
  expect(spec().axes[0][1]!.filter).toEqual({ topN, operator: "contains", text: "홍" });
  expect(rows()).toEqual([["부산", ["홍차"]], ["서울", ["홍차"]]]);
  click("조건 추가");
  choose("조건 대상", "열 · 판매처");
  choose("조건 기준", "판매처 이름");
  choose("조건 연산", "시작");
  type("온");
  click("적용");
  expect(result().columns.map(c => c.label)).toEqual(["온라인"]);
  click(/상품 이름 “홍” 포함 빼기$/);
  expect(spec().axes[0][1]!.filter).toEqual({ topN });
  expect(button(/판매처 이름 “온” 시작$/)).toBeTruthy();
});

it("말단 행 합계와 첫 단계의 특정 열을 따로 비교하고 같은 값의 조건도 각각 고친다", () => {
  const { rows, spec } = setup();
  click("조건 추가");
  choose("조건 대상", "행 · 지역별 상품");
  choose("조건 연산", "이상");
  type("30");
  click("적용");
  expect(spec().having).toEqual([{ source: "amount", agg: "sum", valueKey: "sales", operator: "gte", value: 30 }]);
  expect(rows()).toEqual([["부산", ["녹차"]], ["서울", ["홍차"]]]);
  click("조건 추가");
  choose("조건 연산", "이상");
  choose("기준 열", "온라인");
  type("40");
  click("적용");
  expect(spec().valueFilters).toEqual([{ valueKey: "sales", column: { shop: "온라인" }, operator: "gte", value: 40 }]);
  expect(rows()).toEqual([["부산", ["녹차"]]]);
  click("조건 추가");
  choose("조건 연산", "미만");
  type("100");
  click("적용");
  click(/온라인 · 매출 40 이상$/);
  type("35");
  click("적용");
  expect(spec().valueFilters?.map(f => f.value)).toEqual([35, 100]);
  expect(rows()).toHaveLength(2);
  click(/매출 100 미만 빼기$/);
  expect(spec().valueFilters?.map(f => f.value)).toEqual([35]);
  click(/지역별 상품 · 매출 30 이상 빼기$/);
  expect(spec().having).toBeUndefined();
  expect(spec().valueFilters?.[0]?.column).toEqual({ shop: "온라인" });
});

it("행이 한 단계여도 기존 원본 집계와 백분율 조건, 이전 표시 개수를 구분한다", () => {
  const initial: PivotSpec = {
    ...base, axes: [[{ source: "region" }], base.axes[1]], topN: { valueKey: "sales", count: 2, leafKey: "온라인" },
    having: [{ source: "amount", agg: "SUM", operator: "gte", value: 10 }],
    valueFilters: [{ valueKey: "sales", operator: "top_pct", value: 50 }],
  };
  const { result, spec } = setup(initial);
  click(/매출 10 이상$/);
  type("20");
  click("적용");
  expect(spec().having).toEqual([{ ...initial.having![0], value: 20 }]);
  expect(spec().valueFilters).toEqual(initial.valueFilters);
  click(/매출 상위 50%$/);
  for (const invalid of ["0", "101", "Infinity", "0x10"]) {
    type(invalid);
    expect(button("적용").disabled).toBe(true);
  }
  choose("조건 연산", "하위 %");
  type("50");
  click("적용");
  expect(result().rows.map(r => r.label)).toEqual(["서울"]);
  click(/온라인 · 매출 상위 2개 빼기$/);
  expect(spec().topN).toBeUndefined();
  expect(spec().having).toHaveLength(1);
  expect(spec().valueFilters).toHaveLength(1);
});

it.each([{ scale: 10000, unit: "만원" }, { percent: true }])("단위와 백분율 변환 전의 값으로 입력하고 수정·취소한다: %o", format => {
  const { spec, change } = setup({ ...base, values: [{ ...base.values[0]!, format }] });
  click("조건 추가");
  choose("조건 연산", "이상");
  expect(screen.getByText(/원래 값을 입력하세요/)).toBeTruthy();
  type("10,000");
  click("적용");
  expect(spec().valueFilters?.[0]?.value).toBe(10000);
  click(/매출 원래 값 10,000 이상$/);
  type("0.45");
  click("취소");
  expect(change).toHaveBeenCalledTimes(1);
  click(/매출 원래 값 10,000 이상$/);
  type("0.45");
  click("적용");
  expect(spec().valueFilters?.[0]?.value).toBe(0.45);
  expect(button(/매출 원래 값 0.45 이상$/)).toBeTruthy();
});

it("열에서도 판매처마다 따로 매출 상위 상품을 고른다", () => {
  const { result } = setup({ ...base, axes: [[{ source: "region" }], [{ source: "channel" }, { source: "item" }]] });
  click("조건 추가");
  choose("조건 대상", "열 · 판매처별 상품");
  type("1");
  click("적용");
  expect(result().columns.map(c => [c.label, c.children?.map(child => child.label)])).toEqual([
    ["매장", ["홍차"]], ["온라인", ["녹차"]],
  ]);
});

it("열 표시 변경의 자동 적용을 기다리는 동안 고른 특정 열 조건과 정렬을 유지한다", () => {
  const display = { options: [{ id: "brackets", label: "괄호", template: "[{label}]" }] };
  const choices = fields.map(field => field.id === "channel" ? { ...field, display } : field);
  const change = vi.fn<(next: PivotSpec) => void>();
  const panel = (spec: PivotSpec) => <PivotConfigPanel spec={spec} fields={choices} result={runClientPivot(data, spec)}
    conditions="panel" criteria delay={350} onSpecChange={change} />;
  const column = { shop: "온라인" };
  const sorted: PivotSpec = { ...base, rowSort: { column, direction: "desc", valueKey: "sales" } };
  const filtered: PivotSpec = { ...sorted, valueFilters: [{ column, valueKey: "sales", operator: "gte", value: 20 }],
    prioritySort: [{ column, valueKey: "sales", direction: "asc" }], columnOrder: [column] };
  vi.useFakeTimers();
  try {
    const view = render(panel(base));
    click("판매처");
    choose("판매처 표시 형식", "괄호");
    view.rerender(panel(sorted));
    view.rerender(panel(filtered));
    expect(button(/온라인 · .*20 이상$/)).toBeTruthy();
    expect(change).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(350); });
    expect(change).toHaveBeenCalledExactlyOnceWith({ ...filtered, axes: [base.axes[0], [{ ...base.axes[1][0], display: { id: "brackets" } }]] });
  } finally {
    vi.useRealTimers();
  }
});

it("숫자 서식의 기본값과 소수 0·2자리, 같은 자릿수의 서로 다른 통화를 구분한다", () => {
  const numberFormats = [
    { label: "정수", format: { decimals: 0 } }, { label: "소수 둘째 자리", format: { decimals: 2 } },
    { label: "달러", format: { decimals: 2, currency: "USD" } }, { label: "유로", format: { decimals: 2, currency: "EUR" } },
  ];
  const choices = fields.map(field => field.id === "amount" ? { ...field, numberFormats } : field);
  const change = vi.fn<(next: PivotSpec) => void>();
  const panel = (spec: PivotSpec) => <PivotConfigPanel mode="manual" spec={spec} fields={choices} onSpecChange={change} />;
  const view = render(panel(base));
  click("금액 합계");
  const label = "금액 합계 표시 형식";
  const selected = () => screen.getByRole("combobox", { name: label }).textContent;
  expect(selected()).toBe("기본");
  for (const option of [...numberFormats, { label: "기본", format: undefined }]) {
    choose(label, option.label);
    expect(selected()).toBe(option.label);
    click("실행");
    const next = change.mock.lastCall![0];
    expect(next.values[0]?.format).toEqual(option.format);
    view.rerender(panel(next));
  }
  expect(change).toHaveBeenCalledTimes(5);
});

it("달러의 소수 자리를 바꾸면 직접 입력으로 표시하고 기본을 고르면 통화까지 지운다", () => {
  const numberFormats = [{ label: "달러", format: { currency: "USD", decimals: 2 } }];
  const choices = fields.map(field => field.id === "amount" ? { ...field, numberFormats } : field);
  const change = vi.fn<(next: PivotSpec) => void>();
  const panel = (spec: PivotSpec) => <PivotConfigPanel mode="manual" spec={spec} fields={choices} onSpecChange={change} />;
  const view = render(panel(base));
  click("금액 합계");
  const label = "금액 합계 표시 형식";
  choose(label, "달러");
  fireEvent.change(screen.getByRole("textbox", { name: "금액 합계 소수 자리" }), { target: { value: "1" } });
  expect(screen.getByRole("combobox", { name: label }).textContent).toBe("직접 입력");
  click("실행");
  const custom = change.mock.lastCall![0];
  expect(custom.values[0]?.format).toEqual({ currency: "USD", decimals: 1 });
  view.rerender(panel(custom));
  choose(label, "기본");
  expect(screen.getByRole("combobox", { name: label }).textContent).toBe("기본");
  click("실행");
  expect(change.mock.lastCall![0].values[0]?.format).toBeUndefined();
});

it("편집 중 외부에서 바뀐 조건은 이전 초안으로 덮어쓰지 않는다", () => {
  const change = vi.fn();
  const view = render(<PivotResultConditions spec={base} fields={fields} onSpecChange={change} />);
  click("조건 추가");
  type("1");
  const next: PivotSpec = { ...base, axes: [[{ source: "region", filter: { topN: { valueKey: "sales", count: 5 } } }], base.axes[1]] };
  view.rerender(<PivotResultConditions spec={next} fields={fields} onSpecChange={change} />);
  expect(button("적용").disabled).toBe(true);
  fireEvent.keyDown(input(), { key: "Enter" });
  click("취소");
  expect(button(/상위 5개$/)).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
});

it("결과에 없는 열도 합계로 바꾸거나 감추지 않고 재선택과 삭제를 허용한다", () => {
  const { change, spec } = setup({ ...base, valueFilters: [{ valueKey: "sales", column: { shop: "이전 판매처" }, operator: "gte", value: 10 }] });
  click(/결과에 없는 열.*이전 판매처.*매출 10 이상$/);
  expect(button("적용").disabled).toBe(true);
  fireEvent.keyDown(input(), { key: "Escape" });
  expect(change).not.toHaveBeenCalled();
  click(/결과에 없는 열.*이전 판매처.*매출 10 이상$/);
  choose("기준 열", "매장");
  click("적용");
  expect(spec().valueFilters?.[0]?.column).toEqual({ shop: "매장" });
  click(/매장 · 매출 10 이상 빼기$/);
  expect(spec()).toEqual(base);
});


it("원본 날짜 객체를 포함해 경로를 저장할 수 없는 열은 순위 기준으로 제시하지 않는다", () => {
  const day = new Date("2026-01-01");
  const spec: PivotSpec = { ...base, axes: [[{ source: "region" }], [{ source: "day" }, { source: "channel" }]],
    topN: { valueKey: "sales", count: 1 } };
  const result = runClientPivot([{ day, region: "A", channel: "null", amount: 100 }, { day, region: "B", amount: 150 }], spec);
  expect(result.leafKeys).toHaveLength(2);
  const props = { spec, result, fields: [...fields, { id: "day", type: "date" as const, label: "날짜" }], onSpecChange: vi.fn() };
  const view = render(<PivotConfigPanel {...props} />);
  expect(screen.queryByRole("combobox", { name: "표시 개수 열" })).toBeNull();
  view.rerender(<PivotResultConditions {...props} />);
  click(/상위 1개$/);
  expect(screen.queryByRole("combobox", { name: "기준 열" })).toBeNull();
});

it.each([false, true])("기존 날짜 열 기준은 편집과 행 총계 전환만 허용한다 (중첩: %s)", nested => {
  const day = new Date("2026-01-01");
  const leafKey = nested ? `${day}|undefined` : String(day);
  const spec: PivotSpec = { ...base, axes: [[{ source: "region" }], [{ source: "day" }, ...(nested ? [{ source: "channel" }] : [])]],
    topN: { valueKey: "sales", count: 1, leafKey } };
  const rows = [{ day, region: "A", channel: "null", amount: 100 }, { day, region: "B", amount: 150 }];
  const result = runClientPivot(rows, spec);
  const onSpecChange = vi.fn();
  const props = { spec, result, fields: [...fields, { id: "day", type: "date" as const, label: "날짜" }], onSpecChange };
  const view = render(<PivotConfigPanel mode="manual" {...props} />);
  expect(screen.getByRole("combobox", { name: "표시 개수 열" }).textContent).toContain("2026");
  choose("표시 개수 열", "행 총계");
  click("실행");
  expect(onSpecChange).toHaveBeenCalledTimes(1);
  expect(onSpecChange.mock.lastCall?.[0].topN.leafKey).toBeUndefined();
  view.rerender(<PivotResultConditions {...props} />);
  click(/2026.*상위 1개$/);
  expect(screen.getByRole("combobox", { name: "기준 열" }).textContent).toContain("2026");
  type("2");
  click("적용");
  expect(onSpecChange.mock.lastCall?.[0].topN).toMatchObject({ count: 2, leafKey });
  click(/2026.*상위 1개$/);
  choose("기준 열", "행 총계");
  click("적용");
  expect(onSpecChange.mock.lastCall?.[0].topN.leafKey).toBeUndefined();
});

it("날짜 열을 복원한 정렬은 방향만 바꿔도 원래 키를 지키고 합계로 전환할 수 있다", () => {
  const day = new Date("2026-01-01");
  const leafKey = `${day}|undefined`;
  const spec: PivotSpec = { ...base, axes: [[{ source: "region" }], [{ source: "day" }, { source: "channel" }]],
    rowSort: { valueKey: "sales", direction: "desc", leafKey } };
  const result = runClientPivot([{ day, region: "A", channel: "null", amount: 100 }, { day, region: "B", amount: 150 }], spec);
  const change = vi.fn();
  render(<PivotConfigPanel mode="manual" criteria spec={spec} result={result} onSpecChange={change}
    fields={[...fields, { id: "day", type: "date", label: "날짜" }]} />);
  click(/2026.*내림차순$/);
  expect(screen.getByRole("combobox", { name: "정렬 1 열" }).textContent).toContain("2026");
  choose("정렬 1 방향", "오름차순");
  click("실행");
  expect(change.mock.lastCall?.[0].rowSort).toMatchObject({ leafKey, direction: "asc" });
  choose("정렬 1 열", "행 총계");
  click("실행");
  expect(change).toHaveBeenCalledTimes(2);
  expect(change.mock.lastCall?.[0].rowSort.leafKey).toBeUndefined();
});

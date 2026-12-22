// 필터 화면 계약 — MUI 없이 headless 훅만으로 그린 plain HTML 필터가 같은 동작 · 같은 class 를 내는지 본다.
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type TableColumnDefs } from "@koko-table/core";
import { buildColumns } from "../../../../core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../../core/src/columns/helper";
import { useTableData, useTableSearch, type FilterField } from "kokotable/engine";
import {
  useCompactFilter, useDateFilter, useDateText, useFilterArea, useFilterInput, useGlobalSearch,
  useMultiSelectFilter, useNumberFilter, useOperatorMenu, useRangeCalendar, useSelectFilter, useTextFilter,
  resolveFilterGridSize, isCompactFilter,
} from "../filters";

interface Row { idx: number; name: string; amount: number; status: string; tag: string; ordered_at: string }
const h = createColumnHelper<Row>();
const OPTIONS = [{ label: "대기", value: "wait" }, { label: "완료", value: "done" }];
const columns: TableColumnDefs<Row> = buildColumns<Row>([
  h.text({ key: "name", header: "이름" }),
  h.number({ key: "amount", header: "금액" }),
  h.text({ key: "status", header: "상태", options: OPTIONS }),
  h.text({ key: "tag", header: "태그", options: [{ label: "빨강", value: "red" }, { label: "파랑", value: "blue" }], filter: { variant: "multiSelect" } }),
  h.date({ key: "ordered_at", header: "주문일" }),
]);
const rows: Row[] = Array.from({ length: 10 }, (_, i) => ({
  idx: i + 1,
  name: i % 2 === 0 ? `사과 ${i + 1}` : `배 ${i + 1}`,
  amount: (i + 1) * 100,
  status: i < 3 ? "done" : "wait",
  tag: i % 3 === 0 ? "red" : "blue",
  ordered_at: `2025-0${i < 5 ? 1 : 2}-${String(i + 1).padStart(2, "0")}`,
}));

// ── plain HTML 렌더러 (훅만 쓴다) ──

function PlainOperator({ field }: { field: FilterField }) {
  const menu = useOperatorMenu({ operator: field.operator, options: field.operatorOptions, onChange: field.onOperatorChange });
  if (!menu.canChange) return <span title={menu.tooltip} data-testid={`op-${field.id}`} />;
  return (
    <>
      <button type="button" aria-label={`${field.id} ${menu.ariaLabel}`} title={menu.tooltip} onClick={(e) => menu.toggle(e.currentTarget)}>
        {menu.label}
      </button>
      {menu.isOpen && (
        <ul role="menu">
          {menu.operators.map((op) => (
            <li key={op.value} role="menuitem" aria-selected={op.selected} onClick={() => menu.select(op.value)}>{op.label}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function PlainText({ field }: { field: FilterField }) {
  const text = useTextFilter(field);
  if (text.valueless) return <span>{text.valuelessHint}</span>;
  return (
    <>
      <input
        aria-label={field.id} className={text.className} value={text.draft} placeholder={text.placeholder}
        onChange={(e) => text.onInputChange(e.target.value)} onBlur={text.onBlur}
        onKeyDown={(e) => { if (e.key === "Enter") text.onEnter(); }}
      />
      {text.helperText && <small role="alert">{text.helperText}</small>}
      <button type="button" aria-label={text.addAriaLabel} onClick={(e) => text.openMenu(e.currentTarget)}>+</button>
      {text.menuOpen && (
        <ul role="listbox">
          {text.logicItems.map((item) => <li key={item.op} role="option" aria-selected={false} onClick={() => text.insert(item.op)}>{item.label}</li>)}
        </ul>
      )}
    </>
  );
}

function PlainNumber({ field }: { field: FilterField }) {
  const num = useNumberFilter(field);
  if (num.mode === "valueless") return <span>{num.valuelessHint}</span>;
  if (num.isRange) {
    return (
      <>
        <input aria-label={`${field.id} min`} className={num.className} value={num.lo} onChange={(e) => num.changeLo(e.target.value)} onBlur={num.commitRange} />
        <input aria-label={`${field.id} max`} className={num.className} value={num.hi} onChange={(e) => num.changeHi(e.target.value)} onBlur={num.commitRange} />
      </>
    );
  }
  return (
    <>
      <input aria-label={field.id} className={num.className} value={num.single} placeholder={num.placeholder}
        onChange={(e) => num.changeSingle(e.target.value)} onBlur={num.commitSingle} />
    </>
  );
}

function PlainSelect({ field }: { field: FilterField }) {
  const select = useSelectFilter(field);
  return (
    <select aria-label={field.id} className={select.className} value={select.value} onChange={(e) => select.selectValue(e.target.value)}>
      <option value="">{select.placeholder}</option>
      {select.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function PlainMulti({ field }: { field: FilterField }) {
  const multi = useMultiSelectFilter(field);
  return (
    <fieldset aria-label={field.id} className={multi.className}>
      {multi.options.map((o) => (
        <label key={o.value}>
          <input type="checkbox" checked={multi.isSelected(o.value)} onChange={() => multi.toggle(o.value)} />{o.label}
        </label>
      ))}
      <button type="button" onClick={multi.selectAll}>all</button>
    </fieldset>
  );
}

function PlainDateText({ value, onCommit, label }: { value: string; onCommit: (v: string) => void; label: string }) {
  const date = useDateText({ value, onCommit });
  return (
    <input aria-label={label} aria-invalid={date.error} value={date.text}
      onChange={(e) => date.onChange(e.target.value)} onFocus={date.onFocus} onBlur={date.onBlur} />
  );
}

function PlainDate({ field }: { field: FilterField }) {
  const date = useDateFilter(field);
  if (date.mode !== "range") return <span>{date.mode}</span>;
  return (
    <span className={date.className}>
      <PlainDateText label={`${field.id} from`} value={date.from} onCommit={(v) => date.setRange(v, date.to)} />
      <PlainDateText label={`${field.id} to`} value={date.to} onCommit={(v) => date.setRange(date.from, v)} />
    </span>
  );
}

function PlainField({ field }: { field: FilterField }) {
  const input = useFilterInput(field);
  const body = (() => {
    switch (input.inputKind) {
      case "text": return <PlainText field={field} />;
      case "number": return <PlainNumber field={field} />;
      case "select":
      case "boolean": return <PlainSelect field={field} />;
      case "multiSelect": return <PlainMulti field={field} />;
      case "date": return <PlainDate field={field} />;
      default: return null;
    }
  })();
  return (
    <div data-field={field.id} data-kind={input.inputKind} data-active={input.isActive}>
      <PlainOperator field={field} />
      {body}
    </div>
  );
}

function PlainArea({ source }: { source: Parameters<typeof useFilterArea<Row>>[0]["source"] }) {
  const area = useFilterArea<Row>({ source, direction: "grid", gridCols: 3 });
  return (
    <div className={area.className} data-testid="area" data-gap={area.gap} data-size={JSON.stringify(area.gridSize)}>
      {area.fields.map((field) => (
        <div key={field.id} data-span={JSON.stringify(area.gridSizeOf(field))}>
          <label className={area.labelClassName}>{field.header}</label>
          <PlainField field={field} />
        </div>
      ))}
    </div>
  );
}

function PlainGlobal({ search }: { search: Parameters<typeof useGlobalSearch<Row>>[0]["search"] }) {
  const g = useGlobalSearch<Row>({ search });
  return (
    <label>
      {g.label}
      <input ref={g.inputRef} className={g.className} aria-label="global" placeholder={g.placeholder} value={g.value}
        onChange={(e) => g.setValue(e.target.value)} onBlur={g.onBlur} onKeyDown={g.onKeyDown} />
      {g.pending && <span>{g.pendingLabel}</span>}
      <button type="button" onClick={g.clear}>clear</button>
    </label>
  );
}

function Screen() {
  const search = useTableSearch<Row>({ columns });
  const data = useTableData<Row>({ columns, request: search.request, data: rows });
  return (
    <>
      <PlainGlobal search={search} />
      <PlainArea source={search} />
      <button type="button" onClick={() => search.apply()}>apply</button>
      <output data-testid="draft">{JSON.stringify(search.draft.columnFilters)}</output>
      <output data-testid="rows">{data.rows.map((r) => r.idx).join(",")}</output>
    </>
  );
}

const rowIds = () => screen.getByTestId("rows").textContent;
const draft = () => JSON.parse(screen.getByTestId("draft").textContent ?? "[]") as Array<{ id: string; value: unknown }>;
const fieldOf = (id: string) => document.querySelector(`[data-field="${id}"]`) as HTMLElement;
const applyNow = () => act(() => { fireEvent.click(screen.getByText("apply")); });

describe("headless 필터 — plain HTML 렌더러", () => {
  it("자동 조회에서 값이 그대로인 필터를 지나가도 보던 페이지가 유지된다", () => {
    function Auto() {
      const search = useTableSearch<Row>({ columns, searchMode: "auto", debounceMs: 0, initial: { pagination: { pageIndex: 0, pageSize: 2 } } });
      const data = useTableData<Row>({ columns, request: search.request, data: rows });
      return <>
        <PlainArea source={search} />
        <button onClick={() => search.setPageIndex(1)}>다음 쪽</button>
        <output data-testid="rows">{data.rows.map((r) => r.idx).join(",")}</output>
      </>;
    }
    render(<Auto />);
    const name = screen.getByLabelText("name");
    fireEvent.change(name, { target: { value: "사과" } });
    fireEvent.click(screen.getByText("다음 쪽"));
    expect(rowIds()).toBe("5,7");
    for (const field of [name, screen.getByLabelText("amount min"), screen.getByLabelText("amount max")]) {
      fireEvent.focus(field);
      fireEvent.blur(field);
      expect(rowIds()).toBe("5,7");
    }
    fireEvent.change(name, { target: { value: "배" } });
    expect(rowIds()).toBe("2,4");
  });

  it("구역 · 이름표 · 입력 · 전역 검색 자리 class 가 붙는다", () => {
    render(<Screen />);
    expect(screen.getByTestId("area").className).toBe("koko-filter");
    expect(document.querySelectorAll(".koko-filter-label")).toHaveLength(5);
    expect(document.querySelectorAll(".koko-filter-input").length).toBeGreaterThanOrEqual(5);
    expect((screen.getByLabelText("global") as HTMLInputElement).className).toBe("koko-global-search");
    expect(screen.getByTestId("area").dataset.size).toBe(JSON.stringify({ xs: 4, sm: 4, md: 4, lg: 4, xl: 4 }));
    // 필드마다 그릴 입력 종류
    expect(["name", "amount", "status", "tag", "ordered_at"].map((id) => fieldOf(id).dataset.kind))
      .toEqual(["text", "number", "select", "multiSelect", "date"]);
  });

  it("격자에서 날짜 범위 필터는 두 칸을 차지한다 — 시작 ~ 끝 + 달력이 한 칸에 들지 않아 줄이 깨지지 않게", () => {
    render(<Screen />);
    const spanOf = (id: string) => fieldOf(id).parentElement!.dataset.span;
    expect(spanOf("ordered_at")).toBe(JSON.stringify({ xs: 8, sm: 8, md: 8, lg: 8, xl: 8 }));
    expect(spanOf("amount")).toBe(JSON.stringify({ xs: 4, sm: 4, md: 4, lg: 4, xl: 4 }));
  });

  it("텍스트 — 연산자를 바꾸고 값을 치면 행이 걸러진다", () => {
    render(<Screen />);
    const box = within(fieldOf("name")).getByLabelText("name") as HTMLInputElement;
    act(() => { fireEvent.change(box, { target: { value: "사과 1" } }); });
    applyNow();
    // fuzzy(기본) 는 "사과 1" 과 "사과 1x" 를 함께 잡는다 — 여기서는 1 만 해당
    expect(rowIds()).toBe("1");
    act(() => { fireEvent.click(within(fieldOf("name")).getByRole("button", { name: /^name / })); });
    const menu = within(fieldOf("name")).getByRole("menu");
    const items = within(menu).getAllByRole("menuitem");
    expect(items[0]!.getAttribute("aria-selected")).toBe("true");
    act(() => { fireEvent.click(within(menu).getByText("같음")); });
    expect(within(fieldOf("name")).queryByRole("menu")).toBeNull();
    act(() => { fireEvent.change(box, { target: { value: "배 2" } }); });
    applyNow();
    expect(rowIds()).toBe("2");
  });

  it("텍스트 — 타이핑 단축 · 결합 메뉴 · 덜 친 식은 값으로 넘기지 않는다", () => {
    render(<Screen />);
    const box = within(fieldOf("name")).getByLabelText("name") as HTMLInputElement;
    act(() => { fireEvent.change(box, { target: { value: "사과" } }); });
    act(() => { fireEvent.change(box, { target: { value: "사과||" } }); });
    expect(box.value).toBe("사과 ∨ ");
    expect(draft()).toEqual([{ id: "name", value: "사과" }]);
    expect(within(fieldOf("name")).getByRole("alert").textContent).toBeTruthy();
    act(() => { fireEvent.change(box, { target: { value: "사과 ∨ 배" } }); });
    applyNow();
    expect(rowIds()?.split(",")).toHaveLength(10);
    act(() => { fireEvent.click(within(fieldOf("name")).getByRole("button", { name: "이름 결합 추가" })); });
    act(() => { fireEvent.click(within(fieldOf("name")).getByText("¬ 제외")); });
    expect(box.value).toBe("사과 ∨ 배 ¬");
  });

  it("숫자 — 범위 밖 연산자를 선택할 수 있다", () => {
    render(<Screen />);
    act(() => { fireEvent.click(within(fieldOf("amount")).getByRole("button", { name: /^amount / })); });
    expect(fieldOf("amount").textContent).not.toContain("%");
    act(() => { fireEvent.click(within(fieldOf("amount")).getByText("범위 밖")); });
    act(() => { fireEvent.change(within(fieldOf("amount")).getByLabelText("amount min"), { target: { value: "200" } }); });
    act(() => { fireEvent.change(within(fieldOf("amount")).getByLabelText("amount max"), { target: { value: "700" } }); });
    applyNow();
    expect(rowIds()).toBe("1,8,9,10");
  });

  it("숫자 — 범위 두 칸", () => {
    render(<Screen />);
    act(() => { fireEvent.change(within(fieldOf("amount")).getByLabelText("amount min"), { target: { value: "200" } }); });
    act(() => { fireEvent.change(within(fieldOf("amount")).getByLabelText("amount max"), { target: { value: "400" } }); });
    applyNow();
    expect(rowIds()).toBe("2,3,4");
  });

  it("단일 선택 · 다중 선택 토글 · 모두 고르기", () => {
    render(<Screen />);
    const select = within(fieldOf("status")).getByLabelText("status") as HTMLSelectElement;
    // "(비어 있음)" 선택지는 기본으로 없다 — 컬럼의 allowEmpty 로 켠다
    expect(Array.from(select.options).map((o) => o.value)).not.toContain("EMPTY");
    act(() => { fireEvent.change(select, { target: { value: "done" } }); });
    applyNow();
    expect(rowIds()).toBe("1,2,3");
    act(() => { fireEvent.change(select, { target: { value: "" } }); });
    expect(draft().find((f) => f.id === "status")).toBeUndefined();

    const tag = within(fieldOf("tag"));
    act(() => { fireEvent.click(tag.getByLabelText("빨강")); });
    applyNow();
    expect(rowIds()).toBe("1,4,7,10");
    expect(fieldOf("tag").dataset.active).toBe("true");
    act(() => { fireEvent.click(tag.getByLabelText("파랑")); });
    expect(draft().find((f) => f.id === "tag")?.value).toEqual(["red", "blue"]);
    act(() => { fireEvent.click(tag.getByLabelText("빨강")); });
    expect(draft().find((f) => f.id === "tag")?.value).toEqual(["blue"]);
    act(() => { fireEvent.click(tag.getByLabelText("파랑")); });
    expect(draft().find((f) => f.id === "tag")).toBeUndefined();
    act(() => { fireEvent.click(tag.getByText("all")); });
    expect((draft().find((f) => f.id === "tag")?.value as string[]).slice(0, 2)).toEqual(["red", "blue"]);
  });

  it("날짜 범위 — 8자리를 치면 YYYY-MM-DD 로 맞추고 범위로 거른다", () => {
    render(<Screen />);
    const from = within(fieldOf("ordered_at")).getByLabelText("ordered_at from") as HTMLInputElement;
    const to = within(fieldOf("ordered_at")).getByLabelText("ordered_at to") as HTMLInputElement;
    act(() => { fireEvent.focus(from); fireEvent.change(from, { target: { value: "20250102" } }); });
    expect(from.value).toBe("2025-01-02");
    act(() => { fireEvent.blur(from); });
    act(() => { fireEvent.focus(to); fireEvent.change(to, { target: { value: "2025014" } }); });
    // 덜 친 날짜는 확정하지 않는다
    expect(draft().find((f) => f.id === "ordered_at")?.value).toEqual(["2025-01-02", null]);
    act(() => { fireEvent.change(to, { target: { value: "20250104" } }); });
    applyNow();
    expect(draft().find((f) => f.id === "ordered_at")?.value).toEqual(["2025-01-02", "2025-01-04"]);
    expect(rowIds()).toBe("2,3,4");
  });

  it("전역 검색 — Enter 로 적용하고 clear 로 비운다", () => {
    render(<Screen />);
    const box = screen.getByLabelText("global") as HTMLInputElement;
    expect(box.placeholder).toBeTruthy();
    act(() => { fireEvent.change(box, { target: { value: "배" } }); });
    // Enter 전에는 조회하지 않는다
    expect(rowIds()?.split(",")).toHaveLength(10);
    act(() => { fireEvent.keyDown(box, { key: "Enter" }); });
    expect(rowIds()).toBe("2,4,6,8,10");
    act(() => { fireEvent.click(screen.getByText("clear")); });
    expect(box.value).toBe("");
    expect(rowIds()?.split(",")).toHaveLength(10);
  });

  it("전역 검색 — applyOnChange 는 debounce 뒤 한 번 적용하고 그동안 대기 표시", () => {
    vi.useFakeTimers();
    try {
      const apply = vi.fn();
      const setGlobalFilter = vi.fn();
      function Probe() {
        const g = useGlobalSearch<Row>({ search: { draft: { globalFilter: "" } as never, setGlobalFilter, apply }, applyOnChange: true, debounceMs: 200 });
        return <><input aria-label="g" value={g.value} onChange={(e) => g.setValue(e.target.value)} />{g.pending && <i>wait</i>}</>;
      }
      render(<Probe />);
      act(() => { fireEvent.change(screen.getByLabelText("g"), { target: { value: "a" } }); });
      act(() => { fireEvent.change(screen.getByLabelText("g"), { target: { value: "ab" } }); });
      expect(screen.getByText("wait")).toBeTruthy();
      expect(apply).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(200); });
      expect(setGlobalFilter).toHaveBeenCalledWith("ab");
      expect(apply).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("wait")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("headless 필터 — 보조 훅", () => {
  it("범위 달력 — 두 번 누르면 범위, 지름길 · 길잡이 데이터", () => {
    const onChange = vi.fn();
    function Cal() {
      const [range, setRange] = useState({ from: "2025-01-03", to: "" });
      const cal = useRangeCalendar({
        from: range.from, to: range.to,
        onChange: (from, to) => { onChange(from, to); setRange({ from, to }); },
      });
      return (
        <div>
          <button type="button" aria-label={cal.startChip.ariaLabel}>{cal.startChip.text}</button>
          {cal.navUp.map((n) => <button type="button" key={n.unit} onClick={n.go}>{`up:${n.label}`}</button>)}
          <div ref={cal.scrollerRef} onScroll={cal.onScroll}>
            {cal.blocks.map((b) => (
              <section key={b.key} data-block={b.key}>
                {b.kind === "days" && b.cells.map((c) => (
                  <button type="button" key={c.iso} aria-label={c.iso} data-edge={c.edge || undefined} data-band={c.banded || undefined} onClick={c.pick}>{c.day}</button>
                ))}
              </section>
            ))}
          </div>
          {cal.quick.map((q) => <button type="button" key={q.id} onClick={q.pick}>{q.label}</button>)}
        </div>
      );
    }
    render(<Cal />);
    expect(screen.getByLabelText("2025-01-03").dataset.edge).toBe("true");
    act(() => { fireEvent.click(screen.getByLabelText("2025-01-05")); });
    expect(onChange).toHaveBeenLastCalledWith("2025-01-05", "");
    act(() => { fireEvent.click(screen.getByLabelText("2025-01-09")); });
    expect(onChange).toHaveBeenLastCalledWith("2025-01-05", "2025-01-09");
    expect(screen.getByLabelText("2025-01-07").dataset.band).toBe("true");
    expect(screen.getAllByText(/^up:/)).toHaveLength(2);
    act(() => { fireEvent.click(screen.getByText("오늘")); });
    expect(onChange.mock.lastCall?.[0]).toBe(onChange.mock.lastCall?.[1]);
  });

  it("요약 필터 — 문구 · 열고 닫기 · 지우기 · 팝오버 class", () => {
    const onChange = vi.fn();
    const apply = vi.fn();
    const field = {
      id: "status", header: "상태", variant: "select", operator: "equals", operatorOptions: ["equals"],
      value: "done", onChange, onOperatorChange: vi.fn(), apply, layout: "compact",
      meta: { selectOptions: OPTIONS },
    } as unknown as FilterField;
    function Compact() {
      const c = useCompactFilter(field);
      return (
        <>
          <input readOnly className={c.className} aria-label={c.editLabel} value={c.summary} onClick={(e) => c.open(e.currentTarget)} />
          <button type="button" aria-label={c.clearLabel} onClick={c.clear} />
          {c.isOpen && <div role="dialog" className={c.popoverClassName}><button type="button" onClick={c.close}>{c.doneLabel}</button></div>}
        </>
      );
    }
    render(<Compact />);
    const box = screen.getByRole("textbox") as HTMLInputElement;
    expect(box.value).toContain("완료");
    expect(isCompactFilter(field, false)).toBe(true);
    act(() => { fireEvent.click(box); });
    expect(screen.getByRole("dialog").className).toBe("koko-filter-popover");
    act(() => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button")); });
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => { fireEvent.click(screen.getByRole("button", { name: /상태 / })); });
    expect(onChange).toHaveBeenCalledWith(undefined);
    expect(apply).toHaveBeenCalled();
  });

  it("격자 칸 폭 — 숫자 하나 · 너비별", () => {
    expect(resolveFilterGridSize()).toEqual({ xs: 12, sm: 6, md: 4, lg: 3, xl: 2 });
    expect(resolveFilterGridSize({ md: 2 })).toEqual({ xs: 12, sm: 6, md: 6, lg: 3, xl: 2 });
  });
});

describe("열 입력의 명시적 조회", () => {
  it.each(["button", "auto"] as const)("%s 모드에서 조합·Tab·Escape는 건너뛰고 Enter만 최신 연산자와 범위를 한 번 조회한다", (searchMode) => {
    vi.useFakeTimers();
    try {
      const onApply = vi.fn();
      function Inputs() {
        const search = useTableSearch<Row>({ columns, searchMode, onApply, debounceMs: 400 });
        const [name, amount] = search.getFilterFields();
        const text = useTextFilter(name!);
        const num = useNumberFilter(amount!);
        return <>
          <input aria-label="이름" value={text.draft} onCompositionStart={text.onCompositionStart}
            onCompositionEnd={text.onCompositionEnd} onChange={e => text.onInputChange(e.target.value)}
            onKeyDown={text.onKeyDown} onBlur={text.onBlur} />
          <button onClick={() => amount!.onOperatorChange("betweenInclusive")}>범위</button>
          <input aria-label="최소" value={num.lo} onChange={e => num.changeLo(e.target.value)}
            onBlur={num.commitRange} />
          <input aria-label="최대" value={num.hi} onChange={e => num.changeHi(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") num.onEnter(); }} />
        </>;
      }
      render(<Inputs />);
      const name = screen.getByLabelText("이름");
      fireEvent.compositionStart(name);
      fireEvent.change(name, { target: { value: "노원구" } });
      fireEvent.keyDown(name, { key: "Enter" });
      fireEvent.compositionEnd(name);
      fireEvent.keyDown(name, { key: "Enter", isComposing: true });
      fireEvent.keyDown(name, { key: "Escape" });
      fireEvent.keyDown(name, { key: "Tab", shiftKey: true });
      expect(onApply).not.toHaveBeenCalled();
      fireEvent.keyDown(name, { key: "Enter" });
      expect(onApply).toHaveBeenCalledTimes(1);
      expect(onApply.mock.calls[0]![0].columnFilters).toEqual([{ id: "name", value: "노원구" }]);
      fireEvent.click(screen.getByText("범위"));
      const low = screen.getByLabelText("최소");
      fireEvent.change(low, { target: { value: "0" } });
      fireEvent.keyDown(low, { key: "Tab" });
      fireEvent.blur(low);
      const high = screen.getByLabelText("최대");
      fireEvent.change(high, { target: { value: "123" } });
      expect(onApply).toHaveBeenCalledTimes(1);
      fireEvent.keyDown(high, { key: "Enter" });
      act(() => vi.runAllTimers());
      expect(onApply).toHaveBeenCalledTimes(2);
      expect(onApply.mock.calls[1]![0]).toMatchObject({
        columnFilterFns: { amount: "betweenInclusive" },
        columnFilters: [{ id: "name", value: "노원구" }, { id: "amount", value: [0, 123] }],
      });
      fireEvent.change(name, { target: { value: "" } });
      fireEvent.keyDown(name, { key: "Enter" });
      act(() => vi.runAllTimers());
      expect(onApply).toHaveBeenCalledTimes(3);
      expect(onApply.mock.calls[2]![0].columnFilters).toEqual([{ id: "amount", value: [0, 123] }]);
    } finally {
      vi.useRealTimers();
    }
  });
});

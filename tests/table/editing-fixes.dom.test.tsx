// 계획 doc-found-bugs 차례 10 의 되살아남 시험: 칩·단추 편집기 닫기, 행 작업 단추의 두 번 누름,
// 오류 칸의 접근 이름, 확정 콜백 없는 표의 다시 계산(식 열 포함)
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode, useMemo, useState } from "react";
import type { TableOptions } from "@tanstack/react-table";
import { type TableColumnDefs } from "kokotable";
import { defineColumns } from "../../packages/core/src/columns/defineColumns";
import { useDataTable, useTableData, useTableSearch, type EditSpec, type FieldErrors, type SearchState } from "kokotable/engine";
import { contentSource } from "kokotable/engine";
import { TableContent } from "#kit";
import { withDisplayColumns } from "../../packages/table/columns/displayColumns";
import { useDateEditInput, useEditInput, virtualColumnDefs } from "kokotable/renderers/core";
import { makeColumns, makeRows, useScreen, type Row } from "./fixture";

const CHANNELS = [{ label: "쿠팡", value: "쿠팡" }, { label: "네이버", value: "네이버" }];

/** ClickAwayListener 는 열린 다음 틱부터 바깥 누름을 받는다 — 여는 누름이 곧바로 닫지 않게 */
const nextTick = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

describe("칩·단추 고르기 편집기 닫기", () => {
  function Harness({ variant, onCommit }: { variant: "chip" | "button"; onCommit: () => void }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처" },
      { type: "text", key: "channel", header: "채널", options: CHANNELS, edit: { kind: "select", variant, options: CHANNELS } },
    ]), []);
    const { table, data } = useScreen({ columns });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", onCommit }} />;
  }

  const acmeRow = () => screen.getByText("ACME").closest("tr")!;
  const open = () => {
    act(() => { fireEvent.doubleClick(within(acmeRow()).getByText("네이버")); });
    expect(within(acmeRow()).getAllByRole("button")).toHaveLength(2);
  };

  it("칩 편집기가 Escape 로 닫히고 값은 그대로", () => {
    const onCommit = vi.fn();
    render(<Harness variant="chip" onCommit={onCommit} />);
    open();
    // 열릴 때 고른 칩에 포커스가 가야 키보드만으로 닫을 수 있다
    expect(document.activeElement?.textContent).toBe("네이버");
    act(() => { fireEvent.keyDown(document.activeElement!, { key: "Escape" }); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    expect(within(acmeRow()).getByText("네이버")).toBeTruthy();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("칩 편집기가 같은 표의 다른 칸을 누르면 닫히고 값은 그대로", async () => {
    const onCommit = vi.fn();
    render(<Harness variant="chip" onCommit={onCommit} />);
    open();
    await nextTick();
    act(() => { fireEvent.pointerDown(screen.getByText("도 담 상사")); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    expect(within(acmeRow()).getByText("네이버")).toBeTruthy();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("단추 편집기도 바깥 누름과 Escape 로 닫힘", async () => {
    const onCommit = vi.fn();
    render(<Harness variant="button" onCommit={onCommit} />);
    open();
    await nextTick();
    act(() => { fireEvent.pointerDown(document.body); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    open();
    act(() => { fireEvent.keyDown(within(acmeRow()).getAllByRole("button")[0]!, { key: "Escape" }); });
    expect(within(acmeRow()).queryAllByRole("button")).toHaveLength(0);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("편집기 안의 칩을 누르면 바깥 누름으로 치지 않고 그 값을 확정", async () => {
    const onCommit = vi.fn();
    render(<Harness variant="chip" onCommit={onCommit} />);
    open();
    await nextTick();
    act(() => { fireEvent.click(within(acmeRow()).getByRole("button", { name: "쿠팡" })); });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0]![0]).toBe("쿠팡");
  });
});

describe("행 작업 단추의 두 번 누름", () => {
  it("작업 단추를 두 번 눌러도 편집 창이 열리지 않음 — 행의 다른 칸은 그대로 엶", () => {
    const onEditRow = vi.fn();
    const onAction = vi.fn();
    function Harness() {
      const columns = useMemo<TableColumnDefs<Row>>(
        () => withDisplayColumns(makeColumns(), {
          rowActions: { actions: [{ id: "copy", label: "복사", onClick: (row: Row) => onAction(row.idx) }] },
        }),
        [],
      );
      const { table, data } = useScreen({ columns });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          editing={{ mode: "modal", onEditRow }}
          renderEditDialog={(row) => <div role="dialog">편집: {row.original.customer}</div>}
        />
      );
    }
    render(<Harness />);
    const acmeRow = screen.getByText("ACME").closest("tr")!;
    const button = within(acmeRow).getByRole("button", { name: "복사" });
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.doubleClick(button);
    });
    expect(onAction).toHaveBeenCalledWith(2);
    expect(onEditRow).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => { fireEvent.doubleClick(within(acmeRow).getByText("ACME")); });
    expect(onEditRow).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("늘 열린 칸의 확정이 끝나기 전에 이어서 친 글", () => {
  const byIdx = { getRowId: (row: Row) => String(row.idx) };
  /** 앱이 담는 값은 `store` 가 정하고, 확정은 `answer` 를 부를 때 끝난다 */
  function setup(type: "number" | "datetime", first: unknown, store: (value: unknown) => unknown) {
    const committed: unknown[] = [];
    const answers: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];
    const columns = defineColumns<Row>([
      type === "number"
        ? { type: "number", key: "amount", header: "수량", edit: true }
        : { type: "date", key: "ordered_at", header: "일시", edit: { kind: "datetime" } },
    ]);
    const key = type === "number" ? "amount" : "ordered_at";
    function Harness() {
      const [rows, setRows] = useState(() => [{ ...makeRows(1)[0]!, [key]: first } as Row]);
      const { table, data } = useScreen({ columns, data: rows, tableOptions: byIdx });
      return <TableContent table={table} content={contentSource(data)} editing={{ activate: "always", onCommit: (value) => {
        committed.push(value);
        setRows((prev) => prev.map((row) => ({ ...row, [key]: store(value) })));
        return new Promise<void>((resolve, reject) => { answers.push({ resolve, reject }); });
      } }} />;
    }
    const { container } = render(<StrictMode><Harness /></StrictMode>);
    const inputs = () => Array.from(container.querySelectorAll("input"));
    const write = (index: number, value: string) => fireEvent.change(inputs()[index]!, { target: { value } });
    const enter = () => fireEvent.keyDown(inputs()[0]!, { key: "Enter" });
    const answer = (error?: string) => act(async () => { const last = answers.at(-1)!; if (error) last.reject(new Error(error)); else last.resolve(); });
    return { committed, inputs, type: write, enter, answer };
  }

  it.each([
    ["앱이 물린", "0", () => 10, undefined, "10"],
    ["앱이 고쳐 담은", "7.9", () => 7, undefined, "7"],
    ["앱이 받은", "8", (value: unknown) => value, undefined, "8"],
    ["실패한", "9", () => 10, "저장 실패", "10"],
  ])("%s 확정이 끝나도 남고, 벗어나면 저장된다", async (_case, first, store, error, shown) => {
    const { committed, inputs, type, enter, answer } = setup("number", 10, store);
    type(0, first);
    enter();
    type(0, "47");
    await answer(error);
    expect(inputs()[0]!.value).toBe("47");
    enter();
    expect(committed).toEqual([Number(first), 47]);
    // 이어서 친 것이 없으면 앱의 값이다
    await answer(error);
    expect(inputs()[0]!.value).toBe(shown === "8" ? "47" : shown);
  });

  it("숫자로 읽히기 전의 글(`-`)도 남는다", async () => {
    const { inputs, type, enter, answer } = setup("number", 10, () => 10);
    type(0, "0");
    enter();
    const input = inputs()[0]!;
    type(0, "");
    Object.defineProperty(input, "validity", { configurable: true, value: { badInput: true } });
    const write = vi.spyOn(input, "value", "set");
    await answer();
    expect(write.mock.calls.flat().filter(Boolean)).toEqual([]);
  });

  it("일시 칸은 이어서 친 쪽만 남기고 다른 쪽은 앱의 값을 보인다", async () => {
    const { inputs, type, enter, answer } = setup("datetime", "2026-01-05T10:30", () => "2026-01-05T09:00");
    type(1, "08:00");
    enter();
    type(0, "2026-02-06");
    await answer();
    expect(inputs().map((input) => input.value)).toEqual(["2026-02-06", "09:00"]);
  });
});

describe("칸 오류의 접근 이름", () => {
  it("늘 입력에서 Enter로 거절된 값과 수정한 값을 확정할 때 초점을 잃지 않는다", async () => {
    const message = "수량은 1 이상이어야 합니다";
    const columns = defineColumns<Row>([
      { type: "number", key: "amount", header: "수량", edit: true },
    ]);
    function Harness() {
      const [rows, setRows] = useState(() => [{ ...makeRows(1)[0]!, amount: 2 }]);
      const { table, data } = useScreen({ columns, data: rows });
      return (
        <TableContent
          table={table}
          content={contentSource(data)}
          editing={{
            mode: "cell",
            activate: "always",
            onCommit: async (value) => {
              if (typeof value !== "number" || value < 1) throw new Error(message);
              setRows([{ ...rows[0]!, amount: value }]);
            },
          }}
        />
      );
    }
    render(<><Harness /><button>다음</button></>);
    const input = screen.getByRole("spinbutton") as HTMLInputElement;
    act(() => { input.focus(); });
    fireEvent.change(input, { target: { value: "0" } });
    // 거절은 비동기 확정 뒤 effect 에서 값을 되돌린다 — act 안에서 그 effect 까지 기다린다
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    const cell = await screen.findByRole("cell", { description: message });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("2");

    fireEvent.change(input, { target: { value: "0" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("2");
    expect(screen.getByRole("cell", { description: message })).toBe(cell);

    fireEvent.change(input, { target: { value: "4" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("4");
    expect(cell.getAttribute("aria-invalid")).toBeNull();

    const next = screen.getByRole("button", { name: "다음" });
    fireEvent.change(input, { target: { value: "0" } });
    await act(async () => { next.focus(); });
    await screen.findByRole("cell", { description: message });
    expect(document.activeElement).toBe(next);
    expect(input.value).toBe("4");
  });

  it("오류 칸의 이름은 값이고 오류 문구는 설명", async () => {
    const message = "금액은 1만 이상이어야 합니다";
    const fieldErrors: FieldErrors = { "1": { amount: { message, type: "min" } } };
    function Harness() {
      const { table, data } = useScreen({ fieldErrors });
      return <TableContent table={table} content={contentSource(data)} />;
    }
    render(<Harness />);
    const cell = screen.getByRole("cell", { name: "5,000" });
    expect(cell.getAttribute("aria-invalid")).toBe("true");
    expect(cell.getAttribute("aria-label")).toBeNull();

    fireEvent.mouseOver(cell);
    expect(cell.getAttribute("title")).toBe(message);
    expect(screen.getByRole("cell", { name: "5,000", description: message })).toBe(cell);
  });
});

describe("브라우저가 읽지 못한 글", () => {
  function Harness({ onCommit, activate }: { onCommit: (value: unknown) => void; activate?: "always" }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "number", key: "amount", header: "금액", edit: true },
      { type: "date", key: "ordered_at", header: "주문일", edit: true },
    ]), []);
    const { table, data } = useScreen({ columns, data: makeRows(1) });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell", activate, onCommit }} />;
  }

  /** 브라우저는 숫자 칸의 `1-2` 와 덜 채운 날짜를 빈 글자로 넘기고 badInput 으로만 알린다 — jsdom 에는 그런 글을 칠 수 없다 */
  const empty = (input: HTMLElement, badInput: boolean) => {
    fireEvent.change(input, { target: { value: "" } });
    Object.defineProperty(input, "validity", { configurable: true, value: { badInput } });
  };

  it.each([
    ["숫자", "100", "값 입력"],
    ["날짜", "2025-01-05", "날짜 입력"],
  ])("%s 칸은 지운 것으로 보지 않는다 — 저장하지 않고 연 채로 알린다", (_kind, shown, label) => {
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    const open = () => {
      act(() => { fireEvent.doubleClick(screen.getByText(shown)); });
      return screen.getByLabelText<HTMLInputElement>(label);
    };
    let input = open();
    const report = vi.spyOn(input, "reportValidity");
    empty(input, true);
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(report).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: "Escape" });

    // 정말 비운 칸은 null 로 저장한다
    input = open();
    empty(input, false);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit.mock.calls.map(([value]) => value)).toEqual([null]);
  });

  it.each([[true, []], [false, [null]]])("commit() 을 이벤트 없이 부르는 편집기도 지운 것과 가린다 — 읽지 못한 글 %s", (badInput, saved) => {
    const onCommit = vi.fn();
    function Custom() {
      const input = useEditInput({ spec: { kind: "number" } as EditSpec<Row>, value: 12, row: makeRows(1)[0]!, onCommit });
      return <input type="number" value={input.local} onChange={(e) => input.setLocal(e.target.value)} onKeyDown={input.onKeyDown} onBlur={() => input.commit()} />;
    }
    render(<Custom />);
    const input = screen.getByRole("spinbutton");
    fireEvent.keyDown(input, { key: "-" });
    empty(input, badInput);
    fireEvent.blur(input);
    expect(onCommit.mock.calls.map(([value]) => value)).toEqual(saved);
  });

  it.each([
    ["숫자", "값 입력", "100", "7"],
    ["날짜", "날짜 입력", "2025-01-05", "2025-02-06"],
  ])("늘 떠 있는 %s 칸은 벗어나면 확정한 값을 다시 보인다 — 화면과 저장되는 값이 갈리지 않게", (_kind, label, shown, saved) => {
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} activate="always" />);
    const input = screen.getByLabelText<HTMLInputElement>(label);
    const leave = () => { empty(input, true); act(() => input.blur()); };
    act(() => input.focus());
    empty(input, true);
    fireEvent.keyDown(input, { key: "Enter" });
    expect([input.value, input.getAttribute("aria-invalid")]).toEqual(["", "true"]);
    leave();
    expect([input.value, input.getAttribute("aria-invalid")]).toEqual([shown, null]);
    expect(onCommit).not.toHaveBeenCalled();
    // 앱이 값을 돌려주지 않아도 마지막에 확정한 값이다
    act(() => input.focus());
    empty(input, false);
    fireEvent.change(input, { target: { value: saved } });
    fireEvent.keyDown(input, { key: "Enter" });
    leave();
    expect(input.value).toBe(saved);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it.each([["8", "8"], [null, ""]])("늘 떠 있는 칸의 값이 밖에서 %s 로 바뀌면 읽지 못한 글과 알림이 남지 않는다", (next, shown) => {
    function Editor({ value }: { value: unknown }) {
      const input = useEditInput({ spec: { kind: "number" } as EditSpec<Row>, value, row: makeRows(1)[0]!, onCommit: () => {}, persistent: true });
      return <input type="number" value={input.local} aria-invalid={input.invalid} onChange={(e) => input.setLocal(e.target.value)} onKeyDown={input.onKeyDown} onBlur={input.commit} />;
    }
    const { rerender } = render(<Editor value={12} />);
    const input = screen.getByRole<HTMLInputElement>("spinbutton");
    const write = vi.spyOn(input, "value", "set");
    act(() => input.focus());
    empty(input, true);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    write.mockClear();
    rerender(<Editor value={next} />);
    expect(write).toHaveBeenCalledWith(shown);
    expect(input.getAttribute("aria-invalid")).toBe("false");
  });

  it.each([
    ["빈 칸의 시각을 덜 채우면 친 날짜는", null, "2026-12-24", "", ["2026-12-24T00:00"], ["2026-12-24", "00:00"]],
    ["시각을 덜 채우면 고친 날짜와 원래 시각은", "2026-01-05T10:30", "2026-12-24", "", ["2026-12-24T10:30"], ["2026-12-24", "10:30"]],
    ["날짜를 덜 채우면 고친 시각과 원래 날짜는", "2026-01-05T10:30", "", "11:00", ["2026-01-05T11:00"], ["2026-01-05", "11:00"]],
    ["빈 칸의 날짜를 덜 채우면 시각만 남지", null, "", "11:00", [], ["", ""]],
  ])("늘 떠 있는 일시 칸 — %s 남거나 확정된다", (_name, original, date, time, saved, shown) => {
    const onCommit = vi.fn();
    function Editor() {
      const [value, setValue] = useState<unknown>(original);
      const input = useDateEditInput({ value, withTime: true, autoFocus: false, persistent: true, onCommit: (next) => { onCommit(next); setValue(next); } });
      return (
        <div ref={input.boxRef} onBlur={() => input.commit()}>
          <input type="date" aria-label="날짜" value={input.date} onChange={(e) => input.onDateChange(e.target.value)} />
          <input type="time" aria-label="시각" value={input.time} onChange={(e) => input.setTime(e.target.value)} />
        </div>
      );
    }
    render(<Editor />);
    const parts = [screen.getByLabelText<HTMLInputElement>("날짜"), screen.getByLabelText<HTMLInputElement>("시각")] as const;
    [date, time].forEach((text, i) => {
      if (text) fireEvent.change(parts[i]!, { target: { value: text } });
      else empty(parts[i]!, true);
    });
    fireEvent.blur(parts[1]);
    expect(onCommit.mock.calls.map(([value]) => value)).toEqual(saved);
    expect(parts.map((input) => input.value)).toEqual(shown);
  });

  it("덜 채운 날짜만 알리고, 비어 있던 시각은 알리지 않는다", () => {
    function Custom() {
      const { boxRef, date, time, commit, onDateChange, setTime, invalidDate, invalidTime } = useDateEditInput({
        value: "2026-01-01", withTime: true, onCommit: () => {}, autoFocus: false, persistent: false,
      });
      return (
        <div ref={boxRef} onBlur={() => commit()}>
          <input type="date" aria-label="날짜" aria-invalid={invalidDate} value={date} onChange={(e) => onDateChange(e.target.value)} />
          <input type="time" aria-label="시각" aria-invalid={invalidTime} value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      );
    }
    render(<Custom />);
    empty(screen.getByLabelText("날짜"), true);
    fireEvent.blur(screen.getByLabelText("날짜"));
    expect(["날짜", "시각"].map((label) => screen.getByLabelText(label).getAttribute("aria-invalid"))).toEqual(["true", "false"]);
  });
});

it("고르기는 고른 즉시 확정하므로 치던 글로 남기지 않는다 — 두 번 확정하지 않게", () => {
  const drafts: unknown[] = [];
  function Pick() {
    const input = useEditInput({
      spec: { kind: "select", options: CHANNELS } as EditSpec<Row>, value: "네이버", row: makeRows(1)[0]!, onCommit: () => {},
      draft: { read: () => undefined, write: (next) => { drafts.push(next); } },
    });
    return <button type="button" onClick={() => input.select("쿠팡")}>{input.local}</button>;
  }
  render(<Pick />);
  fireEvent.click(screen.getByRole("button"));
  expect(screen.getByRole("button").textContent).toBe("쿠팡");
  expect(drafts.every((draft) => draft === undefined)).toBe(true);
});

describe("날짜 칸이 보여 주지 않는 시각", () => {
  function Harness({ original, withTime, onCommit }: { original: unknown; withTime: boolean; onCommit: (value: unknown) => void }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "date", key: "ordered_at", header: "주문일", withTime, edit: true },
    ]), []);
    const [data] = useState(() => [{ ...makeRows(1)[0]!, ordered_at: original as string }]);
    const { table, data: page } = useScreen({ columns, data });
    return <TableContent table={table} content={contentSource(page)} editing={{ mode: "cell", onCommit }} />;
  }

  /** 칸을 열어 입력칸을 고치고 Enter — 저장된 값을 돌려준다 */
  const save = (original: unknown, withTime: boolean, typed: { date?: string; time?: string }) => {
    const onCommit = vi.fn();
    const view = render(<Harness original={original} withTime={withTime} onCommit={onCommit} />);
    act(() => { fireEvent.doubleClick(screen.getAllByRole("cell")[0]!); });
    const date = screen.getByLabelText("날짜 입력");
    if (typed.date) fireEvent.change(date, { target: { value: typed.date } });
    if (typed.time !== undefined) fireEvent.change(screen.getByLabelText("시각 입력"), { target: { value: typed.time } });
    fireEvent.keyDown(date, { key: "Enter" });
    view.unmount();
    expect(onCommit).toHaveBeenCalledTimes(1);
    return onCommit.mock.calls[0]![0];
  };

  // 시험의 시간대는 서울(+09:00)이다
  it.each([
    ["글자", "2026-05-01T14:30:45.123", "2026-05-02T14:30:45.123"],
    ["빈칸으로 나눈 글자", "2026-05-01 14:30:45.123456", "2026-05-02 14:30:45.123456"],
    ["초가 없는 글자", "2026-05-01T14:30", "2026-05-02T14:30"],
    ["자정인 글자", "2026-05-01T00:00:00", "2026-05-02T00:00:00"],
    ["Date", new Date(2026, 4, 1, 14, 30, 45, 123), new Date(2026, 4, 2, 14, 30, 45, 123)],
    ["epoch ms", new Date(2026, 4, 1, 14, 30, 45, 123).getTime(), new Date(2026, 4, 2, 14, 30, 45, 123).getTime()],
    ["UTC 글자", "2026-05-01T05:30:45.123456Z", "2026-05-02T05:30:45.123456Z"],
    ["시간대가 붙은 글자", "2026-05-01T14:30:45+09:00", "2026-05-02T05:30:45.000Z"],
    ["시간대를 짧게 적은 글자", "2026-05-01 05:30:45+00", "2026-05-02T05:30:45.000Z"],
    ["시간대를 짧게 적고 T 로 나눈 글자", "2026-05-01T14:30:45+09", "2026-05-02T05:30:45.000Z"],
    ["소문자 UTC 글자", "2026-05-01T05:30:45.123456z", "2026-05-02T05:30:45.123456Z"],
    ["UTC 라고 적은 글자", "2026-05-01 05:30:45 UTC", "2026-05-02T05:30:45.000Z"],
    ["GMT 글자", "Fri, 01 May 2026 05:30:45 GMT", "2026-05-02T05:30:45.000Z"],
  ])("날만 고치면 시각 · 초를 지킨다 — %s", (_kind, original, saved) => {
    expect(save(original, false, { date: "2026-05-02" })).toEqual(saved);
    expect(save(original, true, { date: "2026-05-02" })).toEqual(saved);
  });

  it("시간대 없는 글자의 시각은 그 지역에 없는 시각이어도 적힌 그대로 둔다", () => {
    const zone = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      // 서머타임이 시작돼 02:30 이 없는 날
      expect(new Date("2026-03-08T02:30").getHours()).toBe(3);
      for (const withTime of [false, true]) {
        expect(save("2026-03-08T02:30:45.123456", withTime, { date: "2026-05-02" })).toBe("2026-05-02T02:30:45.123456");
      }
    } finally {
      process.env.TZ = zone;
    }
  });

  it("줄 편집에서 날짜를 비웠다가 다시 넣어도 원래 꼴과 시각을 잇는다", () => {
    const saved: unknown[] = [];
    function Custom({ original }: { original: unknown }) {
      const [value, setValue] = useState(original);
      const input = useDateEditInput({ value, withTime: false, onCommit: (next) => { saved.push(next); setValue(next); }, autoFocus: false, persistent: false, cancelUnchanged: false });
      return <div ref={input.boxRef} onBlur={() => input.commit()}><input type="date" aria-label="날짜" value={input.date} onChange={(e) => input.onDateChange(e.target.value)} /></div>;
    }
    for (const original of ["2026-05-01T14:30:45", new Date(2026, 4, 1, 14, 30, 45)]) {
      const view = render(<Custom original={original} />);
      for (const typed of ["", "2026-05-02"]) {
        fireEvent.change(screen.getByLabelText("날짜"), { target: { value: typed } });
        fireEvent.blur(screen.getByLabelText("날짜"));
      }
      view.unmount();
    }
    expect(saved).toEqual([null, "2026-05-02T14:30:45", null, new Date(2026, 4, 2, 14, 30, 45)]);
  });

  it("시각을 고치면 초를 지키고, 비우면 자정이 된다", () => {
    expect(save("2026-05-01T14:30:45.123", true, { time: "15:10" })).toBe("2026-05-01T15:10:45.123");
    expect(save("2026-05-01T14:30:45.123", true, { time: "" })).toBe("2026-05-01T00:00");
    expect(save(new Date(2026, 4, 1, 14, 30, 45), true, { time: "" })).toEqual(new Date(2026, 4, 1));
  });

  it.each([
    ["날짜만 적힌 글자", "2026-05-01"],
    ["날짜만 다르게 적힌 글자", "2026/05/01"],
    ["읽지 못하는 글자", "미정 14:30:45"],
    ["읽지 못하는데 시간대로 끝나는 글자", "미정 GMT"],
    ["빈 값", null],
  ])("시각이 없던 값에는 시각을 붙이지 않는다 — %s", (_kind, original) => {
    expect(save(original, false, { date: "2026-05-02" })).toBe("2026-05-02");
    expect(save(original, true, { date: "2026-05-02", time: "09:00" })).toBe("2026-05-02T09:00");
  });
});

describe("확정 콜백 없는 표", () => {
  /** 콜백 없이 칸 편집만 켠 클라이언트 표 — 행 배열은 처음 한 번 만든 것을 그대로 쓴다 */
  function Harness({ initial }: { initial: Partial<SearchState> }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처" },
      { type: "number", key: "amount", header: "금액", edit: true },
    ]), []);
    const [rows] = useState(() => makeRows(3));
    const search = useTableSearch<Row>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 10 }, ...initial } });
    const data = useTableData<Row>({ columns, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data, tableOptions: { getRowId: (row) => String(row.idx) } });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
  }

  const customers = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]!.textContent);

  const edit = (from: string, to: string) => {
    act(() => { fireEvent.doubleClick(screen.getByText(from)); });
    const input = screen.getByRole("spinbutton", { name: "값 입력" });
    fireEvent.change(input, { target: { value: to } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
  };

  it("고친 값이 칸에 남고 정렬이 그 값으로 다시 됨", () => {
    render(<Harness initial={{ sorting: [{ id: "amount", desc: false }] }} />);
    expect(customers()).toEqual(["거래처 1", "거래처 2", "거래처 3"]);
    edit("100", "500");
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.getByText("500")).toBeTruthy();
    expect(screen.queryByText("100")).toBeNull();
    expect(customers()).toEqual(["거래처 2", "거래처 3", "거래처 1"]);
  });

  it("고친 값으로 거르기가 다시 됨", () => {
    render(<Harness initial={{
      columnFilters: [{ id: "amount", value: [150, 1000] }],
      columnFilterFns: { amount: "betweenInclusive" },
    }} />);
    expect(customers()).toEqual(["거래처 2", "거래처 3"]);
    edit("300", "50");
    expect(customers()).toEqual(["거래처 2"]);
    edit("200", "250");
    expect(screen.getByText("250")).toBeTruthy();
    expect(customers()).toEqual(["거래처 2"]);
  });
});

describe("확정 콜백 없는 표의 점 경로 열", () => {
  interface Nested { idx: number; customer: { name: string; grade: string } }

  function Harness({ rows }: { rows: Nested[] }) {
    const columns = useMemo(() => defineColumns<Nested>([
      { type: "text", key: "customer.grade", header: "등급" },
      { type: "text", key: "customer.name", header: "고객", edit: true },
    ]), []);
    const search = useTableSearch<Nested>({ columns, initial: { pagination: { pageIndex: 0, pageSize: 10 } } });
    const data = useTableData<Nested>({ columns, request: search.request, data: rows });
    const table = useDataTable<Nested>({ columns, search, data, tableOptions: { getRowId: (row) => String(row.idx) } });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
  }

  it("customer.name 을 고치면 중첩 객체가 바뀌고 'customer.name' 이라는 칸은 생기지 않음", () => {
    const rows: Nested[] = [{ idx: 1, customer: { name: "김하늘", grade: "VIP" } }];
    render(<Harness rows={rows} />);
    act(() => { fireEvent.doubleClick(screen.getByText("김하늘")); });
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "김바다" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(rows[0]!.customer.name).toBe("김바다");
    expect(Object.keys(rows[0]!)).toEqual(["idx", "customer"]);
    expect(screen.getByText("김바다")).toBeTruthy();
  });
});

describe("확정 콜백 없는 표의 식 열", () => {
  /** 클라이언트 표 — 엔진이 식 열 값을 얹은 복사본을 보여 준다. 편집은 원본 행을 고치고 식 값을 다시 계산해야 한다 */
  function Harness({ rows }: { rows: Row[] }) {
    const spec = useMemo(() => ({ vc_1: { expr: "{amount} * 2" } }), []);
    const columns = useMemo(() => defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처" },
      { type: "number", key: "amount", header: "금액", edit: true },
      ...virtualColumnDefs<Row>(spec, { names: { vc_1: "두 배" } }),
    ]), [spec]);
    const search = useTableSearch<Row>({
      columns, initial: { pagination: { pageIndex: 0, pageSize: 10 }, virtualColumns: spec, sorting: [{ id: "vc_1", desc: false }] },
    });
    const data = useTableData<Row>({ columns, request: search.request, data: rows });
    const table = useDataTable<Row>({ columns, search, data, tableOptions: { getRowId: (row) => String(row.idx) } });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "cell" }} />;
  }

  const cellsOf = (customer: string) => within(screen.getByText(customer).closest("tr")!).getAllByRole("cell").map((cell) => cell.textContent);
  const customers = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]!.textContent);

  it("원본 행이 새 값을 받고, 칸과 식 값 · 식 열 정렬이 다시 계산됨", () => {
    const rows = makeRows(3);
    const original = rows[0]!;
    render(<Harness rows={rows} />);
    expect(cellsOf("거래처 1")).toEqual(["거래처 1", "100", "200"]);
    expect(customers()).toEqual(["거래처 1", "거래처 2", "거래처 3"]);

    act(() => { fireEvent.doubleClick(within(screen.getByText("거래처 1").closest("tr")!).getByText("100")); });
    const input = screen.getByRole("spinbutton", { name: "값 입력" });
    fireEvent.change(input, { target: { value: "500" } });
    act(() => { fireEvent.keyDown(input, { key: "Enter" }); });

    expect(rows[0]).toBe(original);
    expect(original.amount).toBe(500);
    expect(original).not.toHaveProperty("vc_1");
    expect(cellsOf("거래처 1")).toEqual(["거래처 1", "500", "1,000"]);
    expect(customers()).toEqual(["거래처 2", "거래처 3", "거래처 1"]);
  });
});

describe("줄 편집과 날짜 칸", () => {
  function Harness({ onCancel }: { onCancel: () => void }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "date", key: "ordered_at", header: "주문일", edit: { kind: "date" } },
      { type: "text", key: "customer", header: "거래처", edit: true },
    ]), []);
    const { table, data } = useScreen({ columns });
    return (
      <TableContent
        table={table}
        content={contentSource(data)}
        editing={{ mode: "row", rowId: "1", onCommit: () => {}, onCancel }}
      />
    );
  }

  it("다른 칸으로 초점이 옮겨 가도 바뀌지 않은 날짜 칸이 줄 편집을 닫지 않는다", () => {
    const onCancel = vi.fn();
    render(<Harness onCancel={onCancel} />);
    const row = screen.getByDisplayValue("ACME").closest("tr")!;
    const date = within(row).getByLabelText("날짜 입력");
    const customer = within(row).getByDisplayValue("ACME");
    act(() => { date!.focus(); });
    act(() => { fireEvent.focusOut(date!, { relatedTarget: customer }); });
    act(() => { customer!.focus(); });
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("ACME")).toBeTruthy();
  });

  it("Escape 는 여전히 줄 편집을 취소한다", () => {
    const onCancel = vi.fn();
    render(<Harness onCancel={onCancel} />);
    const row = screen.getByDisplayValue("ACME").closest("tr")!;
    const date = within(row).getByLabelText("날짜 입력");
    act(() => { fireEvent.keyDown(date!, { key: "Escape" }); });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("onSave 없는 줄 편집 — 칸마다 onCommit", () => {
  /** 고친 값을 모으기만 하고 표에 되돌려 주지 않는 앱 */
  function Harness({ onCommit }: { onCommit: (value: unknown, row: Row, columnId: string) => void }) {
    const columns = useMemo(() => defineColumns<Row>([
      { type: "text", key: "customer", header: "거래처", edit: true },
      { type: "text", key: "memo", header: "메모", edit: true },
      { type: "number", key: "amount", header: "금액", edit: true },
      { type: "date", key: "ordered_at", header: "주문일", edit: true },
    ]), []);
    const { table, data } = useScreen({ columns, data: makeRows(1) });
    return <TableContent table={table} content={contentSource(data)} editing={{ mode: "row", onCommit }} />;
  }

  it("고치지 않은 칸은 확정하지 않는다 — 빈 칸이 \"\" 로 바뀌지 않는다", () => {
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    act(() => { fireEvent.doubleClick(screen.getByText("거래처 1")); });
    const inputs = [...screen.getAllByRole("textbox"), screen.getByRole("spinbutton")];
    expect(inputs).toHaveLength(3);
    for (const input of inputs) act(() => { input.focus(); });
    fireEvent.keyDown(inputs[1]!, { key: "Enter" });
    expect(onCommit).not.toHaveBeenCalled();
  });

  it.each([
    ["글자", "customer", "거래처 1", "거래처 9", "거래처 1", "거래처 9"],
    ["숫자", "amount", "100", "900", 100, 900],
    ["날짜", "ordered_at", "2025-01-05", "2025-01-09", "2025-01-05", "2025-01-09"],
  ])("고친 값도, 원래 값으로 되돌린 것도 한 번씩만 알린다 — %s", (_kind, column, from, to, original, changed) => {
    const onCommit = vi.fn();
    render(<Harness onCommit={onCommit} />);
    act(() => { fireEvent.doubleClick(screen.getByText("거래처 1")); });
    for (const [before, after] of [[from, to], [to, from]] as const) {
      const input = screen.getByDisplayValue(before);
      fireEvent.change(input, { target: { value: after } });
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.blur(input);
      // 다시 들렀다 그냥 나간다
      fireEvent.blur(input);
    }
    expect(onCommit.mock.calls.map(([value, , columnId]) => [columnId, value])).toEqual([[column, changed], [column, original]]);
  });
});

it("다음 자리가 없으면 던지는 rowId 를 줘도 표가 뜨고, 편집도 된다", () => {
  const ids = ["가"];
  function Harness({ edit }: { edit?: boolean }) {
    const { table, data } = useScreen({ data: makeRows(1), tableOptions: { getRowId: (_row, index) => ids[index]!.toString() } });
    return <TableContent table={table} content={contentSource(data)} editing={edit ? { onCommit: () => {} } : undefined} />;
  }
  render(<Harness />);
  render(<Harness edit />);
  expect(screen.getAllByText("거래처 1")).toHaveLength(2);
});

describe("저장을 기다리는 동안 표가 자료를 다시 받을 때", () => {
  function setup(tableOptions?: Partial<TableOptions<Row>>, rollback = false) {
    const columns = defineColumns<Row>([{ type: "text", key: "customer", header: "거래처", edit: true }]);
    const answers: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];
    let refetch!: (next?: (rows: Row[]) => Row[]) => void;
    function Harness() {
      const [rows, setRows] = useState(() => makeRows(2));
      refetch = (next = (prev) => prev.map((row) => ({ ...row }))) => setRows(next);
      const { table, data } = useScreen({ columns, data: rows, tableOptions });
      return (
        <TableContent table={table} content={contentSource(data)}
          editing={{ onCommit: () => new Promise<void>((resolve, reject) => { answers.push({ resolve, reject }); }).catch((error) => {
            // 거절되면 앞 자료로 되돌리고 다시 던지는 앱
            if (rollback) refetch();
            throw error;
          }) }} />
      );
    }
    const { container, unmount } = render(<Harness />);
    const cell = () => container.querySelector<HTMLElement>('tbody [data-column-id="customer"]')!;
    const edit = (value: string) => {
      act(() => { fireEvent.doubleClick(cell()); });
      const input = cell().querySelector("input")!;
      act(() => { fireEvent.change(input, { target: { value } }); });
      act(() => { fireEvent.keyDown(input, { key: "Enter" }); });
    };
    const answer = (index: number, error?: string) => act(async () => {
      if (error) answers[index]!.reject(new Error(error)); else answers[index]!.resolve();
    });
    return { cell, edit, answer, unmount, refetch: (next?: (rows: Row[]) => Row[]) => act(() => refetch(next)) };
  }
  const byIdx = { getRowId: (row: Row) => String(row.idx) };

  it("그 뒤에 거절돼도 칸에 오류를 보인다", async () => {
    const { cell, edit, answer, refetch } = setup(byIdx);
    edit("새 이름");
    refetch();
    expect(cell().textContent).toBe("새 이름");
    expect(cell().getAttribute("aria-busy")).toBe("true");
    await answer(0, "저장 실패");
    expect(cell().textContent).toBe("거래처 1저장 실패"); // 옛 값과, 손가락 기기에만 보이는 오류 문구
    expect(cell().getAttribute("aria-invalid")).toBe("true");
    expect(cell().title).toBe("저장 실패");
  });

  it("거절을 받은 앱이 앞 자료로 되돌리며 다시 던져도 오류를 보인다", async () => {
    const { cell, edit, answer, refetch } = setup(byIdx, true);
    edit("새 이름");
    await answer(0, "저장 실패");
    expect(cell().textContent).toBe("거래처 1저장 실패");
    expect(cell().title).toBe("저장 실패");
    // 그 뒤에 온 새 자료는 이미 보인 오류를 지운다
    refetch();
    expect(cell().getAttribute("aria-invalid")).toBeNull();
  });

  it("행마다 가른다 — id 없는 행이 섞여 와도 id 있는 행의 거절은 보이고, 순번이던 행의 저장은 같은 id 의 새 행에 옮지 않는다", async () => {
    const own = setup({ getRowId: (row, index) => (row.idx ? `r${row.idx}` : String(index)) });
    own.edit("새 이름");
    own.refetch((rows) => [rows[0]!, { ...rows[1]!, idx: 0 }]);
    await own.answer(0, "저장 실패");
    expect(own.cell().title).toBe("저장 실패");
    own.unmount();

    const shifted = setup({ getRowId: (row, index) => String(row.memo ?? index) });
    shifted.edit("새 이름");
    shifted.refetch((rows) => rows.map((row, index) => ({ ...row, memo: String(index) })));
    expect(shifted.cell().textContent).toBe("거래처 1");
    await shifted.answer(0, "저장 실패");
    expect(shifted.cell().getAttribute("aria-invalid")).toBeNull();
  });

  it("다시 고친 뒤에 온 앞 저장의 거절은 뒤의 것을 건드리지 않는다", async () => {
    const { cell, edit, answer, refetch } = setup(byIdx);
    edit("첫째");
    refetch();
    edit("둘째");
    await answer(0, "저장 실패");
    expect(cell().textContent).toBe("둘째");
    expect(cell().getAttribute("aria-busy")).toBe("true");
    expect(cell().getAttribute("aria-invalid")).toBeNull();
    await answer(1);
    expect(cell().getAttribute("aria-busy")).toBeNull();
    expect(cell().getAttribute("aria-invalid")).toBeNull();
  });

  it("행 id 가 순번이면 같은 자리에 다른 기록이 왔을 수 있어 표시하지 않는다", async () => {
    const { cell, edit, answer, refetch } = setup({ getRowId: undefined });
    edit("새 이름");
    refetch();
    await answer(0, "저장 실패");
    expect(cell().textContent).toBe("거래처 1");
    expect(cell().getAttribute("aria-invalid")).toBeNull();
  });
});

// 편집 마무리 — 행 끝 '수정' · '삭제'(편집 중 '저장' · '취소'), 열 선언으로 만든 기본 편집 창과 onSave(patch, row), 표 위 '추가'와 onCreate
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { defineColumns, type KokoTableInstance, type KokoTableOptions } from "kokotable";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { useTableEditing } from "../../packages/renderers/core/src/body/useTableEditing";
import { muiRenderer } from "kokotable/renderers/mui";
import { shadcnRenderer } from "kokotable/renderers/shadcn";
import { tailwindRenderer } from "kokotable/renderers/tailwind";
import { mantineRenderer } from "kokotable/renderers/mantine";
import { MantineProvider } from "@mantine/core";

interface Row { idx: number; name: string; status: string; qty: number; customer: { name: string } }
const makeRows = (): Row[] => [
  { idx: 1, name: "사과", status: "대기", qty: 3, customer: { name: "가게" } },
  { idx: 2, name: "배", status: "완료", qty: 5, customer: { name: "시장" } },
];
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "품명", edit: true },
  { type: "text", key: "status", header: "상태", options: ["대기", "완료"], edit: true },
  { type: "number", key: "qty", header: "수량", edit: true },
  { type: "text", key: "customer.name", header: "거래처", edit: true },
]);

function Table({ edit, rows = makeRows() }: { edit: KokoTableOptions<Row>["edit"]; rows?: Row[] }) {
  const table = useKokoTable<Row>({ rows, columns, rowId: (row) => String(row.idx), edit } as KokoTableOptions<Row>);
  return <KokoTable table={table} />;
}

const rowOf = (text: string) => screen.getByText(text).closest("tr") as HTMLElement;
const button = (scope: HTMLElement, name: string) => within(scope).getByRole("button", { name });

describe("행 끝 글자 단추", () => {
  it("onSave · onDelete 가 있으면 행 끝에 '수정' · '삭제' 가 생긴다", () => {
    render(<Table edit={{ mode: "row", onSave: () => {}, onDelete: () => {} }} />);
    const row = rowOf("사과");
    expect(button(row, "수정")).toBeTruthy();
    expect(button(row, "삭제")).toBeTruthy();
  });

  it("새 콜백이 없으면 단추를 두지 않는다(옛 표는 그대로)", () => {
    render(<Table edit={{ mode: "row" }} />);
    expect(within(rowOf("사과")).queryByRole("button", { name: "수정" })).toBeNull();
  });

  it("칸 방식은 '수정' 없이 '삭제' 만", () => {
    render(<Table edit={{ onDelete: () => {} }} />);
    const row = rowOf("사과");
    expect(within(row).queryByRole("button", { name: "수정" })).toBeNull();
    expect(button(row, "삭제")).toBeTruthy();
  });

  it("잠긴 행(enabled false)의 '수정' 은 눌리지 않는다", () => {
    render(<Table edit={{ mode: "row", onSave: () => {}, enabled: (row) => row.status !== "완료" }} />);
    expect((button(rowOf("배"), "수정") as HTMLButtonElement).disabled).toBe(true);
    expect((button(rowOf("사과"), "수정") as HTMLButtonElement).disabled).toBe(false);
  });

  it("브라우저가 읽지 못한 글(`1-2`)이 남은 칸이 있으면 '저장' 은 그 칸을 알리고 닫지 않는다", () => {
    const onSave = vi.fn();
    render(<Table edit={{ mode: "row", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const qty = screen.getByDisplayValue<HTMLInputElement>("3");
    const report = vi.spyOn(qty, "reportValidity");
    fireEvent.change(qty, { target: { value: "" } });
    Object.defineProperty(qty, "validity", { value: { badInput: true } });
    fireEvent.blur(qty);
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "저장" })).toBeTruthy();
  });
});

describe("row 방식 저장 · 취소", () => {
  it("'수정' → 입력 → '저장' 은 바뀐 칸만 onSave(patch, row) 로 넘기고 닫는다", () => {
    const onSave = vi.fn();
    render(<Table edit={{ mode: "row", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const row = screen.getByDisplayValue("사과").closest("tr") as HTMLElement;
    const input = screen.getByDisplayValue("사과");
    fireEvent.change(input, { target: { value: "풋사과" } });
    fireEvent.blur(input);
    // 저장 전에는 원본을 건드리지 않고, 칸은 모은 값을 그린다
    expect(screen.getByDisplayValue("풋사과")).toBeTruthy();
    fireEvent.click(button(row, "저장"));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![0]).toEqual({ name: "풋사과" });
    expect(onSave.mock.calls[0]![1]).toMatchObject({ idx: 1, name: "사과" });
    expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
  });

  it("'취소' 는 모은 값을 버리고 onSave 를 부르지 않는다", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<Table edit={{ mode: "row", onSave, onCancel }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const input = screen.getByDisplayValue("사과");
    const row = input.closest("tr") as HTMLElement;
    fireEvent.change(input, { target: { value: "풋사과" } });
    fireEvent.blur(input);
    fireEvent.click(button(row, "취소"));
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.getByText("사과")).toBeTruthy();
  });

  it("바꾼 것이 없으면 '저장' 은 onSave 없이 닫는다", () => {
    const onSave = vi.fn();
    render(<Table edit={{ mode: "row", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
  });

  it("저장이 거부되면 편집을 닫지 않고 오류를 보인다", async () => {
    const onSave = vi.fn(() => Promise.reject(new Error("이름이 겹칩니다")));
    render(<Table edit={{ mode: "row", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const input = screen.getByDisplayValue("사과");
    fireEvent.change(input, { target: { value: "배" } });
    fireEvent.blur(input);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "저장" })); });
    expect(screen.getByRole("alert").textContent).toBe("이름이 겹칩니다");
    expect(screen.getByRole("button", { name: "저장" })).toBeTruthy();
  });

  const type = (from: string, to: string) => {
    const input = screen.getByDisplayValue(from);
    fireEvent.change(input, { target: { value: to } });
    fireEvent.blur(input);
  };

  it("저장하지 않은 값이 있으면 다른 행을 두 번 눌러도 열지 않고 그 값을 지킨다", () => {
    const onSave = vi.fn();
    render(<Table edit={{ mode: "row", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    fireEvent.doubleClick(screen.getByText("배"));
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave).toHaveBeenCalledWith({ name: "풋사과" }, expect.objectContaining({ idx: 1 }));
  });

  it("고친 값이 없으면 다른 행을 두 번 눌러 바로 옮겨 간다", () => {
    render(<Table edit={{ mode: "row", onSave: () => {} }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    // 다른 행을 누르면 초점이 먼저 칸을 벗어난다 — 고친 것은 없다
    fireEvent.blur(screen.getByDisplayValue("사과"));
    fireEvent.doubleClick(screen.getByText("배"));
    expect(screen.getByDisplayValue("배")).toBeTruthy();
    expect(screen.getByText("사과")).toBeTruthy();
  });

  it("고치던 행이 목록에서 사라졌으면 다른 행을 열 수 있다", () => {
    const edit = { mode: "row", onSave: () => {} } as const;
    const view = render(<Table edit={edit} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    view.rerender(<Table edit={edit} rows={makeRows().slice(1)} />);
    fireEvent.doubleClick(screen.getByText("배"));
    expect(screen.getByDisplayValue("배")).toBeTruthy();
  });

  it("앞 행의 저장이 늦게 끝나도 그사이 연 행에서 치던 값을 지킨다", async () => {
    let finish!: () => void;
    render(<Table edit={{ mode: "row", onSave: () => new Promise<void>((done) => { finish = done; }) }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    fireEvent.keyDown(screen.getByDisplayValue("풋사과"), { key: "Escape" });
    fireEvent.doubleClick(screen.getByText("배"));
    type("배", "돌배");
    await act(async () => { finish(); });
    expect(screen.getByDisplayValue("돌배")).toBeTruthy();
  });

  it("저장을 기다리는 동안 같은 행에서 더 고친 값도 지키고, 더 고친 것이 없으면 닫는다", async () => {
    const finish: Array<() => void> = [];
    const onSave = vi.fn((_patch: Partial<Row>, _row: Row) => new Promise<void>((done) => { finish.push(done); }));
    render(<Table edit={{ mode: "row", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    type("3", "9");
    await act(async () => { finish[0]!(); });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave.mock.calls[1]![0]).toEqual({ name: "풋사과", qty: 9 });
    await act(async () => { finish[1]!(); });
    expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
  });

  it("저장을 기다리는 동안 치고 있던 글도 지킨다 — 칸을 아직 벗어나지 않았어도", async () => {
    let finish!: () => void;
    render(<Table edit={{ mode: "row", onSave: () => new Promise<void>((done) => { finish = done; }) }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    fireEvent.input(screen.getByDisplayValue("3"), { target: { value: "9" } });
    await act(async () => { finish(); });
    expect(screen.getByDisplayValue("9")).toBeTruthy();
  });

  it("저장을 기다리는 동안 원래 값으로 되돌린 것도 다음 '저장' 이 넘긴다 — 표가 새 자료를 받았든 아니든", async () => {
    for (const refetched of [true, false]) {
      let finish!: () => void;
      const onSave = vi.fn((_patch: Partial<Row>, _row: Row) => new Promise<void>((done) => { finish = done; }));
      const edit = { mode: "row", onSave } as const;
      const view = render(<Table edit={edit} />);
      fireEvent.click(button(rowOf("사과"), "수정"));
      type("3", "9");
      fireEvent.click(screen.getByRole("button", { name: "저장" }));
      type("9", "3");
      if (refetched) view.rerender(<Table edit={edit} rows={makeRows().map((row) => (row.idx === 1 ? { ...row, qty: 9 } : row))} />);
      await act(async () => { finish(); });
      fireEvent.click(screen.getByRole("button", { name: "저장" }));
      expect(onSave.mock.calls.map(([patch]) => patch)).toEqual([{ qty: 9 }, { qty: 3 }]);
      view.unmount();
    }
  });

  it("고치던 칸을 남이 먼저 바꿨으면 '저장' 이 고치기 시작한 행을 넘기고, 다른 칸만 바뀌었거나 제 저장이 돌아온 것이면 새 행을 넘긴다", async () => {
    type Versioned = Row & { version: number };
    const at = (version: number, over: Partial<Row> = {}) => [{ ...makeRows()[0]!, ...over, version }];
    const finish: Array<[() => void, (error: Error) => void]> = [];
    const onSave = vi.fn((_patch: Partial<Row>, _row: Row) => new Promise<void>((...done) => { finish.push(done); }));
    const edit = { mode: "row", onSave } as const;
    const view = render(<Table edit={edit} rows={at(1)} />);
    const refetch = (rows: Versioned[]) => view.rerender(<Table edit={edit} rows={rows} />);
    const save = () => {
      fireEvent.click(screen.getByRole("button", { name: "저장" }));
      return [onSave.mock.lastCall![0], (onSave.mock.lastCall![1] as Versioned).version];
    };
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    refetch(at(2, { qty: 4 }));
    expect(save()).toEqual([{ name: "풋사과" }, 2]);
    // 기다리는 동안 더 고치고, 제 저장이 돌아온다
    type("4", "9");
    refetch(at(3, { qty: 4, name: "풋사과" }));
    await act(async () => { finish[0]![0](); });
    expect(save()).toEqual([{ qty: 9 }, 3]);
    // 남이 수량을 먼저 바꿔 거절됐다 — 다시 눌러도 남의 값을 덮지 않는다
    refetch(at(4, { qty: 5, name: "풋사과" }));
    await act(async () => { finish[1]![1](new Error("다른 사람이 먼저 고쳤습니다")); });
    expect(save()).toEqual([{ qty: 9 }, 3]);
  });

  it("저장을 기다리는 동안 고친 다른 칸을 남이 바꿨으면, 저장이 끝난 뒤에도 고치기 시작한 행을 넘긴다", async () => {
    const at = (version: number, over: Partial<Row> = {}) => [{ ...makeRows()[0]!, ...over, version }];
    let finish!: () => void;
    const onSave = vi.fn((_patch: Partial<Row>, _row: Row) => new Promise<void>((done) => { finish = done; }));
    const edit = { mode: "row", onSave } as const;
    const view = render(<Table edit={edit} rows={at(1)} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    type("3", "9");
    view.rerender(<Table edit={edit} rows={at(3, { name: "풋사과", qty: 5 })} />);
    await act(async () => { finish(); });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave.mock.lastCall).toEqual([expect.objectContaining({ qty: 9 }), expect.objectContaining({ version: 1 })]);
  });

  it("앞 행의 저장이 먼저 끝나도 뒤 행의 저장은 잠긴 채다 — 같은 값을 두 번 보내지 않는다", async () => {
    const finish: Array<() => void> = [];
    const onSave = vi.fn(() => new Promise<void>((done) => { finish.push(done); }));
    render(<Table edit={{ mode: "row", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    type("사과", "풋사과");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    fireEvent.keyDown(screen.getByDisplayValue("풋사과"), { key: "Escape" });
    fireEvent.doubleClick(screen.getByText("배"));
    type("배", "돌배");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await act(async () => { finish[0]!(); });
    expect((screen.getByRole("button", { name: "저장 중…" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { finish[1]!(); });
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: /저장/ })).toBeNull();
  });

  it("고치던 행이 다른 쪽에 있으면 이 쪽의 행을 열지 않고, 그 쪽이 없어졌으면 연다", () => {
    const edit = { mode: "row", onSave: () => {} } as const;
    const fruits = ["사과", "배", "감"].map((name, i) => ({ ...makeRows()[0]!, idx: i + 1, name }));
    function Paged({ rows }: { rows: Row[] }) {
      return <KokoTable table={useKokoTable<Row>({ rows, columns, initial: { pageSize: 2, page: 1 }, edit })} />;
    }
    const view = render(<Paged rows={fruits} />);
    fireEvent.click(button(rowOf("감"), "수정"));
    type("감", "단감");
    fireEvent.click(screen.getByLabelText("이전 페이지"));
    fireEvent.doubleClick(screen.getByText("배"));
    expect(screen.queryByDisplayValue("배")).toBeNull();
    fireEvent.click(screen.getByLabelText("다음 페이지"));
    expect(screen.getByDisplayValue("단감")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("이전 페이지"));
    view.rerender(<Paged rows={fruits.slice(0, 2)} />);
    fireEvent.doubleClick(screen.getByText("배"));
    expect(screen.getByDisplayValue("배")).toBeTruthy();
  });
});

describe("onSave 만 준 칸 편집", () => {
  const openCell = (text: string) => {
    fireEvent.doubleClick(screen.getByText(text));
    return screen.getByDisplayValue(text);
  };

  it("고친 칸 하나를 onSave(patch, row) 로 넘기고 원본 행은 건드리지 않는다", () => {
    const onSave = vi.fn();
    const rows = makeRows();
    render(<Table edit={{ onSave }} rows={rows} />);
    const input = openCell("가게");
    fireEvent.change(input, { target: { value: "상점" } });
    fireEvent.blur(input);
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ customer: { name: "상점" } }, expect.objectContaining({ idx: 1 }));
    expect(rows[0]!.customer.name).toBe("가게");
  });

  it("거부되면 값을 되돌리고 칸에 까닭을 단다", async () => {
    render(<Table edit={{ onSave: () => Promise.reject(new Error("이미 있는 이름입니다")) }} />);
    const input = openCell("사과");
    fireEvent.change(input, { target: { value: "배" } });
    await act(async () => { fireEvent.blur(input); });
    expect(screen.getByText("사과").closest("td")!.title).toBe("이미 있는 이름입니다");
  });

  it("onCommit 이 있으면 그것만 부른다", () => {
    const onSave = vi.fn();
    const onCommit = vi.fn();
    render(<Table edit={{ onSave, onCommit }} />);
    const input = openCell("사과");
    fireEvent.change(input, { target: { value: "풋사과" } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("편집 창의 취소", () => {
  const open = (edit: KokoTableOptions<Row>["edit"]) => {
    render(<Table edit={{ mode: "modal", ...edit }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    return screen.getByRole("dialog");
  };

  it("'취소' 와 Escape 는 onCancel 을 그 행으로 부른다", () => {
    const onCancel = vi.fn();
    fireEvent.click(button(open({ onSave: () => {}, onCancel }), "취소"));
    expect(onCancel).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ idx: 1 }));
    fireEvent.click(button(rowOf("배"), "수정"));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).toHaveBeenLastCalledWith(expect.objectContaining({ idx: 2 }));
  });

  it("저장했거나 바꾼 것이 없으면 부르지 않는다", () => {
    const onCancel = vi.fn();
    fireEvent.click(button(open({ onSave: () => {}, onCancel }), "저장"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe("행 id 가 순번인 표의 row 방식 저장", () => {
  interface Bare { id?: number; code: string; name: string }
  const bareColumns = defineColumns<Bare>([
    { type: "text", key: "code", header: "코드" },
    { type: "text", key: "name", header: "품명", edit: true },
  ]);
  const makeBare = (): Bare[] => ["사과", "배", "감", "귤"].map((name, i) => ({ code: `c${i}`, name }));

  function BareTable({ rows, onSave, rowId }: { rows: Bare[]; onSave: (patch: Partial<Bare>, row: Bare) => void; rowId?: (row: Bare) => string }) {
    const table = useKokoTable<Bare>({ rows, columns: bareColumns, rowId, initial: { pageSize: 2 }, edit: { mode: "row", onSave } });
    return <KokoTable table={table} />;
  }
  /** 첫 행(c0)을 열어 이름을 고친다 */
  const editFirst = () => {
    fireEvent.click(button(rowOf("사과"), "수정"));
    const input = screen.getByDisplayValue("사과");
    fireEvent.change(input, { target: { value: "풋사과" } });
    fireEvent.blur(input);
  };

  it.each([
    ["쪽을 넘기면", () => fireEvent.click(screen.getByLabelText("다음 페이지"))],
    ["정렬하면", () => { for (let i = 0; i < 2; i += 1) fireEvent.click(screen.getByRole("button", { name: "코드" })); }],
  ])("%s 그 자리에 온 다른 기록에 저장하지 않는다", (_when, move) => {
    const onSave = vi.fn();
    render(<BareTable rows={makeBare()} onSave={onSave} />);
    editFirst();
    move();
    expect(screen.queryByText("c0")).toBeNull();
    for (const save of screen.queryAllByRole("button", { name: "저장" })) fireEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByDisplayValue("풋사과")).toBeNull();
  });

  it.each([
    ["그 자리에 온 기록의 id 가 마침 같은 순번이어도", (): Bare[] => makeBare().map((row, i) => (i === 2 ? { ...row, id: 0 } : row))],
    ["다음 쪽의 기록이 글자까지 똑같아도", (): Bare[] => makeBare().map((row, i) => (i === 2 ? { code: "c0", name: "사과" } : row))],
  ])("%s 다른 기록에 저장하지 않는다", (_when, make) => {
    const onSave = vi.fn();
    render(<BareTable rows={make()} onSave={onSave} />);
    editFirst();
    fireEvent.click(screen.getByLabelText("다음 페이지"));
    expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
    expect(screen.queryByDisplayValue("풋사과")).toBeNull();
  });

  it("앱이 준 rowId 가 마침 순번과 같아도, 다시 받은 같은 기록에서 치던 값을 지킨다", () => {
    const numbered = (last: string) => makeBare().map((row, i) => ({ ...row, code: String(i), maker: last }));
    const byCode = (row: Bare) => row.code;
    const view = render(<BareTable rows={numbered("가")} onSave={() => {}} rowId={byCode} />);
    editFirst();
    view.rerender(<BareTable rows={numbered("나")} onSave={() => {}} rowId={byCode} />);
    expect(screen.getByDisplayValue("풋사과")).toBeTruthy();
  });

  it("같은 기록이 새 객체로 다시 오면 치던 값을 지킨다", () => {
    const onSave = vi.fn();
    const view = render(<BareTable rows={makeBare()} onSave={onSave} />);
    editFirst();
    view.rerender(<BareTable rows={makeBare()} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave).toHaveBeenCalledWith({ name: "풋사과" }, expect.objectContaining({ code: "c0" }));
  });
});

describe("행 id 가 순번인 표의 칸마다 저장", () => {
  interface Memo { code: string; name: string; memo: string; due: string; at: number; big?: bigint }
  const memoColumns = defineColumns<Memo>([
    { type: "text", key: "code", header: "코드" },
    { type: "text", key: "name", header: "품명", edit: true },
    { type: "text", key: "memo", header: "메모", edit: true },
    { type: "date", key: "due", header: "납기", edit: true },
  ]);
  const memoRow = (code: string, over: Partial<Memo> = {}): Memo => ({ code, name: `품명 ${code}`, memo: "", due: "", at: 0, ...over });
  const old = () => [memoRow("c0"), memoRow("c1")];
  type Edit = NonNullable<KokoTableOptions<Memo>["edit"]>;

  function MemoTable({ rows, edit }: { rows: Memo[]; edit: Edit }) {
    const table = useKokoTable<Memo>({ rows, columns: memoColumns, edit });
    return <KokoTable table={table} />;
  }
  /** 첫 줄의 칸 */
  const cell = (columnId: string) => document.querySelector<HTMLElement>(`[data-row-id="0"] [data-column-id="${columnId}"]`)!;
  const input = (columnId: string) => cell(columnId).querySelector("input");
  const type = (columnId: string, text: string) => fireEvent.change(input(columnId)!, { target: { value: text } });
  /** 확정한 것을 `[코드, 열, 값]` 으로 모으는 표 */
  const setup = (edit: Edit, rows = old()) => {
    const saved: unknown[] = [];
    const all: Edit = { ...edit, onCommit: (value, row, columnId) => { saved.push([row.code, columnId, value]); } };
    const view = render(<MemoTable rows={rows} edit={all} />);
    if (edit.mode === "row") fireEvent.doubleClick(cell("code"));
    return { saved, refetch: (rows: Memo[]) => view.rerender(<MemoTable rows={rows} edit={all} />) };
  };
  const ways: Array<[string, Edit]> = [["칸 편집", {}], ["늘 떠 있는 입력", { activate: "always" }], ["줄 편집", { mode: "row" }]];
  const open = (edit: Edit, columnId: string) => { if (!input(columnId)) fireEvent.doubleClick(cell(columnId)); expect(input(columnId), JSON.stringify(edit)).toBeTruthy(); };

  describe.each(ways)("%s", (_way, edit) => {
    it.each([["memo", "치던 글"], ["due", "2026-01-02"]])("그 자리에 다른 기록이 오면 %s 칸에 치던 글을 그 기록에 저장하지 않는다", (columnId, text) => {
      const { saved, refetch } = setup(edit);
      open(edit, columnId);
      type(columnId, text);
      refetch([memoRow("new"), ...old()]);
      expect(cell("code").textContent).toBe("new");
      expect(input(columnId)?.value ?? "").toBe("");
      expect(!!input(columnId)).toBe(edit.activate === "always");
      if (input(columnId)) fireEvent.blur(input(columnId)!);
      expect(saved).toEqual([]);
    });

    it("같은 기록이 다시 오거나 앞 칸의 저장이 자료에 돌아와도 치던 글을 지킨다", () => {
      const { saved, refetch } = setup(edit);
      open(edit, "name");
      type("name", "새 품명");
      fireEvent.blur(input("name")!);
      open(edit, "memo");
      type("memo", "치던 글");
      refetch(old());
      refetch([memoRow("c0", { name: "새 품명" }), memoRow("c1")]);
      expect(input("memo")!.value).toBe("치던 글");
      fireEvent.blur(input("memo")!);
      expect(saved).toEqual([["c0", "name", "새 품명"], ["c0", "memo", "치던 글"]]);
    });

    it.each([
      ["끼어들어도", [memoRow("new"), memoRow("c0", { name: "새 품명", at: 1 }), memoRow("c1")]],
      ["지워진 자리로 올라와도", [memoRow("c1")]],
    ])("앞 칸을 저장한 뒤에 다른 기록이 %s 가려낸다", (_when, rows) => {
      const { saved, refetch } = setup(edit);
      open(edit, "name");
      type("name", "새 품명");
      fireEvent.blur(input("name")!);
      open(edit, "memo");
      type("memo", "치던 글");
      refetch(rows);
      expect(input("memo")?.value ?? "").toBe("");
      if (input("memo")) fireEvent.blur(input("memo")!);
      expect(saved).toEqual([["c0", "name", "새 품명"]]);
    });

    /** 첫 줄의 품명을 저장하고 메모를 치는 중 */
    const saveNameThenType = (name: string, rows?: Memo[]) => {
      const view = setup(edit, rows);
      open(edit, "name");
      type("name", name);
      fireEvent.blur(input("name")!);
      open(edit, "memo");
      type("memo", "치던 글");
      return view;
    };

    it.each([["memo", "치던 글"], ["due", "2026-01-02"]])("목록이 잠깐 비었다가 다른 기록이 와도 %s 칸에 치던 글을 넘기지 않는다", (columnId, text) => {
      const { saved, refetch } = setup(edit);
      open(edit, columnId);
      type(columnId, text);
      refetch([]);
      refetch([memoRow("new"), ...old()]);
      expect(input(columnId)?.value ?? "").toBe("");
      // 다른 칸을 열면 남은 글이 확정된다 — 남아 있지 않아야 한다
      fireEvent.doubleClick(document.querySelector('[data-row-id="1"] [data-column-id="name"]')!);
      if (input(columnId)) fireEvent.blur(input(columnId)!);
      expect(saved).toEqual([]);
    });

    it("목록이 잠깐 비었다가 같은 기록이 오면 치던 글을 지킨다", () => {
      const { refetch } = setup(edit);
      open(edit, "memo");
      type("memo", "치던 글");
      refetch([]);
      refetch(old());
      expect(input("memo")!.value).toBe("치던 글");
    });

    it.each([
      ["고친 기록이 지워지고 다음 줄이 올라오면", [memoRow("c1", { name: "공통" })]],
      ["새 기록이 끼어들고 고친 기록은 시각까지 바뀌었으면", [memoRow("new", { name: "공통" }), memoRow("c0", { name: "공통", at: 1 }), memoRow("c1", { name: "공통" })]],
      ["마지막 줄이던 기록이 지워지고 다음 쪽의 기록이 오면", [memoRow("next", { name: "공통" })], [memoRow("c0")]],
    ])("저장한 값이 다른 기록에도 있을 때 %s 그 기록에 저장하지 않는다", (_when, rows, first = [memoRow("c0"), memoRow("c1", { name: "공통" })]) => {
      const { saved, refetch } = saveNameThenType("공통", first);
      refetch(rows);
      expect(input("memo")?.value ?? "").toBe("");
      if (input("memo")) fireEvent.blur(input("memo")!);
      expect(saved).toEqual([["c0", "name", "공통"]]);
    });

    it("저장한 칸만 다른 기록이 와도 저장한 값이 아니면 그 기록에 저장하지 않는다", () => {
      const same = (name: string) => [memoRow("c0", { name }), memoRow("c1")];
      const { saved, refetch } = saveNameThenType("새 품명", same("앞 품명"));
      refetch(same("남의 품명"));
      expect(input("memo")?.value ?? "").toBe("");
      if (input("memo")) fireEvent.blur(input("memo")!);
      expect(saved).toEqual([["c0", "name", "새 품명"]]);
    });

    it("저장한 값이 같아도 다른 칸까지 바뀐 기록에는 저장하지 않는다 — 앞뒤 행이 그대로여도", () => {
      const { saved, refetch } = saveNameThenType("공통");
      refetch([memoRow("other", { name: "공통" }), memoRow("c1")]);
      expect(input("memo")?.value ?? "").toBe("");
      if (input("memo")) fireEvent.blur(input("memo")!);
      expect(saved).toEqual([["c0", "name", "공통"]]);
    });

    it("저장한 값을 서버가 다듬어 돌려줘도 치던 글을 지킨다", () => {
      const { saved, refetch } = saveNameThenType("새 품명 ");
      refetch([memoRow("c0", { name: "새 품명" }), memoRow("c1")]);
      fireEvent.blur(input("memo")!);
      expect(saved.at(-1)).toEqual(["c0", "memo", "치던 글"]);
    });

    it("행에 BigInt 가 있어도 같은 기록이면 치던 글을 지킨다", () => {
      const rows = (name?: string) => [memoRow("c0", { big: 1n, ...(name ? { name } : {}) }), memoRow("c1", { big: 2n })];
      const { refetch } = saveNameThenType("새 품명", rows());
      refetch(rows());
      refetch(rows("새 품명"));
      expect(input("memo")!.value).toBe("치던 글");
    });
  });

  // 나머지 기록은 같은 객체로 온다 — 행 모델이 행 객체를 미루거나 다시 써도 그 자리의 기록으로 가린다
  describe.each(ways)("세 줄 가운데 가운뎃줄을 치는 중 — %s", (_way, edit) => {
    const [a, b, c] = [memoRow("a"), memoRow("b"), memoRow("c")] as const;
    it.each<[string, Memo[], unknown[]]>([
      ["맨 위에 새 기록이 끼면 버린다", [memoRow("new"), a, b, c], []],
      ["그 자리의 기록만 다른 것으로 바뀌면 버린다", [a, memoRow("other"), c], []],
      ["다른 자리의 기록만 바뀌면 제 기록에 저장한다", [a, b, memoRow("c", { name: "새 품명" })], [["b", "memo", "치던 글"]]],
    ])("%s", (_when, next, expected) => {
      const saved: unknown[] = [];
      const all: Edit = { ...edit, onCommit: (value, row, columnId) => { saved.push([row.code, columnId, value]); } };
      const at = (columnId: string) => document.querySelector<HTMLElement>(`[data-row-id="1"] [data-column-id="${columnId}"]`)!;
      const memo = () => at("memo").querySelector("input");
      const view = render(<MemoTable rows={[a, b, c]} edit={all} />);
      if (!memo()) fireEvent.doubleClick(at("memo"));
      fireEvent.change(memo()!, { target: { value: "치던 글" } });
      view.rerender(<MemoTable rows={next} edit={all} />);
      expect(at("code").textContent).toBe(next[1]!.code);
      expect(memo()?.value ?? "").toBe(expected.length > 0 ? "치던 글" : "");
      if (memo()) fireEvent.blur(memo()!);
      expect(saved).toEqual(expected);
    });
  });

  it("앞 기록에 저장한 값은 그 자리에 온 다른 기록의 줄 편집에 이어지지 않는다", () => {
    const onSave = vi.fn();
    const one = (code: string, name: string) => [memoRow(code, { name }), memoRow("z")];
    const view = render(<MemoTable rows={one("a", "가")} edit={{ mode: "row", actions: true, onCommit: () => {} }} />);
    const start = (columnId: string, text: string) => {
      fireEvent.click(button(cell("code").closest("tr")!, "수정"));
      type(columnId, text);
      fireEvent.blur(input(columnId)!);
    };
    start("name", "공통");
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    view.rerender(<MemoTable rows={one("b", "나")} edit={{ mode: "row", onSave }} />);
    start("memo", "나의 메모");
    view.rerender(<MemoTable rows={one("c", "공통")} edit={{ mode: "row", onSave }} />);
    for (const save of screen.queryAllByRole("button", { name: "저장" })) fireEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("콜백 없는 표에서 정렬된 열을 고쳐 줄이 밀리면, 치던 글을 밀려온 기록에 쓰지 않는다", () => {
    const rows = [memoRow("a", { name: "가" }), memoRow("b", { name: "나" }), memoRow("c", { name: "다" })];
    function Sorted() {
      const table = useKokoTable<Memo>({ rows, columns: memoColumns, edit: { activate: "always" }, initial: { sort: "name" } });
      return <KokoTable table={table} />;
    }
    render(<Sorted />);
    const at = (row: number, columnId: string) => document.querySelector<HTMLInputElement>(`[data-row-id="${row}"] [data-column-id="${columnId}"] input`)!;
    fireEvent.change(at(0, "name"), { target: { value: "하" } });
    // 다른 칸에 치기 시작하면 남아 있던 품명이 확정되고 줄이 다시 정렬된다
    fireEvent.change(at(1, "memo"), { target: { value: "나의 메모" } });
    fireEvent.blur(at(1, "memo"));
    expect(rows.map((row) => [row.name, row.memo])).toEqual([["하", ""], ["나", ""], ["다", ""]]);
  });
});

describe("기본 편집 창", () => {
  it("modal 방식의 '수정' 은 열 선언으로 만든 창을 연다 — 라벨마다 입력 하나", () => {
    render(<Table edit={{ mode: "modal", onSave: () => {} }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("품명")).toBeTruthy();
    expect((within(dialog).getByLabelText("품명") as HTMLInputElement).value).toBe("사과");
    expect((within(dialog).getByLabelText("수량") as HTMLInputElement).value).toBe("3");
    expect((within(dialog).getByLabelText("거래처") as HTMLInputElement).value).toBe("가게");
    // 편집이 꺼진 열은 창에 없다
    expect(within(dialog).queryByText("번호")).toBeNull();
  });

  it("행을 두 번 눌러도 같은 창이 열린다(앱이 renderEditDialog 를 주지 않았을 때)", () => {
    render(<Table edit={{ mode: "modal" }} />);
    fireEvent.doubleClick(screen.getByText("사과"));
    expect(within(screen.getByRole("dialog")).getByLabelText("품명")).toBeTruthy();
  });

  it("'저장' 은 바뀐 칸만, 점 경로 열은 중첩해서 onSave 로 넘긴다", () => {
    const onSave = vi.fn();
    render(<Table edit={{ mode: "modal", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const dialog = screen.getByRole("dialog");
    const qty = within(dialog).getByLabelText("수량");
    fireEvent.change(qty, { target: { value: "7" } });
    fireEvent.blur(qty);
    const customer = within(dialog).getByLabelText("거래처");
    fireEvent.change(customer, { target: { value: "마트" } });
    fireEvent.blur(customer);
    fireEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    expect(onSave).toHaveBeenCalledWith({ qty: 7, customer: { name: "마트" } }, expect.objectContaining({ idx: 1 }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("onSave 가 없으면 바뀐 칸마다 onCommit 을 부른다 — 칸 편집과 같은 확정", () => {
    const onCommit = vi.fn();
    render(<Table edit={{ mode: "modal", onCommit, actions: true }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText("품명");
    fireEvent.change(name, { target: { value: "풋사과" } });
    fireEvent.blur(name);
    fireEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("풋사과", expect.objectContaining({ idx: 1 }), "name");
  });

  it("저장을 기다리는 동안 단추를 막고, 거부되면 창에 오류를 남긴다", async () => {
    let reject!: (error: Error) => void;
    const onSave = vi.fn(() => new Promise((_, fail) => { reject = fail; }));
    render(<Table edit={{ mode: "modal", onSave }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText("품명");
    fireEvent.change(name, { target: { value: "풋사과" } });
    fireEvent.blur(name);
    fireEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    expect((within(dialog).getByRole("button", { name: "저장 중…" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { reject(new Error("서버 오류")); });
    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toBe("서버 오류");
  });
});

describe("새 행 · 삭제", () => {
  it("onCreate 가 있으면 표 위 '추가' 가 빈 창을 열고, 입력한 칸만 넘긴다", () => {
    const onCreate = vi.fn();
    render(<Table edit={{ onCreate }} />);
    fireEvent.click(screen.getByRole("button", { name: "추가" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("새로 추가")).toBeTruthy();
    const name = within(dialog).getByLabelText("품명") as HTMLInputElement;
    expect(name.value).toBe("");
    fireEvent.change(name, { target: { value: "귤" } });
    fireEvent.blur(name);
    fireEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    expect(onCreate).toHaveBeenCalledWith({ name: "귤" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("임베드 표에는 '추가' 가 없다", () => {
    function Embedded() {
      const table = useKokoTable<Row>({ rows: makeRows(), columns, embed: true, edit: { onCreate: () => {} } } as KokoTableOptions<Row>);
      return <KokoTable table={table} />;
    }
    render(<Embedded />);
    expect(screen.queryByRole("button", { name: "추가" })).toBeNull();
  });

  it("'취소' 하면 초점이 그 행의 '수정' 으로 돌아온다", () => {
    render(<Table edit={{ mode: "row", onSave: () => {} }} />);
    fireEvent.click(button(rowOf("사과"), "수정"));
    const row = screen.getByDisplayValue("사과").closest("tr") as HTMLElement;
    act(() => { button(row, "취소").focus(); });
    fireEvent.click(button(row, "취소"));
    expect(document.activeElement).toBe(button(rowOf("사과"), "수정"));
  });

  it("'삭제' 는 확인 창을 거쳐 onDelete(row) 를 부른다", () => {
    const onDelete = vi.fn();
    render(<Table edit={{ onDelete }} />);
    fireEvent.click(button(rowOf("배"), "삭제"));
    const dialog = screen.getByRole("dialog");
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "삭제" }));
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ idx: 2 }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("지운 행은 선택에서 빠진다 — 지우지 못했으면 고른 채로 둔다", async () => {
    let table!: KokoTableInstance<Row>;
    let answer!: { resolve: () => void; reject: (error: Error) => void };
    // 서버 모드 — 표는 어느 행이 지워졌는지 자료만 보고는 모른다
    function Server() {
      table = useKokoTable<Row>({
        getRows: async () => ({ rows: makeRows(), total: 2 }), columns, select: true,
        edit: { onDelete: () => new Promise<void>((resolve, reject) => { answer = { resolve, reject }; }) },
      });
      return <KokoTable table={table} />;
    }
    render(<Server />);
    await screen.findByText("배");
    act(() => table.selection.set(["1", "2"]));
    const remove = () => {
      fireEvent.click(button(rowOf("배"), "삭제"));
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "삭제" }));
    };
    remove();
    await act(async () => { answer.reject(new Error("지울 수 없음")); });
    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toBe("지울 수 없음");
    expect(table.selection.ids).toEqual(["1", "2"]);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "취소" }));
    remove();
    await act(async () => { answer.resolve(); });
    expect(table.selection.ids).toEqual(["1"]);
  });

  /** 지우기의 답을 쥔 서버 모드 표 — 화면 단추 대신 편집 상태(`deleteRow`)를 바로 부른다 */
  function setupDelete(options: Partial<KokoTableOptions<Row>>, onDelete?: () => void) {
    const answers: Array<() => void> = [];
    const { result } = renderHook(() => {
      const table = useKokoTable<Row>({
        getRows: async ({ pagination }) => ({ rows: makeRows().slice(pagination?.pageIndex ?? 0, (pagination?.pageIndex ?? 0) + (pagination?.pageSize ?? 2)), total: 2 }),
        columns, select: true, ...options,
      } as KokoTableOptions<Row>);
      const editing = useTableEditing({ table: table.tanstack, editing: { onDelete: onDelete ? () => onDelete() : () => new Promise<void>((resolve) => { answers.push(resolve); }) } });
      return { table, editing };
    });
    const start = (index: number) => { void result.current.editing.deleteRow(result.current.table.tanstack.getRowModel().rows[index]!); };
    return { result, answers, start, loaded: (count: number) => waitFor(() => expect(result.current.table.tanstack.getRowModel().rows).toHaveLength(count)) };
  }

  it("onSelectedChange 만 준 표에서 두 삭제가 한꺼번에 끝나도 둘 다 빠진다", async () => {
    const changed: string[][] = [];
    const { result, answers, start, loaded } = setupDelete({ select: { onSelectedChange: (ids) => { changed.push(ids); } } });
    await loaded(2);
    act(() => result.current.table.selection.set(["1", "2"]));
    start(0);
    start(1);
    await act(async () => { for (const answer of answers) answer(); });
    expect(result.current.table.selection.ids).toEqual([]);
    expect(changed).toEqual([["1", "2"], ["2"], []]);
  });

  it("onDelete 안에서 선택을 비우면 빈 채로 둔다", async () => {
    const changed: string[][] = [];
    const { result, start, loaded } = setupDelete(
      { select: { onSelectedChange: (ids) => { changed.push(ids); } } }, () => result.current.table.selection.clear(),
    );
    await loaded(2);
    act(() => result.current.table.selection.set(["1", "2"]));
    act(() => start(0));
    expect(changed).toEqual([["1", "2"], []]);
    expect(result.current.table.selection.ids).toEqual([]);
  });

  it("행 id 가 순번이면, 지우기를 기다리는 동안 다른 쪽에서 고른 같은 순번의 행은 고른 채로 둔다", async () => {
    const { result, answers, start, loaded } = setupDelete({ rowId: (_row, index) => String(index), initial: { pageSize: 1 } });
    await loaded(1);
    start(0);
    act(() => result.current.table.page.set({ index: 1 }));
    await waitFor(() => expect(result.current.table.tanstack.getRowModel().rows[0]?.original.idx).toBe(2));
    act(() => result.current.table.selection.set(["0"]));
    await act(async () => { answers[0]!(); });
    expect(result.current.table.selection.ids).toEqual(["0"]);
  });

  it("확인 창의 '취소' 는 지우지 않는다", () => {
    const onDelete = vi.fn();
    render(<Table edit={{ onDelete }} />);
    fireEvent.click(button(rowOf("배"), "삭제"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "취소" }));
    expect(onDelete).not.toHaveBeenCalled();
  });
});

it("수정 단추가 없는 행 편집은 칸에서 Enter 로 열고, Esc 뒤 초점이 그 행에 남는다", () => {
  render(<Table edit={{ mode: "row", onCommit: () => {}, actions: false }} />);
  const cell = screen.getByText("사과").closest("td")!;
  cell.focus();
  expect(document.activeElement).toBe(cell);
  fireEvent.keyDown(cell, { key: "Enter" });
  const input = screen.getByDisplayValue("사과");
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByDisplayValue("사과")).toBeNull();
  expect(rowOf("사과").contains(document.activeElement)).toBe(true);
});

it("MUI 편집 창 안의 고르기 목록은 누를 수 있고, 창이 목록의 초점을 빼앗지 않는다", async () => {
  render(<KokoProvider renderer={muiRenderer}><Table edit={{ mode: "modal", onSave: () => {} }} /></KokoProvider>);
  fireEvent.click(button(rowOf("사과"), "수정"));
  fireEvent.mouseDown(within(screen.getByRole("dialog")).getByRole("combobox"));
  const option = await screen.findByRole("option", { name: "완료" });
  // 창(Radix)은 body 의 누르기를 막는다 — body 에 그려지는 목록은 스스로 받아야 한다
  expect(option.closest<HTMLElement>(".MuiMenu-root")!.style.pointerEvents).toBe("auto");
  act(() => option.focus());
  expect(document.activeElement).toBe(option);
});

describe("네 키트", () => {
  const kits: Array<[string, (children: ReactNode) => ReactNode]> = [
    ["mui", (children) => <KokoProvider renderer={muiRenderer}>{children}</KokoProvider>],
    ["shadcn", (children) => <KokoProvider renderer={shadcnRenderer}>{children}</KokoProvider>],
    ["tailwind", (children) => <KokoProvider renderer={tailwindRenderer}>{children}</KokoProvider>],
    ["mantine", (children) => <MantineProvider><KokoProvider renderer={mantineRenderer}>{children}</KokoProvider></MantineProvider>],
  ];
  it.each(kits)("%s — 행 끝 단추 · 추가 · 편집 창이 같은 뜻으로 돈다", (_kit, wrap) => {
    const onSave = vi.fn();
    const onCreate = vi.fn();
    render(<>{wrap(<Table edit={{ mode: "modal", onSave, onCreate, onDelete: () => {} }} />)}</>);
    expect(screen.getByRole("button", { name: "추가" })).toBeTruthy();
    fireEvent.click(button(rowOf("사과"), "수정"));
    const dialog = screen.getByRole("dialog");
    const name = within(dialog).getByLabelText("품명");
    fireEvent.change(name, { target: { value: "풋사과" } });
    fireEvent.blur(name);
    fireEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    expect(onSave).toHaveBeenCalledWith({ name: "풋사과" }, expect.objectContaining({ idx: 1 }));
  });
});

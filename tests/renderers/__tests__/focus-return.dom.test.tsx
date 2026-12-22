// 편집기와 창이 닫힌 뒤의 초점 — 문서로 떨어지면 키보드로 이어 갈 수 없다
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { defineColumns } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";
import { Dialog, DialogContent, DialogTitle } from "../../../packages/renderers/core/src/elements/controls";

interface Row { idx: number; name: string; status: string; day: string }
const rows: Row[] = [{ idx: 1, name: "사과", status: "대기", day: "2026-03-05" }];
const columns = defineColumns<Row>([
  { type: "text", key: "name", header: "품명", edit: true },
  { type: "text", key: "status", header: "상태", options: ["대기", "완료"], edit: { variant: "chip" } },
  { type: "date", key: "day", header: "입고일", edit: true },
]);

function Screen() {
  const table = useKokoTable<Row>({ rows, columns, rowId: (row) => String(row.idx), edit: { mode: "cell", onCommit: () => {} } });
  return <KokoTable table={table} />;
}
const cell = (id: string) => document.querySelector<HTMLElement>(`td[data-column-id="${id}"]`)!;

describe("셀 편집이 끝나면 초점이 그 셀로 돌아온다", () => {
  it.each(["Escape", "Enter"])("글자 셀 — %s", (key) => {
    render(<Screen />);
    act(() => { cell("name").focus(); });
    fireEvent.keyDown(cell("name"), { key: "Enter" });
    const input = screen.getByDisplayValue("사과");
    act(() => { input.focus(); });
    fireEvent.keyDown(input, { key });
    expect(screen.queryByDisplayValue("사과")).toBeNull();
    expect(document.activeElement).toBe(cell("name"));
  });

  it("칩 셀을 여는 Enter 는 막아 둔다 — 그대로 두면 막 열린 칩까지 눌러 바로 닫힌다", () => {
    render(<Screen />);
    act(() => { cell("status").focus(); });
    const passed = fireEvent.keyDown(cell("status"), { key: "Enter" });
    expect(passed).toBe(false);
    expect(cell("status").querySelector('[role="group"]')?.contains(document.activeElement)).toBe(true);
  });
});

describe("창이 닫히면 초점이 연 버튼으로 돌아온다", () => {
  it("적용 조건", async () => {
    render(<Screen />);
    const opener = screen.getByRole("button", { name: /적용 조건/ });
    act(() => { opener.focus(); });
    fireEvent.click(opener);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("열리며 입력칸에 초점이 가는 창(autoFocus)도 같다", async () => {
    function WithInput() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>저장</button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent><DialogTitle>이름</DialogTitle><input autoFocus aria-label="이름" /></DialogContent>
          </Dialog>
        </>
      );
    }
    render(<WithInput />);
    const opener = screen.getByRole("button", { name: "저장" });
    act(() => { opener.focus(); });
    fireEvent.click(opener);
    expect(document.activeElement).toBe(await screen.findByRole("textbox"));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});

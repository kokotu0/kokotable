// 내보내기 버튼 — 지금 쪽 · 고른 행 · 조건에 맞는 전체(all), 그리고 실패를 알리는 문구
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { defineColumns, type KokoTableOptions } from "kokotable";
import type { ExtractedTableData } from "kokotable/engine";
import { ExportButtons, KokoTable, TableRoot, useKokoTable, type ExportButtonsProps } from "#kit";

interface Row { idx: number; name: string }
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "품명" },
]);
const rows: Row[] = Array.from({ length: 12 }, (_, i) => ({ idx: i + 1, name: `품목 ${i + 1}` }));

function Table({ options, ...props }: Omit<ExportButtonsProps<unknown>, "table"> & { options?: Partial<KokoTableOptions<Row>> }) {
  const table = useKokoTable<Row>({ rows, columns, initial: { pageSize: 5 }, ...options } as KokoTableOptions<Row>);
  return <KokoTable table={table} toolbarRight={<ExportButtons label="내려받기" {...props} />} />;
}
const openMenu = () => act(() => { fireEvent.keyDown(screen.getByRole("button", { name: "내려받기" }), { key: "Enter" }); });
const item = (key: string) => document.querySelector<HTMLElement>(`[data-export="${key}"]`);

let files: Blob[] = [];
beforeEach(() => {
  files = [];
  URL.createObjectURL = vi.fn((blob: Blob) => { files.push(blob); return "blob:x"; }) as never;
  URL.revokeObjectURL = vi.fn();
  HTMLAnchorElement.prototype.click = vi.fn();
});
afterEach(() => { vi.restoreAllMocks(); });
/** 마지막으로 받은 파일의 행 수(머리 줄 빼고) — jsdom 의 Blob 에는 text() 가 없다 */
const lines = () => new Promise<number>((resolve) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split("\r\n").length - 1);
  reader.readAsText(files.at(-1)!);
});

describe("ExportButtons", () => {
  it("기본은 지금 쪽만이다 — 전체 줄은 켜야 나온다", async () => {
    render(<Table />);
    openMenu();
    expect(item("csv-all")).toBeNull();
    await act(async () => { fireEvent.click(item("csv")!); });
    expect(await lines()).toBe(5);
  });

  it("all 이면 조건에 맞는 전체를 받아 내보낸다", async () => {
    render(<Table all />);
    openMenu();
    expect(screen.getByText("지금 페이지")).toBeTruthy();
    expect(screen.getByText("조건에 맞는 전체")).toBeTruthy();
    await act(async () => { fireEvent.click(item("csv-all")!); });
    expect(await lines()).toBe(12);
  });

  it("엑셀 어댑터도 전체 행을 받는다", async () => {
    const toXlsx = vi.fn(async (_data: ExtractedTableData<unknown>) => {});
    render(<Table all adapter={{ toXlsx }} />);
    openMenu();
    await act(async () => { fireEvent.click(item("xlsx-all")!); });
    expect(toXlsx.mock.calls[0]![0].rows).toHaveLength(12);
  });

  it("전체를 받지 못하거나 변환이 실패하면 까닭을 적는다", async () => {
    const getRows = vi.fn(async (request: { pagination?: { pageSize: number } }) => {
      if (request.pagination!.pageSize > 1000) throw new Error("한 번에 1,000행까지 받을 수 있습니다");
      return { data: rows.slice(0, 5), meta: { total_count: 12 } };
    });
    render(<Table all options={{ rows: undefined, getRows } as never} />);
    await act(async () => {});
    openMenu();
    await act(async () => { fireEvent.click(item("csv-all")!); });
    expect(screen.getByRole("alert").textContent).toBe("한 번에 1,000행까지 받을 수 있습니다");
    expect(files).toHaveLength(0);
  });

  it("TableRoot 안에서도 전체를 받는다", async () => {
    function App() {
      const table = useKokoTable<Row>({ rows, columns, initial: { pageSize: 5 } });
      return <TableRoot table={table}><ExportButtons label="내려받기" all /></TableRoot>;
    }
    render(<App />);
    openMenu();
    await act(async () => { fireEvent.click(item("csv-all")!); });
    expect(await lines()).toBe(12);
  });
});

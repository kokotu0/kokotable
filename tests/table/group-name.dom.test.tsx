// 그룹 이름은 열의 cell 로 그리지만 그룹에는 행이 없다 — 옆 칸을 읽는 cell 이 빈 이름이나 틀린 이름을 만들지 않는다.
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { render } from "@testing-library/react";
import { defineColumns, type KokoTableInstance } from "kokotable";
import { KokoTable, useKokoTable } from "kokotable/table";

interface Mac { id: number; ramGB: number; ram: string; maker: { name: string; country: string } }
const MACS: Mac[] = [
  { id: 1, ramGB: 16, ram: "16GB", maker: { name: "가", country: "한국" } },
  { id: 2, ramGB: 32, ram: "32GB", maker: { name: "나", country: "한국" } },
];
type Cell = (props: { value: unknown; row: Mac; renderedValue: ReactNode }) => ReactNode;

const names = () => Array.from(document.querySelectorAll("tbody tr[data-group-depth]"), (row) => row.textContent?.replace(/\s+/g, " ").trim());

function Screen({ cell, by = "ramGB", inline }: { cell: Cell; by?: string; inline?: boolean }) {
  const columns = useMemo(() => defineColumns<Mac>([
    { type: "number", key: "ramGB", header: "RAM", group: true, ...(by === "ramGB" && { cell: { format: { unit: "GB" }, render: cell } }) },
    { type: "text", key: "maker.name", header: "제조사", group: true, ...(by === "maker.name" && { cell }) },
  ]), [cell, by]);
  const table: KokoTableInstance<Mac> = useKokoTable({ rows: MACS, columns, rowId: (row) => String(row.id), initial: { groupBy: [by] } });
  return <KokoTable table={table} {...(inline && { contentProps: { groupRowLayout: "inline" as const } })} />;
}

function Ram({ row }: { row: Mac }) { return <b>{row.ram || "—"}</b>; }
function Country({ row }: { row: Mac }) { return <b>{row.maker.country.trim()}</b>; }
function Hooked({ value }: { value: unknown }) { const [unit] = useState("기가"); return <Fragment>{String(value)}{unit}</Fragment>; }

describe("그룹 이름", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  afterEach(() => { warn.mockClear(); error.mockClear(); });

  it.each<[string, Cell]>([
    ["옆 칸이 없으면 줄표를 그리는 cell", ({ row }) => <span>{row.ram || "—"}</span>],
    ["옆 칸을 읽는 컴포넌트를 돌려주는 cell", ({ row }) => <Ram row={row} />],
    ["없는 칸 아래를 읽다 던지는 cell", ({ row }) => row.maker.name],
    ["없는 칸 아래를 읽다 던지는 컴포넌트", ({ row }) => <Country row={row} />],
    ["빈 내용을 돌려주는 cell", () => null],
  ])("%s 는 값의 글자로 보인다", (_name, cell) => {
    render(<Screen cell={cell} />);
    expect(names()).toEqual(["16GB(1)", "32GB(1)"]);
  });

  it("한 칸에 모은 그룹 줄도 같다", () => {
    render(<Screen inline cell={({ row }) => <span>{row.ram || "—"}</span>} />);
    expect(names()[0]).toContain("16GB");
  });

  it("무엇을 읽었는지 개발 콘솔에 알린다", () => {
    function Fresh() {
      const columns = useMemo(() => defineColumns<Mac>([
        { type: "number", key: "id", header: "번호", group: true, cell: ({ row }) => row.ram },
      ]), []);
      return <KokoTable table={useKokoTable({ rows: MACS, columns, initial: { groupBy: ["id"] } })} />;
    }
    render(<Fresh />);
    const said = warn.mock.calls.map(([text]) => String(text)).filter((text) => text.includes('"id" 열의 cell'));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("row.ram 칸을 읽었습니다");
  });

  it("서버가 그릴 때도 물러선다 — 없는 칸을 읽고 던진 오류의 종류를 가리지 않는다", () => {
    const cell: Cell = ({ row }) => { if (!row.ram) throw new Error("ram 이 없다"); return row.ram; };
    expect(renderToString(<Screen cell={cell} />)).toContain("16GB");
  });

  it("cell 을 바로잡으면 다시 그린다", () => {
    const view = render(<Screen cell={({ row }) => <Ram row={row} />} />);
    expect(names()[0]).toBe("16GB(1)");
    view.rerender(<Screen cell={({ value }) => <b>{String(value)} 기가</b>} />);
    expect(names()[0]).toBe("16 기가(1)");
    // 훅이 다른 cell 로 바꿔도 새로 시작한다
    view.rerender(<Screen cell={function Unit({ value }) { const [unit] = useState("단위"); return `${value}${unit}`; }} />);
    expect(names()[0]).toBe("16단위(1)");
    expect(error).not.toHaveBeenCalled();
  });

  it("묶은 값만 읽는 cell 은 그대로 그린다 — value · 자기 칸 · 점이 있는 경로 · 훅", () => {
    const shown = (cell: Cell, by?: string) => {
      const view = render(<Screen cell={cell} by={by} />);
      const result = names();
      view.unmount();
      return result;
    };
    expect(shown(({ value }) => <i>{String(value)} 기가</i>)).toEqual(["16 기가(1)", "32 기가(1)"]);
    expect(shown(({ row }) => `${row.ramGB}!`)).toEqual(["16!(1)", "32!(1)"]);
    expect(shown(({ row }) => `<${row.maker.name}>`, "maker.name")).toEqual(["<가>(1)", "<나>(1)"]);
    expect(shown(({ value }) => <Hooked value={value} />)).toEqual(["16기가(1)", "32기가(1)"]);
    expect(warn.mock.calls.filter(([text]) => String(text).includes("그룹 이름"))).toEqual([]);
  });
});

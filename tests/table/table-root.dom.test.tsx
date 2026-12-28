import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineColumns } from "kokotable";
import { HtmlTable } from "kokotable/renderers/core";
import { FilterModalButton, KokoTable, Pagination, TableContent, TableRoot, useKokoTable, useTableRoot } from "kokotable/table";

interface Row { idx: number; name: string }
const columns = defineColumns<Row>([
  { type: "number", key: "idx", header: "번호" },
  { type: "text", key: "name", header: "품명" },
]);
const A: Row[] = [{ idx: 1, name: "사과" }, { idx: 2, name: "배" }];
const B: Row[] = [{ idx: 9, name: "포도" }];

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("TableRoot — 안의 부품이 prop 없이 Root 의 표를 쓴다", () => {
  it("options 로 만든 표를 본문 · 쪽 나눔이 prop 없이 그린다", () => {
    render(
      <TableRoot options={{ key: "root-a", columns, rows: A }}>
        <main><TableContent /></main>
        <footer><Pagination /></footer>
      </TableRoot>,
    );
    expect(screen.getByText("사과")).toBeTruthy();
    expect(screen.getByText("배")).toBeTruthy();
  });

  it("넘긴 prop 이 Root 기본값을 이긴다", () => {
    function Screen() {
      const a = useKokoTable({ key: "root-b1", columns, rows: A });
      const b = useKokoTable({ key: "root-b2", columns, rows: B });
      return <TableRoot table={a}><TableContent table={b.tanstack} /></TableRoot>;
    }
    render(<Screen />);
    expect(screen.getByText("포도")).toBeTruthy();
    expect(screen.queryByText("사과")).toBeNull();
  });

  it("useTableRoot 로 표를 읽고, Root 밖에서는 던진다", () => {
    function Count() {
      const table = useTableRoot<Row>();
      return <span data-testid="count">{table.total}</span>;
    }
    render(<TableRoot options={{ key: "root-c", columns, rows: A }}><Count /></TableRoot>);
    expect(screen.getByTestId("count").textContent).toBe("2");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Count />)).toThrow(/useTableRoot\(\)/);
  });

  it("부품에 표 객체를 넘기면 Root 기본값 대신 그 표를 그린다", () => {
    function Screen() {
      const a = useKokoTable({ key: "root-e1", columns, rows: A });
      const b = useKokoTable({ key: "root-e2", columns, rows: B });
      return <TableRoot table={a}><TableContent table={b} /></TableRoot>;
    }
    render(<Screen />);
    expect(screen.getByText("포도")).toBeTruthy();
    expect(screen.queryByText("사과")).toBeNull();
  });

  it("표 객체를 받은 본문도 features 의 열 메뉴 끄기를 따른다", () => {
    function Screen({ columnMenu }: { columnMenu: boolean }) {
      const table = useKokoTable({ key: `root-menu-${columnMenu}`, columns, rows: A, features: { columnMenu } });
      return <TableContent table={table} />;
    }
    const { unmount } = render(<Screen columnMenu />);
    expect(screen.getByRole("button", { name: "품명 컬럼 메뉴" })).toBeTruthy();
    unmount();
    render(<Screen columnMenu={false} />);
    expect(screen.getByText("사과")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "품명 컬럼 메뉴" })).toBeNull();
  });

  it("Root 안의 완성 화면은 Root 기본값을 받지 않고 자기 표를 그린다", () => {
    function Screen() {
      const own = useKokoTable({ key: "root-d2", columns, rows: B });
      return (
        <TableRoot options={{ key: "root-d1", columns, rows: A }}>
          <KokoTable table={own} />
        </TableRoot>
      );
    }
    render(<Screen />);
    expect(screen.getByText("포도")).toBeTruthy();
    expect(screen.queryByText("사과")).toBeNull();
  });

  it("Root 밖에서 꼭 필요한 prop 없이 쓰면 무엇이 없는지 대며 던진다", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<TableContent />)).toThrow(/<TableContent \/>: `table` 가 없습니다 — <TableRoot> 안에 두거나/);
    expect(() => render(<Pagination />)).toThrow(/<Pagination \/>: `source` 가 없습니다/);
  });
});

describe("FilterModalButton — 다른 부품처럼 Root 안에서는 prop 없이, 밖에서는 table 로", () => {
  it("Root 안 · 밖 모두 조건 창 단추를 그린다", () => {
    function Outside() {
      const table = useKokoTable({ key: "modal-out", columns, rows: A });
      return <FilterModalButton table={table} label="밖 필터" />;
    }
    render(
      <>
        <TableRoot options={{ key: "modal-in", columns, rows: A }}><FilterModalButton label="안 필터" /></TableRoot>
        <Outside />
      </>,
    );
    expect(screen.getByText("안 필터").closest("button")).toBeTruthy();
    expect(screen.getByText("밖 필터").closest("button")).toBeTruthy();
  });
});

it("합계 줄은 제 열과 같은 쪽에 맞춘다 — 숫자는 오른쪽, 열이 정한 쪽이 있으면 그쪽", () => {
  const totals = defineColumns<Row>([
    { type: "text", key: "name", header: "품명" },
    { type: "number", key: "idx", header: "번호", total: "sum" },
    { type: "number", id: "twice", value: (row) => row.idx * 2, header: "두 배", align: "left", total: "sum" },
  ]);
  function Screen() {
    const table = useKokoTable({ key: "root-total", columns: totals, rows: A });
    return <><KokoTable table={table} /><HtmlTable table={table} /></>;
  }
  const { container } = render(<Screen />);
  const [kit, html] = Array.from(container.querySelectorAll("tfoot tr"), (row) => Array.from(row.children) as HTMLElement[]);
  expect(kit!.map((cell) => cell.textContent)).toEqual(["", "3", "6"]);
  expect(kit!.map((cell) => /text-(left|center|right)/.exec(cell.className)?.[1])).toEqual(["center", "right", "left"]);
  expect(html!.map((cell) => cell.style.textAlign)).toEqual(["center", "right", "left"]);
});

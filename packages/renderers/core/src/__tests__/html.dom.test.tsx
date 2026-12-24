import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { buildColumns } from "../../../../core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../../../core/src/columns/helper";
import { tableOptions } from "../../../../core/src/definition/types";
import { useClientTable } from "../../../../core/src/definition/useDefinition";
import { useTableInstance } from "kokotable/engine";
import { HtmlTable, RendererProvider } from "kokotable/renderers/core";

type Order = { product: string; status: string };
const helper = createColumnHelper<Order>();
const open = vi.fn();
const commit = vi.fn();
const definition = tableOptions<Order>({
  key: "orders", search: { mode: "button" },
  columns: buildColumns<Order>([
    helper.text({ key: "product", header: "상품" }).setEdit(true),
    helper.text({ key: "status", header: "상태" }),
  ]),
  row: {
    id: row => row.product, select: true, detail: { render: row => row.product + " 상세" },
    actions: [{ id: "open", label: "주문 확인", onClick: open }],
  },
  data: [{ product: "B", status: "진행" }, { product: "A", status: "대기" }],
  initial: { pagination: { pageIndex: 0, pageSize: 1 } },
  edit: { onCommit: commit },
});
function Orders({ source = definition }: { source?: typeof definition }) {
  const table = useTableInstance(useClientTable(source));
  return <RendererProvider styles={{
    columnMenu: { className: "app-menu" },
    cell: { className: "app", style: { color: "red", fontSize: 18 } },
  }}>
    <RendererProvider styles={{ cell: { className: "inner", style: { color: "blue" } } }}>
      <HtmlTable table={table}
        styles={{ cell: ({ columnId, selected }) => columnId === "product"
          ? { className: "table product", style: { color: selected ? "purple" : "black" } }
          : { className: "table", style: { color: "green" } } }} />
    </RendererProvider>
  </RendererProvider>;
}
afterEach(cleanup);

it("셀 스타일과 선택 상태, 상세, 행 작업, 쪽 이동과 정렬을 연결한다", () => {
  render(<Orders />);
  const first = screen.getByRole("cell", { name: "B" });
  expect(first.className).toContain("app inner table product");
  expect(first.style.fontSize).toBe("18px");
  expect(screen.getByRole("cell", { name: "진행" }).style.color).toBe("green");
  const row = within(first.closest("tr")!);
  fireEvent.click(row.getByRole("checkbox"));
  expect(first.style.color).toBe("purple");
  fireEvent.click(row.getByRole("button", { name: "주문 확인" }));
  expect(open.mock.calls[0]?.[0].product).toBe("B");
  fireEvent.click(row.getByRole("button", { expanded: false }));
  expect(screen.getByText("B 상세")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("다음 페이지"));
  expect(screen.getByRole("cell", { name: "A" })).toBeTruthy();
  fireEvent.click(screen.getByLabelText("이전 페이지"));
  fireEvent.keyDown(screen.getByRole("button", { name: "상품" }), { key: "Enter" });
  expect(screen.getByRole("cell", { name: "A" })).toBeTruthy();
});

it("포털로 연 메뉴도 스타일과 키보드 초점을 유지한다", () => {
  const { container } = render(<Orders />);
  const trigger = screen.getByLabelText("상품 메뉴");
  fireEvent.click(trigger);
  const menu = screen.getByRole("menu");
  expect(container.contains(menu)).toBe(false);
  expect(menu.classList.contains("app-menu")).toBe(true);
  expect(menu.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(menu, { key: "Escape" });
  expect(screen.queryByRole("menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("머리와 본문을 함께 고정하고 숨긴 열을 기본값으로 복구한다", () => {
  const { container } = render(<Orders />);
  expect(screen.getByRole("navigation").textContent).not.toContain("…");
  fireEvent.click(screen.getByLabelText("상품 메뉴"));
  fireEvent.click(screen.getByRole("menuitem", { name: "왼쪽 고정" }));
  const head = container.querySelector<HTMLElement>('th[data-column-id="product"]')!;
  const first = screen.getByRole("cell", { name: "B" });
  expect(head.style.position).toBe("sticky");
  expect(first.style.position).toBe("sticky");
  expect(head.style.left).toBe(first.style.left);
  fireEvent.click(screen.getByLabelText("상품 메뉴"));
  fireEvent.click(screen.getByRole("menuitem", { name: "숨기기" }));
  expect(screen.queryByRole("cell", { name: "B" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "기본값으로 초기화" }));
  expect(screen.getByRole("cell", { name: "B" }).style.position).not.toBe("sticky");
});

it("열 메뉴를 끈 표에는 메뉴 단추가 없다", () => {
  render(<Orders source={tableOptions<Order>({ ...definition, features: { columnMenu: false } })} />);
  expect(screen.queryByLabelText("상품 메뉴")).toBeNull();
});

it("한글을 조합하는 도중에는 검색과 셀 편집을 확정하지 않는다", async () => {
  const auto = tableOptions<Order>({ ...definition, search: { mode: "auto" } });
  render(<Orders source={auto} />);
  const text = screen.getByRole("textbox", { name: "상태" });
  fireEvent.compositionStart(text);
  fireEvent.change(text, { target: { value: "대기" } });
  fireEvent.keyDown(text, { key: "Enter" });
  expect(screen.getByRole("cell", { name: "B" })).toBeTruthy();
  fireEvent.compositionEnd(text);
  fireEvent.keyDown(text, { key: "Enter" });
  const cell = await screen.findByRole("cell", { name: "A" });
  fireEvent.doubleClick(cell);
  const edit = screen.getByLabelText("값 편집");
  fireEvent.change(edit, { target: { value: "연필" } });
  fireEvent.keyDown(edit, { key: "Enter", isComposing: true });
  expect(commit).not.toHaveBeenCalled();
  fireEvent.keyDown(edit, { key: "Enter" });
  expect(commit.mock.calls[0]?.[0]).toBe("연필");
});

it("그룹을 펼치면 그 안에 속한 주문만 보인다", () => {
  const grouped = tableOptions<Order>({ ...definition, grouping: { enabled: true, initial: ["status"] } });
  function Groups() { return <HtmlTable table={useTableInstance(useClientTable(grouped))} />; }
  const { container } = render(<Groups />);
  const toggle = container.querySelector(".koko-group-row button")!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getAllByRole("cell", { name: /^[AB]$/ })).toHaveLength(1);
});

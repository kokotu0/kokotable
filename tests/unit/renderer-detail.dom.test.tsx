import { renderers } from "./rendererKits";
import type { TableContentProps } from "../../packages/renderers/core/src/view/index";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildColumns } from "../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../packages/core/src/columns/helper";
import { tableOptions } from "../../packages/core/src/definition/types";
import { useClientTable } from "../../packages/core/src/definition/useDefinition";
import { RendererProvider } from "kokotable/renderers/core";
import { defineColumns, useKokoTable } from "kokotable";

type Item = { product: string };
const h = createColumnHelper<Item>();
const definition = tableOptions<Item>({
  key: "renderer-detail",
  columns: buildColumns<Item>([h.text({ key: "product", header: "상품" })]),
  row: { id: row => row.product, detail: { render: row => row.product } },
  data: [{ product: "수건" }],
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe.each(renderers)("$kit 상세 행과 메뉴", ({ view: { KokoTableScreen, ColumnMenu: Menu } }) => {
  it("상세 패널을 펼치면 행 상태와 앱의 행·칸 설정을 함께 적용한다", () => {
    function Orders() {
      const bundle = useClientTable(definition);
      const props = {
        detailPanelBackground: "rgb(1, 2, 3)",
        renderDetailPanel: (row, table) => row.original.product + " 상세 " + table.getRowModel().rows.length,
        getDetailPanelProps: (row, table) => ({
          row: { className: "panel-" + row.id },
          cell: { className: "columns-" + table.getVisibleLeafColumns().length },
        }),
      } satisfies Partial<TableContentProps<Item>>;
      return <RendererProvider styles={{
        detailPanel: ({ rowId, expanded }) => expanded ? { className: "open-" + rowId } : undefined,
      }}>
        <KokoTableScreen bundle={bundle} contentProps={props} />
      </RendererProvider>;
    }
    const view = render(<Orders />);
    fireEvent.click(view.getByRole("button", { name: "펼치기" }));
    const cell = view.getByText("수건 상세 1").closest("td")!;
    expect(cell.classList.contains("open-수건")).toBe(true);
    expect(cell.classList.contains("columns-" + cell.colSpan)).toBe(true);
    expect(cell.closest("tr")?.classList.contains("panel-수건")).toBe(true);
    expect(getComputedStyle(cell).backgroundColor).toBe("rgb(1, 2, 3)");
  });

  it("좌표로 열린 메뉴는 현재 옵션을 옛 이름보다 우선한다", () => {
    const current = vi.fn();
    const legacy = vi.fn();
    function Orders({ override }: { override: boolean }) {
      const { tanstack: table } = useClientTable(definition);
      return <RendererProvider components={{
        ColumnMenu: ({ anchorPosition, close }) => <button onClick={close}>{anchorPosition?.left}</button>,
      }}>
        <Menu table={table} column={table.getColumn("product")!} hideButton
          anchorPosition={{ top: 10, left: 5 }} onAnchorPositionClose={legacy}
          anchor={override ? { top: 10, left: 7 } : undefined} onAnchorClose={override ? current : undefined} />
      </RendererProvider>;
    }
    const view = render(<Orders override={false} />);
    fireEvent.click(view.getByRole("button", { name: "5" }));
    view.rerender(<Orders override />);
    fireEvent.click(view.getByRole("button", { name: "7" }));
    expect(legacy).toHaveBeenCalledTimes(1);
    expect(current).toHaveBeenCalledTimes(1);
  });
});

const publicColumns = defineColumns<Item>([{ type: "text", key: "product", header: "상품" }]);
const publicRows: Item[] = [{ product: "수건" }];

it.each(renderers)("$kit 상세 칸에 앱과 표의 클래스를 함께 적용한다", ({ view: { KokoProvider, KokoTable } }) => {
  function Orders() {
    const table = useKokoTable<Item>({
      rows: publicRows,
      columns: publicColumns,
      rowId: row => row.product,
      detail: row => row.product,
    });
    return (
      <KokoProvider
        classNames={{ detailPanelCell: "app-panel" }}
        styles={{ detailPanel: ({ rowId, expanded }) => rowId === "수건" && expanded ? { className: "provider-open" } : undefined }}
      >
        <KokoTable table={table} classNames={{ detailPanelCell: "table-panel" }} />
      </KokoProvider>
    );
  }
  const view = render(<Orders />);
  fireEvent.click(view.getByRole("button", { name: "펼치기" }));
  expect(view.container.querySelector("td.app-panel.table-panel.provider-open")?.textContent).toContain("수건");
});

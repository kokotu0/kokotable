import { renderers } from "./rendererKits";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildColumns } from "../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../packages/core/src/columns/helper";
import { tableOptions } from "../../packages/core/src/definition/types";
import { useClientTable } from "../../packages/core/src/definition/useDefinition";
import { useTableInstance } from "../../packages/core/src/options/instance";
import { HtmlTable, RendererProvider } from "kokotable/renderers/core";

type Order = { product: string; status: string };
const helper = createColumnHelper<Order>();
const definition = tableOptions<Order>({
  key: "group-row-style",
  columns: buildColumns<Order>([
    helper.text({ key: "status", header: "상태" }),
    helper.text({ key: "product", header: "상품" }),
  ]),
  data: [{ product: "수건", status: "대기" }, { product: "연필", status: "완료" }],
  row: { id: (row) => row.product },
  grouping: { enabled: true, initial: ["status"] },
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

it.each([...renderers, { kit: "HTML", view: null }])("$kit 화면에서 펼친 그룹만 모양이 바뀌고 접으면 돌아온다", ({ view }) => {
  function Groups() {
    const bundle = useClientTable(definition);
    const table = useTableInstance(bundle);
    return (
      <RendererProvider styles={{
        groupRow: ({ expanded }) => ({
          className: expanded ? "opened" : "closed",
          style: { color: expanded === undefined ? "gray" : expanded ? "blue" : "red" },
        }),
      }}>
        {view ? <view.KokoTableScreen bundle={bundle} /> : <HtmlTable table={table} />}
      </RendererProvider>
    );
  }
  const { container } = render(<Groups />);
  const state = () => Array.from(container.querySelectorAll<HTMLElement>(".koko-group-row"), (row) =>
    [row.classList.contains("opened"), row.style.color]);
  const toggle = () => fireEvent.click(container.querySelector(".koko-group-row button")!);
  const closed = [[false, "red"], [false, "red"]];
  expect(state()).toEqual(closed);
  toggle();
  expect(state()).toEqual([[true, "blue"], [false, "red"]]);
  toggle();
  expect(state()).toEqual(closed);
});

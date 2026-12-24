import { renderers } from "./rendererKits";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildColumns } from "../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../packages/core/src/columns/helper";
import { tableOptions } from "../../packages/core/src/definition/types";
import { useClientTable } from "../../packages/core/src/definition/useDefinition";

type Item = { name: string };
const h = createColumnHelper<Item>();
const definition = tableOptions<Item>({
  key: "renderer-controls",
  columns: buildColumns<Item>([h.text({ key: "name", header: "상품" })]),
  data: [{ name: "수건" }],
  row: { id: (row) => row.name },
  search: { mode: "button" },
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe.each(renderers)("$kit 검색 부품", ({ view: { FilterArea: Area, SearchField: Field, SearchBar: Bar } }) => {
  it("같은 source와 검색 상태에서 Enter로 적용하고 초기화한다", () => {
    function Controls() {
      const { search } = useClientTable(definition);
      return (
        <>
          <Area source={search} density="compact" />
          <Bar search={search} start={
            <Field search={search} label="모두 찾기" actions={<button>추가</button>} />
          } />
          <output>{search.params.globalFilter}</output>
        </>
      );
    }
    const view = render(<Controls />);
    expect(view.getByRole("group", { name: "상품" })).toBeTruthy();
    expect(view.getByRole("button", { name: "추가" })).toBeTruthy();
    const input = view.getByLabelText("모두 찾기");
    fireEvent.change(input, { target: { value: "수건" } });
    expect(view.container.querySelector("output")?.textContent).toBe("");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(view.container.querySelector("output")?.textContent).toBe("수건");
    fireEvent.click(view.getByRole("button", { name: "초기화" }));
    expect(view.container.querySelector("output")?.textContent).toBe("");
  });

  it("자동 조회에도 검색 단추를 두고 개별 콜백을 우선한다", () => {
    const onSearch = vi.fn();
    const search = { searchMode: "auto" as const, apply: vi.fn(), reset: vi.fn(), isDirty: true };
    const view = render(<Bar search={search} onSearch={onSearch} searchButton />);
    const button = view.getByRole("button", { name: "검색" });
    fireEvent.click(button);
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(search.apply).not.toHaveBeenCalled();
    view.rerender(<Bar search={search} onSearch={onSearch} searchButton disabled />);
    fireEvent.click(button);
    expect(onSearch).toHaveBeenCalledTimes(1);
  });
});

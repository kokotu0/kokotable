import { renderers } from "./rendererKits";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { textKind, type FilterField } from "kokotable/engine";
import { buildColumns } from "../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../packages/core/src/columns/helper";
import { tableOptions } from "../../packages/core/src/definition/types";
import { useClientTable } from "../../packages/core/src/definition/useDefinition";
import { useTableInstance } from "../../packages/core/src/options/instance";
import {
  HtmlTable, RendererProvider, type RendererTextInputProps,
} from "kokotable/renderers/core";

type Item = { name: string };
const h = createColumnHelper<Item>();
const definition = tableOptions<Item>({
  key: "shared-options",
  columns: buildColumns<Item>([h.text({ key: "name", header: "상품" })]),
  data: [{ name: "수건" }, { name: "연필" }],
  features: { globalFilter: true },
  row: { id: row => row.name },
  search: { mode: "auto" },
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

it.each(renderers)("$kit 바꾼 필터 구역은 같은 검색 상태 · 격자 · 식 열 구역과 기본 부품을 받는다", ({ view }) => {
  function Example() {
    const bundle = useClientTable(definition);
    const table = useTableInstance(bundle);
    return <view.KokoTableScreen bundle={bundle} filterProps={{ direction: "grid", gridCols: 3 }} components={{
      FilterArea: ({ Default, ...props }) => <section data-testid="filters">
        <output>{[props.source === bundle.search, props.direction, props.gridCols, props.children === null].join("/")}</output>
        <Default {...props} />
      </section>,
      SearchBar: ({ Default, ...props }) => <div data-testid="search-bar"><Default {...props} /></div>,
      TableContent: () => null,
      Pagination: () => <span>{bundle.mode}</span>,
    }} />;
  }
  const { container } = render(<Example />);
  // 위쪽 검색창은 검색 막대 구역에 남는다(옛 필터 슬롯은 둘을 함께 바꿨다)
  expect(screen.getByTestId("search-bar").querySelector("input")).toBeTruthy();
  expect(screen.getByTestId("filters").querySelector("[role=group]")).toBeTruthy();
  expect(screen.getByText("true/grid/3/true")).toBeTruthy();
  expect(screen.getByText("client")).toBeTruthy();
  expect(container.querySelector("table")).toBeNull();
});

it.each(renderers)("$kit 열·앱 종류·입력 방식·종류에 지정한 편집기 순서가 같다", ({ view: { FilterInput: Input } }) => {
  const field: FilterField = {
    id: "name", variant: "text", header: "상품", operator: "contains", operatorOptions: [], value: undefined,
    kind: { ...textKind, editor: () => "종류" }, onChange() {}, onOperatorChange() {},
  };
  const { container } = render(<>
    <RendererProvider filterInputs={{ text: () => "입력" }}>
      <RendererProvider filterKinds={{ text: { editor: () => "앱" } }}>
        <Input field={{ ...field, render: () => "열" }} />
        <Input field={field} />
      </RendererProvider>
      <Input field={field} />
    </RendererProvider>
    <Input field={field} />
  </>);
  // 키트 경계가 까는 <style>(Mantine)은 글자가 아니다
  const text = container.cloneNode(true) as HTMLElement;
  text.querySelectorAll("style").forEach(style => style.remove());
  expect(text.textContent).toBe("열앱입력종류");
});

it.each([...renderers, { kit: "HTML", view: null }])("$kit 교체 입력기에 문맥과 표·개별 스타일, 값·조합·확정 이벤트를 전달한다", ({ view }) => {
  const changes = vi.fn();
  function TextInput({ columnId, onValueChange, ...props }: RendererTextInputProps) {
    return <input {...props} data-testid={columnId} onChange={e => {
      changes(e.currentTarget.value);
      onValueChange(e.currentTarget.value);
    }} />;
  }
  const options = {
    components: { TextInput },
    styles: { filterInput: { className: "screen-input", style: { color: "blue" } } },
  };
  function Example() {
    const bundle = useClientTable(definition);
    const table = useTableInstance(bundle);
    return <RendererProvider styles={{ filterInput: { className: "outer", style: { fontSize: 17 } } }}>
      {view ? <view.KokoTableScreen bundle={bundle} {...options} /> : <HtmlTable table={table} {...options} />}
    </RendererProvider>;
  }
  const { container } = render(<Example />);
  const input = screen.getByTestId("name") as HTMLInputElement;
  expect(input.getAttribute("aria-label")).toBe("상품");
  expect([...input.classList]).toEqual(expect.arrayContaining(["outer", "screen-input", "koko-filter-input"]));
  // 표의 styles 가 바깥 Provider 위에 덮인다
  expect([input.style.fontSize, input.style.color]).toEqual(["17px", "blue"]);
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: "수건" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(container.querySelector("tbody")?.textContent).toContain("연필");
  fireEvent.compositionEnd(input);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(changes.mock.calls).toEqual([["수건"]]);
  expect(input.value).toBe("수건");
  expect(container.querySelector("tbody")?.textContent).not.toContain("연필");
});

it.each(renderers)("$kit Enter로 교체 편집기를 열면 행 값과 스타일을 받고 변경을 취소할 수 있다", ({ view: { KokoTableScreen } }) => {
  const editable = tableOptions<Item>({
    key: "replace-editor", data: [{ name: "수건" }], row: { id: row => row.name },
    columns: buildColumns<Item>([h.text({ key: "name", header: "상품", edit: true })]),
  });
  function Orders() {
    const bundle = useClientTable(editable);
    return (
      <RendererProvider
        styles={{
          cell: ({ rowId }) => rowId === "수건" ? { className: "editable" } : undefined,
          editInput: { className: "active-input", style: { color: "green" } },
        }}
        components={{ EditInput: ({ value, onCancel, className, style }) =>
          <button className={className} style={style} onClick={onCancel}>취소 {String(value)}</button> }}
      >
        <KokoTableScreen bundle={bundle} contentProps={{ editing: { mode: "cell" } }} />
      </RendererProvider>
    );
  }
  const { container } = render(<Orders />);
  const cell = () => container.querySelector("td.editable")!;
  fireEvent.keyDown(cell(), { key: "Enter" });
  const cancel = screen.getByRole("button", { name: "취소 수건" });
  expect(cancel.classList.contains("active-input")).toBe(true);
  expect(cancel.style.color).toBe("green");
  fireEvent.click(cancel);
  expect(screen.queryByRole("button", { name: "취소 수건" })).toBeNull();
  expect(cell().textContent).toBe("수건");
});

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { textKind, type FilterField } from "kokotable/engine";
import { RendererProvider } from "kokotable/renderers/core";
import { KokoTable } from "../../../renderers/core/src/view/KokoTable";
import { FilterEditorsProvider, FilterInput } from "../../../renderers/core/src/view/filter/FilterInput";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

it("열의 입력기, 앱 종류, 앱 입력 방식, 종류 자체 순서로 고른다", () => {
  const field: FilterField = {
    id: "name", variant: "text", header: "품목", value: undefined, operator: "contains", operatorOptions: [],
    kind: { ...textKind, editor: () => "종류" }, onChange() {}, onOperatorChange() {},
  };
  const { rerender } = render(<FilterInput field={field} />);
  expect(screen.getByText("종류")).toBeTruthy();
  rerender(
    <FilterEditorsProvider value={{ text: () => "앱" }}><FilterInput field={field} /></FilterEditorsProvider>,
  );
  expect(screen.getByText("앱")).toBeTruthy();
  rerender(
    <RendererProvider filterKinds={{ text: { editor: () => <span>앱 종류</span> } }} filterInputs={{ text: () => "입력 방식" }}>
      <FilterInput field={field} />
      <FilterInput field={{ ...field, render: () => <span>열</span> }} />
    </RendererProvider>,
  );
  expect(screen.getByText("앱 종류")).toBeTruthy();
  expect(screen.getByText("열")).toBeTruthy();
});

it("표에 지정한 입력 방식은 같은 방식의 기존 앱 입력기보다 우선한다", () => {
  render(
    <FilterEditorsProvider value={{ text: () => <span>기존 입력</span> }}>
      <KokoTable
        options={{ key: "products-filter", columns: [{ type: "text", key: "name", header: "품목" }], rows: [{ name: "수건" }] }}
        filterInputs={{ text: () => <span>표 입력</span> }}
      />
    </FilterEditorsProvider>,
  );
  expect(screen.getByText("표 입력")).toBeTruthy();
  expect(screen.queryByText("기존 입력")).toBeNull();
});

it("표 한 곳의 입력기와 스타일을 선택하고 메뉴 포털에서도 공통 설정을 유지한다", async () => {
  const { container } = render(
    <RendererProvider styles={{
      cell: { style: { color: "red", fontSize: 18 } }, menuItem: { className: "command" },
      filterInput: ({ columnId }) => columnId === "name" ? { className: "name-input" } : undefined,
    }}>
      <KokoTable
        options={{ key: "products", columns: [{ type: "text", key: "name", header: "품목" }], rows: [{ name: "수건" }], features: { columnMenu: true } }}
        components={{ TextInput: ({ columnId, onValueChange, ...props }) =>
          <input data-testid={columnId} {...props} onChange={(event) => onValueChange(event.target.value)} /> }}
        styles={{ cell: { style: { color: "blue" } }, columnMenu: { className: "product-actions" } }}
      />
    </RendererProvider>,
  );
  const cell = container.querySelector("td")!;
  expect(cell.style.color).toBe("blue");
  expect(cell.style.fontSize).toBe("18px");
  const input = screen.getByTestId("name") as HTMLInputElement;
  expect(input.classList.contains("name-input")).toBe(true);
  fireEvent.change(input, { target: { value: "수건" } });
  expect(input.value).toBe("수건");
  fireEvent.click(container.querySelector(".koko-column-menu-button")!);
  const menu = await screen.findByRole("menu");
  expect(container.contains(menu)).toBe(false);
  expect(menu.classList.contains("product-actions")).toBe(true);
  expect(menu.querySelector(".command")).toBeTruthy();
  fireEvent.keyDown(menu, { key: "Escape" });
});

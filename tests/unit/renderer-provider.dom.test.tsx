import { fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildColumns } from "../../packages/core/src/columns/ColumnBuilder";
import { createColumnHelper } from "../../packages/core/src/columns/helper";
import { tableOptions } from "../../packages/core/src/definition/types";
import { useClientTable } from "../../packages/core/src/definition/useDefinition";
import { renderers } from "./rendererKits";

type Order = { product: string; status: string };
const helper = createColumnHelper<Order>();
const columns = buildColumns<Order>([
  helper.text({ key: "product", header: "상품" }),
  helper.text({ key: "status", header: "상태" }),
]);
const data = [{ product: "수건", status: "대기" }, { product: "연필", status: "대기" }];
const plain = tableOptions<Order>({ key: "provider-sort", columns, data });
const grouped = tableOptions<Order>({
  key: "provider-group", columns, data, grouping: { enabled: true, initial: ["status"] },
});

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { vi.unstubAllGlobals(); });

it.each(renderers)("$kit 교체한 정렬 단추가 Enter, Space, Shift와 클릭을 한 번씩 처리한다", ({ view }) => {
  function Screen() {
    const bundle = useClientTable(plain);
    return <view.KokoProvider components={{ Button: props => <button {...props} data-custom-button="" /> }}>
      <view.KokoTableScreen bundle={bundle} />
    </view.KokoProvider>;
  }
  const { container } = render(<Screen />);
  const sort = (name: string) => within(container.querySelector("thead")!).getByRole("button", { name });
  const direction = (name: string) => sort(name).closest("th")?.getAttribute("aria-sort");
  const product = sort("상품");
  expect(product.hasAttribute("data-custom-button")).toBe(true);
  expect(product.getAttribute("type")).toBe("button");
  product.focus();
  expect(document.activeElement).toBe(product);
  expect(fireEvent.keyDown(product, { key: "Enter" })).toBe(false);
  expect(direction("상품")).toBe("ascending");
  expect(fireEvent.keyDown(sort("상태"), { key: " ", shiftKey: true })).toBe(false);
  expect([direction("상품"), direction("상태")]).toEqual(["ascending", "ascending"]);
  fireEvent.click(sort("상품"));
  expect([direction("상품"), direction("상태")]).toEqual(["descending", null]);
});

it.each(renderers)("$kit 교체 그룹 행에도 스타일과 자리 이벤트, 키보드 펼침이 유지된다", ({ view }) => {
  const clicked = vi.fn();
  function Screen() {
    const bundle = useClientTable(grouped);
    return <view.KokoProvider<Order>
      components={{ GroupRow: ({ rowProps, groupValue, columnCount }) =>
        <tr {...rowProps}><td colSpan={columnCount}>{groupValue}</td></tr> }}
      styles={{ groupRow: ({ expanded }) => ({ className: expanded ? "open" : "closed", style: { color: "red" } }) }}
      classNames={{ groupRow: "app-row" }}
      slotProps={{ groupRow: ({ depth }) => ({
        title: String(depth), className: "slot-row", style: { color: "blue" },
        onClick(event) { clicked(); event.preventDefault(); },
      }) }}
    >
      <view.KokoTableScreen bundle={bundle} />
    </view.KokoProvider>;
  }
  const { container } = render(<Screen />);
  const group = () => container.querySelector<HTMLElement>('tr[data-group-depth="0"]')!;
  expect(group().getAttribute("title")).toBe("0");
  expect(group().style.color).toBe("blue");
  expect(Array.from(group().classList)).toEqual(expect.arrayContaining(["koko-group-row", "app-row", "slot-row", "closed"]));
  fireEvent.click(group());
  expect(clicked).toHaveBeenCalledOnce();
  expect(group().classList.contains("closed")).toBe(true);
  expect(group().tabIndex).toBe(0);
  fireEvent.keyDown(group(), { key: "Enter" });
  expect(group().classList.contains("open")).toBe(true);
  fireEvent.keyDown(group(), { key: " " });
  expect(group().classList.contains("closed")).toBe(true);
});

it.each(renderers)("$kit 중첩 설정을 읽어 앱이 교체한 단추와 편집기, 행 속성을 다시 사용한다", ({ view }) => {
  const Button = () => <button>바꿈</button>;
  const editor = () => <input aria-label="편집" />;
  const input = {
    components: { Button }, filterInputs: { text: editor }, filterKinds: { text: { editor } },
    slotProps: { row: { title: "바깥" } },
  };
  const merged = view.mergeKokoTableConfig(view.DEFAULT_KOKO_TABLE_CONFIG, input);
  function ReadConfig() {
    const actual = view.useKokoTableConfig();
    expect(actual.components.Button).toBe(merged.components.Button);
    expect(actual.filterInputs.text).toBe(editor);
    expect(actual.filterKinds.text.editor).toBe(editor);
    expect(actual.slotProps.row).toMatchObject({ title: "바깥", className: "inner" });
    return null;
  }
  render(<view.KokoProvider {...input}>
    <view.KokoProvider slotProps={{ row: { className: "inner" } }}><ReadConfig /></view.KokoProvider>
  </view.KokoProvider>);
});

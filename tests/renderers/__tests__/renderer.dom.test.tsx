import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { buildColumns } from "../../../packages/core/src/columns/ColumnBuilder";
import { defineTable } from "../../../packages/core/src/definition/types";
import { textKind } from "kokotable/engine";
import { useTableFromDefinition } from "../../../packages/core/src/definition/useDefinition";
import { runClientPivot } from "kokotable/engine";
import { KokoProvider, PivotTable } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { RendererProvider } from "kokotable/renderers/core";
import { FilterInput } from "#kit";
import { helper, rows, type Row } from "./fixture";

const definition = defineTable<Row>({
  key: "renderer-mui", data: rows, row: { id: (row) => String(row.idx) },
  columns: buildColumns<Row>([helper.text({ key: "customer", header: "거래처", edit: true })]),
  features: { columnMenu: true },
});

function Orders() {
  return (
    <KokoTableScreen
      bundle={useTableFromDefinition(definition)}
      styles={{
        cell: ({ rowId }) => rowId === "1" ? { style: { color: "blue" } } : undefined,
        columnMenu: { className: "order-actions" },
      }}
      components={{ Cell: ({ state, ...props }) => <td data-customer={state.rowId} {...props} /> }}
    />
  );
}

it("표와 중첩 Provider의 스타일을 합치고 공통 편집기에 행 값과 취소 동작을 넘긴다", () => {
  render(
    <RendererProvider styles={{ cell: { style: { color: "red", fontSize: 18 } }, editInput: { className: "editing" } }}>
      <RendererProvider
        styles={{ cell: { className: "customer" } }}
        components={{ EditInput: ({ value, onCancel, className }) =>
          <button className={className} onClick={onCancel}>취소 {String(value)}</button> }}
      >
        <Orders />
      </RendererProvider>
    </RendererProvider>,
  );
  const first = document.querySelector<HTMLElement>('td.customer[data-customer="1"]')!;
  expect(first.style.color).toBe("blue");
  expect(first.style.fontSize).toBe("18px");
  expect(document.querySelector<HTMLElement>('td.customer[data-customer="2"]')!.style.color).toBe("red");
  fireEvent.keyDown(first, { key: "Enter" });
  const cancel = screen.getByRole("button", { name: "취소 도 담 상사" });
  expect(cancel.classList.contains("editing")).toBe(true);
  fireEvent.click(cancel);
  expect(first.textContent).toBe("도 담 상사");
});

it("공통 설정은 종류의 편집기보다 우선하며 열에 직접 지정한 입력은 유지한다", () => {
  function Fields() {
    const { search } = useTableFromDefinition(definition);
    const field = search.getFilterFields()[0]!;
    const kind = { ...field.kind!, editor: () => "종류" };
    return (
      <RendererProvider filterInputs={{ text: () => <span>앱 입력</span> }}>
        <FilterInput field={{ ...field, kind }} />
        <RendererProvider filterKinds={{ [kind.id]: { editor: () => <span>앱 종류</span> } }}>
          <FilterInput field={{ ...field, kind }} />
          <FilterInput field={{ ...field, kind, render: () => <span>열</span> }} />
        </RendererProvider>
      </RendererProvider>
    );
  }
  render(<Fields />);
  expect(screen.getByText("앱 입력")).toBeTruthy();
  expect(screen.getByText("앱 종류")).toBeTruthy();
  expect(screen.getByText("열")).toBeTruthy();
});

it("같은 종류나 입력 방식이면 공통 설정을 우선하고 칩은 편집기를 가리지 않는다", () => {
  function Fields() {
    const bundle = useTableFromDefinition(definition);
    const field = { ...bundle.search.getFilterFields()[0]!, kind: textKind };
    const id = textKind.id;
    return (
      <KokoProvider filterInputs={{ text: () => <span>기존 입력</span> }}>
        <KokoTableScreen bundle={bundle} filterInputs={{ text: () => <span>표 입력</span> }} />
        <RendererProvider filterInputs={{ text: () => <span>공통 입력</span> }}>
          <KokoProvider filterKinds={{ [id]: { editor: () => <span>기존 종류</span> } }}>
            <FilterInput field={field} />
            <RendererProvider filterKinds={{ [id]: { editor: () => <span>공통 종류</span> } }}>
              <FilterInput field={field} />
              <KokoProvider filterKinds={{ [id]: { chip: () => "칩" } }}>
                <FilterInput field={field} />
              </KokoProvider>
            </RendererProvider>
          </KokoProvider>
        </RendererProvider>
      </KokoProvider>
    );
  }
  render(<Fields />);
  expect(screen.getByText("표 입력")).toBeTruthy();
  expect(screen.getByText("기존 종류")).toBeTruthy();
  expect(screen.getAllByText("공통 종류")).toHaveLength(2);
  expect(screen.queryByText("기존 입력")).toBeNull();
});

it("열 메뉴의 포털에도 표의 클래스와 앱의 항목 스타일을 적용한다", async () => {
  const { container } = render(
    <RendererProvider styles={{ menuItem: { className: "command" } }}><Orders /></RendererProvider>,
  );
  fireEvent.contextMenu(container.querySelector("th")!, { clientX: 12, clientY: 12 });
  const menu = await screen.findByRole("menu");
  expect(container.contains(menu)).toBe(false);
  expect(menu.closest(".order-actions")).toBeTruthy();
  expect(menu.querySelector(".command")).toBeTruthy();
  fireEvent.keyDown(menu, { key: "Escape" });
});

it("피벗도 일반 행의 모양을 바탕으로 하고 피벗 전용 모양을 그 위에 얹는다", () => {
  const result = runClientPivot(rows, {
    axes: [[{ source: "channel" }], [{ source: "ordered_at", transform: "month" }]],
    values: [{ agg: "SUM", source: "amount" }],
  });
  const { container } = render(
    <RendererProvider styles={{ row: { className: "ordinary", style: { color: "red" } } }} pivotStyles={{
      row: ({ expanded, original }) => !expanded && original ? { className: "summary" } : undefined,
      headerCell: ({ columnId }) => columnId ? { className: "month" } : undefined,
      cell: ({ rowId, columnId, value }) => rowId && columnId && typeof value === "number" ? { className: "amount" } : undefined,
    }}>
      <PivotTable result={result} pivotStyles={{ row: { style: { color: "blue" } } }} />
    </RendererProvider>,
  );
  expect(container.querySelectorAll("tbody tr.ordinary")).toHaveLength(result.rows.length);
  expect(container.querySelector("th.month")).toBeTruthy();
  expect(container.querySelector("tr.summary td.amount")).toBeTruthy();
  expect(container.querySelector<HTMLElement>("tr.summary")!.style.color).toBe("blue");
});

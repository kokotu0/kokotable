import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { defineColumns } from "../../../packages/core/src/columns/defineColumns";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { textKind } from "kokotable/engine";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { KokoProvider } from "#kit";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { RendererProvider } from "kokotable/renderers/core";
import { FilterInput } from "#kit";
import { rows, type Row } from "./fixture";

const definition = tableOptions<Row>({
  key: "renderer-mui", data: rows, row: { id: (row) => String(row.idx) },
  columns: defineColumns<Row>([{ type: "text", key: "customer", header: "거래처", edit: true }]),
});

function Orders() {
  return (
    <KokoTableScreen
      bundle={useClientTable(definition)}
      styles={{ cell: ({ rowId }) => rowId === "1" ? { style: { color: "blue" } } : undefined }}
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

it("같은 종류나 입력 방식이면 공통 설정을 우선하고 칩은 편집기를 가리지 않는다", () => {
  function Fields() {
    const bundle = useClientTable(definition);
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


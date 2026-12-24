// 정의의 `initialState.columnPinning` 으로만 고정해도 표시 열(# 번호)이 고정 구역에 따라 들어간다.
// KokoTableScreen 은 표시 열을 effect 로 늦게 등록하므로, 고정 맞춤이 그 뒤에도 다시 돌아야 한다.
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { useClientTable } from "../../../packages/core/src/definition/useDefinition";
import { ROW_NUMBER_COLUMN_ID } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { makeColumns, rows, type Row } from "./fixture";

const definition = tableOptions<Row>({
  key: "initial-pinning-display",
  columns: makeColumns(),
  data: rows,
  row: { id: (row) => String(row.idx), numbers: true },
  tableOptions: { initialState: { columnPinning: { left: ["customer"], right: ["memo"] } } },
});

function Screen() {
  return <KokoTableScreen bundle={useClientTable(definition)} />;
}

describe("initialState 고정과 표시 열", () => {
  it("번호 열이 왼쪽 고정 구역의 맨 앞에 서고, 고정한 데이터 열이 그 뒤에 온다", () => {
    render(<Screen />);
    const ids = Array.from(document.querySelectorAll("tbody tr[data-row-id]")[0]!.querySelectorAll("td"))
      .map((td) => td.getAttribute("data-column-id"));
    expect(ids[0]).toBe(ROW_NUMBER_COLUMN_ID);
    expect(ids[1]).toBe("customer");
    expect(ids[ids.length - 1]).toBe("memo");
  });
});

// 묶은 표의 쪽 바 — 쪽은 행이 아니라 맨 위 그룹을 센다
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { tableOptions } from "../../../packages/core/src/definition/types";
import { type TableQueryFn } from "../../../packages/core/src/types/data";
import { useServerTable } from "../../../packages/core/src/server/useServerTable";
import { KokoProvider } from "#kit";
import { EN_LABELS } from "kokotable/renderers/core";
import { KokoTableScreen } from "../../../packages/renderers/core/src/view/KokoTable";
import { makeColumns, makeRows, type Row } from "./fixture";
import { selectedLabel } from "./selectMenu";

const columns = makeColumns();

describe("쪽 바 문구", () => {
  it("서버 모드에서 묶으면 전체 수와 쪽 크기를 그룹으로 부른다", async () => {
    // 묶은 요청에는 맨 위 그룹 노드만, total 은 그룹 수 — 백엔드 GroupMixin 과 같은 모양
    const queryFn: TableQueryFn<Row> = async (request) => {
      if ((request.grouping ?? []).length > 0 && (request.groupExpansion?.path ?? []).length === 0) {
        return {
          data: [],
          meta: { total_count: 2 },
          groups: {
            nodes: [
              { group_key: "channel", group_value: "쿠팡", count: 20, aggregates: {} },
              { group_key: "channel", group_value: "네이버", count: 20, aggregates: {} },
            ],
          },
        };
      }
      const rows = makeRows(40);
      return { data: rows.slice(0, 30), meta: { total_count: rows.length }, groups: null };
    };
    const definition = tableOptions<Row>({
      key: "labels-server-group", columns, row: { id: (row) => String(row.idx) },
      server: { queryFn },
      grouping: { enabled: true, initial: ["channel"] },
      initial: { pagination: { pageIndex: 0, pageSize: 30 } },
    });
    function Screen() {
      return <KokoTableScreen bundle={useServerTable(definition)} />;
    }
    const view = render(<Screen />);
    expect(await screen.findByText("1–2 / 2개 그룹")).toBeTruthy();
    expect(selectedLabel(screen.getByLabelText("페이지당 그룹 수"))).toBe("30개 그룹");
    view.unmount();

    render(<KokoProvider labels={EN_LABELS}><Screen /></KokoProvider>);
    expect(await screen.findByText("1–2 / 2 groups")).toBeTruthy();
    expect(selectedLabel(screen.getByLabelText("Groups per page"))).toBe("30 groups / page");
  });
});


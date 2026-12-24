/**
 * 클라이언트 묶기의 되살아남 시험 — 모두 펼친 표의 접기, 맨 위 그룹으로 나눈 쪽.
 */
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { TableColumnDefs } from "../types/column";
import { tableOptions } from "../definition/types";
import { useGrouping } from "../grouping/useGrouping";
import { useClientTable } from "../definition/useDefinition";

interface Row {
  idx: number;
  dept: string;
  team: string;
  amount: number;
}

const columns: TableColumnDefs<Row> = [
  { id: "dept", accessorKey: "dept", header: "부서", enableGrouping: true },
  { id: "team", accessorKey: "team", header: "팀", enableGrouping: true },
  { id: "amount", accessorKey: "amount", header: "금액", meta: { dataType: "number" } },
];

const rows: Row[] = [
  { idx: 1, dept: "영업", team: "A", amount: 100 },
  { idx: 2, dept: "영업", team: "B", amount: 200 },
  { idx: 3, dept: "영업", team: "A", amount: 300 },
  { idx: 4, dept: "개발", team: "C", amount: 400 },
  { idx: 5, dept: "기획", team: "D", amount: 500 },
];

describe("useGrouping — 처음부터 모두 펼친 표", () => {
  it("그룹 하나를 누르면 그것만 접히고 나머지는 펼친 채 남는다", () => {
    const { result } = renderHook(() =>
      useGrouping<Row>({ rows, columns, grouping: ["dept", "team"], initialExpanded: true }),
    );
    const top = result.current.tree.map((node) => node.path);
    expect(top.every((path) => result.current.expand.isExpanded(path))).toBe(true);

    act(() => result.current.expand.toggle(top[0]!));
    expect(result.current.expand.isExpanded(top[0]!)).toBe(false);
    expect(result.current.expand.isExpanded(top[1]!)).toBe(true);
    expect(result.current.expand.isExpanded(top[2]!)).toBe(true);
    // 하위 레벨의 펼침도 그대로
    const salesTeam = result.current.tree.find((n) => n.groupValue === "영업")!.children![0]!.path;
    expect(result.current.expand.isExpanded(salesTeam)).toBe(true);
  });
});

describe("useClientTable — 묶으면 맨 위 그룹으로 쪽을 나눈다 (서버와 같음)", () => {
  const setup = (pageIndex: number) => {
    const definition = tableOptions<Row>({
      key: `doc-found-bugs-group-page-${pageIndex}`, columns, data: rows,
      initial: { pagination: { pageIndex, pageSize: 1 } },
      grouping: { enabled: true, initial: ["dept"] },
    });
    return renderHook(() => useClientTable(definition)).result;
  };

  it("전체 수는 그룹 수, 첫 쪽은 첫 그룹 하나를 통째로", () => {
    const result = setup(0);
    expect(result.current.data.total).toBe(3);
    expect(result.current.data.meta?.row_count).toBe(5);
    const groups = result.current.grouping!.items.filter((item) => item.type === "group");
    expect(groups).toHaveLength(1);
    const first = groups[0]!;
    expect(first.type === "group" && first.node.groupValue).toBe("개발");
  });

  it("쪽 경계가 그룹을 가르지 않는다 — 행 셋인 그룹도 건수 3", () => {
    const result = setup(2);
    const groups = result.current.grouping!.items.filter((item) => item.type === "group");
    expect(groups).toHaveLength(1);
    const sales = groups[0]!;
    expect(sales.type === "group" && sales.node.groupValue).toBe("영업");
    expect(sales.type === "group" && sales.node.count).toBe(3);
  });
});

describe("useClientTable — 펼친 그룹은 배치만큼씩 보인다 (서버의 '더 보기'와 같음)", () => {
  it("배치 2면 영업(3행)을 펼쳐 2행과 '더 보기'만, 누르면 나머지까지", () => {
    const definition = tableOptions<Row>({
      key: "doc-found-bugs-client-batch", columns, data: rows,
      grouping: { enabled: true, initial: ["dept"], batchSize: 2 },
    });
    const result = renderHook(() => useClientTable(definition)).result;
    const grouping = () => result.current.grouping!;
    const sales = grouping().items.find((i) => i.type === "group" && i.node.groupValue === "영업");
    if (sales?.type !== "group") throw new Error("영업 그룹이 없다");
    act(() => grouping().expand.toggle(sales.node.path));
    const kinds = () => grouping().items.map((i) => i.type);
    expect(kinds().filter((k) => k === "leaf")).toHaveLength(2);
    expect(grouping().items.find((i) => i.type === "loadMore")).toMatchObject({ loaded: 2, total: 3 });

    const more = grouping().items.find((i) => i.type === "loadMore");
    if (more?.type !== "loadMore") throw new Error("더 보기가 없다");
    act(() => grouping().loadMore!(more.path));
    expect(kinds().filter((k) => k === "leaf")).toHaveLength(3);
    expect(kinds()).not.toContain("loadMore");
    // 정의가 배치를 정했으므로 사용자가 바꿀 수 있다 — 서버 모드와 같다
    expect(grouping().batchSize).toBe(2);
    expect(grouping().setBatchSize).toBeTypeOf("function");
  });
});

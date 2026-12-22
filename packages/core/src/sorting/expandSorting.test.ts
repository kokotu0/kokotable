import { describe, expect, it } from "vitest";
import type { TableColumnDefs } from "../types/column";
import { expandSorting } from "./expandSorting";

describe("expandSorting", () => {
  const columns: TableColumnDefs<Record<string, unknown>> = [
    { id: "name", header: "이름" },
    { id: "cascade", header: "분류", meta: { sortExpandsTo: ["channel_type", "channel"] } },
    { id: "amount", header: "금액", meta: { enableAgg: true, aggregations: ["sum", "avg"] } },
    { id: "qty", header: "수량", meta: { enableAgg: false, aggregations: ["sum"] } },
    { id: "memo", header: "메모", meta: { enableAgg: true } },
  ];

  it("통합 컬럼 항목이 실제 필드들로 같은 방향으로 펼쳐진다", () => {
    expect(expandSorting([{ id: "cascade", desc: true }], columns)).toEqual([
      { id: "channel_type", desc: true }, { id: "channel", desc: true },
    ]);
  });

  it("다른 항목은 순서를 유지하고, 중복 id 는 앞의 것만 남는다", () => {
    expect(expandSorting(
      [{ id: "name", desc: false }, { id: "cascade", desc: true }, { id: "channel", desc: false }],
      columns,
    )).toEqual([
      { id: "name", desc: false }, { id: "channel_type", desc: true }, { id: "channel", desc: true },
    ]);
  });

  it("펼칠 것이 없으면 같은 참조를 돌려준다", () => {
    const sorting = [{ id: "name", desc: false }];
    expect(expandSorting(sorting, columns)).toBe(sorting);
    expect(expandSorting([], columns)).toEqual([]);
    expect(expandSorting(undefined, columns)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { runClientQuery } from "../../../packages/core/src/client/runClientQuery";
import { PAGE_SIZE_ALL } from "../../../packages/core/src/defaults";
import type { TableRequest } from "../../../packages/core/src/contract";
import { applyVirtualColumns } from "kokotable/renderers/core";
import { virtualColumnDefs } from "kokotable/renderers/core";

/**
 * 참/거짓 가상 열은 '0 이 아니면 참' 이다 — 서버의 같은 시험
 * (`servers/python/tests/test_virtual_columns.py` 의 boolean 묶음)과 같은 행 · 같은 식 · 같은 답.
 * 서버 SQL 은 `expr <> 0` 이고, 값이 없는 행(0 으로 나눔)은 참도 거짓도 아니다.
 */
describe("참/거짓 가상 열 — 필터 · 정렬이 행 값과 같은 뜻 (서버와 같은 답)", () => {
  const base = [1, 2, 3, 4, 5].map((idx) => ({ idx }));

  function run(expr: string, request: TableRequest) {
    const spec = { vc: { expr, type: "boolean" as const } };
    const rows = applyVirtualColumns(base, spec) as Array<{ idx: number; vc: unknown }>;
    const columns = virtualColumnDefs<{ idx: number; vc: unknown }>(spec, { filterable: true });
    return { rows, result: runClientQuery(rows, columns, { pagination: { pageIndex: 0, pageSize: PAGE_SIZE_ALL }, ...request }) };
  }

  const filtered = (expr: string, value: unknown) =>
    run(expr, { columnFilterFns: { vc: "equals" }, columnFilters: [{ id: "vc", value }] }).result.rows.map((r) => r.idx);

  it("{idx} - 3 → -2 · -1 · 0 · 1 · 2: 참은 0 이 아닌 행", () => {
    const { rows } = run("{idx} - 3", {});
    expect(rows.map((r) => r.vc)).toEqual([true, true, false, true, true]);
    expect(filtered("{idx} - 3", true)).toEqual([1, 2, 4, 5]);
    expect(filtered("{idx} - 3", "true")).toEqual([1, 2, 4, 5]);
    expect(filtered("{idx} - 3", false)).toEqual([3]);
    expect(filtered("{idx} - 3", "false")).toEqual([3]);
    expect(filtered("{idx} - 3", ["true", "false"])).toEqual([1, 2, 3, 4, 5]);
  });

  it("값이 없는 행(0 으로 나눔)은 참도 거짓도 아니고 '(비어 있음)' 에만 걸린다", () => {
    const expr = "{idx} / ({idx} - 3)";
    expect(run(expr, {}).rows[2]!.vc).toBeNull();
    expect(filtered(expr, true)).toEqual([1, 2, 4, 5]);
    expect(filtered(expr, false)).toEqual([]);
    expect(filtered(expr, "EMPTY")).toEqual([3]);
    expect(filtered(expr, ["EMPTY", "false"])).toEqual([3]);
  });

  it("내림차순 정렬은 참이 먼저 — 숫자 순(5, 4, 3, 2, 1)이 아니다", () => {
    const { result } = run("{idx} - 3", { sorting: [{ id: "vc", desc: true }, { id: "idx", desc: false }] });
    expect(result.rows.map((r) => r.idx)).toEqual([1, 2, 4, 5, 3]);
  });
});

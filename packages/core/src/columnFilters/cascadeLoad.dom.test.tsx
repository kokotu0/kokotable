/**
 * 종속 필터의 하위 항목을 `load(fn)` 로 불러올 때 — 처음 불러온 직후에도 하위 선택지가 상위 선택으로 좁혀지는가.
 */
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { buildColumns } from "../columns/ColumnBuilder";
import { createColumnHelper } from "../columns/helper";
import { cascade, load } from "../index";
import { tableOptions } from "../definition/types";
import { useClientTable } from "../definition/useDefinition";

interface Row {
  idx: number;
  category: string;
  product: string;
}

const h = createColumnHelper<Row>();

const fetchItems = vi.fn(async () => [
  { value: "p1", label: "모자", parent: "의류" },
  { value: "p2", label: "셔츠", parent: "의류" },
  { value: "p3", label: "사과", parent: "식품" },
]);

function makeDefinition() {
  const items = load(() => fetchItems());
  const columns = buildColumns<Row>([
    h.text({ key: "category", header: "분류", options: [{ value: "의류", label: "의류" }, { value: "식품", label: "식품" }] }),
    h.text({ key: "product", header: "상품", options: cascade({ dependsOn: "category", items }) }),
  ]);
  return tableOptions<Row>({
    key: "cascade-load",
    columns,
    data: [{ idx: 1, category: "의류", product: "p1" }],
    row: { id: (row) => String(row.idx) },
  });
}

const productOptions = (fields: ReturnType<ReturnType<typeof useClientTable<Row>>["search"]["getFilterFields"]>) =>
  ((fields.find((f) => f.id === "product")?.meta as { selectOptions?: { value: string }[] } | undefined)?.selectOptions ?? [])
    .map((option) => option.value)
    .filter((value) => value.startsWith("p"));

describe("종속 필터 — load(fn) 항목의 첫 불러오기", () => {
  it.each(["한 번만", "렌더마다"])("불러온 뒤에도 상위를 고르기 전에는 하위 선택지가 비고, 상위를 고르면 그 아래만 남는다 — 열을 %s 만든 표", async (when) => {
    fetchItems.mockClear();
    const definition = makeDefinition();
    let renders = 0;
    const { result } = renderHook(() => {
      // 끝없이 다시 그리면 시험도 끝나지 않는다
      if (++renders > 50) throw new Error("다시 그리기가 끝나지 않습니다");
      return useClientTable<Row>(when === "렌더마다" ? makeDefinition() : definition);
    });
    // 불러오기가 끝나 다시 그려질 때까지 기다린다 — 그 뒤 좁히기가 새로 계산돼야 한다
    await waitFor(() => {
      const meta = result.current.search.getFilterFields().find((f) => f.id === "product")?.meta as
        | { optionsLoad?: unknown; selectOptions?: unknown } | undefined;
      expect(meta?.selectOptions).toBeDefined();
    });
    expect(productOptions(result.current.search.getFilterFields())).toEqual([]);

    act(() => { result.current.search.setFilter("category", ["의류"]); });
    expect(productOptions(result.current.search.getFilterFields())).toEqual(["p1", "p2"]);
    expect(fetchItems).toHaveBeenCalledTimes(1);
  });
});

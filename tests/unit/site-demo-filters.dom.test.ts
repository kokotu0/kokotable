import type { ComponentType } from "react";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { type TableColumnDefs } from "kokotable";
import { EMPTY_FILTER_VALUE, useTableSearch } from "kokotable/engine";
import { type SearchMode } from "../../packages/core/src/defaults";
import { useMultiSelectFilter } from "kokotable/renderers/core";
import type { ExampleControl, ExampleProps, OrderRow } from "../../demo-site/src/examples/_shared/contract";
import { initialControls } from "../../demo-site/src/examples/_frame/controls";
import { useApplyDraftWhenAuto } from "../../demo-site/src/examples/_frame/searchMode";

// 예제는 열을 표 옵션 안에 둔다 — 예제가 useKokoTable 에 넘긴 열을 받아 둔다
const seen = vi.hoisted(() => ({ columns: undefined as unknown }));
vi.mock("kokotable/table", async (original) => {
  const actual = await original<typeof import("kokotable/table")>();
  return {
    ...actual,
    useKokoTable: ((options: { columns: unknown }) => {
      seen.columns = options.columns;
      return actual.useKokoTable(options as never);
    }) as typeof actual.useKokoTable,
  };
});

type ExampleModule = { default: ComponentType<ExampleProps<OrderRow>>; controls?: ExampleControl[] };
const load = {
  timing: () => import("../../demo-site/src/examples/filters/apply-timing.example") as Promise<ExampleModule>,
  rows: () => import("../../demo-site/src/examples/styling/rows.example") as Promise<ExampleModule>,
  emptyMemo: () => import("../../demo-site/src/examples/filters-list/empty.example") as Promise<ExampleModule>,
};


/** 예제 컴포넌트를 훅처럼 불러(화면은 그리지 않는다) 예제가 선언한 열을 꺼낸다 */
function columnsOf(mod: ExampleModule, opts: Record<string, unknown> = {}): TableColumnDefs<OrderRow> {
  seen.columns = undefined;
  renderHook(() => mod.default({ source: { rows: [] }, opts: { ...initialControls(mod.controls), ...opts } }));
  expect(seen.columns).toBeDefined();
  return seen.columns as TableColumnDefs<OrderRow>;
}

function renderFilter(mod: ExampleModule, id: string) {
  const columns = columnsOf(mod);
  return renderHook(() => {
    const table = useTableSearch({ columns, searchMode: "button" });
    const field = table.getFilterFields().find((field) => field.id === id)!;
    return useMultiSelectFilter(field);
  }).result;
}

it("행 스타일의 등급·상태와 달리 메모는 선택을 지운 뒤에도 빈 값을 고를 수 있다", async () => {
  const grade = renderFilter(await load.rows(), "customer.grade");
  const status = renderFilter(await load.rows(), "status");
  const memo = renderFilter(await load.emptyMemo(), "memo");
  act(() => memo.current.clear());

  const values = (filter: typeof grade) => filter.current.options.map((option) => option.value);
  expect(values(grade)).toContain("VIP");
  expect(values(status)).toContain("완료");
  expect([...values(grade), ...values(status)]).not.toContain(EMPTY_FILTER_VALUE);
  expect(values(memo)).toContain(EMPTY_FILTER_VALUE);
});

it("자동 대기 중 검색 단추로 바꾸면 입력만 남기고, 자동으로 돌아올 때 한 번 적용한다", async () => {
  const timing = await load.timing();
  const columns = {
    auto: columnsOf(timing, { searchMode: "auto", debounceMs: 500, channelImmediate: true }),
    button: columnsOf(timing, { searchMode: "button", debounceMs: 500, channelImmediate: true }),
  };
  vi.useFakeTimers();
  const applied = vi.fn();
  try {
    const { result, rerender } = renderHook(({ mode }: { mode: SearchMode }) => {
      const search = useTableSearch({ columns: columns[mode], searchMode: mode, onApply: applied });
      useApplyDraftWhenAuto(search);
      return search;
    }, { initialProps: { mode: "auto" as SearchMode } });
    act(() => result.current.setFilter("customer.name", "김"));
    expect(result.current.pendingApply).toBe(true);
    rerender({ mode: "button" });
    act(() => {
      result.current.setFilter("channel", "온라인");
      result.current.setSorting([{ id: "amount", desc: true }]);
      vi.advanceTimersByTime(1000);
    });
    expect(applied).not.toHaveBeenCalled();
    expect(result.current.draft.columnFilters).toHaveLength(2);
    expect(result.current.params.columnFilters).toHaveLength(0);
    rerender({ mode: "auto" });
    expect(applied).toHaveBeenCalledTimes(1);
    expect(result.current.params.columnFilters).toHaveLength(2);
    expect(result.current.params.sorting).toEqual([{ id: "amount", desc: true }]);
  } finally {
    vi.useRealTimers();
  }
});

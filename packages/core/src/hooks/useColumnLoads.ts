import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef, TableColumnDefs } from "../types/column";
import type { DependentFilterSlice } from "../columnFilters/dependentFilter";
import type { OptionsMeta } from "../columns/options";
import { columnKey } from "../columnFilters/deriveOperators";
import { loadsMade, madeAt } from "../columns/props";
import { flattenColumnDefs } from "../columns/read";

type Loader = NonNullable<OptionsMeta["optionsLoad"]>;

/** 열 하나의 `load(fn)` */
interface ColumnLoad {
  /** 열이 들고 온 것 */
  given: Loader;
  /** 표가 부르고 열에 넣어 주는 것. 없으면 아직 안 불렀다 */
  called?: Loader;
  /** 이어서 몇 번째 온 새것인가. 0 이면 앱이 붙들어 둔 것이다 */
  fresh: number;
}

/** 앞에 화면에 그린 것 — 그리다 버린 렌더는 남지 않는다 */
interface Drawn {
  loads: ReadonlyMap<string, ColumnLoad>;
  /** 그때까지 만든 `load(fn)` 의 수 */
  made: number;
}

/** 새것이 이만큼 이어서 오면 앱이 열을 렌더마다 새로 만드는 것이다 */
const REBUILT = 3;

function nextLoad(given: Loader, before: ColumnLoad | undefined, madeBefore: number): ColumnLoad {
  if (given === before?.given || madeAt(given) <= madeBefore) return { given, called: given, fresh: 0 };
  const fresh = (before?.fresh ?? 0) + 1;
  if (!before || fresh < REBUILT) return { given, fresh };
  const { given: last, called = last } = before;
  // 열은 새로 만들어도 함수는 `useCallback` 으로 붙들어 둘 수 있다 — 붙들어 둔 함수가 바뀌면 새것을 부른다
  const replaced = last !== called && given.load !== called.load && (last.load === called.load || last.load === given.load);
  return { given, called: replaced ? given : called, fresh };
}

/** 열 id. 주지 않은 열은 TanStack 이 머리글을 id 로 쓴다 */
const keyOf = (column: TableColumnDef<any, any>): string => {
  const id = columnKey(column);
  return id === undefined ? `header:${String(column.header)}` : `id:${id}`;
};

function loadsOf(columns: TableColumnDefs<any>): Array<[string, Loader]> {
  return flattenColumnDefs(columns).flatMap((column) => {
    const loader = (column.meta as OptionsMeta | undefined)?.optionsLoad;
    return loader ? [[keyOf(column), loader] as [string, Loader]] : [];
  });
}

/** 부른 것을 넣은 열 */
function withCalled<T extends RowData>(columns: TableColumnDefs<T>, loads: Drawn["loads"]): TableColumnDefs<T> {
  return columns.map((column) => {
    if ("columns" in column && column.columns) return { ...column, columns: withCalled<T>(column.columns, loads) };
    const called = loads.get(keyOf(column))?.called;
    if (!called) return column;
    const meta = column.meta as OptionsMeta & DependentFilterSlice;
    const narrowed = meta.dependentFilter?.items === meta.optionsLoad && { dependentFilter: { ...meta.dependentFilter, items: called } };
    return { ...column, meta: { ...meta, optionsLoad: called, ...narrowed } };
  }) as TableColumnDefs<T>;
}

/**
 * 표가 부를 `load(fn)` 을 고른다 — `[그것을 열에 넣은 옵션, 부를 것들]`.
 *
 * 열을 `useMemo` 없이 컴포넌트 안에서 만들면 `load(fn)` 도 렌더마다 새것이다. 오는 대로 부르면 부르기 → 다시 그리기 → 새 `load(fn)` 으로
 * 끝없이 돈다. 그래서 다음에 그릴 때도 있는 것만 부르고, 새것만 이어서 오면 그중 하나를 불러 계속 쓴다.
 */
export function useColumnLoads<O extends { columns: TableColumnDefs<any> }>(options: O): readonly [O, readonly Loader[]] {
  const { columns } = options;
  const given = useMemo(() => loadsOf(columns), [columns]);
  const drawn = useRef<Drawn>({ loads: new Map(), made: 0 });
  const [, lookAgain] = useReducer((count: number) => count + 1, 0);

  const before = drawn.current;
  const loads = new Map(given.map(([key, loader]) => [key, nextLoad(loader, before.loads.get(key), before.made)]));
  const all = [...loads.values()];
  // 다시 그려 보지 않은 새것이 그대로 또 왔으면 부를 것이 바뀐다 — 상태도 바꿔 이 렌더가 화면까지 가게 한다.
  // 두면 바뀐 상태가 없는 렌더일 때 React 가 그린 것을 버리고, 그 렌더에서 바뀐 효과는 다시 돌지 않는다
  const [kept, setKept] = useState<Loader>();
  const again = given.find(([key, loader]) => before.loads.get(key)?.given === loader && before.loads.get(key)!.fresh > REBUILT)?.[1];
  if (again && again !== kept) setKept(again);
  useEffect(() => {
    drawn.current = { loads, made: loadsMade() };
    if (all.some(({ fresh }) => fresh > 0 && fresh <= REBUILT)) lookAgain();
  });

  const swapped = all.some((load) => load.called && load.called !== load.given);
  return [
    swapped ? { ...options, columns: withCalled(columns, loads) } : options,
    [...new Set(all.flatMap((load) => load.called ?? []))],
  ];
}

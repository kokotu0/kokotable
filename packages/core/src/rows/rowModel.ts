import {
  createRow, getCoreRowModel, getMemoOptions, memo,
  type Row, type RowData, type RowModel, type Table,
} from "@tanstack/react-table";

/** 행 모델이 담은 기록과 행 id, 자리로 찾는 행 객체 — 행 객체를 만들지 않고 훑는 쪽이 읽는다 */
interface ModelRecords<T extends RowData> { ids: readonly string[]; records: readonly T[]; rowAt: (index: number) => Row<T> }

const modelRecords = new WeakMap<object, ModelRecords<any>>();

/** 행 모델의 `flatRows` 와 같은 차례의 id · 기록 — 모든 행을 보되 행 객체는 필요 없을 때 쓴다 */
export function recordsOf<T extends RowData>(model: RowModel<T>): ModelRecords<T> {
  return modelRecords.get(model) ?? {
    ids: model.flatRows.map((row) => row.id), records: model.flatRows.map((row) => row.original), rowAt: (index) => model.flatRows[index]!,
  };
}

/** 읽을 때 만드는 칸의 원천 — `at` 은 같은 자리에 늘 같은 값을 준다 */
interface Slots { at: (from: any) => unknown; settled?: () => void }
const slotsOf = new WeakMap<object, Slots>();

/**
 * 처음 읽을 때 만들어 그 자리에 둔다. 앱이 배열을 제자리에서 정렬할 수도 있어 쓰기도 받는다.
 * 10만 자리에 하나씩 두므로 읽기와 쓰기를 함수 하나가 맡는다 — 쓰기로 불리면 값이 온다.
 * 이 함수는 표나 행을 쥐면 안 된다 — V8 은 접근자를 객체의 모양에 적어 표가 사라진 뒤에도 남긴다. 그래서 `this` 로 찾는다.
 */
function defer(target: object, key: PropertyKey, from: PropertyKey = key): void {
  const access = function (this: object, ...given: unknown[]): unknown {
    const { at, settled } = slotsOf.get(this)!;
    const value = given.length ? given[0] : at(from);
    const slot = { value, writable: true, enumerable: true, configurable: true };
    if (given.length) Object.defineProperty(this, key, slot);
    // 앱이 얼린 것에는 둘 수 없다
    else if (!Reflect.defineProperty(this, key, slot)) return value;
    settled?.();
    return value;
  };
  Object.defineProperty(target, key, { get: access, set: access, enumerable: true, configurable: true });
}

/** 칸마다 읽을 때 만드는 보통 배열 */
function lazyArray<V>(length: number, at: (index: number) => V): V[] {
  const list: V[] = [];
  let left = length;
  slotsOf.set(list, { at, settled: () => {
    left -= 1;
    if (left > 0 || !Object.isExtensible(list)) return;
    // 접근자를 뒀던 배열은 값만 남아도 V8 이 느린 꼴로 둔다(훑기가 스무 배). 모두 만들었으면 제자리에서 다시 채운다
    const all = list.slice();
    list.length = 0;
    for (const value of all) list.push(value);
  } });
  for (let index = 0; index < length; index += 1) defer(list, index);
  return list;
}

/**
 * TanStack 의 `getCoreRowModel` 과 같은 답을 내되, 행 객체는 누가 그 행을 읽을 때 만든다.
 * 행 객체 하나가 4KB 남짓이라 10만 행이면 화면에 보이는 것이 20줄이어도 400MB 를 넘게 쓰던 것을 막는다.
 * `rows` 는 보통 배열이고 칸마다 접근자(getter)가 있다 — 전체를 훑으면 그때 모두 만들어진다.
 *
 * 하위 행이 있는 표(`getSubRows`)는 TanStack 의 것을 그대로 쓴다.
 */
export function getLazyRowModel<T extends RowData>(): (table: Table<T>) => () => RowModel<T> {
  return (table) => {
    const flat = () => memo(
      () => [table.options.data],
      (data: T[]) => {
        // 앱이 배열을 제자리에서 고쳐도 이 모델의 행은 지금 것이다
        const records = data.slice();
        const ids = records.map((original, index) => table._getRowId(original, index));
        const made = new Array<Row<T> | undefined>(records.length);
        // `rows` 의 차례를 앱이 바꿔도 id 와 자리로 찾는 행은 그대로다
        const rowAt = (index: number) => made[index] ??= createRow(table, ids[index]!, records[index]!, index, 0);
        const model = { rows: lazyArray(records.length, rowAt) } as RowModel<T>;
        let flatRows: Row<T>[] | undefined;
        let rowsById: Record<string, Row<T>> | undefined;
        const byId = () => {
          const rows: Record<string, Row<T>> = {};
          slotsOf.set(rows, { at: rowAt });
          ids.forEach((id, index) => defer(rows, id, index));
          return rows;
        };
        slotsOf.set(model, { at: (part) => part === "flatRows" ? flatRows ??= lazyArray(records.length, rowAt) : rowsById ??= byId() });
        defer(model, "flatRows");
        defer(model, "rowsById");
        modelRecords.set(model, { ids, records, rowAt });
        return model;
      },
      getMemoOptions(table.options, "debugTable", "getRowModel", () => table._autoResetPageIndex()),
    );
    // 쓰는 쪽 하나만 둔다 — 둘 다 두면 하위 행을 켰다 끄는 사이 바뀐 열을 모르고 앞의 행을 준다
    let nested: boolean | undefined;
    let read: () => RowModel<T>;
    return () => {
      const now = !!table.options.getSubRows;
      if (now !== nested) {
        nested = now;
        read = now ? getCoreRowModel<T>()(table) : flat();
      }
      return read();
    };
  };
}

/** 보이는 쪽을 모두 고르거나 푼다 — `table.toggleAllPageRowsSelected(on)` 과 같되, `select.can` 이 없으면 행 객체를 만들지 않는다 */
export function toggleAllRows<T extends RowData>(table: Table<T>, on: boolean): void {
  const { enableRowSelection = true, enableMultiRowSelection = true, _features } = table.options;
  const known = modelRecords.get(table.getRowModel());
  // 앱이 넣은 TanStack 기능은 고르는 방법을 바꿀 수 있어 TanStack 에 맡긴다
  if (!known || _features?.length || enableMultiRowSelection !== true) return table.toggleAllPageRowsSelected(on);
  table.setRowSelection((before) => {
    const next = { ...before };
    known.ids.forEach((id, index) => {
      if (!on) delete next[id];
      else if (enableRowSelection === true || known.rowAt(index).getCanSelect()) next[id] = true;
    });
    return next;
  });
}

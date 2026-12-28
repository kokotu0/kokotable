import type { Column, RowData, Table } from "@tanstack/react-table";
import { headerMetaOf } from "../../../../core/src/columns/headerMeta";
import { isNeverVisible } from "../../../../core/src/columns/read";
import { isDisplayColumnId } from "./displayColumnIds";

// ── 컬럼 그룹(다단 헤더) ──
//
// TanStack 은 leaf 순서를 훑으며 **직전 pending parent 와 같은 컬럼일 때만** 헤더를 이어 붙인다.
// 부모가 끊기면 같은 그룹 헤더를 하나 더 만들고 `placeholderId` 를 매긴다 — 그래서 그룹 A 의 열을
// 그룹 B 사이로 옮기면 헤더가 `A | B | A` 로 쪼개진다. 순서·고정이 **그룹을 알아야** 막을 수 있다.

/** 이 컬럼이 속한 그룹(바로 위 부모). 그룹이 없으면 undefined */
function parentOf<T extends RowData>(column: Column<T, unknown> | undefined): Column<T, unknown> | undefined {
  return column?.parent as Column<T, unknown> | undefined;
}

/**
 * 그룹 단위 조작(고정·표시)의 대상 — 가장 바깥 그룹, 없으면 그 컬럼 자신.
 *
 * leaf 로 불리면 그 leaf 가 속한 **최상위 그룹**이고(중첩이면 맨 위까지 올라간다),
 * 중첩 그룹의 고정도 가장 바깥 그룹까지 함께 처리한다.
 * 그룹이 없는 표에서는 그 컬럼 하나다 — `getLeafColumns()` 가 `[자기]` 를 준다.
 */
function groupTargetOf<T extends RowData>(column: Column<T, unknown>): Column<T, unknown> {
  let group = parentOf<T>(column);
  if (!group) return column;
  for (let next = parentOf<T>(group); next; next = parentOf<T>(next)) group = next;
  return group;
}

/**
 * 이동·고정의 **단위**. leaf 면 자기 하나, 그룹 헤더면 그 그룹의 leaf 블록이다.
 * TanStack 은 leaf 컬럼의 `getLeafColumns()` 도 `[자기]` 를 주므로 한 갈래로 쓴다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param columnId - 대상 열의 ID.
 */
export function columnBlockIds<T extends RowData>(table: Table<T>, columnId: string): string[] {
  const column = table.getColumn(columnId);
  if (!column) return [columnId];
  const leaves = column.getLeafColumns();
  return leaves.length > 0 ? leaves.map((leaf) => leaf.id) : [column.id];
}

export function canToggleColumn<T extends RowData>(column: Column<T, unknown>): boolean {
  return column.getCanHide() && !isDisplayColumnId(column.id) && !isNeverVisible(column.columnDef);
}

/**
 * 지정한 그룹에서 표시를 바꿀 수 있는 열만 숨기거나 되살린다.
 * 말단 열의 id를 주면 기존처럼 가장 바깥 그룹에 적용한다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param target - 대상 열 또는 ID. 같은 이름에서 자동으로 만든 ID가 겹치면 열을 직접 넘긴다.
 * @param visible - 묶음 안 열을 표시할지 여부.
 */
export function setColumnGroupVisibility<T extends RowData>(
  table: Table<T>, target: string | Column<T, unknown>, visible: boolean,
): void {
  const column = typeof target === "string" ? table.getColumn(target) : target;
  if (!column) return;
  const group = column.columns.length ? column : groupTargetOf(column);
  if (!group.getCanHide()) return;
  const ids = group.getLeafColumns().filter(canToggleColumn).map((leaf) => leaf.id);
  if (!ids.length) return;
  table.setColumnVisibility((prev) => {
    const next = { ...prev };
    for (const id of ids) next[id] = visible;
    return next;
  });
}

/**
 * 고정(pin)을 **그룹 전체**에 건다 — 한 그룹의 leaf 중 일부만 고정하면 leaf 가 고정 구역과
 * 가운데 구역으로 갈려 그룹 헤더가 두 조각이 된다. 그룹이 없으면 그 컬럼 하나다.
 *
 * `column.pin()` 을 leaf 마다 부르지 않고 한 번에 쓴다 — 중간 상태가 렌더되지 않게.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param columnId - 대상 열의 ID.
 * @param side - 고정할 왼쪽·오른쪽 위치. false이면 고정을 해제한다.
 */
export function pinColumnGroup<T extends RowData>(
  table: Table<T>, columnId: string, side: "left" | "right" | false,
): void {
  const column = table.getColumn(columnId);
  if (!column) return;
  const ids = groupTargetOf(column).getLeafColumns().map((leaf) => leaf.id);
  table.setColumnPinning((prev) => {
    const left = (prev.left ?? []).filter((id) => !ids.includes(id));
    const right = (prev.right ?? []).filter((id) => !ids.includes(id));
    if (side === "left") left.push(...ids);
    if (side === "right") right.push(...ids);
    return { left, right };
  });
}

/** 현재 유효한 컬럼 순서 — `columnOrder` 상태가 비어 있으면 정의 순서다 */
function effectiveOrder<T extends RowData>(table: Table<T>): string[] {
  const state = table.getState().columnOrder;
  const all = table.getAllLeafColumns().map((column) => column.id);
  if (!state || state.length === 0) return all;
  // 상태에 없는(나중에 추가된) 컬럼은 뒤에 붙인다 — TanStack 의 orderColumns 와 같은 규칙
  const rest = all.filter((id) => !state.includes(id));
  return [...state.filter((id) => all.includes(id)), ...rest];
}

/**
 * 그 열이 놓인 구역(왼쪽 고정 · 가운데 · 오른쪽 고정)의 순서와 쓰는 법.
 * 고정한 열은 `columnOrder` 가 아니라 `columnPinning` 의 차례로 그려진다 — 순서만 바꾸면 화면이 그대로다.
 */
function regionOf<T extends RowData>(table: Table<T>, columnId: string): { order: string[]; write: (next: string[]) => void } {
  const side = table.getColumn(columnId)?.getIsPinned();
  return side
    ? { order: table.getState().columnPinning[side] ?? [], write: (next) => table.setColumnPinning((prev) => ({ ...prev, [side]: next })) }
    : { order: effectiveOrder(table), write: (next) => table.setColumnOrder(next) };
}

/** 끌거나 메뉴로 옮길 수 없는 열 — 표시 전용 열과 `orderFixed` 열 */
export function isOrderFixed<T extends RowData>(column: Column<T, unknown>): boolean {
  return isDisplayColumnId(column.id) || !!headerMetaOf(column.columnDef).orderFixed;
}

/** 같은 부모 안에서 그쪽으로 가장 가까운, 자리를 바꿀 수 있는 이웃 — 숨긴 열과 고정 구역이 다른 열은 건너뛴다 */
function neighborOf<T extends RowData>(
  table: Table<T>, columnId: string, direction: "left" | "right",
): string | undefined {
  const column = table.getColumn(columnId);
  if (!column || isOrderFixed(column)) return undefined;
  const { order } = regionOf(table, columnId);
  const place = (item: Column<T, unknown>) => Math.min(...item.getLeafColumns().map((leaf) => order.indexOf(leaf.id)));
  const siblings = [...(parentOf(column)?.columns ?? table.getAllColumns())].sort((a, b) => place(a) - place(b));
  const step = direction === "left" ? -1 : 1;
  for (let i = siblings.indexOf(column) + step; i >= 0 && i < siblings.length; i += step) {
    const candidate = siblings[i]!;
    if (candidate.getLeafColumns().some((leaf) => leaf.getIsVisible()) && canDropColumn(table, columnId, candidate.id)) return candidate.id;
  }
  return undefined;
}

/**
 * 열이나 열 그룹을 한 칸 왼쪽 또는 오른쪽으로 옮긴다. 그룹에 속한 열은 그 그룹 안에서만 움직인다.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param columnId - 옮길 열이나 열 그룹의 ID.
 * @param direction - 옮길 방향.
 */
export function moveColumn<T extends RowData>(
  table: Table<T>, columnId: string, direction: "left" | "right",
): void {
  const target = neighborOf(table, columnId, direction);
  if (target !== undefined) moveColumnTo(table, columnId, target, direction === "left" ? "before" : "after");
}

/**
 * 그 방향으로 옮길 자리가 있나 — 메뉴 항목을 보일지 정한다.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param columnId - 옮길 열이나 열 그룹의 ID.
 * @param direction - 옮길 방향.
 */
export function canMoveColumn<T extends RowData>(
  table: Table<T>, columnId: string, direction: "left" | "right",
): boolean {
  return neighborOf(table, columnId, direction) !== undefined;
}

/** 헤더 드래그로 놓을 자리 — 대상 열의 앞(`"before"`)인지 뒤(`"after"`)인지다. */
export type DropSide = "before" | "after";

/**
 * 헤더 드래그로 `columnId` 를 `targetId` 의 앞/뒤로 놓을 수 있는가.
 * 표시 전용 열·자기 자신은 안 되고, 고정(pin) 상태가 다른 열 사이로는 옮기지 않는다 —
 * sticky 구역을 넘나들면 "놓았는데 다른 곳에 붙는" 혼란이 생긴다.
 *
 * **같은 부모를 가진 것끼리만** 놓을 수 있다. 한 규칙이 세 경우를 덮는다:
 * 그룹 없는 표는 둘 다 부모가 없어 예전처럼 자유롭고, 그룹 안의 leaf 끼리는 그룹 안에서만 움직이고,
 * **그룹 헤더끼리**는 서로 자리를 바꾼다(그래서 그룹 간 이동은 그룹 헤더를 끄는 것이다).
 */
/**
 * 지금 끌고 있는 컬럼 id — **모듈 전역이다.**
 *
 * `dragover` 에서는 `dataTransfer.getData` 가 비어 있는 브라우저가 있다(스펙상 protected mode).
 * 그래서 놓을 수 있는지를 끄는 동안 판정하려면 원본 id 를 dataTransfer 밖에서 들어야 한다.
 * 한 문서에서 드래그는 한 번에 하나뿐이라 전역 하나로 충분하다 — 다른 표에서 끌어 온 것은
 * `canDropColumn` 이 그 표에 없는 id 로 보고 거부한다.
 */
let draggingColumnId: string | null = null;

export function setDraggingColumn(id: string | null): void {
  draggingColumnId = id;
}

export function getDraggingColumn(): string | null {
  return draggingColumnId;
}

/**
 * 포인터가 올라간 컬럼을 **끄는 열과 같은 깊이의 조상으로 올린다**.
 *
 * 그룹 헤더(lv1)를 끄는데 포인터가 다른 그룹의 잎(lv2) 위에 있으면 사용자는 "그 그룹에 댔다" 로 읽는다 —
 * 두 줄이 세로로 같은 블록이기 때문이다. 그래서 형제가 될 때까지 올린다. 잎을 끌 때는 올릴 것이 없어 그대로다.
 * 올려도 형제가 되지 않으면(한쪽만 그룹에 속한 경우 등) 올라간 결과를 그대로 돌려주고 `canDropColumn` 이 거부한다.
 */
export function liftDropTarget<T extends RowData>(
  table: Table<T>, sourceId: string, hoveredId: string,
): string {
  const source = table.getColumn(sourceId);
  const hovered = table.getColumn(hoveredId);
  if (!source || !hovered) return hoveredId;
  const sourceParentId = parentOf(source)?.id;
  let current: Column<T, unknown> = hovered;
  // 부모가 같아지면 형제다. 조상이 끊기면 멈춘다
  while (parentOf(current)?.id !== sourceParentId) {
    const next: Column<T, unknown> | undefined = parentOf(current);
    if (!next) break;
    current = next;
  }
  return current.id;
}

/**
 * 헤더 드래그로 `columnId` 를 `targetId` 곁에 놓을 수 있는지 본다 — 표시 전용 열·자기 자신·고정 상태가 다른 열·그룹핑 중인 열·부모가 다른 열이면 거짓이다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param columnId - 대상 열의 ID.
 * @param targetId - 끌어 놓을 위치의 대상 열 ID.
 */
export function canDropColumn<T extends RowData>(table: Table<T>, columnId: string, targetId: string): boolean {
  if (!columnId || !targetId || columnId === targetId) return false;
  const source = table.getColumn(columnId);
  const target = table.getColumn(targetId);
  if (!source || !target || isOrderFixed(source) || isOrderFixed(target)) return false;
  if ((source.getIsPinned() || false) !== (target.getIsPinned() || false)) return false;
  // 그룹핑 중인 열은 배치(groupedColumnMode)가 순서를 정한다 — 드래그 대상에서 뺀다
  const grouping = table.getState().grouping ?? [];
  if (grouping.includes(columnId) || grouping.includes(targetId)) return false;
  // 컬럼 그룹 경계 — 부모가 다르면(한쪽만 그룹에 속해도) 거부한다
  if (parentOf(source)?.id !== parentOf(target)?.id) return false;
  return true;
}

/**
 * `columnId` 를 `targetId` 의 앞/뒤로 옮긴다 (고정한 열이면 `columnPinning`, 아니면 `columnOrder` 상태). 불가하면 아무것도 안 한다.
 *
 * 둘 다 **블록 단위**다 — 그룹 헤더를 끌면 그 그룹의 leaf 가 통째로 움직이고, 그룹 헤더에 놓으면
 * 그 그룹 블록의 앞/뒤에 들어간다. leaf 는 자기 하나를 블록으로 옮긴다.
 *
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param columnId - 대상 열의 ID.
 * @param targetId - 열을 끌어 놓을 대상 열 ID.
 */
export function moveColumnTo<T extends RowData>(
  table: Table<T>, columnId: string, targetId: string, side: DropSide,
): boolean {
  if (!canDropColumn(table, columnId, targetId)) return false;
  const block = columnBlockIds(table, columnId);
  const region = regionOf(table, columnId);
  const order = region.order.filter((id) => !block.includes(id));
  const targetBlock = columnBlockIds(table, targetId);
  let min = -1;
  let max = -1;
  order.forEach((id, index) => {
    if (!targetBlock.includes(id)) return;
    if (min < 0) min = index;
    max = index;
  });
  if (min < 0) return false;
  order.splice(side === "before" ? min : max + 1, 0, ...block);
  region.write(order);
  return true;
}

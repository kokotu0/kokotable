import type { RowData } from "@tanstack/react-table";
import { headerMetaOf } from "../../../../core/src/columns/headerMeta";
import { createRegistry, type MenuItemDef, type MenuPatch, type Registry } from "../registry";
import { canMoveColumn, canToggleColumn, moveColumn, pinColumnGroup, setColumnGroupVisibility } from "../columns/columnOrder";
import { aggregationLabel, aggregations, type AggregationDef, type AggregationSpec } from "../../../../core/src/grouping/aggregate";
import type { DataTable } from "../../../../core/src/types/table";
import type { TableColumnDefs } from "../../../../core/src/types/column";
import { aggregatableColumns, toggleAggregation } from "../grouping/aggregation";
import type { HeaderCapabilities, HeaderContext } from "../columns/headerTypes";

/**
 * 컬럼 메뉴 항목이 받는 컨텍스트.
 * `HeaderContext` + 그룹핑 상태 + 필터 열기(소비자가 `onOpenFilter` 를 줄 때만) + 클립보드.
 * `can` 은 헤더 `rules` 와 TanStack 옵션을 합친 결과 — 기본 항목의 `when` 이 본다.
 */
export interface ColumnMenuCtx<T extends RowData = any> extends HeaderContext<T> {
  /** 판별자 — 행 메뉴 항목을 컬럼 레지스트리에 넣으면 컴파일 오류가 나게 */
  readonly kind: "column";
  /** 메뉴 항목을 표시할 때 사용할 헤더 기능 허용 상태. */
  can: HeaderCapabilities;
  /**
   * 이 헤더가 **컬럼 그룹**(다단 헤더의 묶음 노드)인가.
   * 참이면 leaf 전용 항목은 전부 빠지고 `columnGroup.*` 만 남는다 — 그룹 노드에는 정렬·필터가 없다.
   */
  isGroup: boolean;
  /** 그룹을 묶는 열 ID 목록. 앞의 열부터 바깥 그룹이 된다. */
  grouping: string[];
  /** 있을 때만 `group.add` / `group.remove` 가 보인다 */
  setGrouping?: (grouping: string[]) => void;
  /** 있을 때만 `filter.open` 이 보인다 — `TableContent`/Provider `onOpenFilter` */
  openFilter?: () => void;
  /** 현재 집계 명세 — `setAggregation` 과 함께 있을 때만 "집계" 항목이 보인다(그룹핑 중, 집계 가능 컬럼) */
  aggregation?: AggregationSpec;
  /** 변경한 열별 집계 명세를 적용한다. */
  setAggregation?: (next: AggregationSpec) => void;
  /** 집계 레지스트리 — Provider 집계를 얹은 것(`useAggregations()`). 없으면 전역 `aggregations` */
  aggregations?: Registry<AggregationDef>;
  /** 문자열을 클립보드로 복사한다. */
  copy: (text: string) => void;
}

/** 컬럼 메뉴 항목 정의 하나 — `ColumnMenuCtx` 를 받는 `MenuItemDef` 다. Provider `menus.column` 패치의 `add`·`replace` 에 넣는다. */
export type ColumnMenuItemDef<T extends RowData = any> = MenuItemDef<ColumnMenuCtx<T>>;
/** 기본 컬럼 메뉴를 고치는 패치 — add · remove · replace · order 로 Provider `menus.column` 에 준다. */
export type ColumnMenuPatch<T extends RowData = any> = MenuPatch<ColumnMenuCtx<T>>;

/**
 * 이 열의 집계 후보 — 서버 모드면 서버가 계산하는 함수만(모르는 함수는 요청에서 빠져 빈 값이 되므로),
 * Provider 집계도 함께 본다. 집계 칩(`AggregationChips`)과 같은 규칙.
 */
function aggregationCandidate<T extends RowData>(ctx: ColumnMenuCtx<T>) {
  const serverOnly = (ctx.table as DataTable<T>).data?.mode === "server";
  const [candidate] = aggregatableColumns(ctx.table.options.columns as TableColumnDefs<any>, {
    columnIds: [ctx.column.id], serverOnly, registry: ctx.aggregations,
  });
  return candidate;
}

/** 기본 컬럼 메뉴 항목의 `group` 이름 모음 — 같은 group 끼리 묶이고 사이에 구분선이 들어간다. 커스텀 항목을 기본 묶음에 넣을 때 쓴다. */
export const COLUMN_MENU_GROUP = {
  sort: "sort", pin: "pin", move: "move", visibility: "visibility", group: "group", filter: "filter", size: "size", copy: "copy",
  /** 컬럼 그룹(다단 헤더) 헤더 전용 */
  columnGroup: "columnGroup",
} as const;

/** 헤더 문자열 — 헤더가 문자열이면 그것, 아니면 id
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 */
export function columnHeaderText<T extends RowData>(ctx: Pick<ColumnMenuCtx<T>, "column">): string {
  const header = ctx.column.columnDef.header;
  return headerMetaOf(ctx.column.columnDef).headerText ?? (typeof header === "string" ? header : ctx.column.id);
}

/** 다른 열로 이미 정렬 중이라 이 열을 다음 기준으로 더할 수 있는가 */
const canAddSort = (ctx: ColumnMenuCtx<any>) =>
  !!ctx.sort && ctx.can.canSort && ctx.sort.multi !== false && !ctx.sortState && ctx.sort.getSort().length > 0;

/**
 * 아이콘 없는 기본 컬럼 메뉴 — 정렬 / 고정 / 이동 / 숨기기 / 그룹 기준 / 필터 열기 / 너비 초기화 / 헤더 복사.
 * 각 항목의 `when` 이 규칙(`ctx.can`)·상태를 본다. 라벨은 `ctx.labels.ui` 에서 온다.
 * 화면 키트는 같은 id 에 아이콘을 붙여 쓴다.
 */
// 지금 할 수 없는 항목(정렬 전의 정렬 해제, 이미 왼쪽 고정인 열의 왼쪽 고정, 끝 열의 이동)은 흐리게 두지 않고 뺀다 — 메뉴가 짧아진다
export const headlessColumnMenuDefs: Array<ColumnMenuItemDef<any>> = [
  // ── 컬럼 그룹(다단 헤더) 헤더 전용 — 그 그룹의 leaf 전체에 걸린다 ──
  {
    id: "columnGroup.hide", group: COLUMN_MENU_GROUP.columnGroup, order: 1,
    label: (ctx) => ctx.labels.ui.columnGroupHide,
    when: (ctx) => ctx.isGroup && ctx.can.canHide && ctx.column.getLeafColumns().some(canToggleColumn),
    run: (ctx) => setColumnGroupVisibility(ctx.table, ctx.column, false),
  },
  {
    id: "columnGroup.pinLeft", group: COLUMN_MENU_GROUP.columnGroup, order: 2,
    label: (ctx) => ctx.labels.ui.columnGroupPinLeft,
    when: (ctx) => ctx.isGroup && ctx.can.canPin && !(ctx.column.getLeafColumns().every((leaf) => leaf.getIsPinned() === "left")),
    run: (ctx) => pinColumnGroup(ctx.table, ctx.column.id, "left"),
  },
  {
    id: "columnGroup.pinRight", group: COLUMN_MENU_GROUP.columnGroup, order: 3,
    label: (ctx) => ctx.labels.ui.columnGroupPinRight,
    when: (ctx) => ctx.isGroup && ctx.can.canPin && !(ctx.column.getLeafColumns().every((leaf) => leaf.getIsPinned() === "right")),
    run: (ctx) => pinColumnGroup(ctx.table, ctx.column.id, "right"),
  },
  {
    id: "columnGroup.unpin", group: COLUMN_MENU_GROUP.columnGroup, order: 4,
    label: (ctx) => ctx.labels.ui.columnGroupUnpin,
    when: (ctx) => ctx.isGroup && ctx.column.getLeafColumns().some((leaf) => !!leaf.getIsPinned()),
    run: (ctx) => pinColumnGroup(ctx.table, ctx.column.id, false),
  },
  {
    id: "sort.asc", group: COLUMN_MENU_GROUP.sort, order: 10,
    label: (ctx) => ctx.labels.ui.sortAsc,
    when: (ctx) => !!ctx.sort && ctx.can.canSort && (!ctx.sortState || ctx.sortState.desc),
    // 이미 여러 기준 중 하나면 다른 기준은 두고 방향만 바꾼다
    run: (ctx) => ctx.sort?.toggleSort(ctx.column.id, { desc: false, multi: !!ctx.sortState }),
  },
  {
    id: "sort.desc", group: COLUMN_MENU_GROUP.sort, order: 11,
    label: (ctx) => ctx.labels.ui.sortDesc,
    when: (ctx) => !!ctx.sort && ctx.can.canSort && (!ctx.sortState || !ctx.sortState.desc),
    run: (ctx) => ctx.sort?.toggleSort(ctx.column.id, { desc: true, multi: !!ctx.sortState }),
  },
  {
    id: "sort.clear", group: COLUMN_MENU_GROUP.sort, order: 12,
    label: (ctx) => ctx.labels.ui.clearSort,
    when: (ctx) => !!ctx.sort && ctx.can.canSort && !!ctx.sortState,
    run: (ctx) => ctx.sort?.clearSort(ctx.column.id),
  },
  {
    id: "sort.addAsc", group: COLUMN_MENU_GROUP.sort, order: 13,
    label: (ctx) => ctx.labels.ui.sortAddAsc,
    when: canAddSort,
    run: (ctx) => ctx.sort?.toggleSort(ctx.column.id, { desc: false, multi: true }),
  },
  {
    id: "sort.addDesc", group: COLUMN_MENU_GROUP.sort, order: 14,
    label: (ctx) => ctx.labels.ui.sortAddDesc,
    when: canAddSort,
    run: (ctx) => ctx.sort?.toggleSort(ctx.column.id, { desc: true, multi: true }),
  },
  {
    id: "pin.left", group: COLUMN_MENU_GROUP.pin, order: 20,
    label: (ctx) => ctx.labels.ui.pinLeft,
    when: (ctx) => ctx.can.canPin && !(ctx.column.getIsPinned() === "left"),
    run: (ctx) => pinColumnGroup(ctx.table, ctx.column.id, "left"),
  },
  {
    id: "pin.right", group: COLUMN_MENU_GROUP.pin, order: 21,
    label: (ctx) => ctx.labels.ui.pinRight,
    when: (ctx) => ctx.can.canPin && !(ctx.column.getIsPinned() === "right"),
    run: (ctx) => pinColumnGroup(ctx.table, ctx.column.id, "right"),
  },
  {
    id: "pin.clear", group: COLUMN_MENU_GROUP.pin, order: 22,
    label: (ctx) => ctx.labels.ui.unpin,
    when: (ctx) => ctx.can.canPin && !!ctx.column.getIsPinned(),
    run: (ctx) => pinColumnGroup(ctx.table, ctx.column.id, false),
  },
  {
    id: "move.left", group: COLUMN_MENU_GROUP.move, order: 30,
    label: (ctx) => ctx.labels.ui.moveLeft,
    when: (ctx) => canMoveColumn(ctx.table, ctx.column.id, "left"),
    run: (ctx) => moveColumn(ctx.table, ctx.column.id, "left"),
  },
  {
    id: "move.right", group: COLUMN_MENU_GROUP.move, order: 31,
    label: (ctx) => ctx.labels.ui.moveRight,
    when: (ctx) => canMoveColumn(ctx.table, ctx.column.id, "right"),
    run: (ctx) => moveColumn(ctx.table, ctx.column.id, "right"),
  },
  {
    id: "hide", group: COLUMN_MENU_GROUP.visibility, order: 40,
    label: (ctx) => ctx.labels.ui.hide,
    when: (ctx) => ctx.can.canHide,
    run: (ctx) => ctx.column.toggleVisibility(false),
  },
  {
    id: "group.add", group: COLUMN_MENU_GROUP.group, order: 50,
    label: (ctx) => ctx.labels.ui.groupBy,
    when: (ctx) => !!ctx.setGrouping && ctx.can.canGroup && !ctx.grouping.includes(ctx.column.id),
    run: (ctx) => ctx.setGrouping?.([...ctx.grouping, ctx.column.id]),
  },
  {
    // 집계 함수 토글 — 그룹핑 중이고 이 컬럼이 집계 후보일 때만. 함수마다 항목 하나(체크 표시).
    id: "aggregate", group: COLUMN_MENU_GROUP.group, order: 55,
    label: (ctx) => ctx.labels.ui.aggregation,
    when: (ctx) => !!ctx.setAggregation && ctx.grouping.length > 0 && !ctx.grouping.includes(ctx.column.id)
      && aggregationCandidate(ctx) !== undefined,
    run: () => {},
    items: (ctx) => {
      const candidate = aggregationCandidate(ctx);
      const current = ctx.aggregation?.[ctx.column.id] ?? [];
      const registry = ctx.aggregations ?? aggregations;
      const names = ctx.labels.aggregations as Record<string, string | undefined>;
      return (candidate?.keys ?? []).map((fn) => ({
        id: `aggregate.${fn}`,
        // 부모 항목은 items 로 대체되므로 라벨에 "집계 · " 를 붙여 맥락을 남긴다
        label: `${ctx.labels.ui.aggregation} · ${names[fn] ?? aggregationLabel(fn, registry)}${current.includes(fn) ? " ✓" : ""}`,
        run: () => ctx.setAggregation?.(toggleAggregation(ctx.aggregation ?? {}, ctx.column.id, fn)),
      }));
    },
  },
  {
    id: "group.remove", group: COLUMN_MENU_GROUP.group, order: 51,
    label: (ctx) => ctx.labels.ui.ungroup,
    when: (ctx) => !!ctx.setGrouping && ctx.grouping.includes(ctx.column.id),
    run: (ctx) => ctx.setGrouping?.(ctx.grouping.filter((id) => id !== ctx.column.id)),
  },
  {
    id: "filter.open", group: COLUMN_MENU_GROUP.filter, order: 60,
    label: (ctx) => ctx.labels.ui.openFilter,
    when: (ctx) => !!ctx.openFilter && ctx.can.canFilter,
    run: (ctx) => ctx.openFilter?.(),
  },
  {
    id: "resize.reset", group: COLUMN_MENU_GROUP.size, order: 70,
    label: (ctx) => ctx.labels.ui.resetColumnSize,
    when: (ctx) => ctx.can.canResize,
    disabled: (ctx) => ctx.column.getSize() === (ctx.column.columnDef.size ?? ctx.table._getDefaultColumnDef().size),
    run: (ctx) => ctx.column.resetSize(),
  },
  {
    id: "copy.header", group: COLUMN_MENU_GROUP.copy, order: 80,
    label: (ctx) => ctx.labels.ui.copyHeader,
    run: (ctx) => ctx.copy(columnHeaderText(ctx)),
  },
];

/** 아이콘 없는 내장 컬럼 메뉴 레지스트리 — `KokoHeadlessProvider` 의 기본값. 화면 키트는 아이콘을 붙인 자기 레지스트리를 내린다. */
export const headlessColumnMenuRegistry: Registry<ColumnMenuItemDef<any>> = createRegistry(headlessColumnMenuDefs);

/**
 * 메뉴 정의 목록에 id 별 아이콘을 붙인다 — `items` 로 펼쳐지는 항목에도 그 id 로 붙인다.
 * 화면 키트가 아이콘 없는 기본 정의(`headlessColumnMenuDefs`·`headlessRowMenuDefs`)에서 자기 정의를 만들 때 쓴다.
 *
 * @param defs - 아이콘을 붙일 정의 목록.
 * @param icons - 항목 id → 아이콘(또는 문맥별 아이콘 함수).
 */
export function withMenuIcons<Ctx>(
  defs: ReadonlyArray<MenuItemDef<Ctx>>, icons: (id: string) => MenuItemDef<Ctx>["icon"],
): Array<MenuItemDef<Ctx>> {
  const decorate = (def: MenuItemDef<Ctx>): MenuItemDef<Ctx> => {
    const icon = icons(def.id);
    const items = def.items;
    if (icon === undefined && !items) return def;
    const out: MenuItemDef<Ctx> = { ...def };
    if (icon !== undefined) out.icon = icon;
    if (items) out.items = (ctx) => items(ctx).map(decorate);
    return out;
  };
  return defs.map(decorate);
}

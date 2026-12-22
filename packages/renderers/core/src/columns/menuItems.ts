import type { ReactNode } from "react";
import type { AggregationDef, AggregationSpec } from "../../../../core/src/grouping/aggregate";
import type { Column, Header, Row, RowData, Table } from "@tanstack/react-table";
import type { SortSource } from "../../../../core/src/types/sources";
import type { KokoTableLabels } from "../labels";
import type { Registry } from "../registry";
import type { MenuItemSpec } from "../menus/menuSpec";
import { menuSpecsFrom } from "../menus/resolve";
import { copyToClipboard } from "../menus/copy";
import { headlessColumnMenuRegistry, type ColumnMenuCtx, type ColumnMenuItemDef } from "../menus/columnMenu";
import { headlessRowMenuRegistry, type GroupRowCtx, type RowMenuCtx, type RowMenuItemDef } from "../menus/rowMenu";
import type { HeaderDef } from "./headerTypes";
import {
  applyHeaderRules, createHeaderContext, headlessDefaultHeader, headlessHeaderRegistry, resolveHeaderDef,
} from "./defineHeader";

// ── 컬럼 메뉴 ──

/**
 * `ColumnMenu` 가 받는 최소 컨텍스트. 레지스트리 항목은 이것을 `ColumnMenuCtx` 로 넓힌 것을 받는다.
 * `header`·`labels` 는 없으면 테이블에서 찾는다/기본값을 쓴다.
 */
export interface ColumnMenuContext<T extends RowData = any> {
  /** 대상 열. */
  column: Column<T, unknown>;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
  /** 정렬 상태와 방향 전환을 제공하는 소스. */
  sort?: SortSource;
  /** 현재 그룹 기준 — `TableContent grouping` prop 또는 `table.getState().grouping` */
  grouping: string[];
  /** 있을 때만 "그룹 기준 추가/제거" 항목이 생긴다 */
  onGroupingChange?: (grouping: string[]) => void;
  /** 있을 때만 "필터 열기" 항목이 생긴다 */
  openFilter?: () => void;
  /** 그룹핑 중 집계 함수 토글 — 둘 다 있을 때만 "집계" 항목이 생긴다 */
  aggregation?: AggregationSpec;
  /** 변경한 열별 집계 명세를 전달한다. */
  onAggregationChange?: (next: AggregationSpec) => void;
  /** 집계 레지스트리 — `ColumnMenu` 가 Provider 집계를 얹어 채운다. 없으면 전역 `aggregations` */
  aggregations?: Registry<AggregationDef>;
  /** 열 머리글. */
  header?: Header<T, unknown>;
  /** 문자열을 클립보드로 복사할 콜백. */
  copy?: (text: string) => void;
}

/** 해석된 컬럼 메뉴 항목 하나 — `ColumnMenuContext` 를 받는 `MenuItemSpec` 이다. `columnMenuItems` prop 이 이 배열을 손본다. */
export type ColumnMenuItem<T extends RowData = any> = MenuItemSpec<ColumnMenuContext<T>>;

/** `columnMenuItems` prop 의 인자 — 기본 항목을 받아 추가·제거·재배열한 배열을 돌려준다 */
export interface ColumnMenuItemsContext<T extends RowData = any> extends ColumnMenuContext<T> {
  /** 기본 열 메뉴 항목 목록. */
  defaultItems: Array<ColumnMenuItem<T>>;
}

/** `columnMenuItems`(`ColumnMenu items`) prop 의 꼴 — 기본 항목(`ctx.defaultItems`)을 받아 추가·제거·재배열한 배열을 돌려준다. */
export type ColumnMenuItemsFn<T extends RowData = any> = (ctx: ColumnMenuItemsContext<T>) => Array<ColumnMenuItem<T>>;

/**
 * 레지스트리 ctx 로 해석된 항목을 다른 ctx 의 `MenuItemSpec` 으로 — 라벨·disabled 는 값으로 굳히고,
 * 콜백은 레지스트리 ctx 를 닫아 둔다 (`MenuItemList` 가 넘기는 ctx 와 무관하게 동작한다).
 */
function narrowSpecs<From, To>(specs: Array<MenuItemSpec<From>>, ctx: From): Array<MenuItemSpec<To>> {
  return specs.map((spec) => ({
    key: spec.key,
    divider: spec.divider,
    icon: spec.icon,
    label: typeof spec.label === "function" ? spec.label(ctx) : spec.label,
    disabled: typeof spec.disabled === "function" ? spec.disabled(ctx) : spec.disabled,
    hidden: typeof spec.hidden === "function" ? spec.hidden(ctx) : spec.hidden,
    onClick: spec.onClick ? () => spec.onClick!(ctx) : undefined,
  }));
}

function leafHeaderOf<T extends RowData>(table: Table<T>, column: Column<T, unknown>): Header<T, unknown> {
  const found = table.getLeafHeaders().find((header) => header.column.id === column.id)
    ?? table.getFlatHeaders().find((header) => header.column.id === column.id);
  if (found) return found;
  // 헤더 그룹이 아직 없을 때(테스트·단독 사용) — 컬럼만으로 최소 헤더를 흉내낸다
  return {
    id: column.id, column, colSpan: 1, rowSpan: 1, depth: 0, index: 0, isPlaceholder: false,
    placeholderId: undefined, subHeaders: [], headerGroup: undefined as never,
    getContext: () => ({ table, header: undefined as never, column }),
    getLeafHeaders: () => [], getSize: () => column.getSize(), getStart: () => 0, getResizeHandler: () => () => {},
  } as unknown as Header<T, unknown>;
}

/** 헤더 정의를 id 로 찾을 내장 레지스트리와 아무것도 맞지 않을 때의 정의 — 화면 키트가 자기 내장 정의를 넘긴다. */
export interface BuiltinHeaders {
  /** id 로 찾을 내장 헤더 정의. */
  registry: Registry<HeaderDef<any>>;
  /** 아무것도 맞지 않을 때의 정의. */
  fallback: HeaderDef<any>;
}

const HEADLESS_BUILTIN_HEADERS: BuiltinHeaders = { registry: headlessHeaderRegistry, fallback: headlessDefaultHeader };

/**
 * 열 메뉴의 최소 문맥을 레지스트리용 `ColumnMenuCtx` 로 넓힌다.
 * 헤더 정의의 `rules` 를 여기서도 해석한다 — 헤더 셀 없이 `ColumnMenu` 만 써도 규칙이 같게.
 * 내장 정의(`default`·`compact`)에는 규칙이 없어 화면 키트의 내장 정의와 같은 답을 낸다.
 *
 * @param ctx - 열 메뉴의 최소 문맥.
 * @param labels - 표시 문구.
 * @param headers - 열의 헤더 정의를 찾을 Provider 헤더 목록.
 * @param builtin - 화면 키트의 내장 헤더 정의 — 없으면 아이콘·슬롯 없는 내장 정의.
 */
export function createColumnMenuCtx<T extends RowData>(
  ctx: ColumnMenuContext<T>, labels: KokoTableLabels, headers: ReadonlyArray<HeaderDef<T>> = [],
  builtin: BuiltinHeaders = HEADLESS_BUILTIN_HEADERS,
): ColumnMenuCtx<T> {
  const header = ctx.header ?? leafHeaderOf(ctx.table, ctx.column);
  const base = createHeaderContext<T>({ header, column: ctx.column, table: ctx.table, sort: ctx.sort, labels });
  const def = resolveHeaderDef(base, headers, builtin.registry, builtin.fallback);
  const can = applyHeaderRules(base, def);
  // 컬럼 그룹(다단 헤더의 묶음 노드)인가 — leaf 가 둘 이상 묶여 있으면 그룹이다
  const isGroup = (ctx.column.columns?.length ?? 0) > 0;
  return {
    ...base,
    kind: "column",
    can,
    isGroup,
    grouping: ctx.grouping,
    setGrouping: ctx.onGroupingChange,
    openFilter: ctx.openFilter,
    aggregation: ctx.aggregation,
    setAggregation: ctx.onAggregationChange,
    aggregations: ctx.aggregations,
    copy: ctx.copy ?? copyToClipboard,
  };
}

/**
 * 기본 컬럼 메뉴 항목 — 레지스트리(`registry` 미지정 시 아이콘 없는 내장 세트)를 해석한 결과.
 * 정렬 / 고정 / 이동 / 숨기기 / 그룹 기준(콜백 있을 때) / 필터 열기(콜백 있을 때) / 너비 초기화(리사이즈 켜져 있을 때) / 헤더 복사.
 * 조건에 맞지 않는 항목은 아예 넣지 않는다 (`hidden` 이 아니라).
 *
 * @param ctx - 열 메뉴의 최소 문맥.
 * @param labels - 표시 문구.
 * @param registry - 항목을 꺼낼 컬럼 메뉴 레지스트리.
 * @param headers - 열 메뉴에서 사용할 헤더 정의 목록.
 * @param builtin - 화면 키트의 내장 헤더 정의 — 없으면 아이콘·슬롯 없는 내장 정의.
 */
export function defaultColumnMenuItems<T extends RowData>(
  ctx: ColumnMenuContext<T>, labels: KokoTableLabels,
  registry: Registry<ColumnMenuItemDef<any>> = headlessColumnMenuRegistry,
  headers: ReadonlyArray<HeaderDef<T>> = [],
  builtin: BuiltinHeaders = HEADLESS_BUILTIN_HEADERS,
): Array<ColumnMenuItem<T>> {
  const menuCtx = createColumnMenuCtx(ctx, labels, headers, builtin);
  // 그룹 헤더에서는 `columnGroup.*` 와 이동만 남긴다 — 그룹 노드에는 정렬·필터·너비가 없고,
  // leaf 전용 항목이 섞이면 "눌러도 아무 일도 안 나는" 메뉴가 된다
  const defs = menuCtx.isGroup
    ? registry.list().filter((def) => def.id.startsWith("columnGroup.") || def.group === "move")
    : registry.list().filter((def) => !def.id.startsWith("columnGroup."));
  return narrowSpecs<ColumnMenuCtx<T>, ColumnMenuContext<T>>(menuSpecsFrom(defs, menuCtx), menuCtx);
}

// ── 행 컨텍스트 메뉴 ──

/** `rowMenuItems` prop 이 받는 것 — 레지스트리 ctx 에 기본 항목을 더한 것 */
export interface RowMenuContext<T extends RowData = any> extends RowMenuCtx<T> {
  /** 레지스트리를 해석한 기본 항목 (말단: 행 복사 / 그룹: 펼치기·접기·N단계까지 펼치기) */
  defaultItems: Array<RowMenuItem<T>>;
}

/** 해석된 행 메뉴 항목 하나 — `RowMenuContext` 를 받는 `MenuItemSpec` 이다. `rowMenuItems` prop 이 이 배열을 손본다. */
export type RowMenuItem<T extends RowData = any> = MenuItemSpec<RowMenuContext<T>>;
/** `rowMenuItems` prop 의 꼴 — 기본 항목(`ctx.defaultItems`)을 받아 추가·제거·재배열한 배열을 돌려준다. */
export type RowMenuItemsFn<T extends RowData = any> = (ctx: RowMenuContext<T>) => Array<RowMenuItem<T>>;

/** 행 메뉴를 만들 때 주는 것 — 말단 행이면 `row`, 그룹 행이면 `group`. */
export interface RowMenuTarget<T extends RowData = any> {
  /** 말단 행. 그룹 행이면 없다. */
  row?: Row<T>;
  /** 표 인스턴스. */
  table: Table<T>;
  /** 그룹 행일 때의 그룹 문맥. */
  group?: GroupRowCtx<T>;
  /** 클립보드 복사 — 없으면 `copyToClipboard`. */
  copy?: (text: string) => void;
}

/** 행 메뉴 문맥에 기본 `copy`·`labels` 를 채워 레지스트리용 `RowMenuCtx` 를 만든다.
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 * @param labels - 표시 문구.
 */
export function createRowMenuCtx<T extends RowData>(ctx: RowMenuTarget<T>, labels: KokoTableLabels): RowMenuCtx<T> {
  return { kind: "row", row: ctx.row, table: ctx.table, group: ctx.group, labels, copy: ctx.copy ?? copyToClipboard };
}

/** 기본 행 메뉴 항목 — 레지스트리(`registry` 미지정 시 아이콘 없는 내장 세트)를 해석한 결과
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 * @param labels - 표시 문구.
 * @param registry - 항목을 꺼낼 행 메뉴 레지스트리.
 */
export function defaultRowMenuItems<T extends RowData>(
  ctx: RowMenuTarget<T>, labels: KokoTableLabels,
  registry: Registry<RowMenuItemDef<any>> = headlessRowMenuRegistry,
): Array<RowMenuItem<T>> {
  const menuCtx = createRowMenuCtx(ctx, labels);
  return menuSpecsFrom(registry.list(), menuCtx).map((spec) => ({
    ...spec,
    onClick: spec.onClick ? () => spec.onClick!(menuCtx) : undefined,
  }));
}

/** 그룹 행의 기본 메뉴 항목만 반환한다. 말단 행이면 빈 배열이다.
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 * @param labels - 표시 문구.
 * @param registry - 항목을 꺼낼 행 메뉴 레지스트리.
 */
export function defaultGroupRowMenuItems<T extends RowData>(
  ctx: { row?: Row<T>; table: Table<T>; group?: GroupRowCtx<T> }, labels: KokoTableLabels,
  registry: Registry<RowMenuItemDef<any>> = headlessRowMenuRegistry,
): Array<RowMenuItem<T>> {
  if (!ctx.group) return [];
  return defaultRowMenuItems({ table: ctx.table, group: ctx.group }, labels, registry);
}

// ── 그리기 앞 단계 ──

function resolve<Ctx, V>(value: V | ((ctx: Ctx) => V) | undefined, ctx: Ctx): V | undefined {
  return typeof value === "function" ? (value as (ctx: Ctx) => V)(ctx) : value;
}

/** 보이는 항목만 남기고, 앞·뒤·연속 구분선을 합친다
 * @param items - 숨김 여부를 평가하고 구분선을 정리할 메뉴 항목 목록.
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 */
export function visibleMenuItems<Ctx>(items: Array<MenuItemSpec<Ctx>>, ctx: Ctx): Array<MenuItemSpec<Ctx>> {
  const out: Array<MenuItemSpec<Ctx>> = [];
  for (const item of items) {
    if (resolve(item.hidden, ctx)) continue;
    if (item.divider) {
      if (out.length === 0 || out[out.length - 1]!.divider) continue;
      out.push(item);
    } else {
      out.push(item);
    }
  }
  while (out.length > 0 && out[out.length - 1]!.divider) out.pop();
  return out;
}

/** 그릴 준비가 끝난 메뉴 한 줄 — 구분선이거나, 값으로 굳힌 라벨·아이콘·비활성과 누를 때의 동작을 가진 항목. */
export type MenuEntry =
  | {
    /** 구분선의 키. */
    key: string;
    /** 구분선이다. */
    divider: true;
  }
  | {
    /** 항목의 키 — DOM `data-menu-key` 로 쓴다. */
    key: string;
    /** 항목이다. */
    divider?: false;
    /** 표시 내용. */
    label: ReactNode;
    /** 아이콘 — 화면 키트의 레지스트리가 붙인 것. 없으면 undefined. */
    icon?: ReactNode;
    /** 누를 수 없는가. */
    disabled: boolean;
    /** 누를 때 — 항목 동작을 부르고 메뉴를 닫는다(`onPick`). 화면 키트가 사건 전파를 끊은 뒤 부른다. */
    onSelect: () => void;
  };

/**
 * 메뉴 항목 배열을 그릴 줄 목록으로 — 숨김·구분선을 정리하고(`visibleMenuItems`) 라벨·비활성을 값으로 굳힌다.
 * 렌더러는 `divider` 면 구분선, 아니면 항목 하나를 그리고 누를 때 `onSelect` 를 부른다.
 *
 * @param items - 메뉴 항목 목록.
 * @param ctx - 항목 콜백에 넘길 문맥.
 * @param onPick - 항목을 누른 뒤(메뉴 닫기).
 */
export function resolveMenuEntries<Ctx>(
  items: Array<MenuItemSpec<Ctx>>, ctx: Ctx, onPick?: () => void,
): MenuEntry[] {
  return visibleMenuItems(items, ctx).map((item): MenuEntry => item.divider
    ? { key: item.key, divider: true }
    : {
      key: item.key,
      label: resolve(item.label, ctx),
      icon: item.icon,
      disabled: !!resolve(item.disabled, ctx),
      onSelect: () => {
        item.onClick?.(ctx);
        onPick?.();
      },
    });
}

'use client';
import { useState } from "react";
import type { Column, Header, RowData, Table } from "@tanstack/react-table";
import type { AggregationDef, AggregationSpec } from "../../../../core/src/grouping/aggregate";
import { aggregations as defaultAggregations } from "../../../../core/src/grouping/aggregate";
import type { Registry } from "../../../../core/src/registry";
import type { SortSource } from "../../../../core/src/types/sources";
import { layerRegistry } from "../cells";
import { useKokoHeadlessConfig } from "../provider";
import { slotClassName } from "../slots";
import type { ColumnMenuItemDef } from "../menus/columnMenu";
import type { HeaderDef, MenuAnchor, MenuPosition } from "./headerTypes";
import {
  defaultColumnMenuItems, resolveMenuEntries,
  type BuiltinHeaders, type ColumnMenuContext, type ColumnMenuItem, type ColumnMenuItemsFn, type MenuEntry,
} from "./menuItems";

/**
 * 요소 앵커인가 — 좌표 앵커(`{ top, left }`)와 가른다.
 * @param anchor - 메뉴를 열 자리.
 */
export function isElementAnchor(anchor: MenuAnchor): anchor is HTMLElement {
  return typeof (anchor as HTMLElement).getBoundingClientRect === "function";
}

/** `useColumnMenu` 의 입력 — 대상 열 · 표, 그룹핑 · 집계 · 필터 열기 콜백, 항목 손질, 바깥 앵커. */
export interface UseColumnMenuOptions<T extends RowData> {
  /** 표 인스턴스. */
  table: Table<T>;
  /** 대상 열. */
  column: Column<T, unknown>;
  /** 헤더 인스턴스 — 없으면 표에서 찾는다. */
  header?: Header<T, unknown>;
  /** 정렬 소스 — 없으면 정렬 항목이 빠진다. */
  sort?: SortSource;
  /** 현재 그룹 기준 — 없으면 `table.getState().grouping`. */
  grouping?: string[];
  /** 있으면 "그룹 기준 추가/제거" 항목이 생긴다. */
  onGroupingChange?: (grouping: string[]) => void;
  /** 열별 집계 명세. */
  aggregation?: AggregationSpec;
  /** 있으면(그룹핑 중) "집계" 항목이 생긴다. */
  onAggregationChange?: (next: AggregationSpec) => void;
  /** 있으면 "필터 열기" 항목이 생긴다 — 없으면 Provider `onOpenFilter`. */
  onOpenFilter?: (column: Column<T, unknown>, table: Table<T>) => void;
  /** 기본 항목을 받아 손본 항목을 돌려준다. */
  items?: ColumnMenuItemsFn<T>;
  /** 바깥 앵커 — 요소면 그 아래, 좌표면 그 자리. 있으면 안쪽 버튼 앵커보다 우선한다. */
  anchor?: MenuAnchor | null;
  /** 바깥 앵커로 연 메뉴를 닫을 때. */
  onAnchorClose?: () => void;
  /** 컬럼 메뉴 레지스트리 — 없으면 Provider `menus.column`. */
  registry?: Registry<ColumnMenuItemDef<any>>;
  /** 헤더 정의 목록 — 없으면 Provider `headers`. */
  headers?: ReadonlyArray<HeaderDef<T>>;
  /** 화면 키트의 내장 헤더 정의 — 없으면 아이콘 · 슬롯 없는 내장 정의. */
  builtinHeaders?: BuiltinHeaders;
}

/** `useColumnMenu` 의 결과 — 항목 · 그릴 줄 · 열림 상태 · 앵커 · 자리 class. */
export interface UseColumnMenuReturn<T extends RowData> {
  /** 항목 콜백에 넘길 문맥. */
  ctx: ColumnMenuContext<T>;
  /** 해석된 항목(손질 후) — 화면 키트의 항목 목록 부품에 그대로 넘긴다. */
  items: Array<ColumnMenuItem<T>>;
  /** 그릴 줄 — 구분선 또는 항목(누르면 동작 뒤 닫힘). */
  entries: MenuEntry[];
  /** 열려 있는가. */
  open: boolean;
  /** 안쪽 버튼으로 연 앵커 요소 — 버튼의 흐림 표시에 쓴다. */
  buttonAnchor: HTMLElement | null;
  /** 판을 붙일 요소 — 좌표로 열렸으면 null. */
  anchorElement: HTMLElement | null;
  /** 판을 띄울 좌표 — 요소로 열렸으면 null. */
  anchorPosition: MenuPosition | null;
  /** 안쪽 버튼으로 연다. */
  openAt: (element: HTMLElement) => void;
  /** 닫는다 — 바깥 앵커로 열렸으면 `onAnchorClose` 도 부른다. */
  close: () => void;
  /** 자리 class `koko-column-menu`. */
  className: string;
}

/**
 * 헤더 컬럼 메뉴의 상태 — 정렬 / 고정 / 이동 / 숨기기 / 그룹 기준 / 필터 열기 / 너비 초기화 / 헤더 복사.
 * 항목은 Provider `menus.column` 레지스트리에서 오고(`when` 으로 조건부), `items` 가 마지막으로 손본다.
 * 상태(정렬 · 고정 · 순서)가 바뀌면 비활성이 다시 계산되게 매 렌더 새로 만든다.
 *
 * @param options - 대상 열 · 표와 콜백.
 */
export function useColumnMenu<T extends RowData>({
  table, column, header, sort, grouping, onGroupingChange, aggregation, onAggregationChange, onOpenFilter, items,
  anchor, onAnchorClose, registry, headers, builtinHeaders,
}: UseColumnMenuOptions<T>): UseColumnMenuReturn<T> {
  const config = useKokoHeadlessConfig();
  const { labels } = config;
  // Provider 집계를 내장 위에 얹는다 — 집계 칩과 같은 캐시를 쓰므로 같은 레지스트리가 나온다
  const aggregations: Registry<AggregationDef> = layerRegistry(defaultAggregations, config.registries.aggregations);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const external: MenuAnchor | null = anchor ?? null;
  const close = () => {
    setAnchorEl(null);
    if (external) onAnchorClose?.();
  };

  const openFilter = (onOpenFilter ?? config.onOpenFilter) as ((column: Column<T, unknown>, table: Table<T>) => void) | undefined;
  const ctx: ColumnMenuContext<T> = {
    column, table, sort, header,
    grouping: grouping ?? table.getState().grouping ?? [],
    onGroupingChange,
    aggregation, onAggregationChange, aggregations,
    openFilter: openFilter ? () => openFilter(column, table) : undefined,
  };
  const defaultItems = defaultColumnMenuItems(
    ctx, labels, registry ?? config.menus.column, (headers ?? config.headers) as ReadonlyArray<HeaderDef<T>>, builtinHeaders,
  );
  const resolved: Array<ColumnMenuItem<T>> = items ? items({ ...ctx, defaultItems }) : defaultItems;

  const externalEl = external && isElementAnchor(external) ? external : null;
  const externalPos = external && !isElementAnchor(external) ? external : null;
  return {
    ctx,
    items: resolved,
    entries: resolveMenuEntries(resolved, ctx, close),
    open: !!anchorEl || !!external,
    buttonAnchor: anchorEl,
    anchorElement: externalPos ? null : (externalEl ?? anchorEl),
    anchorPosition: externalPos,
    openAt: setAnchorEl,
    close,
    className: slotClassName("columnMenu"),
  };
}

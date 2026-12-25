'use client';
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import type { Column, RowData, Table } from "@tanstack/react-table";
import { cascadeLevelsOf } from "../../../../core/src/columns/cascade";
import type { AggFnKey } from "../../../../core/src/grouping/aggregate";
import type { FlatItem, GroupTreeNode } from "../../../../core/src/grouping/grouping";
import { pathValueText } from "../../../../core/src/grouping/grouping";
import type { GroupCountDisplay, GroupRowLayout } from "../config";
import { isDisplayColumnId } from "../columns/displayColumnIds";
import type { KokoTableLabels } from "../labels";
import type { GroupRowCtx } from "../menus/rowMenu";
import { useTableLabels } from "../provider";
import { slotClassName } from "../slots";
import { formatAggregateValue, groupColumnLabel, showGroupCount } from "./columns";
import { formatAggValue } from "../grouping/aggregateChip";
import { tableLocaleOf } from "../../../../core/src/tableLocale";
import { resolveGroupValue } from "./groupValue";

/** 그룹 행 하나를 계산할 때 표에서 읽는 것 — `useTableBody` 의 값과 `TableContent` 의 그룹 props. */
export interface GroupRowContext<T extends RowData> {
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
  /** 그룹 기준 열 id (`useTableBody().groupingIds`). */
  groupingIds: string[];
  /** 실제로 그리는 열 (`useTableBody().renderedColumns`). */
  renderedColumns: Array<Column<T, unknown>>;
  /** 그룹 줄 건수 `(n)` 표시. */
  groupCount: GroupCountDisplay;
  /** 그룹 행 배치. */
  groupRowLayout: GroupRowLayout;
  /** 문구 묶음 — 없으면 `useGroupRow` 가 Provider 것을 읽는다. */
  labels?: KokoTableLabels;
  /** 그룹 노드가 펼쳐졌는지. */
  isGroupExpanded?: (node: GroupTreeNode<T>) => boolean;
  /** 그룹 펼침을 바꾼다 — 없으면 행이 눌리지 않는다(`tabIndex` -1). */
  onToggleGroup?: (node: GroupTreeNode<T>) => void;
  /** 그룹 행 메뉴의 "N단계까지 펼치기". */
  onExpandGroupToDepth?: (depth: number, node: GroupTreeNode<T>) => void;
  /** 단계마다 묶는 키(`ExpandState.levels`) — 통합 열을 단계별로 묶으면 `groupingIds` 보다 길다. 없으면 `groupingIds`. */
  groupLevels?: readonly string[];
  /** 그룹값 자리를 감싼다 — 기본 라벨을 받아 그 옆에 부가 정보를 붙인다. */
  renderGroupValue?: (ctx: { node: GroupTreeNode<T>; column: Column<T, unknown> | undefined; label: ReactNode; depth: number }) => ReactNode;
  /** 그룹 행 오른쪽 클릭 — 행 메뉴를 연다. */
  onContextMenu?: (event: MouseEvent<HTMLTableRowElement>, group: GroupRowCtx<T>) => void;
}

/**
 * 단계마다의 메뉴 이름 — 열 머리를 쓰고, 단계별로 묶은 통합 열은 "지역 1/2" · "지역 2/2" 처럼 단계 번호를 붙인다.
 * 하나로 묶은 통합 열(말단 필드 하나만 실린다)은 열 머리 그대로다.
 * @param table - 표.
 * @param levels - 단계마다 묶는 키(상위 → 하위).
 */
export function groupLevelNames<T extends RowData>(table: Table<T>, levels: readonly string[]): string[] {
  const headerOf = (column: Column<T, unknown> | undefined, fallback: string) => {
    const header = column?.columnDef.header;
    return typeof header === "string" ? header : fallback;
  };
  const columns = table.getAllLeafColumns();
  return levels.map((key) => {
    for (const column of columns) {
      const cascade = cascadeLevelsOf(column.columnDef);
      const index = cascade?.findIndex((level) => level.key === key) ?? -1;
      if (!cascade || index < 0) continue;
      const nested = cascade.length > 1 && cascade.every((level) => levels.includes(level.key));
      return nested ? `${headerOf(column, column.id)} ${index + 1}/${cascade.length}` : headerOf(column, column.id);
    }
    return headerOf(columns.find((column) => column.id === key), key);
  });
}

/** 그룹 행 안의 칸 종류 — 그룹값 · 표시 열(빈 칸) · 다른 그룹 열(빈 칸, 아래 선 없음) · 집계. */
export type GroupCellKind = "value" | "display" | "empty" | "aggregate";

/** 한 줄 그룹 행(`groupRowLayout: "inline"`)의 집계 글 하나. */
export interface InlineAggregate {
  /** React 열쇠 — `열-함수`. */
  key: string;
  /** 집계한 열 id. */
  columnId: string;
  /** 집계한 열의 표시 이름 — 글자 헤더, 없으면 id. */
  columnLabel: string;
  /** 집계 함수. */
  fn: string;
  /** 집계 함수의 짧은 이름(`labels.aggregationsShort`). */
  fnLabel: string;
  /** 값 글자 — 집계 칩과 같은 `formatAggValue`(열의 통화 · 단위 · 날짜 표기를 따른다. 값이 없으면 "-"). */
  valueText: string;
}

/** `useGroupRow` 가 돌려주는 것 — 그룹 행 하나의 상태 · 글 · 칸 배치 · 핸들러. */
export interface UseGroupRowReturn<T extends RowData> {
  /** 그룹 노드. */
  node: GroupTreeNode<T>;
  /** 0부터 시작하는 깊이. */
  depth: number;
  /** React 열쇠 — `group-` + 경로 값. */
  key: string;
  /** 펼쳐졌나. */
  expanded: boolean;
  /** 하위를 받는 중인가 — 펼침 단추에 진행 표시를 그린다. */
  pending: boolean;
  /** 펼침을 뒤집는다. */
  toggle: () => void;
  /** 펼침 단추의 접근명 — `labels.ui.collapseGroup` / `expandGroup`. */
  toggleLabel: string;
  /** 이 깊이의 그룹 열. */
  groupColumn: Column<T, unknown> | undefined;
  /** 이 깊이의 그룹 열 id. */
  groupColumnId: string;
  /** 기본 그룹값 라벨(`resolveGroupValue`). */
  label: ReactNode;
  /** 그릴 그룹값 — `renderGroupValue` 가 있으면 그것이 감싼 것. */
  value: ReactNode;
  /** 건수 `(n)` 을 그릴까(`groupCount`). */
  showCount: boolean;
  /** 건수 글 — `(n)`. */
  countText: string;
  /** 한 칸(`colSpan`)에 줄줄이 그리는가 — `inline` 배치이거나 그룹값을 맡을 열이 없을 때. */
  inline: boolean;
  /** 그룹값을 맡을 열 id — 그룹 열이 그려지면 그 열, 아니면 첫 데이터 열. */
  hostId: string | undefined;
  /** 열 → 그 칸의 종류. */
  cellKind: (column: Column<T, unknown>) => GroupCellKind;
  /** 한 줄 배치의 집계 글. */
  inlineAggregates: InlineAggregate[];
  /** 행 메뉴에 넘기는 그룹 문맥. */
  menuContext: GroupRowCtx<T>;
  /** `koko-group-row`. */
  className: string;
  /** 행 요소에 얹을 속성과 핸들러 — 행 전체 클릭 · Enter/Space 로 펼침, 오른쪽 클릭 메뉴. */
  rowProps: {
    "data-index": number | undefined;
    "data-group-depth": number;
    onClick: (event: MouseEvent<HTMLTableRowElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => void;
    tabIndex: number;
    onContextMenu: (event: MouseEvent<HTMLTableRowElement>) => void;
  };
  /** 행이 눌리는가(`onToggleGroup` 이 있다) — 손가락 커서 · hover 색. */
  clickable: boolean;
}

/**
 * 그룹 행 하나 — 펼침 · 그룹값 라벨 · 건수 · 칸 배치(그룹값 / 빈 칸 / 집계)와 행 핸들러.
 * @param item - 그룹 항목(`groupItems` 의 `type: "group"`).
 * @param ctx - 표에서 읽는 것.
 * @param virtualIndex - 가상화 중이면 그 항목 번호.
 */
export function useGroupRow<T extends RowData>(
  item: Extract<FlatItem<T>, { type: "group" }>, ctx: GroupRowContext<T>, virtualIndex?: number,
): UseGroupRowReturn<T> {
  const labels = useTableLabels();
  return groupRowState(item, ctx.labels ? ctx : { ...ctx, labels }, virtualIndex);
}

/**
 * `useGroupRow` 와 같은 계산을 훅 없이 — 그룹 행을 반복문 안에서 그리는 렌더러용(`ctx.labels` 를 준다).
 * @param item - 그룹 항목.
 * @param ctx - 표에서 읽는 것.
 * @param virtualIndex - 가상화 중이면 그 항목 번호.
 */
export function groupRowState<T extends RowData>(
  item: Extract<FlatItem<T>, { type: "group" }>, ctx: GroupRowContext<T>, virtualIndex?: number,
): UseGroupRowReturn<T> {
  const { table, groupingIds, renderedColumns, groupCount, groupRowLayout, isGroupExpanded, onToggleGroup,
    onExpandGroupToDepth, renderGroupValue, onContextMenu, groupLevels } = ctx;
  const labels = ctx.labels!;
  const node = item.node;
  const depth = item.depth;
  const expanded = isGroupExpanded?.(node) ?? false;
  const toggle = () => onToggleGroup?.(node);
  // 노드의 키로 열을 찾는다 — 통합 열을 단계 필드로 펴 묶으면(`grouping/cascade`) 깊이와 화면의 그룹 기준이 어긋난다.
  // 단계 필드(열이 아님)는 그 필드를 가진 통합 열이 맡는다
  const flatColumns = table.getAllFlatColumns();
  const groupColumnId = flatColumns.some((column) => column.id === node.groupKey)
    ? node.groupKey
    : groupingIds.find((id) => cascadeLevelsOf(flatColumns.find((column) => column.id === id)?.columnDef)
      ?.some((level) => level.key === node.groupKey)) ?? groupingIds[depth] ?? node.groupKey;
  const groupColumn = flatColumns.find((column) => column.id === groupColumnId);
  const groupSet = new Set(groupingIds.length > 0 ? groupingIds : [node.groupKey]);
  const label = resolveGroupValue(node, groupColumn, labels.ui);
  const value = renderGroupValue ? renderGroupValue({ node, column: groupColumn, label, depth }) : label;

  // 그룹값을 맡을 셀 — 그룹 컬럼이 그려지면 그 셀, 아니면(remove·숨김) 첫 데이터 컬럼
  const dataColumns = renderedColumns.filter((column) => !isDisplayColumnId(column.id));
  const hostId = dataColumns.some((column) => column.id === groupColumnId)
    ? groupColumnId
    : (dataColumns.find((column) => !groupSet.has(column.id)) ?? dataColumns[0])?.id;

  const menuContext: GroupRowCtx<T> = {
    node, depth, expanded, toggle,
    subLevels: [...(groupLevels ?? groupingIds).slice(depth + 1)],
    subLevelNames: groupLevelNames(table, groupLevels ?? groupingIds).slice(depth + 1),
    expandToDepth: onExpandGroupToDepth ? (target) => onExpandGroupToDepth(target, node) : undefined,
  };

  const aggregates = node.aggregates ?? {};
  const inlineAggregates: InlineAggregate[] = [];
  for (const [columnId, perFn] of Object.entries(aggregates)) {
    const column = flatColumns.find((candidate) => candidate.id === columnId);
    const columnLabel = column ? groupColumnLabel(column) : columnId;
    for (const [fn, aggValue] of Object.entries(perFn)) {
      inlineAggregates.push({
        key: `${columnId}-${fn}`, columnId, columnLabel, fn,
        fnLabel: labels.aggregationsShort[fn as AggFnKey] ?? fn,
        // 칩과 같은 글(`formatAggValue`). 값이 없으면 칸과 같은 "-"
        valueText: aggValue == null ? formatAggregateValue(aggValue)
          : formatAggValue(aggValue, fn, undefined, tableLocaleOf(table), column?.columnDef),
      });
    }
  }

  return {
    node,
    depth,
    key: `group-${node.path.map((p) => pathValueText(p.value)).join("/")}`,
    expanded,
    pending: !!node.isPending,
    toggle,
    // 그룹을 여는 단추라 행 확장(expand/collapse)과 다른 키 — 소비 앱이 행 확장 문구만 바꿔도 여기는 안 바뀐다
    toggleLabel: expanded ? labels.ui.collapseGroup : labels.ui.expandGroup,
    groupColumn,
    groupColumnId,
    label,
    value,
    showCount: showGroupCount(groupCount, node.count),
    countText: node.count == null ? "" : `(${node.count})`,
    inline: groupRowLayout === "inline" || hostId === undefined,
    hostId,
    cellKind: (column) => {
      if (column.id === hostId) return "value";
      if (isDisplayColumnId(column.id)) return "display";
      if (groupSet.has(column.id)) return "empty";
      return "aggregate";
    },
    inlineAggregates,
    menuContext,
    className: slotClassName("groupRow"),
    rowProps: {
      "data-index": virtualIndex,
      "data-group-depth": depth,
      // 화살표만 누를 수 있으면 표적이 너무 작다 — 행 전체를 누를 수 있게 한다
      onClick: (event) => { if (!event.defaultPrevented) toggle(); },
      onKeyDown: (event) => {
        if (event.defaultPrevented) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggle();
        }
      },
      tabIndex: onToggleGroup ? 0 : -1,
      onContextMenu: (event) => onContextMenu?.(event, menuContext),
    },
    clickable: !!onToggleGroup,
  };
}

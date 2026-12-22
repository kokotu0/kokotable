import type { ReactNode } from "react";
import { rowContextOf } from "../../../../core/src/rows/rowId";
import type { MenuItemSpec } from "./menuSpec";
import type { Row, RowData, Table } from "@tanstack/react-table";
import type { GroupTreeNode } from "../../../../core/src/grouping/grouping";
import type { TableRowAction, TableRowContext } from "../../../../core/src/definition/types";
import { cellText, valueOptionsOf } from "../../../../core/src/columns/cellDecor";
import { tableLocaleOf } from "../../../../core/src/tableLocale";
import type { OptionLabels } from "../../../../core/src/columns/optionLabels";
import { formatValueForExport } from "../../../../core/src/addons/exportData";
import { createRegistry, type MenuItemDef, type MenuPatch, type Registry } from "../registry";
import type { KokoTableLabels } from "../labels";

/** 그룹 행 우클릭 시 `ctx.group` */
export interface GroupRowCtx<T extends RowData = any> {
  /** 대상 그룹 노드. */
  node: GroupTreeNode<T>;
  /** 0부터 시작하는 그룹 깊이. */
  depth: number;
  /** 이 행이나 그룹이 펼쳐져 있는지 여부. */
  expanded: boolean;
  /** 그룹의 펼침 상태를 반전한다. */
  toggle: () => void;
  /** 이 그룹 아래 남은 단계의 묶는 키 (다음 단계부터) — 통합 열을 단계별로 묶으면 단계 필드 */
  subLevels: string[];
  /** `subLevels` 의 메뉴 이름 — 없으면 같은 id 의 열 머리 */
  subLevelNames?: string[];
  /** `TableContent onExpandGroupToDepth` 가 있을 때만 */
  expandToDepth?: (depth: number) => void;
}

/**
 * 행 메뉴 항목이 받는 컨텍스트.
 * 설계와 다른 점: `row` 는 선택 — 그룹 행에는 TanStack `Row` 가 없다(`group` 만 있다). `labels` 를 더했다.
 */
export interface RowMenuCtx<T extends RowData = any> {
  /** 판별자 — 컬럼 메뉴 항목을 행 레지스트리에 넣으면 컴파일 오류가 나게 */
  readonly kind: "row";
  /** 말단 행. 그룹 행이면 없다 */
  row?: Row<T>;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
  /** 그룹 행일 때 */
  group?: GroupRowCtx<T>;
  /** 문자열을 클립보드로 복사한다. */
  copy: (text: string) => void;
  /** 표시 문구를 재정의하는 라벨 묶음. */
  labels: KokoTableLabels;
}

/** 행 메뉴 항목 정의 하나 — `RowMenuCtx` 를 받는 `MenuItemDef` 다. Provider `menus.row` 패치의 `add`·`replace` 에 넣는다. */
export type RowMenuItemDef<T extends RowData = any> = MenuItemDef<RowMenuCtx<T>>;
/** 기본 행 메뉴를 고치는 패치 — add · remove · replace · order 로 Provider `menus.row` 에 준다. */
export type RowMenuPatch<T extends RowData = any> = MenuPatch<RowMenuCtx<T>>;

/** 기본 행 메뉴 항목의 `group` 이름 모음 — 복사·펼치기·단계 펼치기 묶음이다. 커스텀 항목을 기본 묶음에 넣을 때 쓴다. */
export const ROW_MENU_GROUP = { copy: "copy", expand: "expand", depth: "depth" } as const;

/** 그룹 컬럼의 표시 이름 — 헤더가 문자열이면 그것, 아니면 id */
function columnNameOf<T extends RowData>(table: Table<T>, columnId: string): string {
  const header = table.getColumn(columnId)?.columnDef.header;
  return typeof header === "string" ? header : columnId;
}

/**
 * 행 복사 텍스트 — 보이는 셀 값을 탭으로 잇는다 (스프레드시트에 붙여 넣기 좋게).
 * 선택지가 있는 열(참거짓 포함)은 칸과 같은 **라벨**을 복사한다 — `labels` 는 Provider `labels.ui` 의 "참"·"거짓".
 * 그 밖의 값은 날값 그대로다(숫자에 자릿점을 넣지 않아 붙여 넣은 쪽에서 셈이 된다). 날짜는 내보내기(`formatValueForExport`)와 같은 글
 *
 * @param row - 대상 행.
 * @param labels - 표시 문구를 재정의하는 라벨 묶음.
 */
export function rowCopyText<T extends RowData>(row: Row<T>, labels?: Partial<OptionLabels>): string {
  return row.getVisibleCells()
    .filter((cell) => !cell.column.id.startsWith("koko-row-"))
    .map((cell) => {
      const value = cell.getValue();
      if (value === null || value === undefined) return "";
      const options = valueOptionsOf(cell.column.columnDef, labels);
      const locale = tableLocaleOf(cell.getContext().table);
      if (options && options.length > 0) return cellText(cell.column.columnDef, value, labels, locale);
      // 날짜는 내보내기와 같은 지역 시각 글로 — JSON 으로 두면 따옴표 친 UTC 문자열이 붙여 넣어진다
      return formatValueForExport(value, locale);
    })
    .join("\t");
}

/**
 * 아이콘 없는 기본 행 메뉴 — 말단 행: 행 복사 / 그룹 행: 이 그룹 펼치기·접기, N단계까지 펼치기(단계마다), 하위 펼치기.
 * 화면 키트는 같은 id(펼친 항목은 `expandToDepth.<단계>`·`expandToDepth.all`)에 자기 아이콘을 붙여 쓴다.
 */
export const headlessRowMenuDefs: Array<RowMenuItemDef<any>> = [
  {
    id: "copy.row", group: ROW_MENU_GROUP.copy, order: 10,
    label: (ctx) => ctx.labels.ui.copyRow,
    when: (ctx) => !!ctx.row,
    run: (ctx) => { if (ctx.row) ctx.copy(rowCopyText(ctx.row, ctx.labels.ui)); },
  },
  {
    id: "expand", group: ROW_MENU_GROUP.expand, order: 20,
    label: (ctx) => ctx.labels.ui.expandGroup,
    when: (ctx) => !!ctx.group && !ctx.group.expanded,
    run: (ctx) => ctx.group?.toggle(),
  },
  {
    id: "collapse", group: ROW_MENU_GROUP.expand, order: 21,
    label: (ctx) => ctx.labels.ui.collapseGroup,
    when: (ctx) => !!ctx.group && ctx.group.expanded,
    run: (ctx) => ctx.group?.toggle(),
  },
  {
    id: "expandToDepth", group: ROW_MENU_GROUP.depth, order: 30,
    label: (ctx) => ctx.labels.ui.expandChildren,
    when: (ctx) => !!ctx.group?.expandToDepth && ctx.group.subLevels.length > 0,
    run: () => {},
    // 단계마다 하나 + "하위 펼치기"
    items: (ctx) => {
      const group = ctx.group!;
      const expandToDepth = group.expandToDepth!;
      const perLevel: Array<RowMenuItemDef<any>> = group.subLevels.map((columnId, index) => {
        const target = group.depth + 1 + index;
        return {
          id: `expandToDepth.${target}`,
          label: ctx.labels.ui.expandToDepth(index + 1, group.subLevelNames?.[index] ?? columnNameOf(ctx.table, columnId)),
          run: () => expandToDepth(target),
        };
      });
      return [
        ...perLevel,
        {
          id: "expandToDepth.all", label: ctx.labels.ui.expandChildren,
          run: () => expandToDepth(group.depth + group.subLevels.length + 1),
        },
      ];
    },
  },
];

/** 아이콘 없는 내장 행 메뉴 레지스트리 — `KokoHeadlessProvider` 의 기본값. */
export const headlessRowMenuRegistry: Registry<RowMenuItemDef<any>> = createRegistry(headlessRowMenuDefs);

// ── 행 작업 (정의의 `row.actions`) ──

/** 이 행에 보일 작업 — `show` 가 없으면 보인다
 * @param actions - 정의의 행 작업 목록.
 * @param row - 행의 원본 값.
 * @param ctx - 행 문맥.
 */
export function visibleRowActions<T extends RowData>(
  actions: ReadonlyArray<TableRowAction<T>>, row: T, ctx: TableRowContext,
): Array<TableRowAction<T>> {
  return actions.filter((action) => action.show?.(row, ctx) ?? true);
}

/**
 * 작업 열과 같은 조건과 행 문맥으로 오른쪽 클릭 메뉴를 만든다.
 * @param actions - 정의의 행 작업 목록.
 * @param row - 메뉴를 연 행.
 * @param dangerLabel - 위험한 작업의 문구에 화면 키트의 경고 색을 입힌다.
 */
export function resolveRowActionMenuItems<T extends RowData, Ctx>(
  actions: ReadonlyArray<TableRowAction<T>>, row: Row<T>, dangerLabel: (label: string) => ReactNode,
): Array<MenuItemSpec<Ctx>> {
  const ctx = rowContextOf(row);
  return visibleRowActions(actions, row.original, ctx).map((action) => ({
    key: `row-action.${action.id}`,
    label: action.danger ? dangerLabel(action.label) : action.label,
    icon: action.icon,
    onClick: () => action.onClick(row.original, ctx),
  }));
}

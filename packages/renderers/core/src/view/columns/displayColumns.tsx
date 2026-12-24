'use client';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, useVariants } from "../ui";
import { cn } from "../../elements/controls";
// 표시 전용 열(번호 · 선택 · 펼침 · 작업) — 상태와 문구는 kokotable/renderers/core 훅, 그리기만 shadcn.
// 컬럼 정의는 함수라 훅을 못 부르므로 셀 · 머리마다 작은 부품으로 감싼다.
import type { ReactNode } from "react";
import type { Row, RowData, Table } from "@tanstack/react-table";
import type { TableColumnDefs, TableRowAction } from "kokotable";
import type { TableColumnDef } from "kokotable/engine";
import {
  DISPLAY_COLUMN_CONTENT_WIDTH, displayColumnId, ROW_ACTIONS_COLUMN_ID, ROW_EXPAND_COLUMN_ID, ROW_NUMBER_COLUMN_ID, ROW_SELECT_COLUMN_ID,
  canExpandRow, rowNumberText, useExpandAllControl, useExpandRowControl, useRowActions, useSelectAllControl,
  useSelectRowControl, type DisplayColumnOptions,
} from "kokotable/renderers/core";
import { shownActions } from "../../body/selection";
import { NativeCheckbox, pointAnchorStyle } from "../kit";
import { RowEditActions } from "../content/EditFormDialog";
import { ChevronDownIcon, ChevronRightIcon, ChevronsUpDownIcon, EllipsisVerticalIcon } from "../icons";

/** 체크 상자(16px)를 눌리는 자리로 감싼다 — 조금 빗나가도 골라지고, 빗나간 누름이 행 누름으로 번지지 않는다 */
function HitArea({ children }: { children: ReactNode }) {
  return <label className="-m-2.5 inline-flex p-2.5 align-middle" onClick={(event) => event.stopPropagation()}>{children}</label>;
}

function SelectAllCheckbox<T extends RowData>({ table }: { table: Table<T> }) {
  const control = useSelectAllControl(table);
  return (
    <HitArea>
      <NativeCheckbox
        aria-label={control.ariaLabel}
        checked={control.checked}
        indeterminate={control.indeterminate}
        onChange={control.onChange}
      />
    </HitArea>
  );
}

function SelectRowControl<T extends RowData>({ row, table }: { row: Row<T>; table: Table<T> }) {
  const control = useSelectRowControl(row, table);
  if (!control.multi) {
    return (
      <HitArea>
        <input
          type="radio"
          aria-label={control.ariaLabel}
          checked={control.checked}
          disabled={control.disabled}
          onChange={control.onChange}
          // 행 클릭 선택(`selectOnRowClick`)과 겹치면 두 번 토글된다
          onClick={control.onClick}
          className="size-4 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
        />
      </HitArea>
    );
  }
  return (
    <HitArea>
      <NativeCheckbox
        aria-label={control.ariaLabel}
        checked={control.checked}
        disabled={control.disabled}
        onChange={control.onChange}
        onClick={control.onClick}
      />
    </HitArea>
  );
}

function ExpandAllButton<T extends RowData>({ table }: { table: Table<T> }) {
  const control = useExpandAllControl(table);
  const { menuAt } = control;
  return (
    <>
      <Button
        variant="ghost" size="icon" className="size-7" aria-label={control.label} title={control.label}
        aria-expanded={control.all}
        onClick={(event) => { event.stopPropagation(); control.toggle(); }}
        onContextMenu={control.onContextMenu}
      >
        <ChevronsUpDownIcon className={cn("transition-transform", control.all && "rotate-180")} />
      </Button>
      <DropdownMenu open={!!menuAt} onOpenChange={(open) => { if (!open) control.closeMenu(); }}>
        <DropdownMenuTrigger tabIndex={-1} aria-hidden="true" style={pointAnchorStyle(menuAt?.left ?? 0, menuAt?.top ?? 0)} />
        <DropdownMenuContent align="start" className="min-w-44" onClick={(event) => event.stopPropagation()}>
          {control.items.map((item) => (
            <DropdownMenuItem key={item.key} data-menu-key={item.key} disabled={item.disabled} onClick={item.run}>
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

function ExpandRowButton<T extends RowData>({ row, table, iconSize }: { row: Row<T>; table: Table<T>; iconSize?: number }) {
  const control = useExpandRowControl(row, table);
  return (
    <Button
      variant="ghost" size="icon" className="size-7" aria-label={control.ariaLabel} aria-expanded={control.expanded}
      onClick={control.onClick}
    >
      {control.expanded ? <ChevronDownIcon size={iconSize} /> : <ChevronRightIcon size={iconSize} />}
    </Button>
  );
}

function RowActionButtons<T extends RowData>({ row, actions }: { row: Row<T>; actions: ReadonlyArray<TableRowAction<T>> }) {
  const { buttonVariants } = useVariants();
  const state = useRowActions(row, actions);
  const { visible, run } = state;
  if (visible.length === 0) return null;
  if (!state.collapsed) {
    return (
      <>
        {visible.map((action) => (
          <Button
            key={action.id}
            variant="ghost"
            size={action.icon ? "icon" : "sm"}
            className={cn(action.icon ? "size-7" : "h-7 px-2", action.danger && "text-destructive hover:text-destructive")}
            aria-label={action.label}
            title={action.icon ? action.label : undefined}
            data-row-action={action.id}
            onClick={() => run(action)}
          >
            {action.icon ?? action.label}
          </Button>
        ))}
      </>
    );
  }
  return (
    <DropdownMenu open={!!state.anchor} onOpenChange={(open) => { if (!open) state.closeMenu(); }}>
      <DropdownMenuTrigger
        aria-label={state.menuLabel}
        title={state.menuLabel}
        className={buttonVariants({ variant: "ghost", size: "icon", className: "size-7" })}
        onClick={state.openMenu}
        onKeyDown={event => {
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.click();
          }
        }}
      >
        <EllipsisVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}>
        {visible.map((action, index) => (
          <RowActionItem key={action.id} danger={!!action.danger} separated={index > 0 && !!action.danger && !visible[index - 1]!.danger}
            id={action.id} icon={action.icon} label={action.label}
            onClick={() => { state.closeMenu(); run(action); }}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RowActionItem({ id, icon, label, danger, separated, onClick }: {
  id: string; icon?: ReactNode; label: string; danger: boolean; separated: boolean; onClick: () => void;
}) {
  return (
    <>
      {separated && <DropdownMenuSeparator />}
      <DropdownMenuItem data-row-action={id} variant={danger ? "destructive" : "default"} onClick={onClick}>
        {icon}
        {label}
      </DropdownMenuItem>
    </>
  );
}

function displayBase<T extends RowData>(
  id: string, size: number, extra: Partial<TableColumnDef<T, unknown>> = {},
): TableColumnDef<T, unknown> {
  return {
    id,
    header: "",
    size,
    minSize: size,
    maxSize: size,
    enableSorting: false,
    enableColumnFilter: false,
    enableGlobalFilter: false,
    enableHiding: false,
    enableResizing: false,
    enableGrouping: false,
    ...extra,
  } as TableColumnDef<T, unknown>;
}

type Opt<O> = boolean | O | undefined;
const opts = <O extends object>(given: Opt<O>): O => (typeof given === "object" ? given : {}) as O;

/** 행 선택 열 — 머리에 전체 선택, 칸에 체크(여럿) 또는 라디오(하나) */
export function selectionColumn<T extends RowData>(
  options: { selectAll?: boolean; size?: number; id?: string } = {},
): TableColumnDef<T, unknown> {
  const { selectAll = true, size = DISPLAY_COLUMN_CONTENT_WIDTH, id: rawId = ROW_SELECT_COLUMN_ID } = options;
  const id = displayColumnId(rawId);
  return displayBase<T>(id, size, {
    header: ({ table }) => (!selectAll || table.options.enableMultiRowSelection === false ? null : <SelectAllCheckbox table={table} />),
    cell: ({ row, table }) => <SelectRowControl row={row} table={table} />,
  });
}

/** 행 펼침 열 — 상세 패널과 짝 */
export function expandColumn<T extends RowData>(
  options: { expandAll?: boolean; size?: number; iconSize?: number; id?: string } = {},
): TableColumnDef<T, unknown> {
  const { expandAll = true, size = DISPLAY_COLUMN_CONTENT_WIDTH, iconSize, id: rawId = ROW_EXPAND_COLUMN_ID } = options;
  const id = displayColumnId(rawId);
  return displayBase<T>(id, size, {
    header: ({ table }) => (expandAll ? <ExpandAllButton table={table} /> : null),
    cell: ({ row, table }) => (canExpandRow(row, table) ? <ExpandRowButton row={row} table={table} iconSize={iconSize} /> : null),
  });
}

/** 행 작업 열 — 작업 목록(단추 · 넘치면 ⋮ 메뉴) 또는 앱이 그린 것 */
export function rowActionsColumn<T extends RowData>(
  options: NonNullable<DisplayColumnOptions<T>["rowActions"]>,
): TableColumnDef<T, unknown> {
  const { actions, render, editButtons, header = "", size = 96, id: rawId = ROW_ACTIONS_COLUMN_ID } = options;
  const id = displayColumnId(rawId);
  return displayBase<T>(id, size, {
    header: () => header,
    // 행 메모가 견준다(`TableContent` 의 rulesOf) — `show` 의 답이 바뀐 행만 다시 그리게
    meta: { shownActions: actions && ((row: Row<T>) => shownActions(row, actions).map((action) => action.id).join()) } as object,
    cell: ({ row, table }) => (
      // 작업 단추의 누름이 행 클릭(선택 · 상세)과 두 번 누름(편집)으로 번지지 않게 — 포털 메뉴의 사건도 이 span 을 거친다
      <span
        className={cn("inline-flex items-center", editButtons ? "gap-1" : "gap-0.5")}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {editButtons && <RowEditActions row={row} />}
        {actions ? <RowActionButtons row={row} actions={actions} /> : render?.(row, table)}
      </span>
    ),
  });
}

/** 행 번호 열 — 쪽을 넘겨도 이어지는 번호 */
export function rowNumberColumn<T extends RowData>(
  options: { header?: ReactNode; size?: number; id?: string } = {},
): TableColumnDef<T, unknown> {
  const { header = "#", size = 56, id: rawId = ROW_NUMBER_COLUMN_ID } = options;
  const id = displayColumnId(rawId);
  return displayBase<T>(id, size, {
    header: () => header,
    cell: ({ row, table }) => <span className="text-muted-foreground tabular-nums">{rowNumberText(row, table)}</span>,
  });
}

/**
 * 표시 전용 열을 끼운다 — `useTableScreen({ applyDisplayColumns: withDisplayColumns })` 로 넘긴다.
 */
export function withDisplayColumns<T extends RowData>(
  columns: TableColumnDefs<T>,
  options: DisplayColumnOptions<T>,
): TableColumnDefs<T> {
  const leading: TableColumnDefs<T> = [];
  const trailing: TableColumnDefs<T> = [];
  if (options.rowActions) {
    const actions = rowActionsColumn<T>(options.rowActions);
    (options.rowActions.position === "first" ? leading : trailing).push(actions);
  }
  if (options.expand) leading.push(expandColumn<T>(opts(options.expand)));
  if (options.selection) leading.push(selectionColumn<T>(opts(options.selection)));
  if (options.rowNumber) leading.push(rowNumberColumn<T>(opts(options.rowNumber)));
  // 더한 열이 없으면 같은 배열 — 새 배열이면 처음 뜰 때 모든 칸을 두 번 그린다
  return leading.length || trailing.length ? [...leading, ...columns, ...trailing] : columns;
}

/** 선택 열의 전체 선택 단추와 폭, 식별자. */
export type SelectionColumnOptions = NonNullable<Parameters<typeof selectionColumn>[0]>;
/** 펼치기 열의 폭과 식별자. */
export type ExpandColumnOptions = NonNullable<Parameters<typeof expandColumn>[0]>;
/** 번호 열의 표시 문구와 폭. */
export type RowNumberColumnOptions = NonNullable<Parameters<typeof rowNumberColumn>[0]>;
/** 행 작업 열에 전달할 설정. */
export type RowActionsColumnOptions<T extends RowData> = NonNullable<DisplayColumnOptions<T>["rowActions"]>;

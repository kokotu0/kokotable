'use client';
import { Button } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import { type KokoTableComponents, useTableSlots, resolveSlotValue } from "../kit";
import { type ComponentPropsWithRef, type CSSProperties, type ReactNode } from "react";
import { type Column, type RowData, type Table } from "@tanstack/react-table";
import { explicitWidth, groupRowState, resolveCellAlign, useAggregations, useTableBody, type PinOffsets } from "kokotable/renderers/core";
import { Spinner, titleWhenCut, useSlotClass } from "../kit";
import { ChevronDownIcon, ChevronRightIcon } from "../icons";
import { renderAggregateCellContent } from "./AggregateChip";
import type { TableContentInternalProps, TableContentProps } from "../content/TableContent";
import { UNIT, ALIGN, JUSTIFY, padding, pinStyle, PadCell } from "../content/BodyCell";

// 그룹 행의 단계 색 — 앱 테마의 주요 색(`--koko-primary`, 키트마다 앱 테마에서 읽음)을 바탕에 섞어 불투명하게:
// 앱이 팔레트를 바꾸면 버튼 · 선택 표시와 함께 그룹 색도 따라간다. 고정 칸이 같은 바탕을 물려받아도 아래가 비치지 않는다.
// 바깥 단계일수록 진하게 — 제목 줄처럼 읽히고, 안쪽으로 갈수록 흰 데이터 행에 가까워진다. 그룹 색만 바꾸려면 `--koko-group`.
const GROUP_TINTS = ["7%", "5%", "3%", "2%"];
export const groupTint = (depth: number) => GROUP_TINTS[Math.min(Math.max(depth, 0), GROUP_TINTS.length - 1)]!;
/** 그룹 행 바탕 — `--koko-group-tint` 를 줄 style 에 함께 준다 */
export const GROUP_ROW_BG = "bg-[color-mix(in_oklab,var(--koko-group,var(--koko-primary))_var(--koko-group-tint),var(--background,var(--color-background)))]";

function GroupRow<T extends RowData>({ expanded, slotContext, className, style, renderRow, ...props }: ComponentPropsWithRef<"tr"> & {
  renderRow?: (props: ComponentPropsWithRef<"tr">) => ReactNode;
  expanded: boolean; slotContext: { node: GroupRowOptions<T>["group"]["node"]; depth: number; table: Table<T> };
}) {
  const extra = resolveSlotValue(useTableSlots<T>()?.groupRow, slotContext);
  const rowClass = useSlotClass("groupRow", { expanded });
  const merged: ComponentPropsWithRef<"tr"> = {
    ...props, ...extra,
    className: rowClass(className, extra?.className),
    onClick: event => { extra?.onClick?.(event); if (!event.defaultPrevented) props.onClick?.(event); },
    style: { ...style, ...rowClass.style, ...extra?.style },
  };
  return renderRow ? renderRow(merged) : <tr {...merged} />;
}

interface GroupRowOptions<T extends RowData> {
  Custom?: KokoTableComponents["GroupRow"];
  group: ReturnType<typeof groupRowState<T>>;
  table: Table<T>;
  body: ReturnType<typeof useTableBody<T>>;
  virtual: TableContentInternalProps<T>["virtual"];
  groupRowHeight: TableContentProps<T>["groupRowHeight"];
  aggregationRegistry: ReturnType<typeof useAggregations>;
  /** 좁은 자리에서 붙여 둘 고정 열 — 없으면 고정한 그대로 */
  pins?: PinOffsets;
}

export function renderGroupRow<T extends RowData>({ Custom, group, table, body, virtual, groupRowHeight, aggregationRegistry, pins }: GroupRowOptions<T>) {
  const { spec, columnCount, columnSlots, widthsFromColgroup, aggregateSelection, selectAggregate } = body;
  const { cellAlign } = body.resolved;
  const { node, depth, expanded, toggle } = group;
  const toggleButton = (
    <Button
      variant="ghost" size="icon" className={cn("size-6 shrink-0", expanded ? "text-primary" : "text-muted-foreground")}
      aria-label={group.toggleLabel} aria-expanded={expanded}
      // 행에도 펼침 처리기가 있어 끊지 않으면 두 번 토글된다
      onClick={(event) => { event.stopPropagation(); toggle(); }}
    >
      {group.pending ? <Spinner /> : expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
    </Button>
  );
  const groupValue = (clip: boolean) => (
    <>
      <span className={cn("font-semibold whitespace-nowrap", clip && "min-w-0 truncate")} onMouseEnter={clip ? event => titleWhenCut(event.currentTarget) : undefined}>{group.value}</span>
      {group.showCount && <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">{group.countText}</span>}
    </>
  );
  const rowStyle = { "--koko-group-tint": groupTint(depth), ...(groupRowHeight !== undefined ? { height: groupRowHeight } : null) } as CSSProperties;
  const rowProps = {
    slotContext: { node, depth, table },
    "data-index": group.rowProps["data-index"],
    "data-group-depth": group.rowProps["data-group-depth"],
    ref: virtual?.measureElement,
    onClick: group.rowProps.onClick,
    onKeyDown: group.rowProps.onKeyDown,
    tabIndex: group.rowProps.tabIndex,
    onContextMenu: group.rowProps.onContextMenu,
    expanded,
    style: rowStyle,
    className: cn(
      group.className,
      "border-b", GROUP_ROW_BG,
      group.clickable && "cursor-pointer hover:bg-[color-mix(in_oklab,var(--koko-group,var(--koko-primary))_calc(var(--koko-group-tint)+4%),var(--background,var(--color-background)))]",
    ),
  };

  if (Custom) {
    return <GroupRow key={group.key} {...rowProps} renderRow={props => (
      <Custom {...rowProps.slotContext} expanded={expanded} toggle={toggle}
        columns={body.renderedColumns} columnCount={columnCount} aggregates={node.aggregates ?? {}}
        groupColumn={group.groupColumn} groupValue={group.value} rowProps={props} />
    )} />;
  }

  if (group.inline) {
    return (
      <GroupRow key={group.key} {...rowProps}>
        <td colSpan={columnCount} style={{ ...padding(spec), paddingLeft: UNIT + depth * 2 * UNIT }} className="py-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {toggleButton}
            {groupValue(false)}
            {group.inlineAggregates.map((aggregate) => (
              <span key={aggregate.key} className="text-xs text-muted-foreground">
                {aggregate.columnLabel} {aggregate.fnLabel} {aggregate.valueText}
              </span>
            ))}
          </div>
        </td>
      </GroupRow>
    );
  }

  /**
   * 그룹값 칸 앞이 표시 열(펼침 · 선택 · 번호)뿐이면 그 칸들을 그룹값 칸에 합쳐 **맨 왼쪽부터** 그린다 —
   * 그룹 행은 고를 행도 번호도 없어 그 자리가 비고, 그룹값이 번호 · 체크박스 뒤로 밀려 보이지 않게.
   */
  const hostIndex = columnSlots.findIndex((slot) => slot.kind !== "pad" && slot.column.id === group.hostId);
  const leading = hostIndex > 0 && columnSlots.slice(0, hostIndex)
    .every((slot) => slot.kind !== "pad" && group.cellKind(slot.column) === "display") ? hostIndex : 0;
  const firstColumn = leading > 0 && columnSlots[0]!.kind !== "pad" ? columnSlots[0]!.column : undefined;

  const aggregateContent = (column: Column<T, unknown>) => renderAggregateCellContent({
    column, node, selection: aggregateSelection, onSelect: selectAggregate, registry: aggregationRegistry,
  });
  // 긴 그룹 이름은 빈 옆 칸으로 흘러 다 보인다. 옆 칸에 집계가 있으면 그 숫자를 덮으므로 말줄임한다
  const beside = columnSlots[hostIndex + 1];
  const beforeAggregate = hostIndex >= 0 && beside !== undefined && beside.kind !== "pad"
    && group.cellKind(beside.column) === "aggregate" && !!aggregateContent(beside.column);

  const groupCell = (column: Column<T, unknown>) => {
    const merged = firstColumn !== undefined && column.id === group.hostId;
    const width = widthsFromColgroup || merged ? undefined : explicitWidth(column, table);
    const style: CSSProperties = {
      ...padding(spec), paddingTop: 4, paddingBottom: 4,
      ...(width !== undefined ? { width, minWidth: width } : null),
      ...pinStyle(merged ? firstColumn : column, 1, pins),
    };
    // 고정 칸은 sticky 라 줄의 (불투명한) 단계 색을 그대로 물려받는다
    const pinnedBg = (pins ? pins.has(column.id) : column.getIsPinned()) ? "bg-inherit" : undefined;
    const kind = group.cellKind(column);
    if (kind === "value") {
      // 묶은 열이 본문에 없으면 첫 열이 그룹 이름을 대신 맡는다 — 그 열의 집계가 이름에 가려 사라지지 않게 같은 칸에 둔다
      const own = column.id === group.groupColumnId ? null : aggregateContent(column);
      return (
        <td
          key={column.id} data-column-id={column.id} data-group-cell="value" colSpan={merged ? leading + 1 : undefined}
          style={style} className={cn("align-middle", pinnedBg)}
        >
          <div className={cn("flex min-w-0 items-center gap-1", own ? "flex-wrap" : undefined)} style={{ paddingLeft: depth * 2 * UNIT }}>
            {toggleButton}
            {groupValue(beforeAggregate)}
            {own ? <div className="ml-auto flex max-w-full min-w-0 items-center">{own}</div> : null}
          </div>
        </td>
      );
    }
    if (kind === "display" || kind === "empty") {
      return <td key={column.id} data-column-id={column.id} data-group-cell={kind} style={style} className={pinnedBg} />;
    }
    const cellContent = aggregateContent(column);
    const align = resolveCellAlign(column.columnDef, cellAlign);
    return (
      <td key={column.id} data-column-id={column.id} data-group-cell="aggregate" style={style} className={cn("align-middle", ALIGN[align], pinnedBg)}>
        {cellContent === null || cellContent === undefined ? null : (
          <div className={cn("flex w-full min-w-0 items-center", JUSTIFY[align])}>{cellContent}</div>
        )}
      </td>
    );
  };

  return (
    <GroupRow key={group.key} {...rowProps}>
      {columnSlots.map((slot, index) => (slot.kind === "pad"
        ? <PadCell key={`pad-${slot.side}`} width={slot.width} />
        : index < leading ? null : groupCell(slot.column)))}
    </GroupRow>
  );
}

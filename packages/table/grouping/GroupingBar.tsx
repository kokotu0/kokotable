'use client';
import { replaceable } from "../replaceable";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import { Fragment, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "kokotable";
import type { GroupingTransform } from "kokotable/engine";
import { useGroupingBar, useTableLabels } from "kokotable/renderers/core";
import { useSlotClass } from "../kit";
import { ChevronLeftIcon, ChevronRightIcon, GripVerticalIcon, LayersIcon, PlusIcon, XIcon } from "../icons";

// ── 그룹 막대 ──

/** `GroupingBar` 의 props — 그룹 기준(제어형)과 묶을 수 있는 열, 오른쪽 끝 자리. */
export interface GroupingBarProps<T extends RowData> {
  /** 묶은 열 ID — 위 단계부터. */
  grouping: string[];
  /** 묶는 열이 바뀌면 새 목록을 받는다. */
  onChange: (grouping: string[]) => void;
  /** 묶을 열을 고를 열 정의. `group` 을 켠 열만 나온다. */
  columns: TableColumnDefs<T>;
  /** 아무것도 묶지 않았을 때의 안내 글. */
  placeholder?: string;
  /** 첫 묶기 전까지 + 단추에 함께 보일 글. */
  firstAddLabel?: string;
  /** 칩 끌어 옮기기 · 머리 칸 끌어 놓기 @default true */
  enableDrag?: boolean;
  /** 오른쪽 끝 — 그룹 설정 단추 자리 */
  extra?: ReactNode;
  /** 막대에 더할 class. */
  className?: string;
  /** 열마다 지금 쓰는 묶는 단위 — 칩에 단위를 붙인다 */
  transforms?: Readonly<Record<string, GroupingTransform>>;
}

function DropLine({ active, beside, dragging }: { active: boolean; beside: boolean; dragging: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-testid="group-drop-line"
      data-active={active || undefined}
      className={cn(
        "mx-0.5 h-7 w-[3px] shrink-0 rounded-full transition-colors",
        active ? "bg-primary" : beside || !dragging ? "bg-transparent" : "bg-border",
        beside && "border-l-2 border-dashed border-border",
      )}
    />
  );
}

/** 표 위의 그룹 기준 막대 — 칩으로 순서를 바꾸고 빼며, 머리 칸을 끌어 놓아 더한다. */
export const GroupingBar = replaceable("GroupingBar", function GroupingBar<T extends RowData>({
  grouping, onChange, columns, placeholder, firstAddLabel, enableDrag = true, extra, className, transforms,
}: GroupingBarProps<T>) {
  const { badgeVariants, buttonVariants } = useVariants();
  const bar = useGroupingBar({ grouping, onChange, columns, placeholder, enableDrag, transforms });
  const firstLabel = !bar.isGrouped ? firstAddLabel : undefined;
  const ui = useTableLabels().ui;
  const slot = useSlotClass("groupingBar");
  const chipClass = useSlotClass("groupingChip");
  const tone = bar.rejected
    ? "border-b-[3px] border-destructive bg-destructive/10 cursor-not-allowed"
    : bar.dragging
      ? "border-b-[3px] border-primary bg-primary/15"
      : bar.isGrouped ? "border-b bg-primary/5" : "border-b bg-muted/50";

  return (
    <div
      ref={bar.barRef}
      role="group"
      aria-label={bar.ariaLabel}
      data-testid="grouping-bar"
      data-drag-state={bar.dragState}
      onDragOver={bar.barHandlers.onDragOver}
      onDragLeave={bar.barHandlers.onDragLeave}
      onDrop={bar.barHandlers.onDrop}
      style={slot.style} className={slot(bar.className, "flex min-h-12 flex-wrap items-center gap-1 rounded-lg px-2 transition-colors", tone, className)}
    >
      <LayersIcon className={bar.isGrouped ? "text-primary" : "text-muted-foreground/50"} />
      {bar.groups.map((group) => (
        <Fragment key={group.id}>
          <DropLine active={bar.isDropTarget(group.index)} beside={bar.isBesideSource(group.index)} dragging={bar.dragging} />
          <span className="flex items-center">
            <span
              ref={group.ref}
              draggable={group.dragProps.draggable}
              data-group-index={group.index}
              onDragStart={group.dragProps.onDragStart}
              onDragEnd={group.dragProps.onDragEnd}
              className={chipClass(
                undefined,
                badgeVariants({ variant: "outline" }),
                "h-8 gap-1 border-primary/50 bg-background pr-1 text-sm text-primary",
                enableDrag && "cursor-grab active:cursor-grabbing",
                group.isDragSource && "opacity-50",
              )}
            >
              {enableDrag && <GripVerticalIcon size={14} className="text-muted-foreground" />}
              {group.text}
              <button
                type="button"
                aria-label={`${ui.ungroup} ${group.label}`}
                onClick={group.remove}
                className="rounded-sm p-0.5 hover:bg-muted"
              >
                <XIcon size={14} />
              </button>
            </span>
            <button
              type="button" aria-label={group.moveLeftLabel} title={bar.moveLeftHint}
              disabled={!group.canMoveLeft} onClick={group.moveLeft}
              className={buttonVariants({ variant: "ghost", size: "icon", className: "size-6" })}
            >
              <ChevronLeftIcon size={14} />
            </button>
            <button
              type="button" aria-label={group.moveRightLabel} title={bar.moveRightHint}
              disabled={!group.canMoveRight} onClick={group.moveRight}
              className={buttonVariants({ variant: "ghost", size: "icon", className: "size-6" })}
            >
              <ChevronRightIcon size={14} />
            </button>
          </span>
        </Fragment>
      ))}
      <DropLine active={bar.isDropTarget(grouping.length)} beside={bar.isBesideSource(grouping.length)} dragging={bar.dragging} />
      <DropdownMenu
        open={!!bar.addMenuAnchor}
        onOpenChange={(open) => (open ? bar.openAddMenu(document.body) : bar.closeAddMenu())}
      >
        <DropdownMenuTrigger
          aria-label={firstLabel ?? bar.addLabel}
          title={bar.addTooltip}
          disabled={bar.addable.length === 0}
          className={buttonVariants(firstLabel
            ? { variant: "outline", size: "sm", className: "gap-1 bg-background" }
            : { variant: "ghost", size: "icon", className: "size-7" })}
        >
          <PlusIcon />{firstLabel}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {bar.addable.map((candidate) => (
            <DropdownMenuItem key={candidate.id} onClick={() => { bar.add(candidate.id); bar.closeAddMenu(); }}>
              {candidate.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {bar.isGrouped && (
        <button type="button" onClick={bar.clear} className={buttonVariants({ variant: "outline", size: "sm", className: "h-7 bg-background" })}>
          {bar.clearLabel}
        </button>
      )}
      <span className="flex min-h-8 min-w-0 flex-1 items-center pl-1">
        {bar.hint && (enableDrag || placeholder) && (
          <span
            className={cn(
              "text-[11px] tracking-wide uppercase select-none",
              bar.hintTone === "error" ? "font-semibold text-destructive" : bar.hintTone === "active" ? "text-primary" : "text-muted-foreground",
            )}
          >
            {bar.hint}
          </span>
        )}
      </span>
      {extra}
    </div>
  );
});

export * from "./AggregationChips";
export * from "./GroupingSettingsButton";

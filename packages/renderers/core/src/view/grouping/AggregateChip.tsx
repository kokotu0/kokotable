'use client';
import { replaceable } from "../replaceable";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui";
import { cn } from "../../elements/controls";
// 그룹 행의 집계 칩 — 값 표시, 함수가 여럿이면 눌러 바꾸기. 서식 · 문구 · 색 키는 kokotable/renderers/core `useAggregateChip`.
import type { ReactNode } from "react";
import type { Column, RowData } from "@tanstack/react-table";
import type { AggregationDef, AggregationId } from "kokotable";
import type { GroupTreeNode } from "kokotable/engine";
import type { Registry } from "kokotable/renderers/core";
import { resolveAggregateCell, useAggregateChip, type AggChipColor } from "kokotable/renderers/core";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, CheckIcon, SigmaIcon, FunctionIcon } from "../icons";
import { useParts, useSlotClass, type AggregateChipProps } from "../kit";

// 집계 성격(주 집계 · 대표값 · 하한/상한 …)을 색으로 — 다크 모드에서도 읽히게 글자색과 옅은 바탕을 함께 바꾼다
const CHIP_TONE: Record<AggChipColor, string> = {
  default: "border-border text-foreground",
  primary: "border-primary/40 bg-primary/5 text-primary",
  secondary: "border-violet-500/40 bg-violet-500/5 text-violet-700 dark:text-violet-300",
  error: "border-destructive/40 bg-destructive/5 text-destructive",
  info: "border-sky-500/40 bg-sky-500/5 text-sky-700 dark:text-sky-300",
  success: "border-emerald-500/40 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300",
  warning: "border-amber-500/40 bg-amber-500/5 text-amber-700 dark:text-amber-300",
};

export type { AggregateChipProps } from "../kit";

function GroupChip(props: AggregateChipProps) {
  const Chip = useParts().AggregateChip ?? AggregateChip;
  return <Chip {...props} />;
}

/** 집계 함수와 결과를 표시하고 가능한 함수가 여럿이면 다른 집계로 전환한다. */
export const AggregateChip = replaceable("AggregateChip", function AggregateChip({ aggFn, value, onChangeAggFn, options, columnLabel, registry, column, className }: AggregateChipProps) {
  const slotClass = useSlotClass("aggregationChip");
  const chip = useAggregateChip({ aggFn, value, onChangeAggFn, options, columnLabel, registry, column });
  const shown: ReactNode = chip.valueText ?? value;
  const body = shown === "" ? chip.fnLabel : <>{chip.fnLabel}: <span className="tabular-nums">{shown}</span></>;
  const base = cn(
    "inline-flex h-6 max-w-full items-center truncate rounded-full border px-2 text-xs font-medium tabular-nums",
    CHIP_TONE[chip.color],
  );
  if (!chip.interactive) {
    return <span className={slotClass(undefined, base, className)} aria-label={chip.ariaLabel} data-agg-fn={aggFn}>{body}</span>;
  }
  return (
    <DropdownMenu open={chip.menuOpen} onOpenChange={(open) => { if (!open) chip.closeMenu(); }}>
      <DropdownMenuTrigger
        aria-label={chip.ariaLabel}
        title={chip.changeTooltip}
        data-agg-fn={aggFn}
        // 그룹 행의 펼침 누름으로 번지지 않게 openMenu 가 끊는다
        onClick={chip.openMenu}
        onKeyDown={event => {
          chip.stopPropagation(event);
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
            event.preventDefault();
            event.currentTarget.click();
          }
        }}
        className={slotClass(undefined, base, "cursor-pointer hover:brightness-95", className)}
      >
        {body}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-36" onClick={chip.stopPropagation} onKeyDown={chip.stopPropagation}>
        {chip.options.map((option) => (
          <DropdownMenuItem key={option.fn} data-agg-fn={option.fn} onClick={option.select}>
            <CheckIcon className={cn(!option.selected && "invisible")} />
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
});

/** 그룹 행의 한 열 칸 내용 — 앱 집계 그리기(`aggRender`)가 있으면 그것, 아니면 집계 칩 */
export function renderAggregateCellContent<T extends RowData>({ column, node, selection, onSelect, registry }: {
  column: Column<T, unknown>;
  node: GroupTreeNode<T>;
  selection: Record<string, AggregationId>;
  onSelect?(columnId: string, fn: AggregationId): void;
  registry?: Registry<AggregationDef>;
}): ReactNode {
  const model = resolveAggregateCell({ column, node, selection, onSelect, registry });
  if (!model) return null;
  if (model.kind === "custom") return model.content;
  return (
    <GroupChip
      aggFn={model.aggFn} value={model.value as ReactNode} options={model.options} columnLabel={model.columnLabel}
      registry={registry} onChangeAggFn={model.onChangeAggFn} column={column.columnDef}
    />
  );
}

/** 집계 함수에 맞는 그림 부품을 돌려준다. */
export function getAggIcon(fn: AggregationId) {
  switch (fn) {
    case "sum": return SigmaIcon;
    case "min": return ArrowDownIcon;
    case "max": return ArrowUpIcon;
    case "avg": return ArrowUpDownIcon;
    default: return FunctionIcon;
  }
}

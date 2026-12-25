'use client';
import { replaceable } from "../replaceable";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
// 그룹 단계 펼치기 — 누를 때마다 한 단계씩 더 펼치고, 오른쪽 클릭으로 단계 · 전체 메뉴. 상태는 `useStepExpand`.
import type { ExpandState } from "kokotable/engine";
import { useStepExpand, useTableLabels } from "kokotable/renderers/core";
import { pointAnchorStyle, Spinner } from "../kit";
import { CheckIcon, ChevronsUpDownIcon, LayersIcon, MinusIcon, PlusIcon } from "../icons";

/** 그룹 단계 제어 상태와 단계별 이름. */
export interface StepExpandButtonProps {
  expand: ExpandState;
  variant?: "icon" | "buttons";
  levelLabels?: string[];
}

const TONE = { collapsed: "text-muted-foreground", partial: "text-primary", expanded: "text-emerald-600 dark:text-emerald-400" } as const;

/** 그룹을 한 단계씩 펼치거나 접는다. */
export const StepExpandButton = replaceable("StepExpandButton", function StepExpandButton({ expand, variant = "icon", levelLabels }: StepExpandButtonProps) {
  const step = useStepExpand({ expand, levelLabels });
  const ui = useTableLabels().ui;
  if (!step.visible) return null;

  if (variant === "buttons") {
    return (
      <div className="inline-flex items-center rounded-md border">
        <Button variant="ghost" size="sm" className="rounded-r-none" aria-label={ui.collapseOneLevel}
          title={step.canLess ? ui.collapseOneLevel : ui.alreadyCollapsed} disabled={!step.canLess} onClick={step.collapseOneLevel}>
          <MinusIcon />{ui.collapse}
        </Button>
        <Button variant="ghost" size="sm" className="rounded-none border-x" aria-label={ui.expandOneLevel}
          title={step.canMore ? ui.expandOneLevel : ui.alreadyExpanded} disabled={!step.canMore} onClick={step.expandOneLevel}>
          <PlusIcon />{ui.expand}
        </Button>
        <span aria-label={ui.expandLevelStatus} className="px-2 text-xs text-muted-foreground tabular-nums">
          {expand.depth}/{expand.maxDepth}
        </span>
      </div>
    );
  }

  const anchor = step.menuAnchor?.getBoundingClientRect();
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className={cn("size-6", TONE[step.tone])}
        aria-label={step.nextLabel}
        title={step.hint}
        data-expand-depth={expand.depth}
        aria-busy={expand.isLoading || undefined}
        onClick={(event) => { event.stopPropagation(); step.cycle(); }}
        onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); step.openMenu(event.currentTarget); }}
      >
        {expand.isLoading
          ? <span role="status" aria-label={ui.loadingChildren} className="inline-flex"><Spinner /></span>
          : <ChevronsUpDownIcon style={{ transform: `rotate(${step.rotation}deg)`, transition: "transform 150ms" }} />}
      </Button>
      <DropdownMenu open={!!step.menuAnchor} onOpenChange={(open) => { if (!open) step.closeMenu(); }}>
        <DropdownMenuTrigger tabIndex={-1} aria-hidden="true" style={pointAnchorStyle(anchor?.left ?? 0, anchor?.bottom ?? 0)} />
        <DropdownMenuContent align="start" className="min-w-44" onClick={(event) => event.stopPropagation()}>
          {step.levels.map((item) => (
            <DropdownMenuItem key={item.level} onClick={item.select}>
              {item.selected ? <CheckIcon /> : <LayersIcon />}
              {item.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={step.expandAll}><PlusIcon />{ui.expandAll}</DropdownMenuItem>
          <DropdownMenuItem disabled={!step.canLess} onClick={step.collapseAll}><MinusIcon />{ui.collapseAll}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
});

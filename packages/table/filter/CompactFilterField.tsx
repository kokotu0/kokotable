'use client';
import { replaceable } from "../replaceable";
import { Badge, Button, Input, Popover, PopoverContent, PopoverTrigger, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
// 모양은 tablecn(MIT, Copyright (c) 2024 Sadman Sakib, https://github.com/sadmann7/tablecn)의 data-table-faceted-filter.tsx 를 본떴다. 상태는 kokotable/renderers/core 훅.
import { useRef } from "react";
import type { FilterField } from "kokotable/engine";
import { useCompactFilter, useRenderer } from "kokotable/renderers/core";
import { useSlotClass } from "../kit";
import { useFilterInputClass } from "./filterInputClass";
import { PlusIcon, SlidersIcon, XIcon } from "../icons";
import { FilterInput, resolveFilterChip } from "./FilterInput";

/**
 * 요약 필터 — 조건 줄이 쌓이는 입력을 한 줄 요약 + 팝오버 편집기로 접는다.
 * 격자의 한 칸이 높아져 줄 전체가 밀리지 않게 하려는 것이다.
 * `look="chip"` 은 도구 막대에 두는 점선 단추(tablecn 의 면 필터 모양)다.
 */
export const CompactFilterField = replaceable("CompactFilterField", function CompactFilterField({ field, look = "field" }: { field: FilterField; look?: "field" | "chip" }) {
  const { buttonVariants } = useVariants();
  const compact = useCompactFilter(field);
  const chip = resolveFilterChip(field, useRenderer());
  const summary = compact.isActive && chip ? chip(field.value, field.operator) : compact.summary;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const onOpenChange = (open: boolean) => (open ? compact.open(triggerRef.current) : compact.close());
  const slot = useFilterInputClass({ columnId: field.id });
  const popoverSlot = useSlotClass("filterPopover", { columnId: field.id });
  const name = typeof field.header === "string" ? field.header : field.id;

  const editor = (
    <PopoverContent align="start" style={popoverSlot.style} className={popoverSlot(compact.popoverClassName, "w-[27.5rem] max-w-[calc(100vw-2rem)] p-4")}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">{field.header}</span>
          <span className="max-w-64 truncate text-xs text-muted-foreground">{summary}</span>
        </div>
        <div data-testid="compact-filter-editor"><FilterInput field={field} /></div>
        <div className="flex justify-end gap-2">
          {compact.isActive && <Button variant="ghost" size="sm" onClick={compact.clear}>{compact.clearLabel}</Button>}
          <Button size="sm" onClick={compact.close}>{compact.doneLabel}</Button>
        </div>
      </div>
    </PopoverContent>
  );

  if (look === "chip") {
    return (
      <Popover open={compact.isOpen} onOpenChange={onOpenChange}>
        <PopoverTrigger
          ref={triggerRef} aria-label={compact.editLabel}
          style={slot.style} className={slot(compact.className, buttonVariants({ variant: "outline", size: "sm" }), "h-8 border-dashed font-normal")}
        >
          {compact.isActive ? <SlidersIcon size={14} className="text-primary" /> : <PlusIcon size={14} />}
          {name}
          {compact.isActive && (
            <>
              <span className="mx-0.5 h-4 w-px bg-border" />
              <Badge variant="secondary" className="max-w-40 truncate rounded-sm px-1 font-normal">{summary}</Badge>
            </>
          )}
        </PopoverTrigger>
        {editor}
      </Popover>
    );
  }

  return (
    <Popover open={compact.isOpen} onOpenChange={onOpenChange}>
      <div style={slot.style} className={slot(compact.className, "relative min-w-0")} data-compact-filter={field.id}>
        <Input
          readOnly value={compact.summary} placeholder={compact.placeholder} aria-label={compact.editLabel}
          className="h-8 cursor-pointer truncate pr-14" onClick={(event) => compact.open(event.currentTarget)}
        />
        <div className="absolute top-0.5 right-0.5 flex items-center">
          {compact.isActive && (
            <button type="button" aria-label={compact.clearLabel} onClick={compact.clear}
              className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-7 text-muted-foreground")}>
              <XIcon size={14} />
            </button>
          )}
          <PopoverTrigger
            ref={triggerRef} aria-label={compact.editLabel}
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-7", compact.isActive ? "text-primary" : "text-muted-foreground")}
          >
            <SlidersIcon size={14} />
          </PopoverTrigger>
        </div>
      </div>
      {editor}
    </Popover>
  );
});

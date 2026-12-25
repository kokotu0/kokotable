'use client';
import { replaceable } from "../../replaceable";
import { Button, Input, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, Popover, PopoverContent, PopoverTrigger, useVariants } from "../../ui";
import { cn } from "../../../renderers/core/src/elements/controls";
import { useRef } from "react";
import type { FilterField } from "kokotable/engine";
import { useLinearFilter, useLinearTargetPicker, type UseLinearFilterReturn } from "kokotable/renderers/core";
import { NativeCheckbox, SingleSelect, Spinner, useSlotClass } from "../../kit";
import { useFilterInputClass } from "../filterInputClass";
import { CheckIcon, ChevronsUpDownIcon, PlusIcon, SlidersIcon, TrashIcon, XIcon } from "../../icons";
import { OperatorMenu } from "./OperatorMenu";

type LinearTerm = UseLinearFilterReturn["terms"][number];
type LinearEditor = UseLinearFilterReturn["editor"];
type LinearTarget = Parameters<UseLinearFilterReturn["pickTarget"]>[1];
type QuantityOp = UseLinearFilterReturn["quantityOps"][number]["value"];

/** 대상 고르기 — 서버 찾기(search) · 정해진 목록(list) · 번호 직접 입력(idx) */
function TargetPicker({ term, editor, label, onPick, onIdx }: {
  term: LinearTerm;
  editor: LinearEditor;
  label: string;
  onPick: (target: LinearTarget) => void;
  onIdx: (idx: number) => void;
}) {
  const { buttonVariants } = useVariants();
  const picker = useLinearTargetPicker({ term, editor });
  if (picker.mode === "idx") {
    return (
      <Input
        aria-label={label} className="h-8 min-w-0 flex-1" inputMode="numeric" placeholder={picker.idxPlaceholder}
        value={picker.idxText} onChange={(event) => onIdx(Number(event.target.value) || 0)}
      />
    );
  }
  return (
    <Popover open={picker.open} onOpenChange={picker.setOpen}>
      <PopoverTrigger
        aria-label={label}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 min-w-0 flex-1 justify-between px-2 font-normal")}
      >
        <span className={cn("truncate", !picker.selected && "text-muted-foreground")}>
          {picker.selected ? picker.labelOf(picker.selected) : label}
        </span>
        {picker.loading ? <Spinner /> : <ChevronsUpDownIcon size={14} className="opacity-50" />}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        {/* 서버 찾기는 서버가 이미 거른 목록이라 cmdk 가 한 번 더 거르지 않게 한다 */}
        <Command shouldFilter={picker.mode !== "search"}>
          <CommandInput placeholder={label} value={picker.keyword} onValueChange={picker.setKeyword} />
          <CommandList>
            <CommandEmpty>{picker.loading ? <Spinner /> : picker.noOptionsText}</CommandEmpty>
            <CommandGroup>
              {picker.options.map((option) => (
                <CommandItem
                  key={option.idx} value={`${picker.labelOf(option)} ${option.idx}`}
                  onSelect={() => {
                    onPick(option);
                    picker.setOpen(false);
                  }}
                >
                  <CheckIcon size={14} className={cn(picker.selected?.idx === option.idx ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{picker.labelOf(option)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** 선형(대상 + 수량) 필터 — 칸은 요약, 편집은 팝오버의 항목 줄 */
export const LinearFilterInput = replaceable("LinearFilterInput", function LinearFilterInput({ field }: { field: FilterField }) {
  const { buttonVariants } = useVariants();
  const lin = useLinearFilter(field);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const slot = useFilterInputClass({ columnId: field.id });
  const popoverSlot = useSlotClass("filterPopover", { columnId: field.id });
  const { editor, enableQuantity, ignoresQuantity, value, summary } = lin;
  return (
    <div style={slot.style} className={slot(lin.className, "flex items-center gap-1")} data-linear-filter={field.id}>
      <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />
      <Popover open={lin.isOpen} onOpenChange={(open) => (open ? lin.openEditor(triggerRef.current) : lin.closeEditor())}>
        <div className="relative min-w-0 flex-1">
          <Input
            readOnly value={summary} placeholder={lin.placeholder} aria-label={lin.editLabel}
            className="h-8 cursor-pointer truncate pr-14" onClick={(event) => lin.openEditor(event.currentTarget)}
          />
          <div className="absolute top-0.5 right-0.5 flex items-center">
            {lin.terms.length > 0 && (
              <button type="button" aria-label={lin.clearLabel} onClick={lin.clear}
                className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-7 text-muted-foreground")}>
                <XIcon size={14} />
              </button>
            )}
            <PopoverTrigger
              ref={triggerRef} aria-label={lin.editLabel}
              className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-7", lin.terms.length > 0 ? "text-primary" : "text-muted-foreground")}
            >
              <SlidersIcon size={14} />
            </PopoverTrigger>
          </div>
        </div>
        <PopoverContent align="end" style={popoverSlot.style} className={popoverSlot(lin.popoverClassName, "w-[28.75rem] max-w-[calc(100vw-2rem)] p-4")}>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{field.header}</span>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <NativeCheckbox
                  aria-label={lin.matchAllAriaLabel} checked={value.match_all}
                  onChange={(event) => lin.setMatchAll(event.target.checked)}
                />
                {lin.matchLabel}
              </label>
            </div>
            <div className="flex flex-col gap-1" data-testid="linear-filter-editor">
              {value.terms.map((term, index) => (
                <div key={index} className={cn("grid items-center gap-1", enableQuantity
                  ? "grid-cols-[minmax(0,1fr)_4rem_4.5rem_2rem]" : "grid-cols-[minmax(0,1fr)_2rem]")}>
                  <TargetPicker
                    term={term} editor={editor} label={lin.targetLabel}
                    onPick={(target) => lin.pickTarget(index, target)}
                    onIdx={(idx) => lin.patchTerm(index, { target_idx: idx })}
                  />
                  {enableQuantity && (
                    <>
                      <SingleSelect
                        label={lin.texts.quantityOp} disabled={ignoresQuantity} value={String(term.quantity_op ?? "gte")} className="w-16"
                        onValueChange={value => lin.patchTerm(index, { quantity_op: value as QuantityOp })}
                        items={lin.quantityOps.map(item => ({ value: String(item.value), label: item.label }))}
                      />
                      <Input
                        aria-label={lin.texts.quantity} placeholder={lin.texts.quantity} disabled={ignoresQuantity}
                        className="h-8 w-[4.5rem]" inputMode="numeric" value={term.quantity ?? ""}
                        onChange={(event) => {
                          // 수가 아닌 글자(NaN)는 "수량 없음" — 그대로 두면 요청에 null 로 실려 서버와 클라이언트가 달리 읽는다
                          const quantity = Number(event.target.value);
                          lin.patchTerm(index, { quantity: event.target.value === "" || Number.isNaN(quantity) ? undefined : quantity });
                        }}
                      />
                    </>
                  )}
                  <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label={lin.texts.removeTerm} onClick={() => lin.removeTerm(index)}>
                    <TrashIcon size={14} />
                  </Button>
                </div>
              ))}
              {lin.ignoresQuantityHint !== undefined && <p className="text-[11px] text-muted-foreground">{lin.ignoresQuantityHint}</p>}
              <Button variant="outline" size="sm" className="self-start" onClick={lin.addTerm}>
                <PlusIcon size={14} />{lin.texts.addTerm}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button size="sm" onClick={lin.closeEditor}>{lin.texts.done}</Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
});

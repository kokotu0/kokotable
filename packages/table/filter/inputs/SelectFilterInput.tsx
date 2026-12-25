'use client';
import { replaceable } from "../../replaceable";
import { Badge, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, Popover, PopoverContent, PopoverTrigger, useVariants } from "../../ui";
import { cn } from "../../../renderers/core/src/elements/controls";
// 모양은 tablecn(MIT, Copyright (c) 2024 Sadman Sakib, https://github.com/sadmann7/tablecn)의 data-table-faceted-filter.tsx 를 본떴다. 상태는 kokotable/renderers/core 훅.
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { defaultFilter } from "cmdk";
import type { FilterField } from "kokotable/engine";
import { useMultiSelectFilter, useSelectFilter, useTableLabels, type UseMultiSelectFilterReturn } from "kokotable/renderers/core";
import { SingleSelect, Spinner, useSlotClass } from "../../kit";
import { useFilterInputClass } from "../filterInputClass";
import { CheckIcon, ChevronsUpDownIcon, SearchIcon, XIcon } from "../../icons";
import { OperatorMenu } from "./OperatorMenu";

/** 필터 칸 안에서 입력칸처럼 보이는 트리거 — 두 판(radix · base) 모두 트리거가 스스로 button 을 그린다 */
export function useFieldTrigger() {
  const { buttonVariants } = useVariants();
  const slot = useSlotClass("filterTrigger");
  return slot(
    "koko-filter-trigger koko-field",
    buttonVariants({ variant: "outline", size: "sm" }),
    // 연산자 단추 옆 한 줄에 서므로 w-full 만 주면 단추 폭만큼 넘친다 — flex-1 이 남는 폭만 갖게 한다
    "h-8 w-full min-w-0 flex-1 justify-between px-2 font-normal",
  );
}

/**
 * 필터 칸 안의 고른 값 — 칸에 다 들어가면 값 배지를 모두, 넘치면 "N개 선택" 하나를 보인다.
 * 배지를 먼저 그려 넘치는지 그리기 전에 재고, 칸 폭이 바뀌면 다시 모두 그려 잰다. 폭을 잴 수 없으면(서버 렌더 · jsdom) 셋부터 개수로.
 * 키트가 바꿔 끼우는 부품이 아니라 이 파일 안의 조각이다 — 그래서 `export function` 이 아니라 아래 이름 붙인 내보내기로 둔다.
 */
function SelectedBadges({ items, badgeClassName }: { items: { key: string; label: ReactNode }[]; badgeClassName: string }) {
  const labels = useTableLabels();
  const box = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  const [width, setWidth] = useState(0);
  const keys = items.map((item) => item.key).join("\u0000");
  useLayoutEffect(() => setFits(true), [keys, width]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !fits) return;
    if (el.clientWidth ? el.scrollWidth > el.clientWidth : items.length > 2) setFits(false);
  });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={box} className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
      {fits
        ? items.map((item) => (
          <Badge key={item.key} variant="secondary" className={cn("shrink-0 truncate rounded-sm px-1 font-normal", badgeClassName)}>{item.label}</Badge>
        ))
        : <Badge variant="secondary" className="rounded-sm px-1 font-normal">{labels.ui.selectedCount(items.length)}</Badge>}
    </span>
  );
}
export { SelectedBadges as selectedBadges };

/** 고른 표시 — tablecn 의 체크 상자 모양 */
function CheckBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary",
        checked ? "bg-primary text-primary-foreground" : "opacity-50 [&_svg]:invisible",
      )}
    >
      <CheckIcon size={12} />
    </span>
  );
}

/** 한 값 고르기 — 선택지가 많아도 찾아 고르게 Command(찾기) 위에 */
export const SelectFilterInput = replaceable("SelectFilterInput", function SelectFilterInput({ field }: { field: FilterField }) {
  const fieldTrigger = useFieldTrigger();
  const select = useSelectFilter(field);
  const labels = useTableLabels();
  const slot = useFilterInputClass({ columnId: field.id });
  const popoverSlot = useSlotClass("filterPopover", { columnId: field.id });
  const [open, setOpen] = useState(false);
  const name = typeof field.header === "string" ? field.header : field.id;
  // 긴 목록과 계층 선택지는 검색창과 상위 경로를 유지한다.
  if (!select.loading && select.options.length <= 10 && !select.options.some(option => option.ancestorChain)) {
    const items = [{ value: "", label: select.placeholder }, ...select.options];
    if (select.selected && !items.some(item => item.value === select.value)) items.push(select.selected);
    return (
      <div style={slot.style} className={slot(select.className, "flex items-center gap-1")}>
        <OperatorMenu operator={field.operator} options={field.operatorOptions} variant={field.variant} onChange={field.onOperatorChange} />
        <SingleSelect label={name} value={select.value} items={items} onValueChange={select.selectValue}
          className="koko-field min-w-0 flex-1" searchable menuStyle={popoverSlot.style} menuClassName={popoverSlot("koko-filter-popover")} />
      </div>
    );
  }
  return (
    <div style={slot.style} className={slot(select.className, "flex items-center gap-1")}>
      <OperatorMenu operator={field.operator} options={field.operatorOptions} variant={field.variant} onChange={field.onOperatorChange} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger aria-label={name} role="combobox" aria-expanded={open} className={fieldTrigger}>
          <span className={cn("truncate", !select.selected && "text-muted-foreground")}>
            {select.selected?.label ?? select.placeholder}
          </span>
          {select.loading ? <Spinner /> : <ChevronsUpDownIcon size={14} className="opacity-50" />}
        </PopoverTrigger>
        <PopoverContent align="start" style={popoverSlot.style} className={popoverSlot("koko-filter-popover", "w-[var(--radix-popover-trigger-width,var(--anchor-width,14rem))] min-w-48 p-0")}>
          <Command>
            <CommandInput placeholder={name} />
            <CommandList>
              <CommandEmpty>{select.loadingText ?? labels.ui.empty}</CommandEmpty>
              <CommandGroup>
                {select.options.map((option) => (
                  <CommandItem
                    key={option.value} value={`${option.label} ${option.value}`}
                    onSelect={() => {
                      select.select(select.value === option.value ? null : option);
                      setOpen(false);
                    }}
                  >
                    <CheckIcon size={14} className={cn(select.value === option.value ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">{option.label}</span>
                    {option.ancestorChain && <span className="ml-auto text-xs text-muted-foreground">{option.ancestorChain}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
              {select.selected && (
                <>
                  <CommandSeparator />
                  <CommandGroup>
                    <CommandItem
                      value="__koko_clear__" className="justify-center text-center"
                      onSelect={() => {
                        select.clear();
                        setOpen(false);
                      }}
                    >
                      {labels.ui.compactFilterClear}
                    </CommandItem>
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
});

// cmdk는 aria-selected로 방향키와 Enter의 대상을 찾으므로 다중 선택에서는 검색 순위만 쓴다.
function MultiSelectList({ name, multi }: { name: string; multi: UseMultiSelectFilterReturn }) {
  const labels = useTableLabels();
  const listId = useId();
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string>();
  const items: { value: string; checked?: boolean; select: () => void; content: ReactNode }[] = [];
  if (multi.options.length > 1) {
    items.push({
      value: "__koko_all__", checked: multi.allSelected, select: multi.allSelected ? multi.clear : multi.selectAll,
      content: <span className="font-medium">{labels.ui.selectAll}</span>,
    });
  }
  for (const option of multi.options) {
    items.push({
      value: `${option.label} ${option.value}`, checked: multi.isSelected(option.value), select: () => multi.toggle(option.value),
      content: (
        <>
          <span className="truncate">{option.label}</span>
          {option.ancestorChain && <span className="ml-auto text-xs text-muted-foreground">{option.ancestorChain}</span>}
        </>
      ),
    });
  }
  if (multi.selected.length) {
    items.push({
      value: "__koko_clear__", select: multi.clear,
      content: <><XIcon size={14} />{labels.ui.compactFilterClear}</>,
    });
  }
  const visible = search ? items
    .map((item) => ({ item, score: defaultFilter(item.value, search) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item) : items;
  const active = Math.max(0, visible.findIndex((item) => item.value === cursor));
  const optionId = (index: number) => `${listId}-${index}`;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const { key, ctrlKey, metaKey, altKey } = event;
    if (key === "Enter") {
      event.preventDefault();
      visible[active]?.select();
      return;
    }
    if (!visible.length) return;
    const last = visible.length - 1;
    let next = active;
    if (key === "Home") next = 0;
    else if (key === "End") next = last;
    else if (key === "ArrowDown" || (ctrlKey && (key === "n" || key === "j"))) {
      next = metaKey || (altKey && visible[last].checked === undefined) ? last : Math.min(last, active + 1);
    } else if (key === "ArrowUp" || (ctrlKey && (key === "p" || key === "k"))) {
      next = metaKey || (altKey && visible[active].checked === undefined) ? 0 : Math.max(0, active - 1);
    } else return;
    event.preventDefault();
    setCursor(visible[next].value);
    event.currentTarget.ownerDocument.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-xl bg-popover p-1 text-popover-foreground">
      <div className="m-1 mb-0 flex h-8 shrink-0 items-center gap-2 rounded-lg border border-input/30 bg-input/30 px-2 focus-within:border-ring">
        <SearchIcon className="size-4 shrink-0 opacity-50" />
        <input
          role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={listId} aria-label={name}
          aria-activedescendant={visible.length ? optionId(active) : undefined}
          autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={name} className="w-full text-sm outline-hidden"
          value={search} onChange={(event) => { setSearch(event.target.value); setCursor(undefined); }} onKeyDown={onKeyDown}
        />
      </div>
      <div id={listId} role="listbox" aria-label={name} aria-multiselectable="true" className="max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto p-1">
        {visible.map((item, index) => (
          <div
            key={item.value} id={optionId(index)} role="option" aria-selected={item.checked ?? false}
            className={cn(
              "flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm select-none",
              index === active && "bg-muted text-foreground",
              item.checked === undefined && "mt-1 justify-center border-t",
            )}
            onPointerMove={() => setCursor(item.value)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => { setCursor(item.value); item.select(); }}
          >
            {item.checked !== undefined && <CheckBox checked={item.checked} />}
            {item.content}
          </div>
        ))}
      </div>
      {!visible.length && <div role="status" className="py-6 text-center text-sm">{multi.loadingText ?? labels.ui.empty}</div>}
    </div>
  );
}

/** 여러 값 고르기 — tablecn 의 면(facet) 필터: 체크 상자 목록 + 고른 값 배지 + 지우기 */
export const MultiSelectFilterInput = replaceable("MultiSelectFilterInput", function MultiSelectFilterInput({ field, compact = false }: { field: FilterField; compact?: boolean }) {
  const fieldTrigger = useFieldTrigger();
  const { buttonVariants } = useVariants();
  const multi = useMultiSelectFilter(field);
  const labels = useTableLabels();
  const slot = useFilterInputClass({ columnId: field.id });
  const popoverSlot = useSlotClass("filterPopover", { columnId: field.id });
  const name = typeof field.header === "string" ? field.header : field.id;
  const count = multi.selected.length;
  // 칸 폭이 내용을 따라가는 접힌 모양은 tablecn 과 같은 기준(셋 이상이면 개수만)
  const summary = count > 2
    ? <Badge variant="secondary" className="rounded-sm px-1 font-normal">{labels.ui.selectedCount(count)}</Badge>
    : multi.selectedOptions.map((option) => (
      <Badge key={option.value} variant="secondary" className="max-w-28 truncate rounded-sm px-1 font-normal">{option.label}</Badge>
    ));

  const trigger = compact
    ? (
      <PopoverTrigger
        aria-label={name}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 border-dashed font-normal")}
      >
        {name}
        {count > 0 && <span className="mx-0.5 h-4 w-px bg-border" />}
        {summary}
      </PopoverTrigger>
    )
    : (
      <PopoverTrigger aria-label={name} className={fieldTrigger}>
        {count === 0
          ? <span className="flex min-w-0 flex-1 items-center overflow-hidden"><span className="truncate text-muted-foreground">{multi.placeholder}</span></span>
          : <SelectedBadges badgeClassName="max-w-28" items={multi.selectedOptions.map((option) => ({ key: option.value, label: option.label }))} />}
        {multi.loading ? <Spinner /> : <ChevronsUpDownIcon size={14} className="opacity-50" />}
      </PopoverTrigger>
    );

  return (
    <div style={slot.style} className={slot(multi.className, "flex items-center gap-1")}>
      {!compact && <OperatorMenu operator={field.operator} options={field.operatorOptions} variant={field.variant} onChange={field.onOperatorChange} />}
      <Popover>
        {trigger}
        <PopoverContent align="start" style={popoverSlot.style} className={popoverSlot("koko-filter-popover", "w-[var(--radix-popover-trigger-width,var(--anchor-width,14rem))] min-w-48 p-0")}>
          <MultiSelectList name={name} multi={multi} />
        </PopoverContent>
      </Popover>
    </div>
  );
});

/** 참거짓 — 선택지(예 · 아니오 · 전체)가 정해진 한 값 고르기라 같은 입력을 쓴다 */
export const BooleanFilterInput = replaceable("BooleanFilterInput", function BooleanFilterInput({ field }: { field: FilterField }) {
  return <SelectFilterInput field={field} />;
});

'use client';
import { replaceable } from "../replaceable";
import { Popover, PopoverContent, PopoverTrigger, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
// 모양은 tablecn(MIT, Copyright (c) 2024 Sadman Sakib, https://github.com/sadmann7/tablecn)의
// src/components/data-table/data-table-view-options.tsx 를 본떴다. 상태는 kokotable/renderers/core 훅.
import type { ReactNode } from "react";
import { defaultFilter } from "cmdk";
import type { RowData, Table } from "@tanstack/react-table";
import { columnHeaderText, useColumnVisibility, useTableLabels } from "kokotable/renderers/core";
import { CheckIcon, ColumnsIcon, RotateCcwIcon } from "../icons";

/** `ColumnVisibilityMenu` 의 props — 표와 단추 글, "기본값으로 초기화" 처리. */
export interface ColumnVisibilityMenuProps<T extends RowData> {
  /** 열을 보이고 숨길 표. */
  table: Table<T>;
  /** 단추 글 — `null` 이면 아이콘만. 기본 `labels.ui.columnsButton` */
  label?: ReactNode;
  /** 있으면 맨 아래에 "기본값으로 초기화" 항목이 생긴다 */
  onReset?: () => void;
  /** 단추에 더할 class. */
  className?: string;
}

function textOf(node: ReactNode, fallback: string): string {
  return typeof node === "string" || typeof node === "number" ? String(node) : fallback;
}

/** 열을 숨기거나 다시 보이고 시작 배치로 되돌린다. */
export const ColumnVisibilityMenu = replaceable("ColumnVisibilityMenu", function ColumnVisibilityMenu<T extends RowData>({ table, label, onReset, className }: ColumnVisibilityMenuProps<T>) {
  const { buttonVariants } = useVariants();
  const ui = useTableLabels().ui;
  const v = useColumnVisibility(table, { onReset });
  const buttonLabel = label === undefined ? ui.columnsButton : label;

  // 열을 옮긴 순서와 묶음 밖 열의 자리를 지키려면 같은 부모가 이어질 때만 묶는다.
  type Item = (typeof v.columns)[number];
  type Option = { item: Item; search: string; name: string; ariaLabel: string };
  const groups: { key: string; heading: string; items: Option[] }[] = [];
  const counts = new Map<string, number>();
  const show = (name: string) => ui.showColumn(name).trim().replace(/\s+/g, " ");
  for (const [index, item] of v.columns.entries()) {
    let group = groups.at(-1);
    if (!group || v.columns[index - 1]?.column.parent !== item.column.parent) {
      const path: string[] = [];
      for (let column = item.column.parent; column; column = column.parent) {
        path.unshift(columnHeaderText({ column }));
      }
      group = { key: item.id, heading: path.join(" / "), items: [] };
      groups.push(group);
    }
    const label = textOf(item.label, item.id);
    const path = group.heading ? `${group.heading} / ${label}` : label;
    const name = group.heading ? path : item.id;
    const ariaLabel = show(name);
    group.items.push({ item, search: `${path} ${item.id}`, name, ariaLabel });
    counts.set(ariaLabel, (counts.get(ariaLabel) ?? 0) + 1);
  }

  // id를 붙인 이름도 다른 열의 원래 이름이거나 앞서 붙인 이름일 수 있다.
  for (const { items } of groups) {
    for (const option of items) {
      if (counts.get(option.ariaLabel) === 1) continue;
      const qualified = show(`${option.name} (${option.item.id})`);
      let unique = qualified;
      for (let n = 2; counts.has(unique); n++) unique = `${qualified} (${n})`;
      counts.set(unique, 1);
      option.ariaLabel = unique;
    }
  }

  // 팝오버가 자리를 스스로 잡으므로 훅의 닻(anchor)은 열림 표시로만 쓴다
  return (
    <Popover open={v.open} onOpenChange={(open) => (open ? v.openMenu(document.body) : v.closeMenu())}>
      <PopoverTrigger
        aria-label={ui.columnVisibility}
        title={ui.columnVisibility}
        className={buttonVariants({ variant: "outline", size: buttonLabel ? "sm" : "icon", className: cn("gap-1.5", !buttonLabel && "size-8", className) })}
      >
        <ColumnsIcon />
        {buttonLabel}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-0">
        <Command filter={(value, search, keywords) => defaultFilter(keywords?.[0] ?? value, search)}>
          <CommandInput placeholder={ui.columnVisibility} />
          <CommandList>
            <CommandEmpty>{ui.empty}</CommandEmpty>
            <CommandGroup>
              <CommandItem value="__show_all" disabled={v.allVisible} onSelect={v.showAll}>{ui.showAllColumns}</CommandItem>
              <CommandItem value="__hide_all" disabled={v.noneVisible} onSelect={v.hideAll}>{ui.hideAllColumns}</CommandItem>
            </CommandGroup>
            <CommandSeparator />
            {groups.map(({ key, heading, items }) => (
              <CommandGroup key={key} heading={heading && (
                <span className="block px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{heading}</span>
              )}>
                {/* cmdk는 value가 그대로면 keywords를 갱신하지 않으므로 검색 문구가 바뀔 때 다시 등록한다. */}
                {items.map(({ item: column, search, ariaLabel }) => (
                  <CommandItem
                    key={JSON.stringify([column.id, search])}
                    value={`:${column.id}:`}
                    keywords={[search]}
                    aria-checked={column.visible}
                    aria-label={ariaLabel}
                    onSelect={column.toggle}
                  >
                    <span className={cn("truncate", heading && "ps-3")}>{column.label}</span>
                    <CheckIcon className={cn("ml-auto", column.visible ? "opacity-100" : "opacity-0")} />
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            {v.reset && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem value="__reset" data-menu-key="reset" onSelect={v.reset}>
                    <RotateCcwIcon />
                    {ui.resetColumns}
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
});

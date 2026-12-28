'use client';
import { replaceable } from "../replaceable";
import { Popover, PopoverContent, PopoverTrigger, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
// 모양은 tablecn(MIT, Copyright (c) 2024 Sadman Sakib, https://github.com/sadmann7/tablecn)의
// src/components/data-table/data-table-view-options.tsx 를 본떴다. 상태는 kokotable/renderers/core 훅.
import { useState, type ReactNode } from "react";
import { defaultFilter } from "cmdk";
import type { RowData, Table } from "@tanstack/react-table";
import { columnHeaderText, setColumnGroupVisibility, useColumnVisibility, useTableLabels } from "kokotable/renderers/core";
import { CheckIcon, ColumnsIcon, MinusIcon, RotateCcwIcon } from "../icons";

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
  const [query, setQuery] = useState("");
  const score = (text: string) => query ? defaultFilter(text, query) : 1;

  // 열을 옮긴 순서와 묶음 밖 열의 자리를 지키려면 같은 부모가 이어질 때만 묶는다.
  type Item = (typeof v.columns)[number];
  type Option = { item: Item; score: number; name: string; ariaLabel: string };
  const groups: { heading: string; parents: Item["column"][]; items: Option[] }[] = [];
  const groupPaths = new Map<Item["column"], string>();
  const explicitIds = new Map<string, number>();
  const counts = new Map<string, number>();
  const show = (name: string) => ui.showColumn(name).trim().replace(/\s+/g, " ");
  for (const [index, item] of v.columns.entries()) {
    let group = groups.at(-1);
    if (!group || v.columns[index - 1]?.column.parent !== item.column.parent) {
      const parents: Item["column"][] = [];
      for (let column = item.column.parent; column; column = column.parent) parents.unshift(column);
      let heading = "";
      for (const column of parents) {
        heading = (heading ? `${heading} / ` : "") + columnHeaderText({ column });
        if (!groupPaths.has(column)) {
          groupPaths.set(column, heading);
          if (column.columnDef.id != null) explicitIds.set(column.id, (explicitIds.get(column.id) ?? 0) + 1);
          counts.set(heading, (counts.get(heading) ?? 0) + 1);
        }
      }
      group = { heading, parents, items: [] };
      groups.push(group);
    }
    const label = textOf(item.label, item.id);
    const path = group.heading ? `${group.heading} / ${label}` : label;
    const name = group.heading ? path : item.id;
    const ariaLabel = show(name);
    group.items.push({ item, score: score(`${path} ${item.id}`), name, ariaLabel });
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

  // 그룹을 옮기거나 나눠도 선택한 열은 같은 부모 아래에 남겨 cmdk가 선택을 잃지 않게 한다.
  const sections: { score: number; nodes: ReactNode[] }[] = [];
  function section(items: { score: number; node: ReactNode }[], controls: ReactNode[] = []) {
    const matches = query ? items.filter(item => item.score > 0).sort((a, b) => b.score - a.score) : items;
    if (matches.length) sections.push({ score: matches[0]!.score, nodes: [...controls, ...matches.map(item => item.node)] });
  }
  section([
    { score: score("__show_all"), node: <CommandItem key="show" value="__show_all" disabled={v.allVisible} onSelect={v.showAll}>{ui.showAllColumns}</CommandItem> },
    { score: score("__hide_all"), node: <CommandItem key="hide" value="__hide_all" disabled={v.noneVisible} onSelect={v.hideAll}>{ui.hideAllColumns}</CommandItem> },
  ]);
  if (!query) sections.push({ score: 1, nodes: [<CommandSeparator key="after-all" />] });
  const eligible = new Set(v.columns.map(item => item.column));
  const runs = new Map<Item["column"], number>();
  for (const [index, { heading, parents, items }] of groups.entries()) {
    const previous = groups[index - 1]?.parents;
    const controls = parents.map((parent, depth) => {
      if (previous?.[depth] === parent) return null;
      const path = groupPaths.get(parent)!;
      if (!score(path)) return null;
      const leaves = parent.getLeafColumns().filter(leaf => eligible.has(leaf));
      const count = leaves.filter(leaf => leaf.getIsVisible()).length;
      const checked = count === leaves.length;
      const mixed = !checked && count > 0;
      const run = runs.get(parent) ?? 0;
      runs.set(parent, run + 1);
      const explicit = parent.columnDef.id != null && explicitIds.get(parent.id) === 1;
      const identity = explicit ? parent.id : [depth, leaves.map(leaf => leaf.id).sort()];
      const key = `group:${JSON.stringify([identity, run])}`;
      const label = counts.get(path)! > 1 ? `${path} (${explicit ? parent.id : leaves[0]!.id})` : path;
      return (
        <CommandItem key={key} value={key} aria-label={label} disabled={!parent.getCanHide()}
          aria-checked={mixed ? "mixed" : checked} className="font-medium"
          onSelect={() => setColumnGroupVisibility(table, parent, !checked)}>
          <span className="truncate" style={{ paddingInlineStart: query ? 0 : depth * 12 }}>
            {query ? path : columnHeaderText({ column: parent })}
          </span>
          {mixed ? <MinusIcon className="ml-auto" /> : <CheckIcon className={cn("ml-auto", !checked && "opacity-0")} />}
        </CommandItem>
      );
    });
    const prefix = query && heading && !score(heading) ? (
      <span key={`heading:${index}`} className="block px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{heading}</span>
    ) : null;
    section(items.map(({ item: column, score, ariaLabel }) => ({ score, node: (
      <CommandItem key={`:${column.id}:`} value={`:${column.id}:`} aria-checked={column.visible} aria-label={ariaLabel} onSelect={column.toggle}>
        <span className="truncate" style={{ paddingInlineStart: (query ? Math.min(1, parents.length) : parents.length) * 12 }}>{column.label}</span>
        <CheckIcon className={cn("ml-auto", column.visible ? "opacity-100" : "opacity-0")} />
      </CommandItem>
    ) })), [...controls, prefix]);
  }
  if (v.reset) {
    if (!query) sections.push({ score: 1, nodes: [<CommandSeparator key="before-reset" />] });
    section([{ score: score("__reset"), node: (
      <CommandItem key="reset" value="__reset" data-menu-key="reset" onSelect={v.reset}>
        <RotateCcwIcon />
        {ui.resetColumns}
      </CommandItem>
    ) }]);
  }
  if (query) sections.sort((a, b) => b.score - a.score);

  return (
    <Popover open={v.open} onOpenChange={(open) => {
      setQuery("");
      if (open) v.openMenu(document.body);
      else v.closeMenu();
    }}>
      <PopoverTrigger
        aria-label={ui.columnVisibility}
        title={ui.columnVisibility}
        className={buttonVariants({ variant: "outline", size: buttonLabel ? "sm" : "icon", className: cn("gap-1.5", !buttonLabel && "size-8", className) })}
      >
        <ColumnsIcon />
        {buttonLabel}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-0">
        <Command shouldFilter={false}>
          <CommandInput placeholder={ui.columnVisibility} value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>{ui.empty}</CommandEmpty>
            <CommandGroup>{sections.flatMap(section => section.nodes)}</CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
});

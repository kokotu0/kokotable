'use client';
import { replaceable } from "../replaceable";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, useVariants } from "../ui";
import type { RowData } from "@tanstack/react-table";
import { useSortControl, useTableLabels, type UseSortControlOptions } from "kokotable/renderers/core";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, XIcon } from "../icons";

/** 정렬 원천과 후보 열, 빈 정렬 상태의 문구. */
export type SortControlProps<T extends RowData> = UseSortControlOptions<T>;

/** 표 헤더와 같은 정렬 원천으로 카드·차트의 정렬 기준과 순서를 조작한다. */
export const SortControl = replaceable("SortControl", function SortControl<T extends RowData>(props: SortControlProps<T>) {
  const { buttonVariants } = useVariants();
  const ui = useTableLabels().ui;
  const control = useSortControl(props);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      <ArrowUpDownIcon className="text-muted-foreground" />
      {!control.current.length && <span className="text-muted-foreground">{control.placeholder}</span>}
      {control.current.map(entry => (
        <span key={entry.id} className="inline-flex items-center rounded-md border">
          <Button variant="ghost" size="sm" title={ui.sortToggleHint}
            aria-label={ui.sortSummary(entry.chipLabel, entry.desc)} onClick={entry.toggleDirection}>
            {entry.desc ? <ArrowDownIcon /> : <ArrowUpIcon />}
            {entry.chipLabel}
          </Button>
          <Button variant="ghost" size="icon" className="size-7"
            aria-label={`${entry.label} ${ui.clearSort}`} onClick={entry.remove}>
            <XIcon size={14} />
          </Button>
        </span>
      ))}
      <DropdownMenu open={!!control.anchorEl} onOpenChange={open => open ? control.openMenu(document.body) : control.closeMenu()}>
        <DropdownMenuTrigger disabled={!control.remaining.length} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {ui.sortAdd}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {control.remaining.map(candidate => (
            <DropdownMenuItem key={candidate.id} onClick={() => control.add(candidate.id)}>{candidate.label}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {!!control.current.length && <Button variant="ghost" size="sm" onClick={control.clearAll}>{ui.clearAll}</Button>}
    </div>
  );
});

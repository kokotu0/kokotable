'use client';
import { replaceable } from "../replaceable";
import { Button, Input } from "../ui";
import { cn } from "../../elements/controls";
import { useTableSlots, TableSlotsProvider, type KokoTableSlotProps } from "../kit";
import { useRenderer } from "kokotable/renderers/core";
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { useGlobalSearch, useSearchBar, type UseGlobalSearchOptions, type UseSearchBarOptions } from "kokotable/renderers/core";
import { Spinner, useSlotClass } from "../kit";
import { RotateCcwIcon, SearchIcon } from "../icons";

/** 전체 검색어 입력의 검색 상태, 문구와 추가 동작. */
export interface SearchFieldProps<T extends RowData> extends UseGlobalSearchOptions<T> {
  /** 검색칸 오른쪽에 놓을 단추. */
  actions?: ReactNode;
  /**
   * 가로를 가득 채울지.
   * @default false
   */
  fullWidth?: boolean;
  /** 검색칸의 자리에 더할 속성. */
  slotProps?: Pick<KokoTableSlotProps, "globalSearch">;
  /** 검색칸에 더할 class. */
  className?: string;
}

/** 검색어 입력의 문구와 상태를 지정한다. */
export type GlobalSearchProps<T extends RowData> = SearchFieldProps<T>;
export { SearchField as GlobalSearch };

/** 전역 검색 칸 — 모든 열에서 찾는다. 조회 대기 중이면 칸 끝에 도는 표시 */
export const SearchField = replaceable("SearchField", function SearchField<T extends RowData>(props: SearchFieldProps<T>) {
  return <TableSlotsProvider value={props.slotProps}><SearchFieldBody {...props} /></TableSlotsProvider>;
});

function SearchFieldBody<T extends RowData>({
  actions, fullWidth = false, className, ...options
}: SearchFieldProps<T>) {
  const globalSlot = useTableSlots()?.globalSearch;
  const g = useGlobalSearch(options);
  const slot = useSlotClass("globalSearch");
  return (
    <div style={slot.style} className={slot(g.className, "flex min-w-[220px] items-center gap-2", fullWidth && "w-full", className)}>
      <div className="relative flex-1">
        <SearchIcon size={14} className="pointer-events-none absolute z-10 top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={g.inputRef} type="search" aria-label={g.label} placeholder={globalSlot?.placeholder ?? g.placeholder} value={g.value}
          className={cn("h-8 pl-8", g.pending && "pr-8")}
          onChange={(event) => g.setValue(event.target.value)}
          onCompositionStart={g.onCompositionStart} onCompositionEnd={g.onCompositionEnd}
          onBlur={g.onBlur}
          onKeyDown={g.onKeyDown}
        />
        {g.pending && (
          <span className="absolute top-1/2 right-2.5 -translate-y-1/2" aria-label={g.pendingLabel} role="status">
            <Spinner />
          </span>
        )}
      </div>
      {actions}
    </div>
  );
}

/** 검색 실행과 초기화 동작 및 추가 부품. */
export interface SearchBarProps<T extends RowData = RowData> extends UseSearchBarOptions<T> {
  /** 왼쪽 자리 — 전역 검색 칸을 검색 · 초기화 단추와 한 줄에 둔다 */
  start?: ReactNode;
  /** 검색 줄의 자리에 더할 속성. */
  slotProps?: Pick<KokoTableSlotProps, "searchBar">;
  /** 검색 줄에 더할 class. */
  className?: string;
}

/**
 * 검색 · 초기화 단추 줄. 단추 방식이면 고친 조건이 있을 때 검색 단추에 테두리를 더하고,
 * 자동 방식이면 검색 단추 대신 안내 문구를 둔다.
 */
export const SearchBar = replaceable("SearchBar", function SearchBar<T extends RowData = RowData>(props: SearchBarProps<T>) {
  return <TableSlotsProvider value={props.slotProps}><SearchBarBody {...props} /></TableSlotsProvider>;
});

function SearchBarBody<T extends RowData = RowData>({
  start, className, ...options
}: SearchBarProps<T>) {
  const sb = useSearchBar(options);
  const slot = useSlotClass("searchBar");
  const hint = useSlotClass("searchHint");
  const Custom = useRenderer().components.Button;
  const Action = Custom ?? Button;
  return (
    <div style={slot.style} className={slot(sb.className, "flex flex-wrap items-center justify-end gap-2", className)} data-dirty={sb.dirty || undefined}>
      {/* 전역 검색 칸은 220px 아래로 줄이지 않고 줄을 바꾼다 — 줄이면 칸이 단추 밑으로 삐져나간다 */}
      {start && <div className="mr-auto max-w-[420px] min-w-[220px] flex-1">{start}</div>}
      {sb.showAutoHint && <span style={hint.style} className={hint("koko-search-hint", "text-xs whitespace-nowrap text-muted-foreground")}>{sb.labels.autoSearchHint}</span>}
      <Action type="button" {...(!Custom && { variant: "ghost" as const, size: "sm" as const })} onClick={sb.reset} disabled={sb.disabled}>
        <RotateCcwIcon size={14} />{sb.labels.reset}
      </Action>
      {sb.showSearchButton && (
        <Action type="button"
          {...(!Custom && { variant: "default" as const, size: "sm" as const,
            className: sb.searchHighlighted ? "ring-2 ring-ring ring-offset-2" : undefined })}
          onClick={sb.apply} disabled={sb.disabled}
          data-highlighted={sb.searchHighlighted || undefined}
        >
          <SearchIcon size={14} />{sb.labels.search}
        </Action>
      )}
    </div>
  );
}

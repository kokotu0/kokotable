'use client';
import { replaceable } from "../replaceable";
import { useState } from "react";
import { PAGE_SIZE_ALL } from "kokotable";
import { DEFAULT_MAX_PAGE_SIZE } from "kokotable/engine";
import { Button, Command, CommandInput, CommandItem, CommandList, Input, Popover, PopoverContent, PopoverTrigger, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import { useTableSlots, TableSlotsProvider, type KokoTableSlotProps } from "../kit";
// 모양은 tablecn(MIT, Copyright (c) 2024 Sadman Sakib, https://github.com/sadmann7/tablecn)의
// src/components/data-table/data-table-pagination.tsx 를 본떴다. 상태는 kokotable/renderers/core 훅.
import type { RowData } from "@tanstack/react-table";
import type { TableMore } from "kokotable";
import { resolveSurroundDensity, useTableDefaults, type Density, useRenderer, useLoadedText, usePagination, useTableLabels, type UsePaginationOptions } from "kokotable/renderers/core";
import { Spinner, useSlotClass } from "../kit";
import { CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon, EllipsisIcon } from "../icons";
import { useIsNarrow } from "../TableLayout";

/** `Pagination` 의 props — 훅 옵션(소스 · 쪽 크기 후보 · 건수 표시 · 이동)에 건수 글 숨기기와 class 를 더한다. */
export interface PaginationProps<T extends RowData> extends UsePaginationOptions<T> {
  /** 왼쪽 건수 글 @default true */
  showTotal?: boolean;
  /** 처음 · 끝 단추 @default true */
  showEdges?: boolean;
  /** 쪽 크기 선택 폭(px). */
  pageSizeWidth?: number;
  /** 위아래 여백을 뺀다. */
  dense?: boolean;
  /** 위아래 여백을 정하는 밀도. 없으면 Provider 기본값. */
  density?: Density;
  /** 가장 바깥 요소의 style. */
  style?: import("react").CSSProperties;
  /** 페이지 줄의 자리에 더할 속성. */
  slotProps?: Pick<KokoTableSlotProps, "pagination">;
  /** 가장 바깥 요소에 더할 class. */
  className?: string;
  /** 무한 스크롤 — `table.more`. 있으면 쪽 번호 대신 받은 건수와 이어 받기 상태를 그린다 */
  more?: TableMore;
}

function usePageButton() {
  const { buttonVariants } = useVariants();
  return (active: boolean) => buttonVariants({
    variant: active ? "outline" : "ghost",
    size: "icon",
    // 네 자리 번호는 정사각 단추를 넘친다 — 글자만큼 넓어지게 둔다
    className: cn("h-8 w-auto min-w-8 px-1.5 tabular-nums", active && "font-semibold"),
  });
}

/** 현재 쪽과 전체 건수를 보여 주고 쪽 번호와 크기를 바꾼다. */
export const Pagination = replaceable("Pagination", function Pagination<T extends RowData>(props: PaginationProps<T>) {
  return <TableSlotsProvider value={props.slotProps}>{props.more ? <MoreBody {...props} more={props.more} /> : <PaginationBody {...props} />}</TableSlotsProvider>;
});

/** 무한 스크롤의 아래 줄 — 받은 건수, 이어 받기 단추 · 받는 중 · 실패 · 끝. 스크롤이 닿지 않는 키보드 사용자도 단추로 받는다 */
function MoreBody<T extends RowData>({ more, showTotal = true, dense, density, className, style, source }: PaginationProps<T> & { more: TableMore }) {
  const defaults = useTableDefaults();
  const ui = useTableLabels().ui;
  const explicit = density ?? defaults.density;
  const paddingBlock = dense ? 0 : explicit ? resolveSurroundDensity(explicit).paginationPy * 8 : 12;
  const slotProps = useTableSlots()?.pagination;
  const slot = useSlotClass("pagination", { narrow: useIsNarrow() });
  const totalSlot = useSlotClass("paginationTotal");
  const text = useLoadedText(more, source!);
  // 첫 쪽부터 실패했으면 본문이 알리고 '다시 시도'도 거기 있다
  const failed = more.error && more.loaded > 0;
  return (
    <div onClick={slotProps?.onClick} data-koko-more="" style={{ paddingBlock, ...style, ...slot.style }}
      className={slot("koko-pagination", "flex min-h-8 flex-wrap items-center justify-between gap-2 text-sm", className)}>
      {showTotal ? <p style={totalSlot.style} className={totalSlot("koko-pagination-total", "text-muted-foreground tabular-nums")}>{text}</p> : <span />}
      <div role="status" className="flex items-center gap-2 text-muted-foreground">
        {failed ? <span className="text-destructive">{ui.loadMoreFailed}</span>
          : more.loading ? <><Spinner />{ui.loading}</>
            : !more.hasMore && more.loaded > 0 ? ui.allRowsLoaded : null}
        {(failed || (more.hasMore && !more.loading)) && (
          <Button variant="outline" size="sm" onClick={more.load}>{failed ? ui.retry : ui.loadMoreRows}</Button>
        )}
      </div>
    </div>
  );
}

function PageSizePicker({ page, width }: { page: ReturnType<typeof usePagination>; width: number }) {
  const { pageSize, pageSizeLabel, setPageSize } = page;
  const pageSizeItems = page.pageSizeItems.filter(item => Number.isFinite(item.value));
  const ui = useTableLabels().ui;
  const { buttonVariants } = useVariants();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [navigated, setNavigated] = useState(false);
  const current = pageSizeItems.find(item => Object.is(item.value, pageSize))?.label ?? String(pageSize);
  const text = query.trim();
  const size = Number(text);
  // 전체 보기는 선언된 후보로만 허용한다. 숫자를 입력할 때는 기존 후보보다 직접 입력을 먼저 고른다.
  const exact = pageSizeItems.find(item => item.value === size && size < PAGE_SIZE_ALL);
  const valid = /^\d+$/.test(text) && size > 0 && (size <= DEFAULT_MAX_PAGE_SIZE || !!exact);
  const format = page.unit === "groups" ? ui.groupPageSizeOption : ui.pageSizeOption;
  const matches = pageSizeItems.filter(item => item.value < PAGE_SIZE_ALL && String(item.value).includes(text) && item !== exact);
  const items = !text ? pageSizeItems : valid ? [exact ?? { value: size, label: format(size) }, ...matches] : matches;

  function search(next: string) {
    setNavigated(false);
    setQuery(next);
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    search("");
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        aria-label={pageSizeLabel} aria-description={current} style={{ width }}
        onKeyDown={event => {
          if (event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing) return;
          if (event.key !== "ArrowDown" && !/^\d$/.test(event.key)) return;
          event.preventDefault();
          setQuery(event.key === "ArrowDown" ? "" : event.key);
          setOpen(true);
        }}
        className={buttonVariants({ variant: "outline", size: "sm", className: "h-8 justify-between px-2 font-normal tabular-nums" })}
      >
        <span className="truncate">{current}</span><ChevronDownIcon size={16} className="shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-auto min-w-36 p-0" style={{ width }}>
        <Command label={pageSizeLabel} shouldFilter={false} defaultValue={String(text ? size : pageSize)}>
          <CommandInput
            autoFocus placeholder={pageSizeLabel} inputMode="numeric" autoComplete="off"
            aria-invalid={!!text && !valid && !navigated} value={query} onValueChange={search}
            onKeyDown={event => {
              // 검색만 가능한 숫자에서 cmdk의 첫 자동 선택을 입력 확정으로 오해하지 않는다.
              if (!text || valid || event.nativeEvent.isComposing) return;
              if (event.key === "Enter" && !navigated) event.preventDefault();
              const shortcut = event.ctrlKey && ["n", "j", "p", "k"].includes(event.key);
              if (items.length && (shortcut || ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))) {
                setNavigated(true);
              }
            }}
          />
          <CommandList>
            {!items.length && <div role="status" className="px-3 py-2 text-sm text-muted-foreground">1–{DEFAULT_MAX_PAGE_SIZE}</div>}
            {items.map(item => (
              <CommandItem key={item.value} value={String(item.value)} className="tabular-nums" onSelect={() => {
                changeOpen(false);
                if (item.value !== pageSize) setPageSize(item.value);
              }}>
                {item.label}
                {item.value === pageSize && <CheckIcon size={14} className="ml-auto" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function PaginationBody<T extends RowData>({ showTotal = true, showEdges = true, dense, density, pageSizeWidth, className, style, more: _more, ...options }: PaginationProps<T>) {
  const pageButton = usePageButton();
  const { buttonVariants } = useVariants();
  const PageButton = useRenderer().components.Button ?? "button";
  const narrow = useIsNarrow();
  const defaults = useTableDefaults();
  const explicit = density ?? defaults.density;
  const paddingBlock = dense ? 0 : explicit ? resolveSurroundDensity(explicit).paginationPy * 8
    : 12;
  // 좁은 화면에서는 앞뒤 번호를 빼 한 줄을 지킨다 — 번호가 다음 줄로 떨어지면 무엇이 지금 쪽인지 흐려진다
  const paginationSlot = useTableSlots()?.pagination;
  const p = usePagination({ ...options, siblingCount: options.siblingCount ?? (narrow ? 0 : 1) });
  const ui = useTableLabels().ui;
  const slot = useSlotClass("pagination", { narrow });
  const total = useSlotClass("paginationTotal");
  const { jump } = p;
  // "100개 그룹"처럼 긴 항목도 잘리지 않게 글자 수만큼 넓힌다
  const sizeWidth = Math.max(90, 56 + 8 * Math.max(...p.pageSizeItems.map(item => item.label.length)));

  return (
    <nav onClick={paginationSlot?.onClick} style={{ paddingBlock, ...style, ...slot.style }} className={slot(p.className, "flex flex-wrap items-center justify-between gap-2", className)}>
      {showTotal ? <p style={total.style} className={total("koko-pagination-total", "text-sm text-muted-foreground tabular-nums")}>{p.totalText}</p> : <span />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2 text-sm font-medium whitespace-nowrap">
          <span className="hidden sm:inline">{p.pageSizeLabel}</span>
          <PageSizePicker page={p} width={pageSizeWidth ?? sizeWidth} />
        </div>
        <div className="flex items-center gap-1">
          {showEdges && !narrow && (
            <PageButton
              type="button" aria-label={`${ui.goToPage} 1`} className={pageButton(false)}
              disabled={!p.canPrev} onClick={p.first}
            >
              <ChevronsLeftIcon />
            </PageButton>
          )}
          {p.items.map((item, index) => {
            if (item.type === "start-ellipsis" || item.type === "end-ellipsis") {
              return <span key={`${item.type}-${index}`} aria-hidden="true" className="px-1 text-muted-foreground">…</span>;
            }
            if (item.type === "previous" || item.type === "next") {
              return (
                <PageButton
                  key={item.type} type="button" aria-label={item.type === "previous" ? ui.prevPage : ui.nextPage}
                  className={pageButton(false)} disabled={item.disabled}
                  onClick={() => (item.type === "previous" ? p.prev() : p.next())}
                >
                  {item.type === "previous" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
                </PageButton>
              );
            }
            return (
              <PageButton
                key={`page-${item.page}`} type="button"
                aria-current={item.selected ? "page" : undefined}
                aria-label={`${ui.goToPage} ${item.page}`}
                title={item.tooltip}
                className={pageButton(item.selected)}
                disabled={item.disabled}
                onClick={() => p.setPage(item.page!)}
              >
                {item.page}
              </PageButton>
            );
          })}
          {showEdges && !narrow && (
            <PageButton
              type="button" aria-label={`${ui.goToPage} ${p.lastPage}`} className={pageButton(false)}
              disabled={!p.canNext} onClick={p.last}
            >
              <ChevronsRightIcon />
            </PageButton>
          )}
          {jump.enabled && (
            <Popover open={jump.open} onOpenChange={(open) => (open ? jump.openJump() : jump.close())}>
              <PopoverTrigger
                aria-label={p.jumpLabels.button}
                title={p.jumpLabels.button}
                disabled={p.disabled}
                className={buttonVariants({ variant: "ghost", size: "icon", className: "size-8" })}
              >
                <EllipsisIcon />
              </PopoverTrigger>
              <PopoverContent side="top" className="flex w-auto items-center gap-2 p-2">
                <Input
                  autoFocus
                  type="number"
                  aria-label={p.jumpLabels.input}
                  aria-invalid={jump.value !== "" && jump.invalid}
                  min={jump.min}
                  max={jump.max}
                  value={jump.value}
                  onChange={(event) => jump.setValue(event.target.value)}
                  onKeyDown={jump.onKeyDown}
                  className="h-8 w-20"
                />
                <span className="text-sm whitespace-nowrap text-muted-foreground">/ {p.lastPage}</span>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>
    </nav>
  );
}

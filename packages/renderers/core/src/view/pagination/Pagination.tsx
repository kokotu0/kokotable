'use client';
import { replaceable } from "../replaceable";
import { Input, Popover, PopoverContent, PopoverTrigger, useVariants } from "../ui";
import { cn } from "../../elements/controls";
import { useTableSlots, TableSlotsProvider, type KokoTableSlotProps } from "../kit";
// 모양은 tablecn(MIT, Copyright (c) 2024 Sadman Sakib, https://github.com/sadmann7/tablecn)의
// src/components/data-table/data-table-pagination.tsx 를 본떴다. 상태는 kokotable/renderers/core 훅.
import type { RowData } from "@tanstack/react-table";
import { resolveSurroundDensity, useTableDefaults, type Density, useRenderer, usePagination, useTableLabels, type UsePaginationOptions } from "kokotable/renderers/core";
import { SingleSelect, useSlotClass } from "../kit";
import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon, EllipsisIcon } from "../icons";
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
  density?: Density;
  style?: import("react").CSSProperties;
  slotProps?: Pick<KokoTableSlotProps, "pagination">;
  className?: string;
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
  return <TableSlotsProvider value={props.slotProps}><PaginationBody {...props} /></TableSlotsProvider>;
});

function PaginationBody<T extends RowData>({ showTotal = true, showEdges = true, dense, density, pageSizeWidth, className, style, ...options }: PaginationProps<T>) {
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
          <SingleSelect
            label={p.pageSizeLabel}
            value={String(p.pageSize)}
            onValueChange={value => p.setPageSize(Number(value))}
            className="h-8" style={{ width: pageSizeWidth ?? sizeWidth }}
            items={p.pageSizeItems.map(item => ({ value: String(item.value), label: item.label }))}
          />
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

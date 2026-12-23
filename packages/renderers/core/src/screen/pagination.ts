'use client';
import { useCallback, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { AnyPaginationSource } from "../../../../core/src/types/table";
import { paginationSource, toPaginationSource } from "../../../../core/src/adapters/sources";
import { bundleOf } from "../../../../core/src/options/instance";
import type { TableMore } from "../../../../core/src/pagination/infinite";
import { useTableLabels } from "../provider";
import type { KokoTableInstance } from "../../../../core/src/options/types";
import { PAGE_SIZE_ALL, formatLocaleNumber } from "../../../../core/src/defaults";
import { useAppDefaults } from "../../../../core/src/options/appDefaults";
import { useKokoHeadlessConfig } from "../provider";
import { slotClass } from "../slots";

/** `pageIndex` 페이지의 행 범위 문구 — "31–60". 빈 표면 "0"
 * @param pageIndex - 0부터 시작하는 쪽 번호.
 * @param pageSize - 쪽당 행 수. PAGE_SIZE_ALL이면 전체 행을 표시한다.
 * @param total - 전체 행 수.
 * @param locale - 숫자 로캘. 안 주면 앱 기본.
 */
export function pageRangeText(pageIndex: number, pageSize: number, total: number, locale?: string): string {
  if (total === 0) return "0";
  const fmt = (n: number) => formatLocaleNumber(n, undefined, locale);
  const from = pageIndex * pageSize + 1;
  const to = Math.min((pageIndex + 1) * pageSize, total);
  return `${fmt(from)}–${fmt(to)}`;
}

/**
 * 무한 스크롤의 건수 글 — "90 / 전체 1,332건". 전체 건수를 모르면 "90건", 아직 아무것도 못 받았으면 빈 글.
 * @param more - `table.more`.
 * @param source - 전체 건수를 읽을 쪽 소스 또는 표.
 */
export function useLoadedText<T extends RowData>(more: TableMore, source: AnyPaginationSource<T>): string {
  const ui = useTableLabels().ui;
  const locale = useAppDefaults().locale;
  if (more.loaded === 0 && (more.loading || more.error)) return "";
  const fmt = (n: number) => formatLocaleNumber(n, undefined, locale);
  if (!more.totalKnown) return ui.loadedRows(fmt(more.loaded));
  return ui.partialRows(fmt(more.loaded), fmt(toPaginationSource(source).getPagination().total));
}

/** 쪽 단추 줄의 한 칸 종류 — 번호 · 앞뒤 생략(…) · 이전 · 다음 */
export type PaginationItemType = "page" | "start-ellipsis" | "end-ellipsis" | "previous" | "next";

/** 쪽 단추 줄의 한 칸 — 렌더러가 단추나 "…" 로 그린다. */
export interface PaginationItemModel {
  /** 칸 종류. */
  type: PaginationItemType;
  /** 1부터 시작하는 쪽 번호 — 생략 칸은 null, 이전·다음은 옮겨 갈 쪽. */
  page: number | null;
  /** 지금 쪽인가. */
  selected: boolean;
  /** 누를 수 없는가 — 쪽이 하나뿐이거나 처음·끝에서의 이전·다음. */
  disabled: boolean;
  /** 그 쪽의 행 범위 툴팁("31–60") — `pageTooltip` 이 켜진 번호 칸에만 있다. */
  tooltip?: string;
}

/** `paginationItems` 의 입력 — MUI `Pagination` 과 같은 이름 · 같은 뜻이다. */
export interface PaginationItemsOptions {
  /** 전체 쪽 수 (1 이상). */
  count: number;
  /** 지금 쪽 (1부터). */
  page: number;
  /** 지금 쪽 양옆에 둘 번호 수. @default 1 */
  siblingCount?: number;
  /** 처음 · 끝에 늘 둘 번호 수. @default 1 */
  boundaryCount?: number;
  /** 줄 전체를 끈다. */
  disabled?: boolean;
}

function range(start: number, end: number): number[] {
  const length = end - start + 1;
  return length > 0 ? Array.from({ length }, (_, i) => start + i) : [];
}

/**
 * 쪽 단추 줄의 칸 목록 — MUI `Pagination` 과 **같은 칸**을 같은 순서로 낸다. 다른 렌더러가 같은 모양(‹ 1 … 4 5 6 … 20 ›)을 그리게.
 * @param options - 전체 쪽 수 · 지금 쪽 · 양옆/처음끝 번호 수.
 */
export function paginationItems({
  count, page, siblingCount = 1, boundaryCount = 1, disabled = false,
}: PaginationItemsOptions): PaginationItemModel[] {
  const startPages = range(1, Math.min(boundaryCount, count));
  const endPages = range(Math.max(count - boundaryCount + 1, boundaryCount + 1), count);
  const siblingsStart = Math.max(
    Math.min(page - siblingCount, count - boundaryCount - siblingCount * 2 - 1),
    boundaryCount + 2,
  );
  const siblingsEnd = Math.min(
    Math.max(page + siblingCount, boundaryCount + siblingCount * 2 + 2),
    count - boundaryCount - 1,
  );
  const list: Array<number | "start-ellipsis" | "end-ellipsis" | "previous" | "next"> = [
    "previous",
    ...startPages,
    ...(siblingsStart > boundaryCount + 2
      ? ["start-ellipsis" as const]
      : boundaryCount + 1 < count - boundaryCount ? [boundaryCount + 1] : []),
    ...range(siblingsStart, siblingsEnd),
    ...(siblingsEnd < count - boundaryCount - 1
      ? ["end-ellipsis" as const]
      : count - boundaryCount > boundaryCount ? [count - boundaryCount] : []),
    ...endPages,
    "next",
  ];
  return list.map((item): PaginationItemModel => {
    if (typeof item === "number") {
      return { type: "page", page: item, selected: item === page, disabled };
    }
    if (item === "previous") return { type: "previous", page: page - 1, selected: false, disabled: disabled || page <= 1 };
    if (item === "next") return { type: "next", page: page + 1, selected: false, disabled: disabled || page >= count };
    return { type: item, page: null, selected: false, disabled };
  });
}

/** `usePagination` 의 입력 — `Pagination` 의 props 중 그리는 모양과 무관한 것. */
export interface UsePaginationOptions<T extends RowData> {
  /** `useKokoTable` 이 준 표 — 쪽 상태와, 묶였으면 그룹 단위 세기를 그 표에서 읽는다. */
  table?: KokoTableInstance<T>;
  /** @internal 쪽 소스 — 키트가 이미 만든 것을 넘긴다. `table` 과 둘 중 하나 */
  source?: AnyPaginationSource<T>;
  /** 쪽 크기 후보. 없으면 Provider `defaults.pageSizeOptions`. */
  pageSizeOptions?: number[];
  /** 왼쪽 문구 모양 — 범위+건수(`"range"`) · 건수만(`"count"`). 없으면 Provider `defaults.paginationTotal`. */
  total?: "range" | "count";
  /** 번호 칸에 행 범위 툴팁. 없으면 Provider `defaults.paginationPageTooltip`. */
  pageTooltip?: boolean;
  /** "페이지로 이동" 입력을 둔다. 없으면 Provider `defaults.paginationJumpTo`. */
  jumpTo?: boolean;
  /** 세는 것 — 행(`"rows"`) 또는 맨 위 그룹(`"groups"`). 없으면 묶은 표는 `"groups"`, 아니면 `"rows"`. */
  unit?: "rows" | "groups";
  /** 지금 쪽 양옆에 둘 번호 수. 없으면 1, 좁은 화면에서는 0. */
  siblingCount?: number;
  /** 처음 · 끝에 늘 둘 번호 수. @default 1 */
  boundaryCount?: number;
}

/** 쪽 크기 고르기의 선택지 하나. */
export interface PageSizeOption {
  /** 쪽 크기 값 (`PAGE_SIZE_ALL` 이면 전체). */
  value: number;
  /** 보일 문구 — "30행" · "30개 그룹" · "전체". */
  label: string;
}

/** "페이지로 이동" 입력의 상태. */
export interface PaginationJumpState {
  /** 이 기능이 켜졌나. */
  enabled: boolean;
  /** 입력이 열려 있나. */
  open: boolean;
  /** 렌더러가 띄울 자리의 기준 요소 — 열 때 준 것. */
  anchor: HTMLElement | null;
  /** 입력 중인 쪽 번호 글자. */
  value: string;
  /** 입력값이 지금 넘어갈 수 없는 쪽인가 — 비었거나 범위를 벗어남. 시각 표시용(넘기면 조용히 버린다). */
  invalid: boolean;
  /** 입력 최소값 (1). */
  min: number;
  /** 입력 최대값 (마지막 쪽). */
  max: number;
  /** 입력을 연다 — 지금 쪽 번호를 미리 채운다. */
  openJump: (anchor?: HTMLElement | null) => void;
  /** 입력을 닫고 글자를 비운다. */
  close: () => void;
  /** 입력 글자를 바꾼다. */
  setValue: (value: string) => void;
  /** 입력한 쪽으로 옮기고 닫는다 — 범위 밖 값은 버린다. */
  submit: () => void;
  /** 입력 칸의 키 처리 — Enter 면 `submit`, Escape 면 `close`. */
  onKeyDown: (event: { key: string; preventDefault: () => void }) => void;
}

/** `usePagination` 이 돌려주는 것 — 페이지네이션 구역을 그리는 데 필요한 값 전부. */
export interface UsePaginationReturn {
  /** 0부터 시작하는 지금 쪽. */
  pageIndex: number;
  /** 1부터 시작하는 지금 쪽. */
  page: number;
  /** 쪽당 행(또는 그룹) 수. */
  pageSize: number;
  /** 소스가 준 전체 쪽 수 (0 일 수 있다). */
  pageCount: number;
  /** 단추 줄이 쓰는 마지막 쪽 — 쪽이 없어도 1. */
  lastPage: number;
  /** 전체 건수. */
  total: number;
  /** 세는 것. */
  unit: "rows" | "groups";
  /** 쪽 크기 후보 — 후보에 없는 지금 크기(프리셋 복원 등)도 끼워 정렬한다. */
  pageSizeOptions: number[];
  /** 쪽 크기 후보와 그 문구. */
  pageSizeItems: PageSizeOption[];
  /** 쪽 크기 고르기의 접근명 — "페이지당 행 수" · "페이지당 그룹 수". */
  pageSizeLabel: string;
  /** 왼쪽 문구 — "1–30 / 1,332건" 또는 "1,332건". */
  totalText: string;
  /** 지금 쪽의 행 범위 — "1–30" (빈 표면 "0"). */
  rangeText: string;
  /** 왼쪽 문구 모양. */
  totalMode: "range" | "count";
  /** 쪽이 하나뿐이라 단추 줄을 끈다. */
  disabled: boolean;
  /** 번호 칸 툴팁이 켜졌나. */
  pageTooltip: boolean;
  /** 0부터 시작하는 쪽의 행 범위 문구. */
  pageRange: (pageIndex: number) => string;
  /** 쪽 단추 줄 칸 목록 (생략 칸 · 툴팁 포함). */
  items: PaginationItemModel[];
  /** 0부터 시작하는 쪽으로 옮긴다. */
  setPageIndex: (pageIndex: number) => void;
  /** 1부터 시작하는 쪽으로 옮긴다. */
  setPage: (page: number) => void;
  /** 쪽 크기를 바꾼다. */
  setPageSize: (pageSize: number) => void;
  /** 이전 쪽이 있나. */
  canPrev: boolean;
  /** 다음 쪽이 있나. */
  canNext: boolean;
  /** 이전 쪽으로. */
  prev: () => void;
  /** 다음 쪽으로. */
  next: () => void;
  /** 첫 쪽으로. */
  first: () => void;
  /** 마지막 쪽으로. */
  last: () => void;
  /** "페이지로 이동" 입력 상태. */
  jump: PaginationJumpState;
  /** 이동 단추 · 입력의 접근명 — "페이지로 이동" · "이동할 페이지". */
  jumpLabels: { button: string; input: string };
  /** 자리 class (`koko-pagination`). */
  className: string;
}

/**
 * 페이지네이션 구역의 상태 — 문구 · 쪽 크기 후보 · 단추 줄 칸 · "페이지로 이동" 입력.
 *
 * 소스(`PaginationSource` · 표)만 요구하므로 카드 화면에서도 쓴다. 렌더러는 이 값으로 그리기만 한다.
 * @param options - 소스와 문구 · 툴팁 · 이동 입력 설정.
 */
export function usePagination<T extends RowData>(options: UsePaginationOptions<T>): UsePaginationReturn {
  const bundle = options.table ? bundleOf(options.table) : undefined;
  const source = options.source ?? paginationSource(bundle!.search, bundle!.data);
  const { unit = bundle?.grouping?.enabled ? "groups" : "rows", siblingCount = 1, boundaryCount = 1 } = options;
  const { defaults, labels } = useKokoHeadlessConfig();
  const ui = labels.ui;
  const locale = useAppDefaults().locale;
  const fmt = (n: number) => formatLocaleNumber(n, undefined, locale);
  const sizeOptions = options.pageSizeOptions ?? defaults.pageSizeOptions;
  const totalMode = options.total ?? defaults.paginationTotal;
  const pageTooltip = options.pageTooltip ?? defaults.paginationPageTooltip;
  const jumpEnabled = options.jumpTo ?? defaults.paginationJumpTo;
  const pagination = toPaginationSource(source);
  const { pageIndex, pageSize, total, pageCount } = pagination.getPagination();
  const lastPage = Math.max(pageCount, 1);

  const [jumpState, setJumpState] = useState<{ open: boolean; anchor: HTMLElement | null }>({ open: false, anchor: null });
  const [draftPage, setDraftPage] = useState("");
  const closeJump = useCallback(() => { setJumpState({ open: false, anchor: null }); setDraftPage(""); }, []);
  const openJump = (anchor: HTMLElement | null = null) => {
    setDraftPage(String(pageIndex + 1));
    setJumpState({ open: true, anchor });
  };
  const submitJump = () => {
    const target = Number(draftPage);
    // 범위를 벗어난 값은 조용히 버린다 — 1 로 튀거나 마지막 장으로 끌려가면 더 놀란다
    if (Number.isInteger(target) && target >= 1 && target <= lastPage) pagination.setPageIndex(target - 1);
    closeJump();
  };
  const draftNumber = Number(draftPage);
  const jump: PaginationJumpState = {
    enabled: jumpEnabled,
    open: jumpState.open,
    anchor: jumpState.anchor,
    value: draftPage,
    invalid: !(draftPage !== "" && Number.isInteger(draftNumber) && draftNumber >= 1 && draftNumber <= lastPage),
    min: 1,
    max: lastPage,
    openJump,
    close: closeJump,
    setValue: setDraftPage,
    submit: submitJump,
    onKeyDown: (event) => {
      if (event.key === "Enter") { event.preventDefault(); submitJump(); }
      if (event.key === "Escape") closeJump();
    },
  };

  // 선택지에 없는 크기(프리셋 복원 등)도 드롭다운에 보여야 사용자가 현재 값을 안다
  // 처음 크기도 남겨 둔다 — 다른 크기를 골랐다가 되돌아갈 수 있어야 한다
  const [firstSize] = useState(pageSize);
  const extra = [...new Set([firstSize, pageSize])].filter((size) => !sizeOptions.includes(size));
  const sizes = extra.length ? [...sizeOptions, ...extra].sort((a, b) => a - b) : sizeOptions;

  const groups = unit === "groups";
  const countText = (n: number) => (groups ? ui.totalGroupCount(fmt(n)) : ui.totalCount(fmt(n)));
  const sizeText = (size: number) => (size >= PAGE_SIZE_ALL
    ? ui.pageSizeAll
    : groups ? ui.groupPageSizeOption(size) : ui.pageSizeOption(size));
  const totalText = total === 0
    ? countText(0)
    : totalMode === "count"
      ? countText(total)
      : `${pageRangeText(pageIndex, pageSize, total, locale)} / ${countText(total)}`;

  const disabled = pageCount <= 1;
  const page = pageIndex + 1;
  const pageRange = (index: number) => pageRangeText(index, pageSize, total, locale);
  const items = paginationItems({ count: lastPage, page, siblingCount, boundaryCount, disabled }).map((item) =>
    pageTooltip && item.type === "page" && item.page != null ? { ...item, tooltip: pageRange(item.page - 1) } : item,
  );
  const setPageIndex = (index: number) => pagination.setPageIndex(index);
  const canPrev = page > 1;
  const canNext = page < lastPage;

  return {
    pageIndex,
    page,
    pageSize,
    pageCount,
    lastPage,
    total,
    unit,
    pageSizeOptions: sizes,
    pageSizeItems: sizes.map((size) => ({ value: size, label: sizeText(size) })),
    pageSizeLabel: groups ? ui.groupsPerPage : ui.rowsPerPage,
    totalText,
    rangeText: pageRangeText(pageIndex, pageSize, total, locale),
    totalMode,
    disabled,
    pageTooltip,
    pageRange,
    items,
    setPageIndex,
    setPage: (target) => pagination.setPageIndex(target - 1),
    setPageSize: (size) => pagination.setPageSize(size),
    canPrev,
    canNext,
    prev: () => { if (canPrev) setPageIndex(pageIndex - 1); },
    next: () => { if (canNext) setPageIndex(pageIndex + 1); },
    first: () => setPageIndex(0),
    last: () => setPageIndex(lastPage - 1),
    jump,
    jumpLabels: { button: ui.goToPage, input: ui.goToPageInput },
    className: slotClass("pagination"),
  };
}

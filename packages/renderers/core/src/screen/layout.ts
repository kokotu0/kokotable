'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableSearch } from "../../../../core/src/state/search";
import { useTableLabels } from "../provider";
import { slotClass } from "../slots";

// ── 검색 바 ──

/** `useSearchBar` 의 입력 — 검색 상태를 통째로 주거나(`search`), 콜백을 하나씩 준다. 하나씩 준 것이 이긴다. */
export interface UseSearchBarOptions<T extends RowData = RowData> {
  /** 검색 상태 — 주면 `apply` · `reset` · `isDirty` · `searchMode` 를 여기서 읽는다. */
  search?: Pick<TableSearch<T>, "apply" | "reset" | "isDirty" | "searchMode">;
  /** 지금 초안으로 검색한다. */
  onSearch?: () => void;
  /** 검색 조건을 비운다. */
  onReset?: () => void;
  /** 아직 검색하지 않은 변경이 있나 — 있으면 검색 단추를 강조한다. */
  isDirty?: boolean;
  /** 단추를 끈다. */
  disabled?: boolean;
  /** 입력하면 바로 조회하는 방식인가(`searchMode === "auto"`) — 검색 단추 대신 '자동 조회' 안내를 둔다. */
  autoApply?: boolean;
  /** auto 방식이어도 검색 단추를 둔다 — 즉시 반영을 끈 칸(`filter.applyOnChange: false`)이 있을 때. */
  searchButton?: boolean;
}

/** `useSearchBar` 가 돌려주는 것 — 검색 바가 무엇을 그릴지와 그 동작. */
export interface UseSearchBarReturn {
  /** 조회 시점 — `"auto"` 는 입력 즉시(debounce 뒤), `"button"` 은 검색 단추를 눌러야 나간다. */
  applyMode: "auto" | "button";
  /** '자동 조회' 안내 문구를 보이나. */
  showAutoHint: boolean;
  /** 검색 단추를 보이나. */
  showSearchButton: boolean;
  /** 검색 단추를 강조하나 — 아직 검색하지 않은 변경이 있을 때. */
  searchHighlighted: boolean;
  /** 아직 검색하지 않은 변경이 있나. */
  dirty: boolean;
  /** 단추가 꺼졌나. */
  disabled: boolean;
  /** 검색한다. */
  apply: () => void;
  /** 조건을 비운다. */
  reset: () => void;
  /** 단추 · 안내 문구. */
  labels: { search: string; reset: string; autoSearchHint: string };
  /** 자리 class (`koko-search-bar`). */
  className: string;
}

const noop = () => {};

/**
 * 검색 바(초기화 · 검색 단추 줄)의 상태 — 언제 조회가 나가는지(즉시 / 단추)에 따라 무엇을 그릴지 정한다.
 *
 * button 방식은 초기화 + 검색 단추, auto 방식은 '자동 조회' 안내 + 초기화(+ 즉시 반영을 끈 칸이 있으면 검색 단추).
 * @param options - 검색 상태 또는 콜백 · 방식.
 */
export function useSearchBar<T extends RowData = RowData>(options: UseSearchBarOptions<T>): UseSearchBarReturn {
  const { search } = options;
  const ui = useTableLabels().ui;
  const autoApply = options.autoApply ?? (search ? search.searchMode === "auto" : false);
  const dirty = !!(options.isDirty ?? search?.isDirty);
  return {
    applyMode: autoApply ? "auto" : "button",
    showAutoHint: autoApply,
    showSearchButton: !autoApply || !!options.searchButton,
    searchHighlighted: dirty,
    dirty,
    disabled: !!options.disabled,
    apply: options.onSearch ?? search?.apply ?? noop,
    reset: options.onReset ?? search?.reset ?? noop,
    labels: { search: ui.search, reset: ui.reset, autoSearchHint: ui.autoSearchHint },
    className: slotClass("searchBar"),
  };
}

// ── 접힘 · 폭 기억 ──

interface StoredLayout {
  collapsed?: boolean;
  width?: number;
}

/**
 * 필터 구역의 기억(접힘 · 사이드 패널 폭)을 읽는다 — 키가 없거나 읽지 못하면 빈 객체.
 * @param storageKey - localStorage 키.
 */
export function readFilterLayout(storageKey?: string): StoredLayout {
  if (!storageKey || typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    // 저장소는 남(다른 판·확장)이 고쳤을 수 있다 — 꼴이 맞는 칸만 읽는다(글자 폭이면 NaN 폭이 됐다)
    const { collapsed, width } = parsed as Record<string, unknown>;
    return {
      ...(typeof collapsed === "boolean" ? { collapsed } : {}),
      ...(typeof width === "number" && Number.isFinite(width) ? { width } : {}),
    };
  } catch {
    return {};
  }
}

/**
 * 필터 구역의 기억에 일부를 덮어 쓴다.
 * @param storageKey - localStorage 키. 없으면 아무것도 하지 않는다.
 * @param patch - 덮을 값.
 */
export function writeFilterLayout(storageKey: string | undefined, patch: StoredLayout): void {
  if (!storageKey || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify({ ...readFilterLayout(storageKey), ...patch }));
  } catch {
    // 저장 실패는 조용히 — 기억 못 하는 것뿐이다
  }
}

/** `useCollapsibleFilter` 의 입력 — 레이아웃의 접기 옵션과 지금 화면이 좁은지. */
export interface UseCollapsibleFilterOptions {
  /** 접기를 쓰나. 아니면 늘 펼쳐져 있다. */
  collapsible?: boolean;
  /** 제어 모드 — 주면 내부 상태를 쓰지 않는다. */
  collapsed?: boolean;
  /** 비제어 초기값. 없으면 좁은 화면에서만 접힌 채 시작한다. */
  defaultCollapsed?: boolean;
  /** 접힘이 바뀔 때. */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** 접힘(과 사이드 패널 폭)을 기억할 localStorage 키. */
  storageKey?: string;
  /** 접어도 필터 편집기를 남긴다 (기본 true) — 처음 펼칠 때까지만 늦게 만든다. */
  keepFilterMounted?: boolean;
  /** 지금 화면이 좁은가(모바일) — 렌더러가 미디어 쿼리로 재서 준다. 비제어 · 초기값 없음이면 좁아질 때 접힌다. */
  isNarrow?: boolean;
  /** 접힌 상태에 보일 적용 조건 수. */
  activeCount?: number;
  /** 필터 구역 제목 — 없으면 문구 `filterTitle`. */
  filterTitle?: ReactNode;
  /** 접힌 상태 요약 — 없으면 `activeCount` 로 "N개 조건 적용 중" / "조건 없음". */
  collapsedSummary?: ReactNode;
}

/** `useCollapsibleFilter` 가 돌려주는 것. */
export interface UseCollapsibleFilterReturn {
  /** 지금 접혔나 (`collapsible` 이 아니면 늘 false). */
  collapsed: boolean;
  /** 접힘을 정한다 — 기억 · 콜백까지. */
  setCollapsed: (next: boolean) => void;
  /** 접힘을 뒤집는다. */
  toggle: () => void;
  /** 한 번이라도 펼쳐졌나. */
  everExpanded: boolean;
  /** 필터 편집기를 DOM 에 둘까 — 접힌 채 시작하면 처음 펼칠 때까지 false. */
  filterMounted: boolean;
  /** 접힌 동안에도 펼친 패널을 숨겨 둘까 (사이드 레이아웃). */
  keepPanelAlive: boolean;
  /** 필터 구역 제목. */
  filterTitle: ReactNode;
  /** 접힌 상태 요약. */
  summary: ReactNode;
  /** 적용 조건 수. */
  activeCount: number;
  /** 접기 단추 접근명 — 접혔으면 "펼치기", 아니면 "접기". */
  toggleLabel: string;
  /** "필터 펼치기" 문구. */
  expandLabel: string;
  /** "필터 접기" 문구. */
  collapseLabel: string;
  /** 자리 class (`koko-filter`). */
  className: string;
}

/**
 * 필터 구역 접기의 상태 — 제어 / 비제어 겸용에 localStorage 기억, 좁은 화면 자동 접힘, 늦은 마운트 래치까지.
 * @param options - 접기 옵션 · 좁은 화면 여부 · 제목 · 조건 수.
 */
export function useCollapsibleFilter(options: UseCollapsibleFilterOptions): UseCollapsibleFilterReturn {
  const {
    collapsible = false, collapsed: controlled, defaultCollapsed, onCollapsedChange, storageKey,
    keepFilterMounted = true, isNarrow = false, activeCount,
  } = options;
  const labels = useTableLabels();
  const [internal, setInternal] = useState<boolean>(() => {
    if (!collapsible) return false;
    const stored = readFilterLayout(storageKey).collapsed;
    if (stored !== undefined) return stored;
    return defaultCollapsed ?? isNarrow;
  });
  const isControlled = controlled !== undefined;
  const value = collapsible ? (isControlled ? controlled : internal) : false;

  const onChangeRef = useRef(onCollapsedChange);
  onChangeRef.current = onCollapsedChange;

  const set = useCallback((next: boolean) => {
    if (!isControlled) setInternal(next);
    writeFilterLayout(storageKey, { collapsed: next });
    onChangeRef.current?.(next);
  }, [isControlled, storageKey]);

  // 좁은 화면 진입 · 이탈에 반응한다 — 첫 렌더는 초기값이 이미 반영했으므로 건너뛴다.
  // 접기가 꺼진 동안은 넓은 화면이었던 것으로 친다 — 앱이 좁은 화면에서만 접기를 켜면 폭보다 늦게 켜질 수 있다
  const previousNarrow = useRef(collapsible && isNarrow);
  useEffect(() => {
    if (!collapsible) previousNarrow.current = false;
    if (previousNarrow.current === isNarrow || !collapsible) return;
    previousNarrow.current = isNarrow;
    if (isControlled || defaultCollapsed !== undefined) return;
    setInternal(isNarrow);
    onChangeRef.current?.(isNarrow);
  }, [isNarrow, collapsible, isControlled, defaultCollapsed]);

  // 한 번 참이 되면 계속 참 — 렌더 중에 올려야 펼치는 그 프레임에 필터가 나온다(effect 로 미루면 한 프레임 비어 보인다)
  const latched = useRef(!value);
  if (!value) latched.current = true;
  const everExpanded = latched.current;

  const count = activeCount ?? 0;
  return {
    collapsed: value,
    setCollapsed: set,
    toggle: () => set(!value),
    everExpanded,
    filterMounted: everExpanded || !keepFilterMounted,
    keepPanelAlive: keepFilterMounted && everExpanded,
    filterTitle: options.filterTitle ?? labels.ui.filterTitle,
    summary: options.collapsedSummary ?? (activeCount ? labels.ui.filterActiveCount(activeCount) : labels.ui.noCondition),
    activeCount: count,
    toggleLabel: value ? labels.ui.filterExpand : labels.ui.filterCollapse,
    expandLabel: labels.ui.filterExpand,
    collapseLabel: labels.ui.filterCollapse,
    className: slotClass("filter"),
  };
}

/** `useFilterPanelWidth` 의 입력 — 사이드 필터 패널의 폭 옵션. */
export interface UseFilterPanelWidthOptions {
  /** 패널 폭 — 처음 값이자, 바뀌면 따라가는 값. @default 280 */
  filterWidth?: number;
  /** 최소 폭(px). @default 200 */
  minWidth?: number;
  /** 최대 폭(px). @default 640 */
  maxWidth?: number;
  /** 폭 끌기를 쓰나 — 쓸 때만 기억한 폭을 읽는다. */
  resizable?: boolean;
  /** 폭을 기억할 localStorage 키 (접힘과 같은 키). */
  storageKey?: string;
  /** 끄는 동안 폭이 바뀔 때마다. */
  onFilterWidthChange?: (width: number) => void;
}

/** `useFilterPanelWidth` 가 돌려주는 것 — 렌더러가 끌기 손잡이(`useResizeWidth` 등)에 잇는다. */
export interface UseFilterPanelWidthReturn {
  /** 지금 패널 폭(px). */
  width: number;
  /** 최소 폭. */
  min: number;
  /** 최대 폭. */
  max: number;
  /** 끄는 중 폭이 바뀔 때 — 상태와 앱 콜백을 함께 갱신한다. */
  onResize: (width: number) => void;
  /** 끌기를 마쳤을 때 — 폭을 기억한다. */
  onResizeEnd: (width: number) => void;
}

/**
 * 폭을 범위 안으로 — 반올림 뒤 `min`~`max` 로 자른다.
 * @param width - 원래 폭.
 * @param min - 최소.
 * @param max - 최대.
 */
export function clampPanelWidth(width: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(width)));
}

/**
 * 사이드 필터 패널의 폭 — 기억한 폭 → prop 순으로 시작하고, prop 이 바뀌면 따라가며, 끌기를 마치면 기억한다.
 * @param options - 폭 · 범위 · 기억 키 · 콜백.
 */
export function useFilterPanelWidth(options: UseFilterPanelWidthOptions): UseFilterPanelWidthReturn {
  const { filterWidth = 280, minWidth = 200, maxWidth = 640, resizable = false, storageKey, onFilterWidthChange } = options;
  const [width, setWidth] = useState(() => {
    const stored = resizable ? readFilterLayout(storageKey).width : undefined;
    return clampPanelWidth(stored ?? filterWidth, minWidth, maxWidth);
  });
  const previousProp = useRef(filterWidth);
  useEffect(() => {
    if (previousProp.current === filterWidth) return;
    previousProp.current = filterWidth;
    setWidth(clampPanelWidth(filterWidth, minWidth, maxWidth));
  }, [filterWidth, minWidth, maxWidth]);

  const onWidthChangeRef = useRef(onFilterWidthChange);
  onWidthChangeRef.current = onFilterWidthChange;
  const onResize = useCallback((next: number) => { setWidth(next); onWidthChangeRef.current?.(next); }, []);
  const onResizeEnd = useCallback((next: number) => writeFilterLayout(storageKey, { width: next }), [storageKey]);
  return { width, min: minWidth, max: maxWidth, onResize, onResizeEnd };
}

// ── 툴바 줄 ──

/**
 * 슬롯 줄 위 여백(spacing 단위) — 떠 있는 라벨(outlined 입력)은 입력 위로 올라가므로, 툴바가 맨 위면 라벨이 잘린다.
 * 슬롯이 있을 때만 둔다(제목만 있으면 0).
 */
export const TOOLBAR_LABEL_GUTTER = 1;

/** `resolveToolbarLayout` 의 입력. */
export interface ToolbarLayoutInput {
  /** 제목이 있나. */
  title?: unknown;
  /** 왼쪽 슬롯이 있나. */
  left?: unknown;
  /** 오른쪽 슬롯이 있나. */
  right?: unknown;
  /** 툴바 자리 — 맨 위(`"top"`) 또는 표 바로 위(`"aboveContent"`). @default "top" */
  placement?: "top" | "aboveContent";
  /** 구역 사이 간격(spacing 단위). @default 2 */
  spacing?: number;
  /** 툴바 위 여백을 직접 정한다. */
  toolbarGutter?: number;
  /** 툴바 위에 필터 구역이 있나 (top 레이아웃의 aboveContent 판단). */
  hasFilter?: boolean;
  /** 사이드 레이아웃인가 — 그때는 aboveContent 여도 본문 열 맨 위라 여백을 그대로 둔다. */
  side?: boolean;
}

/** `resolveToolbarLayout` 의 결과. */
export interface ToolbarLayout {
  /** 툴바 줄을 그리나 — 제목 · 좌 · 우가 모두 없으면 그리지 않는다. */
  visible: boolean;
  /** 표 바로 위로 내렸나. */
  aboveContent: boolean;
  /** 라벨 여백 상한. */
  gutter: number;
  /** 툴바 줄 위 여백(spacing 단위). */
  paddingTop: number;
  /** 내렸을 때 표와의 간격(spacing 단위). */
  aboveContentGap: number;
  /** 자리 class (`koko-toolbar`). */
  className: string;
}

/**
 * 툴바 줄의 배치 — 보일지, 어디에 둘지, 위 여백을 얼마나 둘지.
 * @param input - 슬롯 유무 · 배치 · 간격.
 */
export function resolveToolbarLayout(input: ToolbarLayoutInput): ToolbarLayout {
  const { title, left, right, placement = "top", spacing = 2, toolbarGutter, hasFilter = false, side = false } = input;
  const aboveContent = placement === "aboveContent";
  // 툴바가 필터 아래로 내려가면 맨 위가 아니다 — 떠 있는 라벨이 잘릴 일이 없으니 여백을 두지 않는다
  const gutter = toolbarGutter ?? (!side && aboveContent && hasFilter ? 0 : spacing);
  return {
    visible: !!(title || left || right),
    aboveContent,
    gutter,
    paddingTop: left || right ? Math.min(TOOLBAR_LABEL_GUTTER, gutter) : 0,
    aboveContentGap: Math.min(1, spacing),
    className: slotClass("toolbar"),
  };
}

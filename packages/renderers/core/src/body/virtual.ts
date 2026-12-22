/** 행 가상화 어댑터 — 가상화 라이브러리(`@tanstack/react-virtual` 등)가 채운다. 표 본문은 그 라이브러리를 모른다 */
export interface VirtualRows {
  /** 화면에 그릴 가상 항목의 인덱스·시작·끝 위치(px). */
  items: Array<{ index: number; start: number; end: number }>;
  /** 전체 가상 영역의 크기(px). */
  totalSize: number;
  /** 가상 행의 실제 높이를 측정할 요소 ref 콜백. */
  measureElement?: (element: Element | null) => void;
}

/**
 * 열 가상화 어댑터 — **가운데(고정되지 않은) 보이는 리프 컬럼** 의 인덱스 범위다.
 * 고정 컬럼은 항상 그린다.
 */
export interface VirtualColumns {
  /** 화면에 그릴 가상 항목의 인덱스·시작·끝 위치(px). */
  items: Array<{ index: number; start: number; end: number }>;
  /** 전체 가상 영역의 크기(px). */
  totalSize: number;
}

/** 가상 창 — 그릴 항목 번호와 위 · 아래(또는 좌 · 우)를 채울 빈 폭. */
export interface VirtualWindow {
  /** 그릴 항목의 번호(원래 목록 기준). */
  indexes: number[];
  /** 첫 항목 앞을 채울 크기(px) — 0 이면 채움 줄을 그리지 않는다. */
  before: number;
  /** 마지막 항목 뒤를 채울 크기(px) — 0 이면 채움 줄을 그리지 않는다. */
  after: number;
}

/**
 * 가상 범위 → 그릴 번호와 앞뒤 채움. 그려지지 않은 높이(폭)는 채움 줄(칸) 하나씩이 대신 차지해 스크롤 크기가 유지된다.
 * @param virtual - 가상화 라이브러리가 준 항목과 전체 크기.
 */
export function virtualWindow(virtual: { items: Array<{ index: number; start: number; end: number }>; totalSize: number }): VirtualWindow {
  const items = virtual.items;
  return {
    indexes: items.map((item) => item.index),
    before: items.length > 0 ? items[0]!.start : 0,
    after: items.length > 0 ? virtual.totalSize - items[items.length - 1]!.end : 0,
  };
}

/**
 * 행 가상화가 세는 줄 수 — 그룹핑 중이면 평탄화된 그룹 항목 수, 아니면 행 모델의 행 수.
 * @param table - 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스.
 * @param groupItems - 그룹핑이 켜져 있으면 평탄화된 항목.
 */
export function virtualItemCount(
  table: { getRowModel: () => { rows: unknown[] } }, groupItems?: unknown[],
): number {
  const grouped = !!groupItems && groupItems.length > 0;
  return grouped ? groupItems!.length : table.getRowModel().rows.length;
}

/**
 * 열 폭 지문 — 열 가상화가 캐시한 폭을 버릴 때를 안다. 폭은 재지 않고 열 정의(리사이즈 상태 포함)를 그대로 믿는다.
 * @param columns - 가운데(고정되지 않은) 보이는 잎 열.
 */
export function columnSizeKey(columns: ReadonlyArray<{ id: string; getSize: () => number }>): string {
  return columns.map((column) => `${column.id}:${column.getSize()}`).join("|");
}

/** `features.virtualize` 를 푼 것 — 행 · 열 가상화 옵션과 스크롤 상자 높이의 출처. */
export interface ResolvedVirtualizeFeature {
  /** 행 가상화 — `false` 면 끔, `true` 또는 옵션. */
  rows: boolean | { estimateRowHeight?: number; overscan?: number };
  /** 열 가상화 — `false` 면 끔, `true` 또는 옵션. */
  columns: boolean | { overscan?: number };
  /** 둘 중 하나라도 켜졌나. */
  enabled: boolean;
  /** 정의가 준 스크롤 상자 높이. */
  maxHeight: number | string | undefined;
}

/**
 * 정의의 `features.virtualize` → 행 · 열 가상화 옵션. `true` 면 행만, 객체면 `rows`(기본 true) · `columns`(기본 false) ·
 * `estimateRowHeight` · `maxHeight`, `false` 면 둘 다 끈다.
 * @param feature - `definition.features.virtualize`.
 */
export function resolveVirtualizeFeature(
  feature: boolean | {
    rows?: boolean | { estimateRowHeight?: number; overscan?: number };
    columns?: boolean | { overscan?: number };
    estimateRowHeight?: number;
    maxHeight?: number | string;
  } | undefined,
): ResolvedVirtualizeFeature {
  const options = typeof feature === "object" ? feature : {};
  const rows = feature === false ? false : (options.rows ?? true);
  const virtualize = rows === true
    ? (options.estimateRowHeight !== undefined ? { estimateRowHeight: options.estimateRowHeight } : true)
    : rows;
  const columns = options.columns ?? false;
  return { rows: virtualize, columns, enabled: virtualize !== false || columns !== false, maxHeight: options.maxHeight };
}

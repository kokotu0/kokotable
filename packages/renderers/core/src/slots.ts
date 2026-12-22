/**
 * 자리(slot) 이름과 고정 class — 화면 키트(MUI · shadcn …)가 모두 같은 이름 · 같은 class 를 붙이게 하는 바탕.
 *
 * 자리마다 class `koko-<자리>` 가 늘 붙고, 선택 · 편집 같은 상태는 자리를 늘리지 않고 상태 class(`koko-selected` …)로 붙는다.
 * 자리 값(`slotProps`)의 타입은 키트마다 다르므로 여기 두지 않는다 — 표 화면은 `kokotable/table` 의 `KokoTableSlotProps`.
 */
// ── 자리 이름 ──

/** 표(`KokoTableScreen`·`TableContent`)와 둘레의 자리 — 그리는 순서(바깥 → 둘레 → 표 본체 → 아래)대로 */
export const KOKO_TABLE_SLOTS = [
  // 둘레
  "root", "toolbar", "title", "globalSearch",
  "filter", "filterLabel", "filterInput", "filterTrigger", "filterPopover", "searchBar", "searchHint",
  "groupingBar",
  // 표 본체
  "table", "headerCell", "row", "cell", "groupRow", "footerCell", "detailPanel",
  "emptyState", "errorState", "loadingRow",
  "contextMenu", "columnMenu",
  // 아래
  "pagination", "paginationTotal",
] as const;

/** 표의 자리 이름 */
export type KokoTableSlot = (typeof KOKO_TABLE_SLOTS)[number];

/** 피벗 표의 자리 — 표 본체와 같은 이름에 합계 줄(`totalRow`)이 더해진다 */
export const KOKO_PIVOT_SLOTS = ["headerCell", "row", "cell", "totalRow"] as const;

/** 피벗 표의 자리 이름 */
export type KokoPivotSlot = (typeof KOKO_PIVOT_SLOTS)[number];

/** 표와 피벗을 합친 모든 자리 이름 */
export type KokoSlot = KokoTableSlot | KokoPivotSlot;

// ── class 이름 ──

/** 자리마다 늘 붙는 class — `koko-` + 자리 이름의 kebab-case */
export const KOKO_SLOT_CLASSES = {
  root: "koko-root",
  toolbar: "koko-toolbar",
  title: "koko-title",
  globalSearch: "koko-global-search",
  filter: "koko-filter",
  filterLabel: "koko-filter-label",
  filterInput: "koko-filter-input",
  filterTrigger: "koko-filter-trigger",
  filterPopover: "koko-filter-popover",
  searchBar: "koko-search-bar",
  searchHint: "koko-search-hint",
  groupingBar: "koko-grouping-bar",
  table: "koko-table",
  headerCell: "koko-header-cell",
  row: "koko-row",
  cell: "koko-cell",
  groupRow: "koko-group-row",
  footerCell: "koko-footer-cell",
  detailPanel: "koko-detail-panel",
  emptyState: "koko-empty-state",
  errorState: "koko-error-state",
  loadingRow: "koko-loading-row",
  contextMenu: "koko-context-menu",
  columnMenu: "koko-column-menu",
  pagination: "koko-pagination",
  paginationTotal: "koko-pagination-total",
  totalRow: "koko-total-row",
} as const satisfies Record<KokoSlot, `koko-${string}`>;

/** 행·칸의 상태 class — 자리 class 와 함께 붙는다. 상태가 겹치면 CSS 처럼 나중에 적은 규칙이 이긴다 */
export const KOKO_STATE_CLASSES = {
  /** 선택된 행(`row`) — 그 행의 칸은 `".koko-selected .koko-cell"` 로 노린다 */
  selected: "koko-selected",
  /** 행 단위 편집 중인 행(`row`), 편집기가 열린 칸(`cell`) */
  editing: "koko-editing",
  /** 검증 오류가 있는 칸(`cell`) */
  error: "koko-error",
  /** 고정(pinned) 열의 칸 — 본문(`cell`)·헤더(`headerCell`)·바닥(`footerCell`) 모두 */
  pinned: "koko-pinned",
} as const;

/** 상태 이름 */
export type KokoSlotState = keyof typeof KOKO_STATE_CLASSES;

/** 자리 이름 → 늘 붙는 class (`"headerCell"` → `"koko-header-cell"`)
 * @param slot - koko- 접두사 CSS 클래스 이름을 구할 자리.
 */
export function slotClassName<S extends KokoSlot>(slot: S): (typeof KOKO_SLOT_CLASSES)[S] {
  return KOKO_SLOT_CLASSES[slot];
}

/**
 * 자리 class 와 상태 class 를 한 문자열로 — 렌더러가 `className` 에 그대로 쓴다.
 * 상태는 참인 것만 붙고, `extra` 는 앱이 준 class 를 뒤에 잇는다.
 *
 * @param slot - 자리 이름.
 * @param states - 상태 이름 → 참이면 그 상태 class 를 붙인다.
 * @param extra - 뒤에 이어 붙일 class (빈 값은 건너뜀).
 */
export function slotClass(
  slot: KokoSlot,
  states?: Partial<Record<KokoSlotState, boolean | undefined>> | null,
  ...extra: Array<string | false | null | undefined>
): string {
  const out: string[] = [KOKO_SLOT_CLASSES[slot]];
  if (states) {
    for (const key of Object.keys(states) as KokoSlotState[]) if (states[key]) out.push(KOKO_STATE_CLASSES[key]);
  }
  for (const name of extra) if (name) out.push(name);
  return out.join(" ");
}

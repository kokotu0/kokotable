/**
 * 표시 전용 컬럼(display column) — 행 선택·확장·액션·번호.
 *
 * TanStack 은 컬럼 목록에 없는 열을 그릴 수 없으므로 **`useDataTable` 의 `columns` 에
 * 함께 넘겨야 한다** (`withDisplayColumns` 로 합친다). `useTableSearch` 의 `columns` 에는
 * 넣지 않는다 — 필터·정렬 후보가 아니다(accessor 가 없어 `getCanFilter/getCanSort` 도 false).
 *
 * id 는 모두 `koko-row-` 접두를 가진다. 컬럼 표시 토글·컬럼 메뉴는 이 접두로 걸러낸다.
 */
export const DISPLAY_COLUMN_PREFIX = "koko-row-";
/** 행 선택(체크박스) 표시 열의 기본 id — `koko-row-select` 다. */
export const ROW_SELECT_COLUMN_ID = `${DISPLAY_COLUMN_PREFIX}select`;
/** 행 확장(상세 패널 토글) 표시 열의 기본 id — `koko-row-expand` 다. */
export const ROW_EXPAND_COLUMN_ID = `${DISPLAY_COLUMN_PREFIX}expand`;
/** 행 작업 표시 열의 기본 id — `koko-row-actions` 다. */
export const ROW_ACTIONS_COLUMN_ID = `${DISPLAY_COLUMN_PREFIX}actions`;
/** 행 번호 표시 열의 기본 id — `koko-row-number` 다. */
export const ROW_NUMBER_COLUMN_ID = `${DISPLAY_COLUMN_PREFIX}number`;

/** 표시 전용 열의 id 인지 본다 — `koko-row-` 접두로 판정하며, 컬럼 표시 토글·컬럼 메뉴·드래그가 이것으로 걸러낸다.
 * @param id - 항목을 구분하는 ID.
 */
export function isDisplayColumnId(id: string): boolean {
  return id.startsWith(DISPLAY_COLUMN_PREFIX);
}

/** 앱이 준 표시 열 id — 접두가 없으면 붙인다(`"no"` → `"koko-row-no"`). 접두가 있어야 열 메뉴 · 정렬 · 필터에서 빠진다 */
export function displayColumnId(id: string): string {
  return isDisplayColumnId(id) ? id : DISPLAY_COLUMN_PREFIX + id;
}

/**
 * 표시 전용 열의 내용 폭 — 아이콘 버튼 하나(34px) + 본문 셀 좌우 패딩(기본 밀도 12px×2).
 *
 * 이보다 좁게 잡으면 남는 폭이 있을 때는 비례 배분으로 가려지다가, 다른 열을 끌어 남는 폭이
 * 0 이 되는 순간 선언 폭으로 튀면서 버튼이 잘린다.
 */
export const DISPLAY_COLUMN_CONTENT_WIDTH = 58;

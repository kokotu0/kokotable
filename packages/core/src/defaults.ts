import type { TableFeature } from "./options/types";
import type { Pagination } from "./contract";
import type { TableRememberOption } from "./definition/types";

/** 공개 표 옵션의 내장값. 앱과 표가 각각 키별로 덮어쓴다. */
export const DEFAULT_FEATURES: Readonly<Record<TableFeature, boolean>> = {
  sort: true, multiSort: true, filters: true, search: true, page: true, group: false,
  columnMenu: true, columnDrag: true, columnResize: true, columnVisibility: true, appliedFilters: true,
};

export const DEFAULT_COLUMN_GROUP = false;

/** 프리셋도 표의 묶기 잠금을 따른다. TanStack의 끌기 옵션과 구분한다. */
export const GROUP_TOOLS = Symbol("koko.groupTools");

/** 셀 편집 진입 몸짓 — 두 번 클릭 / 한 번 클릭 / 늘 입력 */
export type EditActivate = "doubleClick" | "singleClick" | "always";

/** "전체" 페이지 크기 — 서버가 페이지네이션을 사실상 끄는 값 */
export const PAGE_SIZE_ALL = 999999;

/** 내장 페이지 크기. 앱 값은 `getTableDefaults().pageSize` — 상태 초기값은 `defaultPagination()` 을 쓴다 */
export const DEFAULT_PAGE_SIZE = 30;

/** 내장값 상수 — 앱 설정(`<KokoProvider defaults={{ pageSize }}>`)을 반영하지 않는다. `defaultPagination()` 참고 */
export const DEFAULT_PAGINATION: Pagination = {
  pageIndex: 0,
  pageSize: DEFAULT_PAGE_SIZE,
};

/** 서버 그룹핑 "더 보기" 한 배치 — 사용자가 고르지 않는 값이다. 100 이면 한두 번 펼침에 그룹이 다 보인다 */
export const DEFAULT_GROUP_BATCH_SIZE = 100;

/** 서버 모드에서 받은 결과를 다시 부르지 않고 쓰는 시간(ms, 5분) — 표 안 요청 관리자(`useServerTableData` · `useServerGrouping`)의 기본값. 표 옵션으로는 바꾸지 않는다. */
export const DEFAULT_TABLE_STALE_TIME = 5 * 60_000;

/** 검색 방식 — `"button"` 은 검색 버튼(Enter)을 눌러야 조회, `"auto"` 는 입력하면 debounce 뒤 자동 조회 */
export type SearchMode = "button" | "auto";

/**
 * 앱 전체 코어 기본값 — 표마다 같은 값을 반복하지 않도록 한 번에 정한다 (MUI `createTheme` 의 코어판).
 * `useTableSearch`·`useKokoTable` 은 옵션이 비어 있을 때 이 값을 쓴다. mui 쪽 UI 기본값은 `KokoProvider defaults`.
 */
export interface TableDefaults {
  /**
   * 검색 방식 (기본 "button")
   * @default "button"
   */
  searchMode: SearchMode;
  /**
   * auto 모드에서 마지막 입력 뒤 조회까지 대기(ms). button 모드에서는 쓰이지 않는다 (기본 300)
   * @default 300
   */
  debounceMs: number;
  /**
   * 페이지 크기 (기본 30)
   * @default 30
   */
  pageSize: number;
  /**
   * 서버 그룹핑 "더 보기" 배치 (기본 100)
   * @default 100
   */
  groupBatchSize: number;
  /**
   * 모든 표의 열 폭 조절 (기본 false). 정의의 `tableOptions.enableColumnResizing` 이 위에 덮인다.
   * mui `KokoTableDefaults` 의 `enableColumnMenu`·`enableColumnDrag` 와 같은 축이지만, TanStack 옵션은 정의 훅(코어)이
   * 만드므로 자리가 여기다
   * @default false
   */
  enableColumnResizing: boolean;
  /**
   * 폭 조절 방식 — 미지정이면 TanStack 기본(`onEnd`). 정의의 `tableOptions.columnResizeMode` 가 우선.
   *
   * `"guide"` 는 TanStack 이 아니라 **mui 가 직접** 끈다: 끄는 동안 안내선 하나만 움직이고
   * (렌더 0회) 놓을 때 끄는 열과 오른쪽 이웃을 한 번에 쓴다(렌더 1회). `onChange` 는 움직임마다 표 전체를
   * 다시 그려 열 20개 표에서 손잡이 30번 이동이 12.6초였다 — 같은 측정이 `"guide"` 에서 0.57초다.
   * TanStack 에는 `onEnd` 로 넘어가고, 켜면 `columnResizeSpill` 은 쓰이지 않는다(안내선이 직접 이웃을 쓴다).
   *
   * **`tableOptions.columnResizeMode` 로는 이걸 끌 수 없다.** 그 자리의 `"onEnd"`/`"onChange"` 는
   * TanStack 에게 하는 말이라, 박혀 있어도 안내선은 그대로 켜진다. 표 하나만 다르게 하려면
   * 정의의 `features.columnResizeMode` 를 쓴다 — 그쪽이 이 기본값을 이긴다.
   * @default 없음 (TanStack "onEnd")
   */
  columnResizeMode?: "onChange" | "onEnd" | "guide";
  /**
   * 사용자 설정 기억 기본 — 정의에 `remember` 가 없을 때 `KokoTableScreen` 이 쓴다
   * @default 없음
   */
  remember?: TableRememberOption;
  /**
   * 셀 편집으로 **들어가는 몸짓**의 앱 기본 — 미지정이면 `"doubleClick"`.
   *
   * 입력이 주인 앱은 여기서 한 번만 `"singleClick"` 으로 켜면 그 앱의 모든 표가 따른다.
   * 표 하나만 다르게 하려면 `contentProps.editing.activate` 가 이 값을 덮는다.
   * 안 켠 앱은 전과 같다 — 읽기 위주 표에서 스쳐 눌러 편집기가 열리는 일이 없다.
   * `"always"` 는 편집 칸을 처음부터 입력으로 그린다 — 보통은 표 단위로 준다.
   * @default "doubleClick"
   */
  editActivate?: EditActivate;
  /**
   * 날짜 범위를 다 고르면 달력을 닫을 것인가 — 미지정이면 **`false`**(안 닫는다).
   *
   * 열어 두는 쪽이 기본이다. 다 고른 뒤에도 **바로 고쳐 잡을 수 있어야** 하기 때문이다 —
   * 한쪽만 다시 잡는 길(요약의 날짜를 누르고 다시 고르기)이 있는데 닫혀 버리면 그 길을 못 쓴다.
   * 켜면 다 고른 순간 닫혀 조회로 이어진다.
   * @default false
   */
  dateCloseOnSelect?: boolean;
  /**
   * 정의 조립의 행 식별자 — `row.id`·`tableOptions.getRowId`가 없을 때 쓴다. 미지정이면 자료의 `id`, 그것도 없으면 행 순번(index).
   *
   * 행 모양을 모르는 자리라 `row` 는 `any` 다. 행마다 키가 없을 수 있으면 `index` 로 떨어지게 쓴다 —
   * 모든 행이 `"undefined"` 같은 한 id 를 받으면 선택·확장이 한꺼번에 움직인다.
   *
   * ```ts
   * <KokoProvider defaults={{ rowId: (row, index) => (row.idx != null ? String(row.idx) : String(index)) }}>
   * ```
   * @default 없음 (정의 조립은 자료의 id → 행 순번)
   */
  getRowId?: (row: any, index: number) => string;
  /**
   * 숫자·날짜 표시 로캘 (BCP 47) — 천 단위 구분·소수점·집계 칩·페이지 건수·내보내기 날짜가 이것으로 포맷된다.
   * 기본 `"ko-KR"`. 문구는 로캘과 별개로 `KokoProvider labels`(영문 `EN_LABELS`)가 정한다.
   *
   * ```ts
   * <KokoProvider defaults={{ locale: "en-US" }}>
   * ```
   * @default "ko-KR"
   */
  locale: string;
}

let tableDefaults: TableDefaults = {
  searchMode: "button",
  debounceMs: 300,
  pageSize: DEFAULT_PAGE_SIZE,
  groupBatchSize: DEFAULT_GROUP_BATCH_SIZE,
  enableColumnResizing: false,
  locale: "ko-KR",
};

/** 안쪽 기본값을 바꾼다 — 시험 도구 전용. 앱은 `<KokoProvider defaults>` 로 정한다. 부분만 넘기면 나머지는 유지
 *
 * @param partial - 앱 전체 기본값에서 바꿀 항목만 담은 객체.
 */
export function configureTableDefaults(partial: Partial<TableDefaults>): TableDefaults {
  tableDefaults = { ...tableDefaults, ...partial };
  return tableDefaults;
}

/** 안쪽 내장 기본값 — 앱 값(`<KokoProvider defaults>`)은 훅이 코어 컨텍스트에서 읽어 그 위에 얹는다. */
export function getTableDefaults(): Readonly<TableDefaults> {
  return tableDefaults;
}

/**
 * 첫 페이지 + 내장 페이지 크기(앱 값은 `<KokoProvider defaults={{ pageSize }}>` 를 훅이 얹는다). 부를 때마다 새 객체다.
 * `DEFAULT_PAGINATION` 은 내장값(30) 상수라 앱 설정을 모른다 — 상태의 초기값은 이것을 쓴다.
 */
export function defaultPagination(): Pagination {
  return { pageIndex: 0, pageSize: tableDefaults.pageSize };
}

/**
 * 포맷터 캐시 — `toLocaleString` 은 부를 때마다 Intl 포맷터를 새로 만들어 칸마다 비싸다.
 * 로캘 + 옵션이 같으면 한 번 만든 것을 다시 쓴다. 칸에서 쓰는 조합은 몇 개뿐이라 넘치면 통째로 비운다.
 */
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const FORMAT_CACHE_LIMIT = 200;
/** `Date#toLocaleString()` 의 기본 구성(날짜 + 시각) — `toLocaleString` 과 같은 글이 나오게 */
const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
};

function cached<F>(cache: Map<string, F>, key: string, make: () => F): F {
  let format = cache.get(key);
  if (!format) {
    // 잘못된 통화·로캘이면 여기서 RangeError 가 난다 — 캐시에 넣지 않고 그대로 던진다(호출부가 잡는다)
    format = make();
    if (cache.size >= FORMAT_CACHE_LIMIT) cache.clear();
    cache.set(key, format);
  }
  return format;
}

/** 숫자 → 로캘 문자열. 로캘을 안 주면 내장 기본(ko-KR) — 앱 값은 `<KokoProvider defaults={{ locale }}>`
 * @param value - 표시할 숫자. 글자로 주면 number 가 담지 못하는 자리까지 적는다.
 * @param options - Intl.NumberFormat에 전달할 숫자 표시 옵션.
 * @param locale - BCP 47 로캘(보통 Provider `defaults.locale`).
 */
export function formatLocaleNumber(value: number | string, options?: Intl.NumberFormatOptions, locale?: string): string {
  const resolved = locale ?? tableDefaults.locale;
  const key = options ? `${resolved}|${JSON.stringify(options)}` : resolved;
  return cached(numberFormats, key, () => new Intl.NumberFormat(resolved, options)).format(value as number);
}

/** `Date` → 로캘 날짜(·시각) 문자열
 * @param value - 표시할 날짜.
 * @param withTime - 날짜에 시각도 포함할지 여부.
 * @param locale - BCP 47 로캘. 안 주면 앱 기본.
 */
export function formatLocaleDate(value: Date, withTime = false, locale?: string): string {
  // `toLocaleDateString` 은 잘못된 날짜에 "Invalid Date" 를 내지만 Intl 포맷터는 던진다 — 전과 같은 글로
  if (Number.isNaN(value.getTime())) return "Invalid Date";
  const resolved = locale ?? tableDefaults.locale;
  return cached(dateFormats, `${resolved}|${withTime}`, () =>
    new Intl.DateTimeFormat(resolved, withTime ? DATE_TIME_OPTIONS : undefined)).format(value);
}

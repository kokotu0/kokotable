import type { AggFnKey } from "../../../core/src/grouping/aggregate";
import type { GroupingTransform } from "../../../core/src/grouping/transforms";
import type { CascadeGrouping } from "../../../core/src/grouping/cascade";
import type { FilterOperator, FilterVariant } from "../../../core/src/filters/operators";
import { AGG_LABELS, AGG_SHORT_LABELS } from "../../../core/src/grouping/aggregate";
import { DEFAULT_OPTION_LABELS } from "../../../core/src/columns/optionLabels";
import { formatExpressionError } from "../../../core/src/formulaColumns/expression";
import { bucketLabel, type BucketLabel } from "../../../core/src/grouping/transforms";
import { formatKoreanAmount, TRANSFORM_LABELS, type ColumnTransform } from "../../../core/src/pivot/transforms";
import type { PivotChartMark } from "../../../core/src/pivot/chart";
import type { HavingOperator, PivotValueSpec } from "../../../core/src/pivot/runClientPivot";
import type { ExpressionErrorCode, ExpressionErrorParams } from "../../../core/src/formulaColumns/expression";

/**
 * 연산자 한국어 라벨 — 없는 것은 키를 그대로 보여준다.
 * `KokoProvider({ labels: { operators } })` 로 덮어쓴다 (다국어 통로).
 */
export const OPERATOR_LABELS: Partial<Record<FilterOperator, string>> = {
  fuzzy: "포함(공백무시)",
  contains: "포함",
  notContains: "미포함",
  equals: "같음",
  notEquals: "다름",
  startsWith: "시작",
  endsWith: "끝",
  empty: "비어 있음",
  notEmpty: "비어 있지 않음",
  isEmpty: "비어 있음",
  between: "범위(초과·미만)",
  betweenInclusive: "범위",
  dateBetween: "범위",
  outsideRange: "범위 밖",
  lessThan: "미만",
  lessThanOrEqualTo: "이하",
  greaterThan: "초과",
  greaterThanOrEqualTo: "이상",
  inPeriod: "기간",
  inArray: "포함",
  notInArray: "제외",
  in: "포함",
  notIn: "제외",
  hasAny: "하나라도",
  hasAll: "모두",
  hasChild: "자식 있음",
  hasNotChild: "자식 없음",
  linearContains: "수량 포함",
  linearExists: "존재",
  linearExact: "정확히",
};

/**
 * UI 문구. 문자열이거나, 값이 끼는 문구는 함수다.
 * 렌더러 패키지 안의 모든 고정 문구는 여기서 나온다 — 소비자는 Provider 로 일부만 바꾼다.
 */
export interface KokoUiLabels {
  // ── 검색 바 · 필터 구역 ──
  /** 「검색」에 쓰는 UI 문구. */
  search: string;
  /** 「초기화」에 쓰는 UI 문구. */
  reset: string;
  /** 「검색 조건」에 쓰는 UI 문구. */
  filterTitle: string;
  /** 「상세 조건」에 쓰는 UI 문구. */
  detailConditions: string;
  /** 연산자 버튼 툴팁 — `filterMode("포함")` */
  filterMode: (operatorLabel: string) => string;
  /** 「필터 방식 변경」에 쓰는 UI 문구. */
  changeFilterMode: string;
  /** 코어가 열 정의에 써넣는 선택지 — 불리언 열의 참·거짓과 선택 필터의 "전체" (`SelectOption.labelKey`) */
  booleanTrue: string;
  /** 「거짓」 선택지의 표시 문구. */
  booleanFalse: string;
  /** 「전체」 선택지의 표시 문구. */
  allOption: string;

  // ── 본문 상태 ──
  /** 「표시할 데이터가 없습니다」에 쓰는 UI 문구. */
  empty: string;
  /** 「불러오는 중…」에 쓰는 UI 문구. */
  loading: string;
  /** 「다시 시도」에 쓰는 UI 문구. */
  retry: string;
  /** 「조회에 실패했습니다」에 쓰는 UI 문구. */
  loadFailed: string;
  /** 「필터를 해석할 수 없습니다」에 쓰는 UI 문구. */
  badRequest: string;
  /** 「필터 초기화」에 쓰는 UI 문구. */
  resetFilters: string;
  /** 서버 그룹핑 "더 보기" */
  loadMore: (loaded: number, total?: number) => string;
  /** 서버 그룹핑 — 펼친 그룹의 하위를 받지 못했을 때 그 그룹 아래 줄 */
  groupLoadFailed: string;
  /** 그룹 트리에는 있는데 행 모델에 없을 때 */
  missingRows: string;

  // ── 행 · 그룹 ──
  /** 「펼치기」에 쓰는 UI 문구. */
  expand: string;
  /** 「접기」에 쓰는 UI 문구. */
  collapse: string;
  /** 「모두 펼치기」에 쓰는 UI 문구. */
  expandAll: string;
  /** 「모두 접기」에 쓰는 UI 문구. */
  collapseAll: string;
  /** 확장 열 헤더 우클릭 메뉴 — 페이지가 둘 이상일 때만 (`expanded: true` 는 다음 페이지까지 번지므로 이 페이지의 행만 기록으로 펼친다) */
  expandPage: string;
  /** 「전체 선택」에 쓰는 UI 문구. */
  selectAll: string;
  /** 「행 선택」에 쓰는 UI 문구. */
  selectRow: string;
  /** 행 작업이 둘을 넘을 때 작업 열의 '⋮' 단추 */
  rowActions: string;
  /** 선택 바 — 고른 행 가운데 다른 쪽에 있는 것의 수(`selectedElsewhere(2)` → "다른 쪽 2건 포함"). 0 이면 그리지 않는다 */
  selectedElsewhere: (count: number) => string;
  /** 「이 그룹 펼치기」에 쓰는 UI 문구. */
  expandGroup: string;
  /** 「이 그룹 접기」에 쓰는 UI 문구. */
  collapseGroup: string;
  /** "2단계까지 펼치기 (지역)" */
  expandToDepth: (depth: number, columnName: string) => string;
  /** 「하위 펼치기」에 쓰는 UI 문구. */
  expandChildren: string;

  // ── 헤더 · 컬럼 메뉴 ──
  /** 헤더 정렬 툴팁 */
  sortHint: string;
  /** 컬럼 메뉴 버튼 aria — 컬럼 id 뒤에 붙는다 */
  columnMenu: string;
  /** 컬럼 표시 메뉴 맨 아래 — 표시·순서·폭·고정을 정의 기본값으로 */
  resetColumns: string;
  /** 다단 헤더의 그룹 헤더 우클릭 메뉴 — 그 그룹의 leaf 전체에 걸린다 */
  columnGroupHide: string;
  /** 「이 그룹 왼쪽 고정」에 쓰는 UI 문구. */
  columnGroupPinLeft: string;
  /** 「이 그룹 오른쪽 고정」에 쓰는 UI 문구. */
  columnGroupPinRight: string;
  /** 「이 그룹 고정 해제」에 쓰는 UI 문구. */
  columnGroupUnpin: string;
  /** 열 ID로 폭 조절 손잡이의 접근성 이름을 만든다. */
  resizeHandle: (columnId: string) => string;
  /** 「오름차순 정렬」에 쓰는 UI 문구. */
  sortAsc: string;
  /** 「내림차순 정렬」에 쓰는 UI 문구. */
  sortDesc: string;
  /** 「정렬 해제」에 쓰는 UI 문구. */
  clearSort: string;
  /** 「오름차순 정렬 추가」에 쓰는 UI 문구. */
  sortAddAsc: string;
  /** 「내림차순 정렬 추가」에 쓰는 UI 문구. */
  sortAddDesc: string;
  /** 「왼쪽 고정」에 쓰는 UI 문구. */
  pinLeft: string;
  /** 「오른쪽 고정」에 쓰는 UI 문구. */
  pinRight: string;
  /** 「고정 해제」에 쓰는 UI 문구. */
  unpin: string;
  /** 「왼쪽으로 이동」에 쓰는 UI 문구. */
  moveLeft: string;
  /** 「오른쪽으로 이동」에 쓰는 UI 문구. */
  moveRight: string;
  /** 「숨기기」에 쓰는 UI 문구. */
  hide: string;
  /** 「그룹 기준에 추가」에 쓰는 UI 문구. */
  groupBy: string;
  /** 그룹 기준 컬럼 헤더의 작은 표시 아이콘 툴팁 — `groupedIndicator(1)` */
  groupedIndicator: (depth: number) => string;
  /** 「그룹 기준에서 제거」에 쓰는 UI 문구. */
  ungroup: string;
  /** 「컬럼 너비 초기화」에 쓰는 UI 문구. */
  resetColumnSize: string;
  /** 컬럼 메뉴 "필터 열기" (`onOpenFilter` 가 있을 때) */
  openFilter: string;
  /** 컬럼 메뉴 "헤더 복사" */
  copyHeader: string;
  /** 헤더 메뉴 "집계" 항목·상세 설정 버튼 */
  aggregation: string;
  /** 「집계 함수」에 쓰는 UI 문구. */
  aggregationSettings: string;
  /** 그룹핑 상세 설정 톱니 */
  groupingSettings: string;
  /** 「그룹 컬럼 배치」에 쓰는 UI 문구. */
  groupedColumnMode: string;
  /** 「앞으로 모으기」에 쓰는 UI 문구. */
  groupedColumnReorder: string;
  /** 「본문에서 빼기」에 쓰는 UI 문구. */
  groupedColumnRemove: string;
  /** 「더 보기 배치 크기」에 쓰는 UI 문구. */
  groupBatchSize: string;
  /** 그룹 설정의 묶는 단위 칸 제목 — 날짜 · 숫자 열을 구간으로 묶는다 */
  groupTransform: string;
  /** 묶는 단위 "원래 값 그대로" */
  groupTransformNone: string;
  /** 묶는 단위 이름 — 그룹 설정 칩과 그룹 칩 꼬리표 (`주문일 · 월`) */
  /** 직접 정한 구간(`range:<정수>`)은 여기 없고 금액 표기로 보인다(`groupingTransformName`) */
  groupTransformNames: Partial<Record<GroupingTransform, string>> & Record<Exclude<GroupingTransform, `range:${number}`>, string>;
  /** 직접 정한 구간(`range:<N>`)의 이름 */
  groupRangeName: (unit: number) => string;
  /** 그룹 줄 · 피벗 축 · 차트 눈금의 구간 이름 — `bucketLabel(202605, "year_month")` → "2026년 5월", `(100000, "range_100k")` → "10만~20만". `short` 면 위에 해 · 달이 보이는 자리("5월"). 나중에 더한 문구라, 빼면 기본 문구를 쓴다 */
  bucketLabel?: BucketLabel;
  /** 그룹 설정의 묶는 방식 칸 제목 — 단계 필드를 가진 통합 열(`cascade({ levels })`) */
  groupCascade: string;
  /** 묶는 방식 이름 — 단계마다 한 겹(`levels`) · 가장 깊은 단계 하나(`leaf`) */
  groupCascadeNames: Record<CascadeGrouping, string>;
  /** auto 검색 모드에서 검색 버튼 자리에 놓는 안내 — 방식을 알리는 말이다. 부르는 중인지는 표 위 진행 막대가 보인다 */
  autoSearchHint: string;
  // ── 날짜 입력 ──
  /** 「시작일」에 쓰는 UI 문구. */
  dateFrom: string;
  /** 「종료일」에 쓰는 UI 문구. */
  dateTo: string;
  /** 「시작일을 고르세요」에 쓰는 UI 문구. */
  datePickStart: string;
  /** 「지우기」에 쓰는 UI 문구. */
  dateClear: string;
  /** 한쪽만 정하는 열린 범위 */
  dateFromOnly: string;
  /** 「이 날까지」에 쓰는 UI 문구. */
  dateToOnly: string;
  /** 기간 달력 아이콘 */
  dateRangeCalendar: string;
  /** 보는 단위를 바꾸는 머리 단추 — 날짜 → 연 → 월 */
  dateViewSwitch: string;
  /** 연·월 보기의 안내 — 거기서는 범위를 고르지 않는다 */
  datePickYear: string;
  /** 「달을 고르면 그 달의 날짜로 갑니다」에 쓰는 UI 문구. */
  datePickMonth: string;
  // ── 범위 달력 ──
  /** 길잡이 단추에 쓰는 단위 이름 */
  dateUnitDay: string;
  /** 「월」에 쓰는 UI 문구. */
  dateUnitMonth: string;
  /** 「연도」에 쓰는 UI 문구. */
  dateUnitYear: string;
  /** 블록 이름표의 꼬리 — "2025년", "1월", "2020년대" */
  dateYearSuffix: string;
  /** 「월」 꼬리 — 렌더러는 이제 `dateMonthName` · `dateMonthTitle` 을 쓴다(영어처럼 월 이름이 숫자 꼬리가 아닌 언어 때문). 키는 호환으로 남긴다 */
  dateMonthSuffix: string;
  /** 「년대」에 쓰는 UI 문구. */
  dateDecadeSuffix: string;
  /** 한쪽이 빈 열린 범위 */
  dateOpenStart: string;
  /** 「끝까지」에 쓰는 UI 문구. */
  dateOpenEnd: string;
  /** 요약의 날짜 — 값이 있으면 그 자리로 가고, 비어 있으면 그쪽을 고를 차례로 잡는다 */
  dateGoToStart: string;
  /** 「종료일 고르기」에 쓰는 UI 문구. */
  dateGoToEnd: string;
  /** 날짜 옆 × — 그쪽을 열린 범위로 만든다 */
  dateDropStart: string;
  /** 「종료일 없애기」에 쓰는 UI 문구. */
  dateDropEnd: string;
  // ── 요약 필터(팝오버 편집) ──
  /** 「조건 추가」에 쓰는 UI 문구. */
  compactFilterPlaceholder: string;
  /** 「조건 편집」에 쓰는 UI 문구. */
  compactFilterEdit: string;
  /** 「조건 지우기」에 쓰는 UI 문구. */
  compactFilterClear: string;
  /** 「완료」에 쓰는 UI 문구. */
  compactFilterDone: string;
  // ── 요약 한 줄(관계 · 선형) ──
  /** 조건이 없을 때 요약 칸 자리표시자 */
  noCondition: string;
  /** 첫 조건·항목 뒤에 붙는 나머지 수 */
  summaryMore: (count: number) => string;
  /** 관계 `hasChild` · `hasNotChild` — 조건 없이 자식 유무만 본다 */
  relationHasChild: string;
  /** 「자식이 없는 행만」에 쓰는 UI 문구. */
  relationHasNotChild: string;
  /** 텍스트 필터 끝 버튼 — 또는·그리고·제외 메뉴를 연다 */
  textLogicAdd: string;
  /** 행 메뉴 "행 복사" */
  copyRow: string;
  /** 기다리는 확정(`onCommit` 이 Promise)이 거부됐는데 오류에 문구가 없을 때 칸 툴팁 */
  commitFailed: string;
  /** `load(fn)` 선택지를 아직 불러오는 중인 고르기 필터의 자리표시자 */
  optionsLoading: string;
  // ── 페이지네이션 · 전역검색 ──
  /** 전체 건수 — 숫자는 로캘 포맷이 끝난 문자열로 온다: `totalCount("1,234")` → "1,234건" */
  totalCount: (formatted: string) => string;
  /** 쪽을 끈 표가 일부만 받았을 때 — 숫자는 로캘 포맷이 끝난 문자열: `partialRows("1,000", "1,234")` → "1,000 / 전체 1,234건" */
  partialRows: (shown: string, total: string) => string;
  /** 무한 스크롤 — 서버가 전체 건수를 주지 않을 때의 받은 수: `loadedRows("90")` → "90건". 이 줄부터 `allRowsLoaded` 까지는 1.1 에 더해, 빼면 기본 문구를 쓴다 */
  loadedRows?: (shown: string) => string;
  /** 무한 스크롤 — 다음 행을 직접 받는 단추 */
  loadMoreRows?: string;
  /** 무한 스크롤 — 다음 행을 받지 못했을 때 */
  loadMoreFailed?: string;
  /** 무한 스크롤 — 끝까지 받았을 때 */
  allRowsLoaded?: string;
  /** 페이지 크기 드롭다운 접근명 */
  rowsPerPage: string;
  /** 페이지 크기 선택지 — `pageSizeOption(30)` → "30행" */
  pageSizeOption: (size: number) => string;
  /** 페이지 이동 버튼 */
  goToPage: string;
  /** 앞 페이지 화살표 */
  prevPage: string;
  /** 다음 페이지 화살표 */
  nextPage: string;
  /** 페이지 이동 입력 접근명 */
  goToPageInput: string;
  /** 전역검색 입력 — 라벨·자리표시자 (`SearchField` 의 `label`·`placeholder` prop 이 우선) */
  globalFilterLabel: string;
  /** 「검색어를 입력하세요」에 쓰는 UI 문구. */
  globalFilterPlaceholder: string;
  /** 입력 뒤 조회 대기 스피너 접근명 */
  searchPending: string;

  // ── 필터 구역 틀 · 편집 칸 접근명 ──
  /** 필터 구역 머리의 적용 수 — `filterActiveCount(2)` → "2개 조건 적용 중" */
  filterActiveCount: (count: number) => string;
  /** 「필터 펼치기」에 쓰는 UI 문구. */
  filterExpand: string;
  /** 「필터 접기」에 쓰는 UI 문구. */
  filterCollapse: string;
  /** 사이드 필터 패널의 폭 손잡이 접근명 */
  filterPanelResize: string;
  /** `ResizeHandle` 을 따로 쓸 때의 기본 접근명 */
  panelResize: string;
  /** 「날짜 입력」에 쓰는 UI 문구. */
  editDateInput: string;
  /** 「시각 입력」에 쓰는 UI 문구. */
  editTimeInput: string;
  /** 「값 켜고 끄기」에 쓰는 UI 문구. */
  editToggle: string;
  /** 「값 선택」에 쓰는 UI 문구. */
  editSelect: string;
  /** 「값 입력」에 쓰는 UI 문구. */
  editInput: string;
  /** 행 끝 단추 「수정」 — 행 편집 · 편집 창으로 들어간다 */
  rowEdit: string;
  /** 행 끝 단추 「삭제」 */
  rowDelete: string;
  /** 행 편집 중 단추 「저장」 */
  rowSave: string;
  /** 행 편집 중 단추 「취소」 */
  rowCancel: string;
  /** 표 위 단추 「추가」 — 빈 편집 창을 연다 */
  rowAdd: string;
  /** 기본 편집 창 제목 */
  editDialogTitle: string;
  /** 새 행 창 제목 */
  createDialogTitle: string;
  /** 저장 중 단추 문구 */
  saving: string;
  /** 삭제 확인 창 제목 */
  deleteConfirmTitle: string;
  /** 삭제 확인 창 본문 */
  deleteConfirmMessage: string;

  // ── 쪽 바 단위 · 선택 바 · 단계 펼침 · 적용 조건 창 · 애드온 ──
  /** 쪽 크기 "전체"(`PAGE_SIZE_ALL`) 선택지 */
  pageSizeAll: string;
  /** 쪽 바가 그룹을 셀 때(묶었을 때)의 전체 수 — `totalGroupCount("12")` → "12개 그룹" */
  totalGroupCount: (formatted: string) => string;
  /** 쪽 바가 그룹을 셀 때의 쪽 크기 선택지 — `groupPageSizeOption(30)` → "30개 그룹" */
  groupPageSizeOption: (size: number) => string;
  /** 쪽 바가 그룹을 셀 때의 쪽 크기 드롭다운 접근명 */
  groupsPerPage: string;
  /** 선택 바 */
  selectionActions: string;
  /** 「전체 해제」에 쓰는 UI 문구. */
  deselectAll: string;
  /** 선택한 행 수의 표시 문구를 만든다. */
  selectedCount: (count: number) => string;
  /** 내보내기 메뉴 — 지금 쪽만 내보내는 항목들의 묶음 이름. 이 줄부터 `exportFailed` 까지는 1.2 에 더해, 빼면 기본 문구를 쓴다 */
  exportPage?: string;
  /** 내보내기 메뉴 — 조건에 맞는 전체를 내보내는 항목들의 묶음 이름 */
  exportAll?: string;
  /** 내보내지 못했을 때 — 오류에 글이 없으면 보인다 */
  exportFailed?: string;
  /** 「해제」에 쓰는 UI 문구. */
  deselect: string;
  /** 단계 펼침 단추 */
  collapseOneLevel: string;
  /** 「한 단계 펼치기」에 쓰는 UI 문구. */
  expandOneLevel: string;
  /** 「이미 다 접혀 있습니다」에 쓰는 UI 문구. */
  alreadyCollapsed: string;
  /** 「이미 다 펼쳐져 있습니다」에 쓰는 UI 문구. */
  alreadyExpanded: string;
  /** 「단계 표시」에 쓰는 UI 문구. */
  expandLevelStatus: string;
  /** `expandToLevel(1, "채널")` → "1단계(채널)까지 펼치기", 이름이 없으면 "1단계까지 펼치기" */
  expandToLevel: (level: number, columnName?: string) => string;
  /** 아이콘 툴팁 — 누르면 할 일 뒤에 우클릭 안내 */
  stepExpandHint: (action: string) => string;
  /** 「하위를 받아 오는 중」에 쓰는 UI 문구. */
  loadingChildren: string;
  /** 대화 상자 공통 */
  close: string;
  /** 「취소」에 쓰는 UI 문구. */
  cancel: string;
  /** 「확인」에 쓰는 UI 문구. */
  confirm: string;
  /** 적용 조건 창 (`FilterStatusModal`) */
  filterStatusTitle: string;
  /** 「적용 조건 보기」에 쓰는 UI 문구. */
  filterStatusOpen: string;
  /** 「미적용 변경 있음」에 쓰는 UI 문구. */
  filterStatusDirty: string;
  /** 「편집 중인 조건 적용」에 쓰는 UI 문구. */
  filterStatusApplyDraft: string;
  /** 적용된 조건 수의 표시 문구를 만든다. */
  filterStatusAppliedCount: (count: number) => string;
  /** 「컬럼 조건」에 쓰는 UI 문구. */
  filterStatusColumns: string;
  /** 「적용된 컬럼 조건 없음」에 쓰는 UI 문구. */
  filterStatusNoColumns: string;
  /** 「컬럼」에 쓰는 UI 문구. */
  filterStatusColumn: string;
  /** 「연산자」에 쓰는 UI 문구. */
  filterStatusOperator: string;
  /** 「값」에 쓰는 UI 문구. */
  filterStatusValue: string;
  /** 「상태」에 쓰는 UI 문구. */
  filterStatusState: string;
  /** 「미적용(변경)」에 쓰는 UI 문구. */
  filterStatusChanged: string;
  /** 「미적용(추가)」에 쓰는 UI 문구. */
  filterStatusAdded: string;
  /** 「미적용(삭제)」에 쓰는 UI 문구. */
  filterStatusRemoved: string;
  /** 「즉시 적용 항목」에 쓰는 UI 문구. */
  filterStatusImmediate: string;
  /** 현재 정렬 요약 문구를 만든다. */
  filterStatusSorting: (text: string) => string;
  /** 현재 그룹핑 요약 문구를 만든다. */
  filterStatusGrouping: (text: string) => string;
  /** 쪽 번호와 쪽당 행 수의 표시 문구를 만든다. */
  filterStatusPage: (page: number, pageSize: number) => string;
  /** 조건 값 문구 — 빈 값·예/아니오·관계 요약·충족 방식 (kind `describe` 에 흘린다) */
  valueNone: string;
  /** 「예」에 쓰는 UI 문구. */
  valueYes: string;
  /** 「아니오」에 쓰는 UI 문구. */
  valueNo: string;
  /** 관계 조건의 그룹 수와 조건 수를 요약한다. */
  relationGroupsSummary: (groups: number, conditions: number) => string;
  /** 「모두 충족」에 쓰는 UI 문구. */
  matchAll: string;
  /** 「하나라도 충족」에 쓰는 UI 문구. */
  matchAny: string;
  /** 정렬 요약 — `sortSummary("금액", true)` → "금액 내림차순" */
  sortSummary: (header: string, desc: boolean) => string;
  /** 필터 모달 (`FilterModal`) */
  filterModalActiveCount: (count: number) => string;
  /** 「필터 설정」에 쓰는 UI 문구. */
  filterSettings: string;
  /** 공유 (`ShareMenu`) */
  share: string;
  /** 「URL 복사」에 쓰는 UI 문구. */
  shareCopyUrl: string;
  /** 「URL 을 복사했습니다」에 쓰는 UI 문구. */
  shareCopied: string;
  /** 「URL 복사 실패」에 쓰는 UI 문구. */
  shareCopyFailedTitle: string;
  /** 「클립보드 권한이 없습니다. 아래 URL 을 직접 복사하세요.」에 쓰는 UI 문구. */
  shareCopyFailedHint: string;
  /** 「공유 URL」에 쓰는 UI 문구. */
  shareUrl: string;
  /** 프리셋 바 (`PresetBar`) */
  presetLoading: string;
  /** 「저장된 프리셋 없음」에 쓰는 UI 문구. */
  presetEmpty: string;
  /** 「프리셋 저장」에 쓰는 UI 문구. */
  presetSave: string;
  /** 「현재 상태 저장」에 쓰는 UI 문구. */
  presetSaveTitle: string;
  /** 「이름」에 쓰는 UI 문구. */
  presetName: string;
  /** 「범위」에 쓰는 UI 문구. */
  presetScope: string;
  /** 「나만」에 쓰는 UI 문구. */
  presetScopeUser: string;
  /** 「공유」에 쓰는 UI 문구. */
  presetScopeShared: string;
  /** 「기본 프리셋으로 지정」에 쓰는 UI 문구. */
  presetMakeDefault: string;
  /** 「기본 지정 해제」에 쓰는 UI 문구. */
  presetClearDefault: string;
  /** 「적용」에 쓰는 UI 문구. */
  presetApply: string;
  /** 「현재 상태를 덮어쓰기」에 쓰는 UI 문구. */
  presetOverwrite: string;
  /** 「이름 변경」에 쓰는 UI 문구. */
  presetRename: string;
  /** 「프리셋 이름 변경」에 쓰는 UI 문구. */
  presetRenameTitle: string;
  /** 「삭제」에 쓰는 UI 문구. */
  presetRemove: string;
  /** 「프리셋 삭제」에 쓰는 UI 문구. */
  presetRemoveTitle: string;
  /** 프리셋 이름을 넣어 삭제 확인 문구를 만든다. */
  presetRemoveConfirm: (name: string) => string;
  /** 「기본」에 쓰는 UI 문구. */
  presetDefaultBadge: string;
  /** 「공유」에 쓰는 UI 문구. */
  presetSharedBadge: string;
  /** 프리셋 이름을 넣어 관리 버튼의 접근성 이름을 만든다. */
  presetManage: (name: string) => string;
  /** 「프리셋을 불러오지 못했습니다」에 쓰는 UI 문구. */
  presetLoadFailed: string;

  // ── 필터 입력 (텍스트 · 숫자 · 선택) ──
  /** 텍스트 필터 입력의 자리표시자 「검색어」. */
  textPlaceholder: string;
  /** 텍스트 필터 결합 메뉴 — 「또는」(∨) */
  textLogicOr: string;
  /** 텍스트 필터 결합 메뉴 — 「그리고」(∧) */
  textLogicAnd: string;
  /** 텍스트 필터 결합 메뉴 — 「제외」(¬) */
  textLogicNot: string;
  /** 또는 · 그리고를 섞어 쓴 논리식의 경고 */
  textLogicMixed: string;
  /** 읽히지 않는 논리식의 경고 — 코어 파서의 사유(`textLogicError`, 한국어)가 들어온다. 다른 언어 팩은 사유를 버려도 된다 */
  textLogicInvalid: (reason?: string) => string;
  /** 「비어 있지 않음」을 골랐을 때 입력 자리의 안내 */
  valuelessHint: string;
  /** 「비어 있음」을 골랐을 때 입력 자리의 안내 */
  emptyOnlyHint: string;
  /** 숫자 필터 한 칸의 자리표시자 「숫자」. */
  numberPlaceholder: string;
  /** 숫자 목록(`inArray` 등) 입력의 자리표시자 */
  numberListPlaceholder: string;
  /** 숫자 범위의 아래 칸 「최소」. */
  rangeMin: string;
  /** 숫자 범위의 위 칸 「최대」. */
  rangeMax: string;
  /** 고르기 필터의 자리표시자 「선택」 — 열에 「전체」 선택지가 있으면 그것을 쓴다 */
  selectPlaceholder: string;
  /** 고르기 필터의 「(비어 있음)」 선택지 — 값이 없는 칸만 고른다 (`EMPTY_FILTER_VALUE`) */
  emptyOption: string;
  /** 자리표시자 「값」 — 관계 조건의 글자 값 칸 */
  valuePlaceholder: string;

  // ── 필터 입력 (날짜 · 기간) ──
  /** `inPeriod` 의 빈 선택지 「전체 기간」. */
  periodAll: string;
  /** 상대 기간 「오늘」 — `inPeriod` 선택지와 범위 달력의 지름길 칩이 같이 쓴다 */
  periodToday: string;
  /** 상대 기간 「어제」. */
  periodYesterday: string;
  /** 상대 기간 「이번 주」. */
  periodThisWeek: string;
  /** 상대 기간 「지난 주」. */
  periodLastWeek: string;
  /** 상대 기간 「이번 달」. */
  periodThisMonth: string;
  /** 상대 기간 「지난 달」. */
  periodLastMonth: string;
  /** 상대 기간 「이번 분기」. */
  periodThisQuarter: string;
  /** 상대 기간 「지난 분기」. */
  periodLastQuarter: string;
  /** 상대 기간 「올해」. */
  periodThisYear: string;
  /** 상대 기간 「작년」. */
  periodLastYear: string;
  /** 상대 기간 「최근 7일」. */
  periodLast7days: string;
  /** 상대 기간 「최근 30일」. */
  periodLast30days: string;
  /** 상대 기간 「최근 90일」. */
  periodLast90days: string;
  /** 상대 기간 「최근 12개월」. */
  periodLast12months: string;
  /** 앱이 `PERIODS` 에 더한 기간의 이름 — 기간 토큰 → 문구. 고르는 목록에는 그 기간이 걸려 있을 때만 나온다 */
  periodNames?: Partial<Record<string, string>>;
  /** 분기 고르기 칸의 이름 「분기」 (`dateFilterMode: "quarter"`) */
  dateUnitQuarter: string;
  /** 분기 선택지 — `dateQuarterLabel(1)` → "1분기" */
  dateQuarterLabel: (quarter: number) => string;
  /** 월 이름 — `dateMonthName(3)` → "3월" (1부터) */
  dateMonthName: (month: number) => string;
  /** 달력 머리 · 달 칸의 읽히는 이름 — `dateMonthTitle(2026, 3)` → "2026년 3월" (월은 1부터) */
  dateMonthTitle: (year: number, month: number) => string;
  /** 요일 머리 — `dateWeekday(0)` → "일" (0 = 일요일) */
  dateWeekday: (day: number) => string;
  /** 한 달 달력의 화살표 「이전 달」. */
  datePrevMonth: string;
  /** 「다음 달」. */
  dateNextMonth: string;
  /** 달 고르기 보기의 화살표 「이전 해」. */
  datePrevYear: string;
  /** 「다음 해」. */
  dateNextYear: string;
  /** 연 고르기 보기의 화살표 — `datePrevYears(12)` → "이전 12년" */
  datePrevYears: (count: number) => string;
  /** `dateNextYears(12)` → "다음 12년" */
  dateNextYears: (count: number) => string;
  /** 한 달 달력 머리 단추의 접근명 — 누르면 `next` 단위를 고르는 보기로 간다 */
  dateHeaderSwitch: (title: string, next: "day" | "month" | "year") => string;
  /** 날짜 칸 옆 달력 단추의 접근명 — 칸 이름이 없으면 기본 이름을 쓴다 */
  dateCalendarButton: (fieldName?: string) => string;

  // ── 필터 입력 (관계 · 선형) ──
  /** 관계 조건 연산자 「값 없음」 (`isNull`). */
  relationIsNull: string;
  /** 관계 조건 연산자 「값 있음」 (`isNotNull`). */
  relationIsNotNull: string;
  /** 관계 조건 줄의 하위 컬럼 칸 접근명 */
  relationChildColumn: string;
  /** 관계 조건 줄의 연산자 칸 접근명 */
  relationOperator: string;
  /** 관계 조건 줄의 값 칸 접근명 */
  relationValue: string;
  /** 「조건 삭제」 단추 접근명. */
  relationRemoveCondition: string;
  /** 「조건 추가 (그룹 안은 AND)」 단추. */
  relationAddCondition: string;
  /** 「조건 묶음 삭제」 단추 접근명. */
  relationRemoveGroup: string;
  /** 「조건 묶음 추가」 단추. */
  relationAddGroup: string;
  /** 선형 필터 — 검색 · 목록이 없을 때 대상 번호 칸의 자리표시자 */
  linearTargetIdx: string;
  /** 선형 필터 대상 검색 중 「찾는 중…」. */
  linearSearching: string;
  /** 선형 필터 대상 검색 결과가 없을 때 */
  linearNoResults: string;
  /** 선형 필터 대상 칸의 기본 이름 「대상」 (`editor.label` 이 우선) */
  linearTarget: string;
  /** 선형 필터 스위치 「모든 항목 충족」 — 꺼지면 `matchAny` 를 보인다 */
  linearMatchAll: string;
  /** 「수량 비교」 칸 접근명. */
  linearQuantityOp: string;
  /** 「수량」 칸. */
  linearQuantity: string;
  /** 「항목 삭제」 단추 접근명. */
  linearRemoveTerm: string;
  /** 「항목 추가」 단추. */
  linearAddTerm: string;
  /** 수량을 보지 않는 연산자일 때의 안내 — 연산자 이름이 들어온다 */
  linearIgnoresQuantity: (operatorLabel: string) => string;
  // ── 그룹 바 · 집계 · 열 표시 · 정렬 막대 · 피벗 · 식 열 ──
  /** 그룹 바 · 정렬 막대의 「해제」(전부 지우기) 칩 문구. */
  clearAll: string;
  /** 그룹 기준이 없을 때 그룹 바의 안내 글. */
  groupingPlaceholder: string;
  /** 그룹 불가 열을 그룹 바에 놓았을 때 문구. */
  groupRejected: string;
  /** 그룹 칩을 끄는 중의 안내 글. */
  groupDropReorder: string;
  /** 열을 그룹 바로 끄는 중의 안내 글. */
  groupDropAdd: string;
  /** 그룹 바의 접근명. */
  groupingBar: string;
  /** 그룹 칩 「상위로」 단추의 툴팁. */
  groupMoveUpHint: string;
  /** 그룹 칩 「하위로」 단추의 툴팁. */
  groupMoveDownHint: string;
  /** 그룹 칩 「상위로」 단추의 접근명 — `groupMoveUp("지역")`. */
  groupMoveUp: (columnName: string) => string;
  /** 그룹 칩 「하위로」 단추의 접근명. */
  groupMoveDown: (columnName: string) => string;
  /** 그룹 바 `+` 단추의 문구. */
  groupAdd: string;
  /** 빈 그룹 표시줄의 첫 기준 선택 단추. */
  groupFirst?: string;
  /** 더 묶을 열이 없을 때 `+` 단추의 툴팁. */
  groupNoMoreColumns: string;
  /** 집계 설정에 고를 열이 없을 때 문구. */
  aggregationNoColumns: string;
  /** 서버가 못 하는 집계 함수 칩의 툴팁. */
  aggregationClientOnly: (fnLabel: string) => string;
  /** 집계 칩을 눌러 함수를 바꿀 때의 툴팁. */
  aggregationChange: (fnLabel: string) => string;
  /** 열 표시/숨김 단추의 글자. */
  columnsButton: string;
  /** 열 표시/숨김 단추의 툴팁 · 접근명. */
  columnVisibility: string;
  /** 열 표시 메뉴의 「전체 표시」. */
  showAllColumns: string;
  /** 열 표시 메뉴의 「전체 숨김」. */
  hideAllColumns: string;
  /** 열 표시 메뉴 체크박스의 접근명. */
  showColumn: (columnName: string) => string;
  /** 정렬 막대에 정렬이 없을 때 글. */
  sortNone: string;
  /** 정렬 막대 칩의 툴팁. */
  sortToggleHint: string;
  /** 정렬 막대의 「정렬 추가」. */
  sortAdd: string;
  /** 피벗 표의 합계 머리 · 행 문구. */
  pivotTotal: string;
  /** 피벗 깊이 고르기 — 행 축 · 열 축 이름 */
  pivotRowDepth: string;
  pivotColumnDepth: string;
  /** 피벗 축의 전체 · 한 갈래만 자세히 보는 돋보기 단추 */
  pivotAll: string;
  /** 피벗 축을 비웠을 때의 안내 */
  pivotAxisEmpty: string;
  pivotDrill: string;
  /** 자세히 보는 갈래의 칩을 눌러 나갈 때의 도움말. */
  pivotDrillUp?: string;
  /** 깊이 · 갈래 조회 실패 시 마지막으로 조회한 위치로 복구. */
  pivotRestorePosition?: string;
  /** 임베드 모양 맨 아래 링크 — 새 창에서 원본 표를 연다 */
  embedOpen: string;
  /** 피벗에 값 열이 없을 때 문구. */
  pivotNoValue: string;
  /** 피벗 열이 상한을 넘었을 때 문구. */
  pivotColumnsDropped: (count: number) => string;
  /** 피벗 설정 패널의 제목 · 접기 · 펼치기. */
  pivotConfigTitle: string;
  pivotConfigCollapse: string;
  pivotConfigExpand: string;
  /** 피벗 설정의 값 구역 · 집계 조건 구역 이름. 행 · 열은 `pivotRowDepth` · `pivotColumnDepth` 를 쓴다. */
  pivotValues: string;
  pivotHaving: string;
  /** 열 메뉴에서 연 집계 조건 창의 적용 단추 */
  pivotApply: string;
  /** 구역의 「추가」 단추 글자와 접근명. */
  pivotAddTo: (section: string) => string;
  /** 행 · 열 맞바꾸기 단추. */
  pivotSwap: string;
  /** 목록 항목의 위로 · 아래로 · 빼기 단추 접근명. */
  pivotMoveUp: (name: string) => string;
  pivotMoveDown: (name: string) => string;
  pivotRemove: (name: string) => string;
  /** 항목 선택 상자의 접근명 — 필드 · 묶는 단위 · 집계 · 비교. */
  pivotField: string;
  pivotTransform: string;
  pivotAgg: string;
  pivotOperator: string;
  /** 집계 조건의 기준값 칸 · 숫자가 아닐 때. */
  pivotThreshold: string;
  pivotNumberRequired: string;
  /** 비율 조건의 기준값이 범위를 벗어났을 때. */
  pivotPercentRange: string;
  /** 조건이나 정렬이 가리키던 열이 지금 결과에 없을 때. */
  pivotColumnMissing: string;
  /** 지난 기간과 견주기 — 이름 · 끔 · 방법. */
  pivotCompare: string;
  pivotCompareOff: string;
  pivotCompareModes: Record<"month_diff" | "month_pct" | "year_diff" | "year_pct", string>;
  /** 목록 안에서 자리 바꾸기. */
  pivotOrder: string;
  /** 집계 조건이 없을 때 안내. */
  /** 데이터 필터 구역 — 이름 · 걸린 조건 수 · 필터 적용 단추. */
  pivotFilters: string;
  pivotFilterCount: (count: number) => string;
  pivotFilterApply: string;
  /** 초기화 · 실행 · 실행 중 단추와 상태 글. */
  pivotReset: string;
  pivotRun: string;
  pivotRunning: string;
  pivotDirty: string;
  /** 피벗 축 변환 이름. */
  pivotSideBySide: string;
  pivotBeforeHaving: string;
  pivotUnit: string;
  pivotDecimals: string;
  pivotRowSort: string;
  pivotSortLabel: string;
  pivotSortDirection: string;
  pivotDirections: Record<"asc" | "desc", string>;
  pivotByColumn: string;
  pivotTopN: string;
  pivotTop: string;
  pivotBottom: string;
  pivotLimitCount: string;
  pivotLimitValue: string;
  pivotLabelFilter: string;
  pivotContains: string;
  pivotStartsWith: string;
  pivotAddRatio: string;
  pivotNumerator: string;
  pivotDenominator: string;
  pivotRatioScope: string;
  pivotRatioScopes: Record<"cell" | "row" | "column" | "grand", string>;
  pivotLayout: string;
  pivotLayoutRows: string;
  pivotFullscreen: string;
  pivotExitFullscreen: string;
  pivotCompact: string;
  pivotTabular: string;
  pivotSubtotal: string;
  pivotRowTotal: string;
  pivotColumnTotal: string;
  pivotPositions: Record<"top" | "bottom" | "off", string>;
  pivotCsv: string;
  /** 전체 결과 내보내기 — 메뉴 이름 · 형식 · 취소와 오류. */
  pivotExport: string;
  pivotExports: Record<"csv" | "xlsx" | "print", string>;
  pivotExportCancel: string;
  pivotExportFailed: string;
  pivotExportNoFetch: string;
  pivotExportDropped: string;
  pivotSelectCells: string;
  pivotCopyCells: string;
  pivotCopyFailed: string;
  pivotCell: string;
  pivotSourceRows: string;
  pivotDisplay?: string;
  pivotDisplayDefault?: string;
  pivotDisplayCustom?: string;
  pivotNumberFormat?: string;
  pivotCalculation?: string;
  pivotScale?: string;
  /** 집계한 결과를 거르는 편집기와 적용 중인 조건의 설명. */
  pivotConditions?: {
    target: string; by: string; condition: string; operator: string; input: string; column: string;
    raw: string; rawHint: string; stale: string; selectValue: string; selectColumn: string; search: string; count: string;
    scope(parent: string, child: string): string;
    name(field: string): string;
    rank(operator: string, count: string): string;
    compare(value: string, operator: string): string;
    beforeCalculation(metric: string): string;
  };
  pivotShowAs: string;
  pivotShowAsModes: Record<NonNullable<PivotValueSpec["showAs"]>, string>;
  pivotTransformNames: Record<ColumnTransform, string>;
  /** 집계 조건 비교 이름. */
  pivotHavingOperators: Record<HavingOperator, string>;
  /** 결과 머리 — 제목 · 값 고르기 · 표/차트 전환. */
  pivotResult: string;
  pivotValuePick: string;
  pivotView: string;
  pivotViewTable: string;
  pivotViewChart: string;
  pivotChartType: string;
  pivotChartMarks: Record<PivotChartMark | "auto", string>;
  pivotChartSwap: string;
  pivotChartAxis: string;
  pivotChartColor: string;
  pivotChartNoteStackedNotAdditive: string;
  pivotChartMultipleBars: string;
  pivotChartNoteStackedOrdered: string;
  /** 차트 — 접근명 · 그릴 값 없음 · 히트맵으로 대신 · 접은 갈래 · 기타 · 쌓지 않은 이유. */
  pivotChart: string;
  pivotChartEmpty: string;
  pivotChartHeatmap: string;
  pivotChartFolded: (count: number) => string;
  /** 더할 수 없어 차트에 표시하지 않은 갈래. */
  pivotChartOmitted?: (count: number) => string;
  pivotChartOther: string;
  pivotChartNoteNotAdditive: string;
  pivotChartNoteOrdered: string;
  /** 식 열 「추가」 단추 · 대화 상자 제목. */
  virtualColumnAdd: string;
  /** 식 열 편집 대화 상자 제목. */
  virtualColumnEdit: string;
  /** 식 열 대화 상자의 「이름」 칸. */
  virtualColumnName: string;
  /** 식 열 이름 칸의 예시 글. */
  virtualColumnNamePlaceholder: string;
  /** 식 열 이름 칸의 접근명. */
  virtualColumnNameInput: string;
  /** 식 열 대화 상자의 「수식」 칸. */
  virtualColumnFormula: string;
  /** 수식 칸의 접근명. */
  virtualColumnFormulaInput: string;
  /** 빈 수식 칸의 안내 글. */
  virtualColumnFormulaPlaceholder: string;
  /** 숫자 · 참거짓 수식 칸의 도움말. */
  virtualColumnFormulaHint: string;
  /** 문자열 수식 칸의 도움말. */
  virtualColumnTemplateHint: string;
  /** 수식 미리보기 머리. */
  virtualColumnPreview: string;
  /** 연산자 단추 묶음의 머리. */
  virtualColumnOperators: string;
  /** 연산자 단추의 접근명. */
  virtualColumnOperator: (op: string) => string;
  /** `+` 단추의 툴팁. */
  virtualColumnOpAdd: string;
  /** `-` 단추의 툴팁. */
  virtualColumnOpSubtract: string;
  /** `*` 단추의 툴팁. */
  virtualColumnOpMultiply: string;
  /** `/` 단추의 툴팁. */
  virtualColumnOpDivide: string;
  /** `(` 단추의 툴팁. */
  virtualColumnOpOpenParen: string;
  /** `)` 단추의 툴팁. */
  virtualColumnOpCloseParen: string;
  /** 필드 단추 묶음의 머리. */
  virtualColumnFields: string;
  /** 결과 타입 고르기의 머리. */
  virtualColumnResultType: string;
  /** 결과 타입 「숫자」. */
  virtualColumnTypeNumber: string;
  /** 결과 타입 「문자열」. */
  virtualColumnTypeString: string;
  /** 결과 타입 「참/거짓」. */
  virtualColumnTypeBoolean: string;
  /** 편집 대화 상자의 확인 단추. */
  virtualColumnSave: string;
  /** 추가 대화 상자의 확인 단추. */
  virtualColumnCreate: string;
  /** 식 열 카드 「편집」 단추의 툴팁. */
  virtualColumnEditButton: string;
  /** 식 열 카드 「삭제」 단추의 툴팁. */
  virtualColumnRemoveButton: string;
  /** 식 열 카드 「편집」 단추의 접근명. */
  virtualColumnEditOf: (name: string) => string;
  /** 식 열 카드 「삭제」 단추의 접근명. */
  virtualColumnRemoveOf: (name: string) => string;
  /** 식 열 카드 필터 연산자 칸의 접근명. */
  virtualColumnOperatorOf: (name: string) => string;
  /** 식 열 카드 필터 값 칸의 접근명. */
  virtualColumnFilterOf: (name: string) => string;
  /** 식 열 카드 글자 필터 칸의 안내 글. */
  virtualColumnFilterPlaceholder: string;
  /** 식 열 이름이 비었을 때 오류. */
  virtualColumnNameRequired: string;
  /** 식 열 슬롯이 다 찼을 때 오류. */
  virtualColumnTooMany: (max: number) => string;
  /** 없는 슬롯을 고치려 할 때 오류. */
  virtualColumnMissingSlot: (slotKey: string) => string;
  /** 식 열 수식 검사 오류 — 코어 `validateExpression` 이 준 오류 종류(`code`)와 끼울 값(`params`)으로 문구를 만든다. */
  virtualColumnExpressionError: (code: ExpressionErrorCode, params: ExpressionErrorParams) => string;
}

const KO_WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const KO_DATE_UNIT_NAMES = { day: "날짜", month: "달", year: "연도" } as const;

/** 기본 한국어 UI 문구 — 검색 바·본문 상태·메뉴·그룹핑·페이지네이션 같은 화면 글자다. Provider `labels.ui` 로 키마다 덮는다. */
export const DEFAULT_UI_LABELS: KokoUiLabels = {
  search: "검색",
  reset: "초기화",
  filterTitle: "검색 조건",
  detailConditions: "상세 조건",
  filterMode: (label) => `필터 방식: ${label}`,
  changeFilterMode: "필터 방식 변경",
  booleanTrue: DEFAULT_OPTION_LABELS.booleanTrue,
  booleanFalse: DEFAULT_OPTION_LABELS.booleanFalse,
  allOption: DEFAULT_OPTION_LABELS.allOption,

  empty: "표시할 데이터가 없습니다",
  loading: "불러오는 중…",
  retry: "다시 시도",
  loadFailed: "조회에 실패했습니다",
  badRequest: "필터를 해석할 수 없습니다",
  resetFilters: "필터 초기화",
  loadMore: (loaded, total) => (total != null ? `더 보기 (${loaded} / ${total})` : `더 보기 (${loaded})`),
  groupLoadFailed: "불러오지 못했습니다",
  missingRows: "행을 테이블에 전달하지 못했습니다 — useDataTable 에 그룹핑의 rows 를 넘겨 주세요",

  expand: "펼치기",
  collapse: "접기",
  expandAll: "모두 펼치기",
  collapseAll: "모두 접기",
  expandPage: "현재 페이지만 펼치기",
  selectAll: "전체 선택",
  selectRow: "행 선택",
  rowActions: "행 작업",
  selectedElsewhere: (count) => `다른 페이지 ${count}건 포함`,
  expandGroup: "이 그룹 펼치기",
  collapseGroup: "이 그룹 접기",
  expandToDepth: (depth, columnName) => `${depth}단계까지 펼치기 (${columnName})`,
  expandChildren: "하위 펼치기",

  sortHint: "클릭: 정렬 · Shift+클릭: 정렬 추가",
  columnMenu: "컬럼 메뉴",
  resetColumns: "기본값으로 초기화",
  columnGroupHide: "이 그룹 숨기기",
  columnGroupPinLeft: "이 그룹 왼쪽 고정",
  columnGroupPinRight: "이 그룹 오른쪽 고정",
  columnGroupUnpin: "이 그룹 고정 해제",
  resizeHandle: (columnId) => `${columnId} 너비 조절`,
  sortAsc: "오름차순 정렬",
  sortDesc: "내림차순 정렬",
  clearSort: "정렬 해제",
  sortAddAsc: "오름차순 정렬 추가",
  sortAddDesc: "내림차순 정렬 추가",
  pinLeft: "왼쪽 고정",
  pinRight: "오른쪽 고정",
  unpin: "고정 해제",
  moveLeft: "왼쪽으로 이동",
  moveRight: "오른쪽으로 이동",
  hide: "숨기기",
  groupBy: "그룹 기준에 추가",
  groupedIndicator: (depth) => `그룹 기준 ${depth}단계`,
  ungroup: "그룹 기준에서 제거",
  resetColumnSize: "컬럼 너비 초기화",
  openFilter: "필터 열기",
  copyHeader: "헤더 복사",
  aggregation: "집계",
  aggregationSettings: "집계 함수",
  groupingSettings: "그룹 설정",
  groupedColumnMode: "그룹 컬럼 배치",
  groupedColumnReorder: "앞으로 모으기",
  groupedColumnRemove: "본문에서 빼기",
  groupBatchSize: "더 보기 배치 크기",
  groupTransform: "묶는 단위",
  groupTransformNone: "그대로",
  groupTransformNames: {
    second: "초", minute: "분", hour: "시",
    date: "일", year_month: "월", year_quarter: "분기", year: "연",
    range_10k: "1만", range_100k: "10만", range_1m: "100만", range_10m: "1천만", range_100m: "1억",
  },
  groupRangeName: (unit) => formatKoreanAmount(unit),
  bucketLabel,
  groupCascade: "묶는 방식",
  groupCascadeNames: { levels: "단계별", leaf: "하나로" },
  autoSearchHint: "입력하면 바로 조회",
  dateFrom: "시작일",
  dateTo: "종료일",
  datePickStart: "시작일을 고르세요",
  dateClear: "지우기",
  dateFromOnly: "이 날부터",
  dateToOnly: "이 날까지",
  dateRangeCalendar: "기간 달력",
  dateViewSwitch: "연·월 고르기",
  datePickYear: "연도를 고르면 월로 넘어갑니다",
  datePickMonth: "달을 고르면 그 달의 날짜로 갑니다",
  dateUnitDay: "일",
  dateUnitMonth: "월",
  dateUnitYear: "연도",
  dateYearSuffix: "년",
  dateMonthSuffix: "월",
  dateDecadeSuffix: "년대",
  dateOpenStart: "처음부터",
  dateOpenEnd: "끝까지",
  dateGoToStart: "시작일 고르기",
  dateGoToEnd: "종료일 고르기",
  dateDropStart: "시작일 없애기",
  dateDropEnd: "종료일 없애기",
  compactFilterPlaceholder: "조건 추가",
  compactFilterEdit: "조건 편집",
  compactFilterClear: "조건 지우기",
  compactFilterDone: "완료",
  noCondition: "조건 없음",
  summaryMore: (count) => `외 ${count}개`,
  relationHasChild: "자식이 있는 행만",
  relationHasNotChild: "자식이 없는 행만",
  textLogicAdd: "결합 추가",
  copyRow: "행 복사",
  commitFailed: "저장하지 못했습니다",
  optionsLoading: "불러오는 중",
  totalCount: (formatted) => `${formatted}건`,
  partialRows: (shown, total) => `${shown} / 전체 ${total}건`,
  loadedRows: (shown) => `${shown}건`,
  loadMoreRows: "더 불러오기",
  loadMoreFailed: "더 불러오지 못했습니다",
  allRowsLoaded: "모두 불러왔습니다",
  rowsPerPage: "페이지당 행 수",
  pageSizeOption: (size) => `${size}행`,
  goToPage: "페이지로 이동",
  prevPage: "이전 페이지",
  nextPage: "다음 페이지",
  goToPageInput: "이동할 페이지",
  globalFilterLabel: "전역검색",
  globalFilterPlaceholder: "검색어를 입력하세요",
  searchPending: "조회 대기 중",

  filterActiveCount: (count) => `${count}개 조건 적용 중`,
  filterExpand: "필터 펼치기",
  filterCollapse: "필터 접기",
  filterPanelResize: "필터 패널 폭 조절",
  panelResize: "패널 폭 조절",
  editDateInput: "날짜 입력",
  editTimeInput: "시각 입력",
  editToggle: "값 켜고 끄기",
  editSelect: "값 선택",
  editInput: "값 입력",
  rowEdit: "수정",
  rowDelete: "삭제",
  rowSave: "저장",
  rowCancel: "취소",
  rowAdd: "추가",
  editDialogTitle: "수정",
  createDialogTitle: "새로 추가",
  saving: "저장 중…",
  deleteConfirmTitle: "삭제할까요?",
  deleteConfirmMessage: "이 행을 지웁니다. 되돌릴 수 없습니다.",

  pageSizeAll: "전체",
  totalGroupCount: (formatted) => `${formatted}개 그룹`,
  groupPageSizeOption: (size) => `${size}개 그룹`,
  groupsPerPage: "페이지당 그룹 수",
  selectionActions: "선택 액션",
  deselectAll: "전체 해제",
  selectedCount: (count) => `${count}개 선택`,
  exportPage: "지금 페이지",
  exportAll: "조건에 맞는 전체",
  exportFailed: "내보내지 못했습니다.",
  deselect: "해제",
  collapseOneLevel: "한 단계 접기",
  expandOneLevel: "한 단계 펼치기",
  alreadyCollapsed: "이미 다 접혀 있습니다",
  alreadyExpanded: "이미 다 펼쳐져 있습니다",
  expandLevelStatus: "단계 표시",
  expandToLevel: (level, columnName) => (columnName ? `${level}단계(${columnName})까지 펼치기` : `${level}단계까지 펼치기`),
  stepExpandHint: (action) => `${action} (우클릭: 옵션)`,
  loadingChildren: "하위를 받아 오는 중",
  close: "닫기",
  cancel: "취소",
  confirm: "확인",
  filterStatusTitle: "적용 조건",
  filterStatusOpen: "적용 조건 보기",
  filterStatusDirty: "미적용 변경 있음",
  filterStatusApplyDraft: "편집 중인 조건 적용",
  filterStatusAppliedCount: (count) => `${count}개 적용`,
  filterStatusColumns: "컬럼 조건",
  filterStatusNoColumns: "적용된 컬럼 조건 없음",
  filterStatusColumn: "컬럼",
  filterStatusOperator: "연산자",
  filterStatusValue: "값",
  filterStatusState: "상태",
  filterStatusChanged: "미적용(변경)",
  filterStatusAdded: "미적용(추가)",
  filterStatusRemoved: "미적용(삭제)",
  filterStatusImmediate: "즉시 적용 항목",
  filterStatusSorting: (text) => `정렬: ${text}`,
  filterStatusGrouping: (text) => `그룹핑: ${text}`,
  filterStatusPage: (page, pageSize) => `페이지: ${page} / ${pageSize}개씩`,
  valueNone: "(없음)",
  valueYes: "예",
  valueNo: "아니오",
  relationGroupsSummary: (groups, conditions) => `${groups}개 그룹 · 조건 ${conditions}개`,
  matchAll: "모두 충족",
  matchAny: "하나라도 충족",
  sortSummary: (header, desc) => `${header} ${desc ? "내림차순" : "오름차순"}`,
  filterModalActiveCount: (count) => `${count}개 적용 중`,
  filterSettings: "필터 설정",
  share: "공유",
  shareCopyUrl: "URL 복사",
  shareCopied: "URL 을 복사했습니다",
  shareCopyFailedTitle: "URL 복사 실패",
  shareCopyFailedHint: "클립보드 권한이 없습니다. 아래 URL 을 직접 복사하세요.",
  shareUrl: "공유 URL",
  presetLoading: "프리셋 불러오는 중",
  presetEmpty: "저장된 프리셋 없음",
  presetSave: "프리셋 저장",
  presetSaveTitle: "현재 상태 저장",
  presetName: "이름",
  presetScope: "범위",
  presetScopeUser: "나만",
  presetScopeShared: "공유",
  presetMakeDefault: "기본 프리셋으로 지정",
  presetClearDefault: "기본 지정 해제",
  presetApply: "적용",
  presetOverwrite: "현재 상태를 덮어쓰기",
  presetRename: "이름 변경",
  presetRenameTitle: "프리셋 이름 변경",
  presetRemove: "삭제",
  presetRemoveTitle: "프리셋 삭제",
  presetRemoveConfirm: (name) => `"${name}" 프리셋을 삭제할까요?`,
  presetDefaultBadge: "기본",
  presetSharedBadge: "공유",
  presetManage: (name) => `${name} 관리`,
  presetLoadFailed: "프리셋을 불러오지 못했습니다",

  textPlaceholder: "검색어",
  textLogicOr: "또는",
  textLogicAnd: "그리고",
  textLogicNot: "제외",
  textLogicMixed: "또는(∨) 과 그리고(∧) 는 섞을 수 없습니다",
  textLogicInvalid: (reason) => (reason ? `논리식 문법이 올바르지 않습니다 — ${reason}` : "논리식 문법이 올바르지 않습니다"),
  valuelessHint: "비어 있지 않은 값만",
  emptyOnlyHint: "비어 있는 값만",
  numberPlaceholder: "숫자",
  numberListPlaceholder: "번호 (쉼표로 구분)",
  rangeMin: "최소",
  rangeMax: "최대",
  selectPlaceholder: "선택",
  emptyOption: "(비어 있음)",
  valuePlaceholder: "값",

  periodAll: "전체 기간",
  periodToday: "오늘",
  periodYesterday: "어제",
  periodThisWeek: "이번 주",
  periodLastWeek: "지난 주",
  periodThisMonth: "이번 달",
  periodLastMonth: "지난 달",
  periodThisQuarter: "이번 분기",
  periodLastQuarter: "지난 분기",
  periodThisYear: "올해",
  periodLastYear: "작년",
  periodLast7days: "최근 7일",
  periodLast30days: "최근 30일",
  periodLast90days: "최근 90일",
  periodLast12months: "최근 12개월",
  dateUnitQuarter: "분기",
  dateQuarterLabel: (quarter) => `${quarter}분기`,
  dateMonthName: (month) => `${month}월`,
  dateMonthTitle: (year, month) => `${year}년 ${month}월`,
  dateWeekday: (day) => KO_WEEKDAYS[day] ?? "",
  datePrevMonth: "이전 달",
  dateNextMonth: "다음 달",
  datePrevYear: "이전 해",
  dateNextYear: "다음 해",
  datePrevYears: (count) => `이전 ${count}년`,
  dateNextYears: (count) => `다음 ${count}년`,
  dateHeaderSwitch: (title, next) => `${title} — 눌러서 ${KO_DATE_UNIT_NAMES[next]} 고르기`,
  dateCalendarButton: (fieldName) => `${fieldName ?? "날짜"} 달력`,

  relationIsNull: "값 없음",
  relationIsNotNull: "값 있음",
  relationChildColumn: "하위 컬럼",
  relationOperator: "조건 연산자",
  relationValue: "조건 값",
  relationRemoveCondition: "조건 삭제",
  relationAddCondition: "조건 추가 (그룹 안은 AND)",
  relationRemoveGroup: "조건 묶음 삭제",
  relationAddGroup: "조건 묶음 추가",
  linearTargetIdx: "대상 idx",
  linearSearching: "찾는 중…",
  linearNoResults: "검색 결과 없음",
  linearTarget: "대상",
  linearMatchAll: "모든 항목 충족",
  linearQuantityOp: "수량 비교",
  linearQuantity: "수량",
  linearRemoveTerm: "항목 삭제",
  linearAddTerm: "항목 추가",
  linearIgnoresQuantity: (operatorLabel) => `"${operatorLabel}" 는 수량을 보지 않습니다`,
  clearAll: "해제",
  groupingPlaceholder: "열을 드래그하여 그룹핑",
  groupRejected: "이 열은 그룹핑할 수 없습니다",
  groupDropReorder: "놓아서 순서 변경 · 바 밖에 놓으면 해제",
  groupDropAdd: "여기에 놓아 그룹 추가",
  groupingBar: "그룹 기준",
  groupMoveUpHint: "위로 (상위 계층)",
  groupMoveDownHint: "아래로 (하위 계층)",
  groupMoveUp: (name) => `${name} 상위로`,
  groupMoveDown: (name) => `${name} 하위로`,
  groupFirst: "열을 골라 묶기",
  groupAdd: "그룹 기준 추가",
  groupNoMoreColumns: "추가할 컬럼이 없습니다",
  aggregationNoColumns: "집계할 수 있는 컬럼이 없습니다",
  aggregationClientOnly: (fn) => `${fn} — 클라이언트 전용 (서버 집계 없음)`,
  aggregationChange: (fn) => `${fn} 변경`,
  columnsButton: "컬럼",
  columnVisibility: "컬럼 표시/숨김",
  showAllColumns: "전체 표시",
  hideAllColumns: "전체 숨김",
  showColumn: (name) => `${name} 표시`,
  sortNone: "정렬 없음",
  sortToggleHint: "클릭: 방향 전환",
  sortAdd: "정렬 추가",
  pivotTotal: "합계",
  pivotRowDepth: "행",
  pivotColumnDepth: "열",
  pivotAll: "전체",
  pivotAxisEmpty: "전체로 셉니다",
  pivotDrill: "자세히 보기",
  pivotDrillUp: "자세히 보기 끝내기",
  pivotRestorePosition: "이전 조회 위치로 복구",
  embedOpen: "원본에서 열기",
  pivotNoValue: "표시할 집계 값이 없습니다",
  pivotColumnsDropped: (n) => `열이 많아 ${n}개를 제외했습니다 — 상한을 올리거나 조건을 좁혀 주세요`,
  pivotConfigTitle: "피벗 설정",
  pivotConfigCollapse: "패널 접기",
  pivotConfigExpand: "피벗 설정 펼치기",
  pivotValues: "값",
  pivotHaving: "집계 조건",
  pivotApply: "적용",
  pivotAddTo: (section) => `${section} 추가`,
  pivotSwap: "행·열 바꾸기",
  pivotMoveUp: (name) => `${name} 위로`,
  pivotMoveDown: (name) => `${name} 아래로`,
  pivotRemove: (name) => `${name} 빼기`,
  pivotField: "필드",
  pivotTransform: "묶는 단위",
  pivotAgg: "집계",
  pivotOperator: "비교",
  pivotThreshold: "기준값",
  pivotNumberRequired: "숫자를 입력하세요",
  pivotPercentRange: "0보다 크고 100 이하인 수를 입력하세요",
  pivotColumnMissing: "결과에 없는 열",
  pivotCompare: "기간 비교",
  pivotCompareOff: "비교 안 함",
  pivotCompareModes: { month_diff: "전월 대비 차이", month_pct: "전월 대비 %", year_diff: "전년 대비 차이", year_pct: "전년 대비 %" },
  pivotOrder: "순서",
  pivotFilters: "데이터 필터",
  pivotFilterCount: (n) => `${n}개 적용`,
  pivotFilterApply: "필터 적용",
  pivotReset: "초기화",
  pivotRun: "실행",
  pivotRunning: "실행 중",
  pivotDirty: "실행하지 않은 변경이 있습니다",
  pivotSideBySide: "값 나란히",
  pivotBeforeHaving: "합계와 비율의 기준은 집계 조건을 적용하기 전 값입니다.",
  pivotUnit: "단위",
  pivotDecimals: "소수 자리",
  pivotRowSort: "정렬",
  pivotSortLabel: "행 이름",
  pivotSortDirection: "방향",
  pivotDirections: { asc: "오름차순", desc: "내림차순" },
  pivotByColumn: "열",
  pivotTopN: "표시 개수",
  pivotTop: "상위",
  pivotBottom: "하위",
  pivotLimitCount: "개수",
  pivotLimitValue: "기준",
  pivotLabelFilter: "이름",
  pivotContains: "포함",
  pivotStartsWith: "시작",
  pivotAddRatio: "계산 값",
  pivotNumerator: "분자",
  pivotDenominator: "분모",
  pivotRatioScope: "분모 기준",
  pivotRatioScopes: { cell: "같은 셀", row: "행 합계", column: "열 합계", grand: "총계" },
  pivotLayout: "표 모양",
  pivotLayoutRows: "행을 놓는 방법",
  pivotFullscreen: "전체 화면",
  pivotExitFullscreen: "전체 화면 닫기",
  pivotCompact: "한 열에 모으기",
  pivotTabular: "단계마다 열 나누기",
  pivotSubtotal: "소계 위치",
  pivotRowTotal: "행 총계",
  pivotColumnTotal: "열 총계",
  pivotPositions: { top: "소계 위", bottom: "소계 아래", off: "소계 끔" },
  pivotCsv: "CSV 내보내기",
  pivotExport: "내보내기",
  pivotExports: { csv: "CSV", xlsx: "Excel", print: "인쇄" },
  pivotExportCancel: "내보내기 취소",
  pivotExportFailed: "내보내지 못했습니다.",
  pivotExportNoFetch: "전체 결과 조회 함수를 연결하세요.",
  pivotExportDropped: "생략된 열이 있어 전체 결과를 출력할 수 없습니다.",
  pivotSelectCells: "셀 선택",
  pivotCopyCells: "선택 복사",
  pivotCopyFailed: "클립보드에 복사할 수 없습니다.",
  pivotCell: "집계 셀",
  pivotSourceRows: "원본 행",
  pivotDisplay: "표시 형식",
  pivotDisplayDefault: "기본",
  pivotDisplayCustom: "직접 입력",
  pivotNumberFormat: "숫자 서식",
  pivotCalculation: "추가 계산",
  pivotScale: "표시 배수",
  pivotConditions: {
    target: "조건 대상", by: "조건 기준", condition: "조건", operator: "조건 연산", input: "조건 입력", column: "기준 열",
    raw: "원래 값", rawHint: "표시 단위나 백분율로 바꾸기 전의 원래 값을 입력하세요.",
    stale: "조건이 바뀌었습니다. 취소한 뒤 다시 열어 주세요.", selectValue: "기준 값을 다시 선택하세요.",
    selectColumn: "기준 열을 다시 선택하세요.", search: "검색어를 입력하세요.", count: "개수는 1 이상의 정수로 입력하세요.",
    scope: (parent, child) => `${parent}별 ${child}`, name: field => `${field} 이름`,
    rank: (op, count) => `${op} ${count}개`, compare: (value, op) => `${value} ${op}`,
    beforeCalculation: metric => `추가 계산 전의 ${metric} 기준입니다.`,
  },
  pivotShowAs: "표시 방식",
  pivotShowAsModes: {
    value: "값 그대로", grand: "전체 대비 %", row: "행 대비 %", column: "열 대비 %",
    parent: "상위 그룹 대비 %", running: "누계", difference: "이전 대비 차이", rank: "순위",
  },
  pivotTransformNames: { ...TRANSFORM_LABELS, none: "그대로", date: "연-월-일" },
  pivotHavingOperators: { gte: "이상", gt: "초과", lte: "이하", lt: "미만", eq: "같음", ne: "다름" },
  pivotResult: "집계 결과",
  pivotValuePick: "집계값",
  pivotView: "보기",
  pivotViewTable: "표",
  pivotViewChart: "차트",
  pivotChartType: "차트 종류",
  pivotChartMarks: {
    auto: "자동", bar: "막대", stackedBar: "누적 막대", groupedBar: "묶은 막대",
    line: "선", area: "면적", stackedArea: "누적 면적", heatmap: "히트맵",
  },
  pivotChartSwap: "가로축과 색 바꾸기",
  pivotChartAxis: "가로",
  pivotChartColor: "색",
  pivotChartNoteStackedNotAdditive: "이 값은 더할 수 없어 누적 높이를 합계로 읽을 수 없습니다",
  pivotChartMultipleBars: "계열이 여럿이라 각 값을 묶은 막대처럼 나란히 표시합니다",
  pivotChartNoteStackedOrdered: "기간 · 구간은 쌓기보다 나란히 견주는 편이 좋습니다",
  pivotChart: "피벗 차트",
  pivotChartEmpty: "그릴 값이 없습니다",
  pivotChartHeatmap: "갈래가 많아 차트 대신 표의 칸 색칠로 보여 줍니다",
  pivotChartFolded: (n) => `작은 갈래 ${n}개는 기타로 접었습니다`,
  pivotChartOmitted: (n) => `작은 갈래 ${n}개는 합산할 수 없어 차트에서 제외했습니다`,
  pivotChartOther: "기타",
  pivotChartNoteNotAdditive: "이 값은 더할 수 없어 쌓지 않고 나란히 그립니다",
  pivotChartNoteOrdered: "색이 순서 있는 갈래(기간 · 구간)라 쌓지 않고 견주어 그립니다",
  virtualColumnAdd: "식 열 추가",
  virtualColumnEdit: "식 열 편집",
  virtualColumnName: "이름",
  virtualColumnNamePlaceholder: "예: 할인액",
  virtualColumnNameInput: "식 열 이름",
  virtualColumnFormula: "수식",
  virtualColumnFormulaInput: "수식 입력",
  virtualColumnFormulaPlaceholder: "아래 필드와 연산자를 클릭하거나 직접 입력하세요",
  virtualColumnFormulaHint: "사칙연산 · 괄호 · 숫자 · EXTRACT('year', 날짜)",
  virtualColumnTemplateHint: "문자열 템플릿 — {필드} 참조가 하나 이상 필요합니다. 예: {customer} / {channel}",
  virtualColumnPreview: "미리보기",
  virtualColumnOperators: "연산자",
  virtualColumnOperator: (op) => `연산자 ${op}`,
  virtualColumnOpAdd: "더하기",
  virtualColumnOpSubtract: "빼기",
  virtualColumnOpMultiply: "곱하기",
  virtualColumnOpDivide: "나누기",
  virtualColumnOpOpenParen: "여는 괄호",
  virtualColumnOpCloseParen: "닫는 괄호",
  virtualColumnFields: "필드 (클릭하여 수식에 삽입)",
  virtualColumnResultType: "결과 타입",
  virtualColumnTypeNumber: "숫자",
  virtualColumnTypeString: "문자열",
  virtualColumnTypeBoolean: "참/거짓",
  virtualColumnSave: "수정",
  virtualColumnCreate: "추가",
  virtualColumnEditButton: "편집",
  virtualColumnRemoveButton: "삭제",
  virtualColumnEditOf: (name) => `${name} 편집`,
  virtualColumnRemoveOf: (name) => `${name} 삭제`,
  virtualColumnOperatorOf: (name) => `${name} 연산자`,
  virtualColumnFilterOf: (name) => `${name} 필터`,
  virtualColumnFilterPlaceholder: "필터 값 입력",
  virtualColumnNameRequired: "이름을 입력하세요.",
  virtualColumnTooMany: (max) => `식 열은 최대 ${max}개까지 만들 수 있습니다.`,
  virtualColumnMissingSlot: (key) => `'${key}' 슬롯이 없습니다.`,
  virtualColumnExpressionError: formatExpressionError,
};

/** 상대 기간 토큰(`PERIOD_TOKENS`) → 그 문구의 키 — `inPeriod` 선택지와 범위 달력의 지름길 칩이 같이 쓴다 */
const PERIOD_LABEL_KEYS: Record<string, keyof KokoUiLabels> = {
  today: "periodToday", yesterday: "periodYesterday",
  thisWeek: "periodThisWeek", lastWeek: "periodLastWeek",
  thisMonth: "periodThisMonth", lastMonth: "periodLastMonth",
  thisQuarter: "periodThisQuarter", lastQuarter: "periodLastQuarter",
  thisYear: "periodThisYear", lastYear: "periodLastYear",
  last7days: "periodLast7days", last30days: "periodLast30days",
  last90days: "periodLast90days", last12months: "periodLast12months",
};

/** 상대 기간 토큰의 문구 — 앱이 더한 기간은 `periodNames` 의 이름, 모르는 토큰은 토큰 그대로
 * @param ui - 문구를 읽을 UI 라벨.
 * @param token - `PERIODS` 의 키(`"thisMonth"` 등).
 */
export function periodLabel(ui: Partial<KokoUiLabels>, token: string): string {
  const named = ui.periodNames?.[token];
  if (named) return named;
  const key = PERIOD_LABEL_KEYS[token];
  const label = key ? ui[key] : undefined;
  return typeof label === "string" ? label : token;
}

/** 1.1 · 1.2 · 1.8 에 더한 문구 — 앱이 1.0 에서 만든 묶음에는 없을 수 있어 `KokoUiLabels` 에서는 빼도 된다 */
const ADDED_UI_KEYS = [
  "pivotDisplay", "pivotDisplayDefault", "pivotDisplayCustom", "pivotNumberFormat", "pivotCalculation", "pivotScale", "pivotConditions",
  "loadedRows", "loadMoreRows", "loadMoreFailed", "allRowsLoaded",
  "exportPage", "exportAll", "exportFailed", "bucketLabel", "pivotDrillUp", "pivotRestorePosition", "pivotChartOmitted",
] as const;
type ResolvedUiLabels = KokoUiLabels & Required<Pick<KokoUiLabels, (typeof ADDED_UI_KEYS)[number]>>;

/** 기본 문구와 합쳐 빈 곳이 없는 라벨 묶음 — `useTableLabels()` 가 돌려준다 */
export interface ResolvedTableLabels extends KokoTableLabels {
  /** 표 UI 전체의 문구. */
  ui: ResolvedUiLabels;
}

/** 해석된 라벨 — Provider 가 기본값과 병합해 내려준다 */
export interface KokoTableLabels {
  /** 연산자 ID별 표시 문구. */
  operators: Partial<Record<FilterOperator, string>>;
  /** 집계 함수별 표시 이름. */
  aggregations: Record<AggFnKey, string>;
  /** 집계 함수별 짧은 표시 이름. */
  aggregationsShort: Record<AggFnKey, string>;
  /** 표 UI 전체의 문구. */
  ui: KokoUiLabels;
}

/** Provider 에 넘기는 부분 덮어쓰기 */
export interface KokoTableLabelsInput {
  /** 덮어쓸 연산자 표시 문구. */
  operators?: Partial<Record<FilterOperator, string>>;
  /** 덮어쓸 집계 함수 표시 이름. */
  aggregations?: Partial<Record<AggFnKey, string>>;
  /** 덮어쓸 집계 함수 짧은 이름. */
  aggregationsShort?: Partial<Record<AggFnKey, string>>;
  /** 덮어쓸 표 UI 문구. */
  ui?: Partial<KokoUiLabels>;
}

/** 기본 한국어 라벨 묶음 — 연산자·집계(긴·짧은 이름)·UI 문구다. Provider 가 없을 때 쓰이고 `labels` 입력이 이 위에 병합된다. */
export const DEFAULT_LABELS: KokoTableLabels = {
  operators: OPERATOR_LABELS,
  aggregations: AGG_LABELS,
  aggregationsShort: AGG_SHORT_LABELS,
  ui: DEFAULT_UI_LABELS,
};

const isResolved = (labels: KokoTableLabels): labels is ResolvedTableLabels => ADDED_UI_KEYS.every((key) => labels.ui[key] !== undefined);

/** 라벨 묶음 위에 부분 덮어쓰기를 병합한다 — `operators`·`aggregations`·`aggregationsShort`·`ui` 마다 준 키만 바뀐다. 묶음에 빠진 새 문구는 기본 문구로 채운다. */
export function mergeLabels(base: KokoTableLabels, input?: KokoTableLabelsInput): ResolvedTableLabels {
  if (!input && isResolved(base)) return base;
  const ui: KokoUiLabels = { ...base.ui, ...input?.ui };
  const added = Object.fromEntries(ADDED_UI_KEYS.map((key) => [key, ui[key] ?? DEFAULT_UI_LABELS[key]]));
  return {
    operators: { ...base.operators, ...input?.operators },
    aggregations: { ...base.aggregations, ...input?.aggregations } as Record<AggFnKey, string>,
    aggregationsShort: { ...base.aggregationsShort, ...input?.aggregationsShort } as Record<AggFnKey, string>,
    ui: { ...ui, ...added } as ResolvedUiLabels,
  };
}

/**
 * 연산자 라벨 — `labels` 를 주면 그것을, 없으면 기본 한국어 표를 본다.
 * 목록 필터의 `between` 은 숫자 · 날짜와 달리 양끝을 포함하므로(서버와 같은 규칙) `variant` 가 목록이면 '범위' 로 부른다.
 * @param operator - 이름을 붙일 연산자.
 * @param labels - 표시 문구를 재정의하는 라벨 묶음.
 * @param variant - 필드의 입력 종류. 모르면 비운다.
 */
export function operatorLabel(operator: FilterOperator, labels?: Partial<Record<FilterOperator, string>>, variant?: FilterVariant): string {
  const name = operator === "between" && (variant === "select" || variant === "multiSelect") ? "betweenInclusive" : operator;
  return (labels ?? OPERATOR_LABELS)[name] ?? name;
}

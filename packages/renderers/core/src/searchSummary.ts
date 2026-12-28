/**
 * 검색 상태 요약 — `FilterStatusContent` 가 그리는 표의 **순수 데이터**.
 *
 * 필터 값은 다음 규칙으로 표시한다
 * (빈 값 "(없음)", 날짜는 `YYYY-MM-DD`, 배열은 쉼표, 관계 필터는 컬럼별 값 묶음 또는
 * "N개 그룹"). 값 문구 자체는 core 로 옮겼다 — 컬럼에 필터 kind 가 있으면
 * `kind.operators[op].describe`, 없으면 `describeFilterValue` 의 일반 규칙(값 모양 추정).
 * JSX 가 없으므로 모달 밖(툴팁·로그) 에서도 쓴다.
 */
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { groupedFilterLabels } from "../../../core/src/columns/labels";
import { localizeOptions, type OptionLabels } from "../../../core/src/columns/optionLabels";
import { describeColumns, type ColumnDescription } from "../../../core/src/addons/describeColumns";
import { filterKindMap } from "../../../core/src/filters/codec";
import { DEFAULT_DESCRIBE_LABELS, describeFilter } from "../../../core/src/filters/describe";
import type { TableColumnDefs } from "../../../core/src/types/column";
import type { AnyFilterKind, FilterDescribeLabels } from "../../../core/src/filters/filterKind";
import { isValuelessOperator, type FilterOperator } from "../../../core/src/filters/operators";
import type { SearchState } from "../../../core/src/state/search";
import { isUnsetFilterValue } from "../../../core/src/utils/getValue";
import { PERIODS } from "../../../core/src/filters/date";
import { operatorLabel, periodLabel } from "./labels";
import { DEFAULT_UI_LABELS, type KokoUiLabels } from "./labels";

/** 빈 값을 보일 때 쓰는 기본 문구 — 한국어 기본은 "(없음)" 이다. */
export const EMPTY_VALUE_TEXT = DEFAULT_DESCRIBE_LABELS.empty;

/** 조건 한 줄의 적용 상태 — 적용된 값(params)과 고치는 중인 값(draft)을 견준 결과다. */
export type ConditionStatus =
  /** params 와 draft 가 같다 */
  | "applied"
  /** 적용됐지만 draft 에서 값·연산자가 바뀌었다 */
  | "changed"
  /** draft 에만 있다 (아직 적용 안 됨) */
  | "added"
  /** params 에는 있는데 draft 에서 지워졌다 */
  | "removed";

/** 검색 조건 한 줄의 요약 — 컬럼 헤더·연산자 문구·값 문구와 draft 와의 차이를 담는다. */
export interface ConditionSummary {
  /** 조건에 해당하는 열 ID. */
  id: string;
  /** 조건의 열 표시 이름. */
  header: string;
  /** 적용된 연산자 (draft 에만 있는 항목은 draft 연산자) */
  operator: FilterOperator;
  /** 적용된 연산자의 표시 이름. */
  operatorLabel: string;
  /** 적용된 값의 표시 문자열 */
  value: string;
  /** 초안과 비교한 조건의 추가·변경·삭제 상태. */
  status: ConditionStatus;
  /** status 가 applied 가 아닐 때 draft 쪽 연산자·값 */
  draftOperator?: FilterOperator;
  /** 초안 연산자의 표시 이름. */
  draftOperatorLabel?: string;
  /** 초안 값의 요약 문자열. */
  draftValue?: string;
}

/** 정렬 한 줄의 요약 — 컬럼 헤더·방향과 "거래처 오름차순" 같은 문구를 담는다. */
export interface SortSummary {
  /** 항목을 구분하는 ID. */
  id: string;
  /** 열 머리글. */
  header: string;
  /** true이면 내림차순, false이면 오름차순. */
  desc: boolean;
  /** "거래처 오름차순" */
  label: string;
}

/** `summarizeSearch` 의 결과 — 조건·전역검색·정렬·그룹핑·페이지와 적용/미적용 수를 담는다. */
export interface SearchSummary {
  /** 열 필터 조건의 요약 목록. */
  conditions: ConditionSummary[];
  /** 적용된 검색어·초안과 변경 여부. */
  globalFilter: { value: string; draftValue: string; pending: boolean };
  /** 정렬 조건의 표시 요약. */
  sorting: SortSummary[];
  /** 그룹핑 컬럼 헤더 */
  grouping: string[];
  /** 적용된 쪽 번호와 쪽당 행 수. */
  pagination: { pageIndex: number; pageSize: number };
  /** 적용 중인(값이 있는) 조건 수 — 전역검색 포함 */
  appliedCount: number;
  /** draft 와 다른 항목 수 (전역검색 포함) */
  pendingCount: number;
}

/** `formatConditionValue` 의 옵션 — 연산자·컬럼 설명·필터 kind·문구 묶음으로 값 문구를 정한다. */
export interface FormatConditionValueOptions {
  /** 필터 값을 비교할 연산자. */
  operator?: FilterOperator;
  /** 선택지·관계 필드의 표시 이름을 구할 열 정보. */
  column?: Pick<ColumnDescription, "variant" | "selectOptions" | "relationColumns">;
  /** 컬럼의 필터 kind — 있으면 `operators[op].describe` 가 문구를 정한다 */
  kind?: AnyFilterKind;
  /** 배열 값이 이보다 길면 앞부분만 보이고 "외 N개" (기본 5) */
  maxListItems?: number;
  /** 문구 묶음 (기본 한국어 `DEFAULT_DESCRIBE_LABELS`) */
  labels?: FilterDescribeLabels;
}

/**
 * 필터 값 하나를 사람이 읽는 문자열로.
 *
 * kind 가 있으면 kind 의 `describe`(값 없는 연산자·빈 값은 공통 처리), 없으면 값 모양으로
 * 추정하는 core `describeFilterValue` 의 일반 규칙:
 * - 값 없는 연산자(`empty`/`hasChild` …) → `-`
 * - 선택지가 있으면 값 대신 라벨
 * - 두 원소 범위(숫자·날짜) → `a ~ b`, 그 외 배열은 쉼표
 * - 관계(`groups`)/선형(`terms`) 은 요약 문구
 *
 * @param value - 조건 요약에 표시할 필터 값.
 */
export function formatConditionValue(value: unknown, options: FormatConditionValueOptions = {}): string {
  const { operator, column, kind, maxListItems = 5, labels } = options;
  return describeFilter(kind, operator, value, {
    operator,
    variant: column?.variant,
    options: column?.selectOptions,
    relationColumns: column?.relationColumns,
    maxListItems,
    labels,
  });
}

/** 조건이 실제로 걸려 있는가 — 값이 있거나 값 없는 연산자다
 * @param value - 연산자와 함께 활성 조건인지 검사할 값.
 */
export function isActiveCondition(value: unknown, operator?: FilterOperator): boolean {
  if (operator && isValuelessOperator(operator)) return true;
  return !isUnsetFilterValue(value);
}

/**
 * 적용 중인 조건 수 — 값이 있는 컬럼 필터 + 전역검색.
 * 트리거 버튼 배지와 접힌 패널 요약이 같은 수를 보여야 하므로 한 곳에 둔다.
 *
 * @param state - 활성 열 필터와 전체 검색어를 셀 검색 상태.
 * @param operators - 사용할 필터 연산자 목록 또는 연산자 정의.
 */
export function countActiveConditions(
  state: Pick<SearchState, "columnFilters" | "globalFilter" | "columnFilterFns">,
  operators?: Readonly<Record<string, FilterOperator>>,
): number {
  const ops = operators ?? state.columnFilterFns;
  const filters = state.columnFilters.filter((f) => f && isActiveCondition(f.value, ops[f.id])).length;
  return filters + (state.globalFilter ? 1 : 0);
}

/** `summarizeSearch` 의 옵션 — 컬럼 정의와 적용된 검색 상태(`params`), 비교할 `draft`, 문구 묶음을 받는다. */
export interface SummarizeSearchOptions<T extends RowData> {
  /** 표의 열 정의 목록. */
  columns: TableColumnDefs<T>;
  /** 요약할 적용 검색 조건. */
  params: SearchState;
  /** 주면 params 와 비교해 미적용 항목을 표시한다 */
  draft?: SearchState;
  /** 컬럼 기본값이 덧대진 연산자 맵 (`search.operators`). 없으면 `params.columnFilterFns` */
  operators?: Readonly<Record<string, FilterOperator>>;
  /** 초안 연산자 재정의 맵. */
  draftOperators?: Readonly<Record<string, FilterOperator>>;
  /** 값이 비어 있는 항목도 표에 남긴다 (기본 false) */
  includeInactive?: boolean;
  /** 값 문구 묶음 — Provider 라벨을 넘길 때 (기본 한국어) */
  labels?: FilterDescribeLabels;
  /** 코어가 써넣은 선택지("참"·"거짓"·"전체")의 문구 — Provider `labels.ui` 를 넘길 때 (기본 한국어) */
  optionLabels?: Partial<OptionLabels>;
  /** 정렬 요약 문구 — Provider `labels.ui` 를 넘길 때 (기본 한국어 `DEFAULT_UI_LABELS`) */
  uiLabels?: Pick<KokoUiLabels, "sortSummary">;
}

/** Provider 문구로 kind `describe` 의 문구 묶음을 만든다 — 적용 조건 창이 값까지 같은 말로 보이게 */
export function describeLabelsFromUi(
  ui: Pick<KokoUiLabels, "valueNone" | "valueYes" | "valueNo" | "summaryMore" | "relationGroupsSummary" | "matchAll" | "matchAny"> & Partial<KokoUiLabels>,
  operators?: Partial<Record<string, string>>,
): FilterDescribeLabels {
  return {
    ...DEFAULT_DESCRIBE_LABELS,
    empty: ui.valueNone,
    yes: ui.valueYes,
    no: ui.valueNo,
    more: ui.summaryMore,
    relationGroups: ui.relationGroupsSummary,
    matchAll: ui.matchAll,
    matchAny: ui.matchAny,
    operators,
    periods: Object.fromEntries(Object.keys(PERIODS).map((token) => [token, periodLabel(ui, token)])),
  };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** `search.params`(+`draft`) 를 표 데이터로 요약한다 */
export function summarizeSearch<T extends RowData>(options: SummarizeSearchOptions<T>): SearchSummary {
  return summarizeLabeledSearch(options, groupedFilterLabels(options.columns));
}

/**
 * `summarizeSearch` 의 본체 — 조건의 열 이름을 필터 칸과 같은 이름표로 적는다. 글자가 아닌 이름표는 열 이름으로 적는다.
 * @param filterLabels - 묶음 안 열의 이름표(`groupedFilterLabels`).
 */
export function summarizeLabeledSearch<T extends RowData>(
  options: SummarizeSearchOptions<T>, filterLabels: ReadonlyMap<string, ReactNode>,
): SearchSummary {
  const { columns, params, draft, includeInactive = false, labels, optionLabels, uiLabels = DEFAULT_UI_LABELS } = options;
  const emptyText = labels?.empty ?? EMPTY_VALUE_TEXT;
  const operators = options.operators ?? params.columnFilterFns;
  const draftOperators = options.draftOperators ?? draft?.columnFilterFns ?? operators;
  const described = new Map(describeColumns(columns).map((c) => [
    c.id, c.selectOptions ? { ...c, selectOptions: localizeOptions(c.selectOptions, optionLabels) } : c,
  ]));
  const kinds = filterKindMap(columns);
  const headerOf = (id: string) => described.get(id)?.header ?? id;
  const operatorOf = (id: string, map: Readonly<Record<string, FilterOperator>>): FilterOperator =>
    map[id] ?? described.get(id)?.defaultOperator ?? "fuzzy";

  const appliedById = new Map(params.columnFilters.filter(Boolean).map((f) => [f.id, f]));
  const draftById = new Map((draft?.columnFilters ?? []).filter(Boolean).map((f) => [f.id, f]));
  const ids = Array.from(new Set([...appliedById.keys(), ...draftById.keys()]));

  const conditions: ConditionSummary[] = [];
  for (const id of ids) {
    const column = described.get(id);
    const applied = appliedById.get(id);
    const inDraft = draftById.get(id);
    const appliedOperator = operatorOf(id, operators);
    const draftOperator = operatorOf(id, draftOperators);
    const appliedActive = applied ? isActiveCondition(applied.value, appliedOperator) : false;
    const draftActive = draft ? (inDraft ? isActiveCondition(inDraft.value, draftOperator) : false) : appliedActive;

    if (!appliedActive && !draftActive && !includeInactive) continue;

    let status: ConditionStatus = "applied";
    if (draft) {
      if (appliedActive && !draftActive) status = "removed";
      else if (!appliedActive && draftActive) status = "added";
      else if (!sameJson(applied?.value, inDraft?.value) || appliedOperator !== draftOperator) status = "changed";
    }

    const format = (value: unknown, operator: FilterOperator) =>
      formatConditionValue(value, { operator, column, kind: kinds.get(id), labels });

    const label = filterLabels.get(id);
    const summary: ConditionSummary = {
      id,
      header: typeof label === "string" ? label : headerOf(id),
      operator: status === "added" ? draftOperator : appliedOperator,
      operatorLabel: operatorLabel(status === "added" ? draftOperator : appliedOperator, labels?.operators, column?.variant),
      value: status === "added" ? emptyText : format(applied?.value, appliedOperator),
      status,
    };
    if (status !== "applied") {
      summary.draftOperator = draftOperator;
      summary.draftOperatorLabel = operatorLabel(draftOperator, labels?.operators, column?.variant);
      summary.draftValue = status === "removed" ? emptyText : format(inDraft?.value, draftOperator);
    }
    conditions.push(summary);
  }

  const globalValue = params.globalFilter ?? "";
  const globalDraft = draft ? draft.globalFilter ?? "" : globalValue;
  const globalPending = globalDraft !== globalValue;

  const sorting: SortSummary[] = params.sorting.map((s) => ({
    id: s.id,
    header: headerOf(s.id),
    desc: !!s.desc,
    label: uiLabels.sortSummary(headerOf(s.id), !!s.desc),
  }));

  return {
    conditions,
    globalFilter: { value: globalValue, draftValue: globalDraft, pending: globalPending },
    sorting,
    grouping: (params.grouping ?? []).map(headerOf),
    pagination: { pageIndex: params.pagination.pageIndex, pageSize: params.pagination.pageSize },
    appliedCount: countActiveConditions(params, operators),
    pendingCount: conditions.filter((c) => c.status !== "applied").length + (globalPending ? 1 : 0),
  };
}

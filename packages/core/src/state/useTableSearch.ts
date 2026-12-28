import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { FilterOperator } from "../filters/operators";
import type { ColumnFilterEntry, SortEntry, TableRequest } from "../contract";
import type { SearchState, SearchStatePatch, TableSearch, TableSearchOptions } from "./search";
import type { TableColumnDefs } from "../types/column";
import { flattenColumnDefs } from "../columns/read";
import { columnKey, deriveOperators } from "../filters/deriveOperators";
import { filterKindMap } from "../filters/codec";
import { normalizeFilters, requestFilterOperators, toRequestFilters } from "../filters/request";
import { useGlobalFilter } from "../filters/useGlobalFilter";
import { defaultGlobalFilterFields } from "../filters/applyGlobalFilter";
import { normalizeSearchText } from "../utils/compare";
import { MOVE_PAGE, usePagination, type MovePage } from "../pagination/usePagination";
import { useColumnFilters } from "../filters/useColumnFilters";
import { useColumnLoads } from "../hooks/useColumnLoads";
import { expandSorting } from "../sorting/expandSorting";
import { deriveAggregation } from "../grouping/aggregate";
import { isGroupingTransform, type GroupingTransform } from "../grouping/transforms";
import { groupCascadeOf, groupTransformOf } from "../columns/read";
import { cascadeGroupLabels, cascadeGroupLevels, cascadeLeafAmbiguous, expandCascadeGrouping, type CascadeGrouping } from "../grouping/cascade";
import { createLabelResolver, FILTER_LABELS, groupedFilterLabels } from "../columns/labels";
import { defaultPagination, getTableDefaults } from "../defaults";
import { applySearchStatePatch } from "./searchStatePatch";

function baseState(): SearchState {
  return {
    columnFilters: [],
    columnFilterFns: {},
    globalFilter: "",
    pagination: defaultPagination(),
    sorting: [],
  };
}

/** 표 조립 안쪽의 옵션 — `initial.columnFilters` 가 주소에 적힌 목록이다(빈 목록도). 지운 처음 값을 되살리지 않는다. 공개하지 않는다 */
export const FILTERS_FROM_URL: unique symbol = Symbol("kokotable.filtersFromUrl");

/** 표 조립 안쪽의 옵션 — 머리만 묶은 선언(`tableOptions.columns`). 이름표에만 쓰고 조건 · 요청에는 쓰지 않는다. 공개하지 않는다 */
export const LABEL_COLUMNS: unique symbol = Symbol("kokotable.labelColumns");

/** 표 조립 안쪽의 함수 — 처음 상태를 다시 정하고 거기서 시작한다. 서버가 그린 화면을 이어받은 뒤 주소의 조건을 건다. 공개하지 않는다 */
export const RESTART: unique symbol = Symbol("kokotable.restart");
export type Restart = (initial: Partial<SearchState> | undefined, filtersFromUrl: boolean) => void;

/** 이름표가 그대로면 앞의 것을 돌려준다 — 묶음 선언을 렌더마다 새로 써도 검색 상태가 새 참조가 되지 않게 */
export function useFilterLabels<T extends RowData>(columns: TableColumnDefs<T>, declared: TableColumnDefs<T> | undefined): ReadonlyMap<string, ReactNode> {
  const labels = useMemo(() => groupedFilterLabels(columns, declared), [columns, declared]);
  const kept = useRef(labels);
  const prev = kept.current;
  if (labels.size !== prev.size || [...labels].some(([id, label]) => prev.get(id) !== label)) kept.current = labels;
  return kept.current;
}

/**
 * 초기 상태.
 *
 * 연산자는 **컬럼 선언에서 그대로 읽어** 처음부터 채운다. 원본은 이걸 effect 로
 * 뒤늦게 채우느라(`useFilterFnsInit`) 그동안 첫 조회를 `filterFnsReady` 로 막아야
 * 했는데, 컬럼 정의는 렌더 시점에 이미 존재하므로 기다릴 이유가 없다.
 */
function initialState<T extends RowData>(
  columns: TableColumnDefs<T>,
  initial?: Partial<SearchState>,
  initialOperators?: Record<string, FilterOperator>,
  filtersFromUrl = false,
): SearchState {
  const given = initial?.columnFilters ?? [];
  // 컬럼의 `filter.defaultValue` 가 처음 값이다 — 표의 `initial` 이 같은 열을 주면 그쪽이 이긴다
  const givenIds = new Set(given.map((f) => f?.id));
  const defaults: ColumnFilterEntry[] = [];
  for (const column of flattenColumnDefs(columns)) {
    const id = columnKey(column);
    const value = (column.filter as { defaultValue?: unknown } | undefined)?.defaultValue;
    // 앱이 필터를 끈 열의 조건은 주소에서 읽지 않으므로, 주소에 없어도 지운 것이 아니다
    if (filtersFromUrl && (column as { enableColumnFilter?: boolean }).enableColumnFilter !== false) continue;
    if (id && value !== undefined && !givenIds.has(id)) defaults.push({ id, value });
  }
  return {
    ...baseState(),
    ...initial,
    columnFilterFns: {
      ...deriveOperators(columns),
      ...initialOperators,
      ...initial?.columnFilterFns,
    },
    // 참조 공유를 끊는다 — 날짜 범위처럼 배열 값을 제자리에서 바꾸는 입력이
    // 초기값까지 함께 바꾸면 reset() 이 돌아갈 곳을 잃는다.
    columnFilters: [...given, ...defaults].map((f) => ({
      ...f,
      value: Array.isArray(f.value) ? [...f.value] : f.value,
    })),
    sorting: [...(initial?.sorting ?? [])],
    pagination: { ...(initial?.pagination ?? defaultPagination()) },
  };
}

/** 부분 상태 병합 — `columnFilterFns` 만 얕게 합친다 */
function mergeState(base: SearchState, partial: Partial<SearchState>): SearchState {
  const next: SearchState = { ...base, ...partial };
  if (partial.columnFilterFns) {
    next.columnFilterFns = { ...base.columnFilterFns, ...partial.columnFilterFns };
  }
  return next;
}

/** 무한 스크롤은 묶지 않은 동안 쪽 번호가 없다 — 링크 · 프리셋 · 되살린 상태에 든 번호를 상태에 넣기 전에 지운다 */
function fromFirstPage(state: SearchState): SearchState {
  if (state.grouping?.length || !state.pagination?.pageIndex) return state;
  return { ...state, pagination: { ...state.pagination, pageIndex: 0 } };
}

/**
 * 1층 — 검색 상태. **테이블 인스턴스를 만들지 않는다.**
 *
 * 반환값이 `FilterSource` 를 만족하므로 필터 패널이 테이블 없이 바로 붙는다.
 * 페이지네이션 UI 는 총 건수가 필요하므로 `paginationSource(search, data)` 로
 * 2층과 합쳐 넘긴다.
 */
export function useTableSearch<T extends RowData>(
  options: TableSearchOptions<T>,
): TableSearch<T> {
  const {
    columns, initial, initialOperators, onApply,
    searchMode = getTableDefaults().searchMode,
    debounceMs: debounceOption,
    globalFilterApplyOnChange = searchMode === "auto",
    alwaysSendAggregation = false,
    globalFilterFields,
    infinite = false,
  } = useColumnLoads(options)[0];
  // auto 모드는 앱 기본 debounce(300ms) 를, button 모드의 `apply: "instant"` 컬럼(클릭형)은 즉시(0) 를 기본으로 한다
  const debounceMs = debounceOption ?? (searchMode === "auto" ? getTableDefaults().debounceMs : 0);

  const filtersFromUrl = (options as { [FILTERS_FROM_URL]?: boolean })[FILTERS_FROM_URL];
  const firstState = (given: Partial<SearchState> | undefined, fromUrl: boolean | undefined): SearchState => {
    const state = initialState(columns, given, initialOperators, fromUrl);
    return infinite ? fromFirstPage(state) : state;
  };
  const initialRef = useRef<SearchState>(null as unknown as SearchState);
  if (initialRef.current === null) initialRef.current = firstState(initial, filtersFromUrl);
  const infiniteRef = useRef(infinite);
  infiniteRef.current = infinite;

  const [draft, setDraftState] = useState<SearchState>(() =>
    initialState(columns, initialRef.current, undefined, filtersFromUrl),
  );
  const [params, setParamsState] = useState<SearchState>(() => initialRef.current);

  // 같은 이벤트 핸들러 안에서 setDraft 직후 apply() 를 불러도 최신 값을 보게 한다
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // 정렬·페이지처럼 draft 를 거치지 않는 조작이 **적용된 값** 위에서 일어나게 한다
  const paramsRef = useRef(params);
  paramsRef.current = params;

  /**
   * 컬럼에서 파생된 기본 연산자. 상태 밑에 깔아 두는 이유는 컬럼이 나중에
   * 추가돼도 그 컬럼만 연산자가 비지 않게 하기 위해서다.
   */
  const derived = useMemo(() => deriveOperators(columns), [columns]);

  const operators = useMemo(
    () => ({ ...derived, ...params.columnFilterFns }),
    [derived, params.columnFilterFns],
  );
  const draftOperators = useMemo(
    () => ({ ...derived, ...draft.columnFilterFns }),
    [derived, draft.columnFilterFns],
  );

  /** 컬럼 id → 필터 kind (kind 를 선언한 컬럼만). 요청 조립·미입력 판정의 근거 */
  const kindsById = useMemo(() => filterKindMap(columns), [columns]);

  /**
   * 다음 draft 를 **호출 시점에 즉시** 계산해 ref 와 state 에 함께 넣는다.
   *
   * 원본은 updater 안에서 ref 를 갱신했는데, React 는 updater 를 지연 실행할 수
   * 있어(eager state 최적화는 큐가 비어 있을 때만 걸린다) 같은 핸들러에서
   * `setFilter()` 직후 `apply()` 를 부르면 ref 가 낡은 값을 들고 있었다.
   */
  const setDraft = useCallback(
    (updater: SearchState | ((prev: SearchState) => SearchState)) => {
      const next = typeof updater === "function" ? updater(draftRef.current) : updater;
      draftRef.current = next;
      setDraftState(next);
    },
    [],
  );

  const setParams = useCallback((given: SearchState) => {
    const next = infiniteRef.current ? fromFirstPage(given) : given;
    draftRef.current = next;
    setDraftState(next);
    paramsRef.current = next;
    setParamsState(next);
  }, []);

  const patchParams = useCallback(
    (partial: Partial<SearchState>) => setParams(mergeState(paramsRef.current, partial)),
    [setParams],
  );

  const patchDraft = useCallback(
    (partial: Partial<SearchState>) => setDraft((prev) => mergeState(prev, partial)),
    [setDraft],
  );

  /**
   * 즉시 반영 조작(정렬·페이지·그룹) — **적용된 params 위에** 해당 필드만 갱신한다.
   *
   * draft 위에 얹으면 미적용 필터·연산자·전역검색이 정렬 클릭에 딸려 나간다
   * (기존 구현과 koko 모두 있던 결함). draft 는 유지하되 같은 필드는 같은 값으로
   * 맞춰 두어 isDirty 가 정렬·페이지 때문에 튀지 않게 한다.
   */
  const setImmediate = useCallback((partial: Partial<SearchState>) => {
    const nextParams = { ...paramsRef.current, ...partial };
    paramsRef.current = nextParams;
    setParamsState(nextParams);
    const nextDraft = { ...draftRef.current, ...partial };
    draftRef.current = nextDraft;
    setDraftState(nextDraft);
  }, []);

  const patchImmediate = useCallback(
    (partial: SearchStatePatch | ((state: SearchState) => SearchStatePatch)) => {
      const patch = (state: SearchState) =>
        applySearchStatePatch(state, typeof partial === "function" ? partial(state) : partial);
      const nextParams = patch(paramsRef.current);
      paramsRef.current = nextParams;
      setParamsState(nextParams);
      const nextDraft = patch(draftRef.current);
      draftRef.current = nextDraft;
      setDraftState(nextDraft);
    },
    [],
  );

  const movePage = useCallback<MovePage>((from, to) => {
    const move = (state: SearchState) => (from.includes(state.pagination) ? { ...state, pagination: to } : state);
    paramsRef.current = move(paramsRef.current);
    draftRef.current = move(draftRef.current);
    // 뒤로 미룬 조작(`startTransition`)이 끼어 있으면 그 위에 다시 얹는다
    setParamsState(move);
    setDraftState(move);
  }, []);

  // onApply 는 렌더마다 새 함수일 수 있다 — 타이머 콜백이 최신 것을 보게 ref 로 읽는다
  const onApplyRef = useRef(onApply);
  onApplyRef.current = onApply;

  /** 즉시 적용 — 타이머와 무관한 본체 */
  const applyNow = useCallback(() => {
    // 검색은 항상 첫 페이지부터 — 3페이지에서 조건을 바꾸면 빈 화면이 나온다
    const next: SearchState = {
      ...draftRef.current,
      pagination: {
        pageIndex: 0,
        pageSize: draftRef.current.pagination?.pageSize ?? getTableDefaults().pageSize,
      },
    };
    paramsRef.current = next;
    setParamsState(next);
    draftRef.current = next;
    setDraftState(next);
    onApplyRef.current?.(next);
  }, []);

  // ── debounce ──
  // 즉시 조회하는 컬럼·전역검색이 글자마다 조회를 내지 않도록 마지막 입력 뒤 `ms` 를 기다린다.
  // 타이머는 하나뿐이다 — 어느 컬럼이 걸었든 apply 는 draft 전체를 싣기 때문에 합쳐도 결과가 같다.
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendingApply, setPendingApply] = useState(false);

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPendingApply(false);
  }, []);

  const scheduleApply = useCallback(
    (ms: number) => {
      if (!(ms > 0)) {
        cancelPending();
        applyNow();
        return;
      }
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      setPendingApply(true);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setPendingApply(false);
        applyNow();
      }, ms);
    },
    [cancelPending, applyNow],
  );

  // 언마운트 시 대기 중인 조회를 버린다 — 사라진 화면의 요청이 나가면 안 된다
  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = null;
    },
    [],
  );

  /** 명시 apply — 대기 중인 타이머를 취소하고 즉시 */
  const apply = useCallback(() => {
    cancelPending();
    applyNow();
  }, [cancelPending, applyNow]);

  const reset = useCallback(() => {
    cancelPending();
    setParams(initialState(columns, initialRef.current, undefined, filtersFromUrl));
  }, [cancelPending, setParams, columns, filtersFromUrl]);

  const restart: Restart = (given, fromUrl) => {
    initialRef.current = firstState(given, fromUrl);
    setParams(initialState(columns, initialRef.current, undefined, fromUrl));
  };
  const restartRef = useRef(restart);
  restartRef.current = restart;

  const labels = useFilterLabels(columns, (options as { [LABEL_COLUMNS]?: TableColumnDefs<T> })[LABEL_COLUMNS]);
  const { setFilter, setOperator, getFilterFields } = useColumnFilters<T>({
    columns, labels, draft, draftRef, draftOperators, derived, kindsById, setDraft, apply,
    scheduleApply, searchMode, debounceMs, debounceOption,
  });
  const setGlobalFilter = useGlobalFilter(setDraft, globalFilterApplyOnChange, scheduleApply, debounceMs);

  // 정렬·페이지·그룹은 검색 버튼을 거치지 않는 즉시 반영 조작이다
  const setSorting = useCallback(
    (sorting: SortEntry[]) => setImmediate({ sorting }),
    [setImmediate],
  );

  // 그룹을 걸거나 풀면 행의 세계가 통째로 바뀐다 — 보던 페이지 번호는 의미가 없다.
  // 그대로 두면 평면 목록의 4페이지(오프셋 60)가 그룹 노드 13개에 적용돼 빈 표가 된다
  const setGrouping = useCallback(
    (grouping: string[]) => setImmediate({
      grouping,
      pagination: { ...paramsRef.current.pagination, pageIndex: 0 },
    }),
    [setImmediate],
  );

  // 통합 열의 그룹 방식을 바꾸면 그룹이 통째로 달라진다 — 첫 쪽으로
  const setGroupingCascade = useCallback(
    (id: string, mode: CascadeGrouping) => setImmediate({
      groupingCascade: { ...paramsRef.current.groupingCascade, [id]: mode },
      pagination: { ...paramsRef.current.pagination, pageIndex: 0 },
    }),
    [setImmediate],
  );

  // 묶는 단위를 바꾸면 그룹이 통째로 달라진다 — 그룹을 걸 때처럼 첫 쪽으로
  const setGroupingTransform = useCallback(
    (id: string, transform: GroupingTransform | null) => setImmediate({
      groupingTransforms: { ...paramsRef.current.groupingTransforms, [id]: transform },
      pagination: { ...paramsRef.current.pagination, pageIndex: 0 },
    }),
    [setImmediate],
  );

  const { setPagination, setPageIndex, setPageSize } = usePagination(paramsRef, setImmediate);

  const isDirty = useMemo(() => {
    // 정렬·페이지는 즉시 반영이므로 비교에서 뺀다 — 넣으면 항상 "검색 필요"가 된다.
    // 연산자는 **넣는다** — fuzzy 에서 equals 로 바꾸면 값이 그대로여도 결과가 달라진다.
    const key = (state: SearchState, ops: Readonly<Record<string, FilterOperator>>) =>
      JSON.stringify({
        columnFilters: normalizeFilters(state.columnFilters, ops, kindsById),
        filterStages: state.filterStages,
        globalFilter: state.globalFilter,
        columnFilterFns: state.columnFilterFns,
      });
    return key(draft, draftOperators) !== key(params, operators);
  }, [draft, params, draftOperators, operators, kindsById]);

  // 요청용 필터 — 페이지만 바뀌면 `params.columnFilters` 참조가 유지되므로 재계산되지
  // 않는다. 2층이 필터·정렬 결과를 따로 메모이즈할 수 있는 근거다.
  const requestFilters = useMemo(
    () => toRequestFilters(normalizeFilters(params.columnFilters, operators, kindsById), operators, kindsById),
    [params.columnFilters, operators, kindsById],
  );

  const requestOperators = useMemo(
    () => requestFilterOperators(operators, kindsById, requestFilters),
    [operators, kindsById, requestFilters],
  );

  // 통합 컬럼(`meta.sortExpandsTo`) 정렬은 실제 필드로 펼쳐 싣는다. UI 상태는 그대로다.
  const requestSorting = useMemo(
    () => expandSorting(params.sorting, columns),
    [params.sorting, columns],
  );

  const derivedAggregation = useMemo(() => deriveAggregation(columns), [columns]);

  // 열 기본 단위 위에 사용자 선택(null = 원래 값)을 덧댄다
  const groupingTransforms = useMemo(() => {
    const result: Record<string, GroupingTransform> = {};
    for (const column of flattenColumnDefs(columns)) {
      const key = columnKey(column);
      const transform = groupTransformOf(column);
      if (key && transform) result[key] = transform;
    }
    // `null`(원래 값)은 덧대지 않는다 — 기본 단위가 있는 열(금액 · 날짜)은 원래 값으로 되돌리지 않고, 없는 열은 이미 원래 값이다
    for (const [key, transform] of Object.entries(params.groupingTransforms ?? {})) {
      if (transform) result[key] = transform;
    }
    return result;
  }, [columns, params.groupingTransforms]);

  // 통합 열은 요청에서 단계 필드로 편다 — 화면의 그룹 기준(params.grouping)은 그대로다
  const cascadeLevels = useMemo(() => cascadeGroupLevels(columns), [columns]);
  // 열 기본 방식(`group: { cascade }`) 위에 사용자 선택을 덧댄다
  const groupingCascade = useMemo(() => {
    const result: Record<string, CascadeGrouping> = {};
    const ambiguous = new Set<string>();
    for (const column of flattenColumnDefs(columns)) {
      const key = columnKey(column);
      const mode = groupCascadeOf(column);
      if (key && mode) result[key] = mode;
      if (key && cascadeLeafAmbiguous(column)) ambiguous.add(key);
    }
    const merged = { ...result, ...params.groupingCascade };
    // 다른 부모의 같은 이름이 섞이는 열은 "하나로" 를 쓰지 않는다 — 단계별로 묶는다
    for (const key of ambiguous) if (merged[key] === "leaf") delete merged[key];
    return merged;
  }, [columns, params.groupingCascade]);
  const requestGrouping = useMemo(
    () => (params.grouping ? expandCascadeGrouping(params.grouping, cascadeLevels, groupingCascade) : params.grouping),
    [params.grouping, cascadeLevels, groupingCascade],
  );
  const groupLabelOf = useMemo(
    () => cascadeGroupLabels(createLabelResolver(columns), columns, params.grouping ?? [], groupingCascade),
    [columns, params.grouping, groupingCascade],
  );

  // 전역 검색 대상 열 — 검색어가 있을 때만 싣는다(없으면 옛 서버와 새 서버의 답이 같다)
  const searchFields = useMemo(
    () => globalFilterFields ?? defaultGlobalFilterFields(columns),
    [globalFilterFields, columns],
  );
  const searching = normalizeSearchText(params.globalFilter ?? "") !== "";

  const request = useMemo((): TableRequest => {
    const grouping = requestGrouping && requestGrouping.length > 0 ? requestGrouping : undefined;
    return {
      columnFilters: requestFilters,
      columnFilterFns: requestOperators,
      ...(params.filterStages !== undefined && { filterStages: params.filterStages }),
      globalFilter: params.globalFilter || undefined,
      ...(searching && { globalFilterFields: searchFields }),
      pagination: params.pagination,
      sorting: requestSorting.length > 0 ? requestSorting : undefined,
      grouping: requestGrouping,
      virtualColumns: params.virtualColumns,
      // 그룹핑할 때만 집계를 싣는다 — 서버 `aggregation` 은 그룹 헤더/노드의 aggregates 용이다.
      // `alwaysSendAggregation` 이면 그룹핑이 없어도 싣는다
      aggregation: grouping || alwaysSendAggregation ? params.aggregation ?? derivedAggregation : undefined,
      groupingTransforms: requestTransforms(grouping, groupingTransforms),
    };
  }, [params, searching, searchFields, requestGrouping, requestOperators, requestFilters, requestSorting, derivedAggregation, alwaysSendAggregation, groupingTransforms]);

  return useMemo(
    (): TableSearch<T> & { [MOVE_PAGE]: MovePage; [RESTART]: Restart; [FILTER_LABELS]: ReadonlyMap<string, ReactNode> } => ({
      [FILTER_LABELS]: labels,
      [MOVE_PAGE]: movePage,
      [RESTART]: (given, fromUrl) => restartRef.current(given, fromUrl),
      columns,
      searchMode,
      draft,
      params,
      initialParams: initialRef.current,
      operators,
      draftOperators,
      setFilter,
      setOperator,
      setGlobalFilter,
      setSorting,
      setGrouping,
      setGroupingTransform,
      groupingTransforms,
      setGroupingCascade,
      groupingCascade,
      groupLabelOf,
      setPagination,
      setPageIndex,
      setPageSize,
      setDraft,
      setParams,
      patchParams,
      patchImmediate,
      patchDraft,
      apply,
      pendingApply,
      reset,
      isDirty,
      request,
      getFilterFields,
    }),
    [
      searchMode, columns, labels, draft, params, operators, draftOperators, setFilter, setOperator,
      setGlobalFilter, setSorting, setGrouping, setGroupingTransform, groupingTransforms, setGroupingCascade, groupingCascade, groupLabelOf,
      setPagination, setPageIndex,
      setPageSize, setDraft, setParams, patchParams, patchImmediate, patchDraft, movePage, apply, pendingApply, reset, isDirty,
      request, getFilterFields,
    ],
  );
}

/** 요청에 싣는 묶는 단위 — 지금 묶은 열만, 하나도 없으면 싣지 않는다(서버는 묶지 않는 열의 단위를 400 으로 거절한다) */
function requestTransforms(
  grouping: string[] | undefined, transforms: Readonly<Record<string, GroupingTransform>>,
): Record<string, GroupingTransform> | undefined {
  if (!grouping) return undefined;
  const picked: Record<string, GroupingTransform> = {};
  for (const key of grouping) {
    if (!Object.hasOwn(transforms, key)) continue;
    if (!isGroupingTransform(transforms[key])) throw new Error("지원하지 않는 그룹 단위입니다.");
    picked[key] = transforms[key]!;
  }
  return Object.keys(picked).length > 0 ? picked : undefined;
}

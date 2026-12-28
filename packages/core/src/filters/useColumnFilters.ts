import { useCallback, useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import type { RowData } from "@tanstack/react-table";
import type { ColumnFilterEntry, FilterField, FilterRender } from "./filter";
import type { FilterOperator } from "./operators";
import { isRetiredOperator, isValuelessOperator } from "./operators";
import type { KindMap } from "./request";
import type { SearchState, TableSearch } from "../state/search";
import { useAppDefaults } from "../options/appDefaults";
import { useSameList } from "../options/instance";
import { filterLabelOf } from "../columns/headerMeta";
import { flattenColumnDefs, isFilterHidden } from "../columns/read";
import { isOptionsCurrent, loadedItemsOf, subscribeOptionsLoad } from "../columns/options";
import { columnKey, columnMap, resolveOperatorOptions, resolveVariant } from "./deriveOperators";
import { dependentFilterOf } from "./dependentFilter";
import { pruneCascadeValues, resolveCascadeOptions } from "./cascade";
import { reshapeForOperator } from "./reshape";
import { BUILTIN_FILTER_KINDS } from "./kinds";

// 값 모양을 연산자 이름으로 옮기는 것은 내장 kind 에만 — 사용자 kind 는 자기 값 모양을 스스로 정한다.
// id 로 본다: `withEditor` 는 내장 kind 의 사본을 만든다(id 는 같다)
const BUILTIN_KIND_IDS = new Set<string>(BUILTIN_FILTER_KINDS.map((kind) => kind.id));

/** 치는 동안 값이 넘어오는 내장 입력의 종류 — 지연을 정하지 않으면 글자마다 조회하지 않게 기본 지연을 둔다 */
const TYPED_VARIANTS: ReadonlySet<string> = new Set(["text", "number"]);

function setEntry(
  filters: ColumnFilterEntry[],
  id: string,
  value: unknown,
): ColumnFilterEntry[] {
  const rest = filters.filter((f) => f.id !== id);
  if (value === undefined) return rest;
  return [...rest, { id, value }];
}

interface FilterOptions<T extends RowData> extends Pick<TableSearch<T>,
  "columns" | "draft" | "draftOperators" | "setDraft" | "apply" | "searchMode"
> {
  draftRef: RefObject<SearchState>;
  /** 묶음 안 열의 이름표 (`groupedFilterLabels`) */
  labels: ReadonlyMap<string, ReactNode>;
  derived: Record<string, FilterOperator>;
  kindsById: KindMap;
  scheduleApply: (ms: number) => void;
  debounceMs: number;
  debounceOption: number | undefined;
}

export function useColumnFilters<T extends RowData>({
  columns, labels, draft, draftRef, draftOperators, derived, kindsById, setDraft, apply,
  scheduleApply, searchMode, debounceMs, debounceOption,
}: FilterOptions<T>) {
  const columnsById = useMemo(() => columnMap(columns), [columns]);
  const appDebounceMs = useAppDefaults().debounceMs;

  const setFilter = useCallback(
    <V,>(id: string, value: V | undefined) => {
      const spec = columnsById.get(id)?.filter;
      // auto 모드면 모든 컬럼이 즉시 조회, button 모드면 컬럼이 `apply: "instant"` 를 명시한 것만
      const immediate = (spec?.apply ?? (searchMode === "auto" ? "instant" : "button")) === "instant";
      setDraft((prev) => {
        const columnFilters = setEntry(prev.columnFilters, id, value);
        // 상위가 바뀌면 하위 값이 더 이상 고를 수 없는 것이 될 수 있다.
        // effect 로 뒤늦게 지우면 그 사이 잘못된 조건으로 조회가 나가므로
        // **값을 넣는 그 자리에서** 정리한다.
        return {
          ...prev,
          columnFilters: pruneCascadeValues(
            columnFilters,
            // 옛 목록에 없다고 지우지 않는다 — 다시 받는 목록에만 있는 값(링크로 연 조건)일 수 있다
            resolveCascadeOptions(flattenColumnDefs(columns).filter((column) => {
              const dependent = dependentFilterOf(column);
              return !dependent || isOptionsCurrent(dependent.items);
            }), columnFilters),
          ),
        };
      });
      // 컬럼 단위 지연이 옵션 기본값보다 우선한다. 글자 · 숫자 칸은 치는 동안 값을 넘기므로,
      // 지연을 아무도 정하지 않았으면 button 모드의 즉시 조회도 '치기를 멈춘 뒤' 기본 지연을 쓴다(글자마다 요청이 나가지 않게)
      if (immediate) {
        const column = columnsById.get(id);
        const typed = column ? TYPED_VARIANTS.has(resolveVariant(column)) : false;
        const fallback = debounceOption === undefined && typed ? appDebounceMs : debounceMs;
        scheduleApply(spec?.debounceMs ?? fallback);
      }
    },
    [columnsById, columns, setDraft, scheduleApply, debounceMs, debounceOption, searchMode, appDebounceMs],
  );

  /**
   * 연산자 변경도 **draft 에 쌓인다.** 즉시 반영하면 검색 버튼을 누르지 않았는데
   * 결과가 바뀐다.
   *
   * 값을 쓰지 않는 연산자(`empty`/`isEmpty`/`hasChild` 등)로 바꿀 때는 필터 항목을
   * 함께 만들어 준다. 서버도 클라이언트도 `columnFilters` 를 훑어 조건을 거니까,
   * 항목이 없으면 연산자만 바뀌고 아무 일도 일어나지 않는다.
   * (값 `true` = 비어 있는 행 / 자식 있는 행, `false` = 반대)
   *
   * 값이 있는 연산자끼리 바꿀 때는 값을 새 연산자의 모양으로 옮기거나 지운다(`reshapeForOperator`) —
   * 옛 모양(날짜 범위 `[a, b]` 를 `inPeriod` 로 등)이 남으면 조건이 조용히 빠지거나 서버가 400 을 낸다.
   * 값과 연산자를 **한 번에** 바꾸므로 반쯤 바뀐 상태로 조회가 나가지 않는다.
   */
  const setOperator = useCallback(
    (id: string, operator: FilterOperator) => {
      const hadEntry = draftRef.current.columnFilters.some((entry) => entry.id === id);
      let changed = false;
      setDraft((prev) => {
        const previous = (prev.columnFilterFns[id] ?? derived[id] ?? "fuzzy") as FilterOperator;
        // 같은 연산자를 다시 고르면 아무것도 바뀌지 않는다 — 조회도 페이지 이동도 없다
        if (previous === operator) return prev;
        changed = true;
        // kind 가 연산자를 알면 kind 의 valueless 가, 모르면 공통 목록이 정한다
        const kind = kindsById.get(id);
        const valueless = (op: FilterOperator) => {
          const def = kind?.operators[op];
          return def ? def.valueless === true : isValuelessOperator(op);
        };
        const wasValueless = valueless(previous);
        const nowValueless = valueless(operator);

        let columnFilters = prev.columnFilters;
        if (nowValueless && !wasValueless) {
          columnFilters = setEntry(columnFilters, id, true);
        } else if (!nowValueless && (wasValueless || isRetiredOperator(previous))) {
          // 값 없는 조건의 true나 폐기된 조건의 수치를 새 입력값으로 쓰지 않는다.
          columnFilters = setEntry(columnFilters, id, undefined);
        } else if (!nowValueless && !wasValueless) {
          const entry = columnFilters.find((item) => item.id === id);
          if (entry && (!kind || BUILTIN_KIND_IDS.has(kind.id))) {
            const reshaped = reshapeForOperator(entry.value, previous, operator);
            if (reshaped !== entry.value) columnFilters = setEntry(columnFilters, id, reshaped);
          }
        }

        return {
          ...prev,
          columnFilters,
          columnFilterFns: { ...prev.columnFilterFns, [id]: operator },
        };
      });
      if (!changed) return;
      // auto 모드(또는 `apply: "instant"` 컬럼)에서는 값 변경처럼 연산자 변경도 조회한다 — 검색 버튼이 없으니
      // 안 그러면 바꾼 연산자가 영영 반영되지 않는다. 바뀌기 전에도 후에도 조건이 없던 컬럼은 결과가 그대로다
      // ("비어 있음" 에서 빠져나와 조건이 사라지는 것도 결과가 바뀐다 — 그래서 전후를 다 본다)
      const spec = columnsById.get(id)?.filter;
      const immediate = (spec?.apply ?? (searchMode === "auto" ? "instant" : "button")) === "instant";
      if (immediate && (hadEntry || draftRef.current.columnFilters.some((entry) => entry.id === id))) {
        scheduleApply(spec?.debounceMs ?? debounceMs);
      }
    },
    [setDraft, draftRef, derived, kindsById, columnsById, searchMode, scheduleApply, debounceMs],
  );

  /**
   * 종속 필터의 `load(fn)` 항목 — 불러오기는 3층(`useDataTable`)이 시작하고, 여기서는 끝났다는 소식만 듣는다.
   * 듣지 않으면 처음 불러올 때 좁히기가 '아직 없음' 으로 계산된 채 남아, 상위를 고르기 전에도 하위 선택지가 다 보인다.
   */
  const cascadeLoaders = useSameList(useMemo(() => {
    const found = new Set<Parameters<typeof subscribeOptionsLoad>[0]>();
    for (const column of flattenColumnDefs(columns)) {
      const items = dependentFilterOf(column)?.items;
      if (items && !Array.isArray(items)) found.add(items as Parameters<typeof subscribeOptionsLoad>[0]);
    }
    return [...found];
  }, [columns]))!;
  const [cascadeLoadVersion, setCascadeLoadVersion] = useState(0);
  useEffect(() => {
    if (cascadeLoaders.length === 0) return undefined;
    const bump = () => setCascadeLoadVersion((v) => v + 1);
    const unsubscribe = cascadeLoaders.map((loader) => subscribeOptionsLoad(loader, bump));
    // 구독 전에 이미 끝난 불러오기(다른 표가 먼저 불렀거나 동기 load)도 한 번 다시 계산한다
    if (cascadeLoaders.some((loader) => loadedItemsOf(loader) !== undefined)) bump();
    return () => { for (const off of unsubscribe) off(); };
  }, [cascadeLoaders]);

  /** 편집 중인 값 기준으로 좁혀진 하위 선택지 */
  const cascadeOptions = useMemo(
    () => resolveCascadeOptions(columns, draft.columnFilters),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 불러오기가 끝나면 같은 입력으로 다시 계산한다
    [columns, draft.columnFilters, cascadeLoadVersion],
  );

  const getFilterFields = useCallback((): FilterField[] => {
    const fields: FilterField[] = [];
    // 다단 헤더의 그룹 안 컬럼도 필터 패널에 올린다. 평탄화하지 않으면 그룹 노드가 필드로 잡히고
    // (id 가 그룹 id 다) 그 안의 leaf 는 통째로 빠진다
    for (const column of flattenColumnDefs(columns)) {
      const id = columnKey(column);
      if (!id) continue;
      const spec = column.filter;
      if (isFilterHidden(column)) continue;

      const entry = draft.columnFilters.find((f) => f.id === id);
      const narrowed = cascadeOptions.get(id);
      fields.push({
        id,
        header: labels.get(id) ?? filterLabelOf(column, []),
        variant: resolveVariant(column),
        kind: kindsById.get(id),
        // cascade 컬럼은 상위 선택에 따라 선택지가 줄어든다
        meta: narrowed ? { ...column.meta, selectOptions: narrowed } : column.meta,
        value: entry?.value,
        onChange: (value) => setFilter(id, value),
        // 편집 중인 값을 봐야 한다 — params 를 보면 방금 바꾼 연산자가 반영되지 않는다
        operator: draftOperators[id] ?? "fuzzy",
        onOperatorChange: (operator) => setOperator(id, operator),
        operatorOptions: resolveOperatorOptions(column),
        // auto 모드에서 즉시 반영을 끈 칸(`apply: "button"`)도 Enter 로 표 전체를 검색한다 —
        // 그 칸의 값을 내보낼 다른 길이 없다(자동 검색 바의 검색 단추는 앱이 켤 때만 있다)
        applyOnEnter: apply,
        apply: spec?.apply === "instant" || searchMode === "auto" ? apply : undefined,
        // kind 별 값 타입으로 좁혀진 render 를 필드 계약(unknown) 으로 넘긴다
        render: spec?.render as FilterRender | undefined,
        layout: spec?.layout,
        allowEmpty: spec?.allowEmpty,
      });
    }
    return fields;
  }, [columns, labels, draft.columnFilters, draftOperators, cascadeOptions, kindsById, setFilter, setOperator, apply, searchMode]);

  return { setFilter, setOperator, getFilterFields };
}

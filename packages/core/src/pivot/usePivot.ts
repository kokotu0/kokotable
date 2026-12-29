'use client';
/**
 * `usePivot` — 표와 같은 조건(쪽 · 정렬 · 묶기는 빼고)으로 교차표를 센다. 두 모드 같은 뜻이다.
 *
 * 클라이언트 모드는 조건에 맞는 전체 행을 브라우저가 센다(`runClientPivot`). 행이 바뀌면 그 렌더에서 다시 센다.
 * 서버 모드는 `getPivot` 에 `{ request: conditions(table.request), spec }` 을 보내 긴 꼴 응답을 받는다. 표를 다시 받으면 함께 다시 묻는다.
 */
import { startTransition, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { LabelResolver } from "../columns/labels";
import { filterAndSortRows } from "../client/runClientQuery";
import { flattenColumnDefs, selectOptionsOf } from "../columns/read";
import { useRowEdits } from "../hooks/useTableData";
import { useHydrating } from "../hooks/useHydrating";
import { bucketLabel as defaultBucketLabel, relabelBucket } from "../grouping/transforms";
import { useKokoApp } from "../options/appDefaults";
import { conditions, type TableConditions } from "../options/conditions";
import { bundleOf, useSameList } from "../options/instance";
import type { KokoTableInstance } from "../options/types";
import { withValueFormats } from "./finishPivot";
import { displayPivot } from "./displayFormat";
import { PIVOT_SEPARATOR, withoutDisplay, axisKeyOf, valueKeyOf, contractAggOf, expandPivotSpec, pivotAxisLabel, underParent, valuesByKey } from "./axes";
import {
  type PivotDisplay, type PivotShowAs, pivotSpecAtDepth, runClientPivot, type PivotAggFunc, type PivotColumnSpec, type PivotDepth, type PivotPath, type PivotResult, type PivotSpec,
} from "./runClientPivot";
import { TRANSFORM_LABELS, transformedLabel, type ColumnTransform } from "./transforms";
import { createLabelResolver } from "../columns/labels";
import { orderPivotColumns } from "./analysis";
import { pivotCellStages } from "./cellFilter";
import { planChart, type PivotChartOptions, type PivotChartPlan } from "./chart";
import { decodePivotView, encodePivotView, pivotParamKey } from "./viewUrl";
import type { FilterStage } from "../contract";
import { serverPivotResultFromLong, type ServerPivotLongResponse } from "./serverPivot";
import { stableKey, useCachedRequest, useRequestCache } from "../server/requestCache";
import type { ServerTableBundle } from "../server/useServerTable";

/** 서버 피벗을 묻는 함수 — 표와 같은 조건과 피벗 명세를 받아 긴 꼴 응답을 돌려준다 */
export type PivotServerFn = (
  body: { request: TableConditions; spec: PivotSpec },
  ctx: { signal: AbortSignal },
) => Promise<ServerPivotLongResponse>;

/** `usePivot` 의 옵션 */
export interface UsePivotOptions {
  /** 패널과 같은 필드 선언. 표시 선택만 바꿀 때는 집계하거나 서버에 다시 묻지 않는다. */
  fields?: readonly { id: string; display?: PivotDisplay }[];
  /** 분석 설정과 결과 머리에서 같은 명세를 쓰려면 설정의 갱신 함수를 준다. */
  onSpecChange?(spec: PivotSpec): void;
  /**
   * 서버 모드에서 피벗을 묻는 함수 — `{ request, spec }` 을 보내 긴 꼴 응답을 받는다. 보내는 도구는 앱 것 그대로.
   * 서버 모드에서는 꼭 준다. 클라이언트 모드는 보지 않는다(브라우저가 센다).
   */
  getPivot?: PivotServerFn;
  /** 축 값 → 라벨. 없으면 열 선택지 라벨(클라이언트) · 서버가 준 라벨을 쓴다 */
  labelOf?: LabelResolver;
  /**
   * 표 정의에 `urlSync` 가 켜져 있으면 바꾼 깊이 · 갈래와 `onSpecChange` 로 편집하는 명세를 주소(`pv`)에 싣는다. 한 표에 피벗이 여럿이거나 고정 요약이면 `false` 로 끈다.
   * @default true
   */
  urlSync?: boolean;
}

/** `usePivot` 의 결과 */
export interface PivotState {
  /** 앱이 그룹 단위로 자른 결과만 설정한다. */
  paging?: {
    page: number;
    /** 한 페이지에 담는 첫 행 그룹 수. */
    pageSize: number;
    pageCount: number;
    groupCount?: number;
    setPage(page: number): void;
    setPageSize(pageSize: number): void;
    can(action: import("./usePagedPivot").PivotAction): boolean;
    fetchAll?(signal: AbortSignal): Promise<PivotResult>;
  };
  /** 지금 요청한 명세 — 머리에서 바꾼 정렬 · 열 순서 · 조건까지 담는다. */
  readonly spec?: PivotSpec;
  /** 다른 명세로 센 이전 결과가 남아 있을 때 그 결과의 제목과 단위를 결정한 명세. */
  readonly retainedSpec?: PivotSpec;
  /** 앞 결과를 보여 주는 동안 조건 편집에 사용할 새 요청의 위치. */
  readonly requestedPosition?: Pick<PivotSpec, "path" | "depth">;
  /** 깊이 · 갈래 조회가 실패하면 다른 설정은 그대로 두고 마지막으로 조회한 위치로 복구한다. */
  restorePosition?(): void;
  /** 명세를 바꾼다. 훅에 `onSpecChange` 를 줬으면 그리로 나가고, 없으면 훅이 기억한다. */
  setSpec?(next: PivotSpec): void;
  /** 행 정렬을 바꾼다. `undefined` 면 푼다. */
  setRowSort?(sort: PivotSpec["rowSort"]): void;
  /** 값 하나의 보기 방식을 바꾼다. */
  setShowAs?(valueKey: string, mode: PivotShowAs): void;
  /** 교차표 — 아직 없으면 `undefined`. 조건이 바뀌어 다시 세는 동안은 앞의 결과를 둔다 */
  readonly result: PivotResult | undefined;
  /** `"loading"` 첫 계산 · `"refreshing"` 앞 결과를 둔 채 다시 셈 · `"error"` · `"ready"` */
  readonly status: "loading" | "refreshing" | "error" | "ready";
  /** 세지 못한 까닭. 없으면 `undefined`. */
  readonly error: Error | undefined;
  /** 다시 센다 — 오류 뒤 '다시 시도' (표 객체의 `refetch` 와 같은 이름) */
  refetch(): void;
  /** 축마다 지금 보이는 깊이(1 부터) — 처음은 명세의 `depth`, 없으면 축 전부 */
  readonly depth: { readonly rows: number; readonly columns: number };
  /** 축마다 단계 이름(열 머리 + 변환, "주문일(연도)") — 깊이 고르기가 읽는다 */
  readonly levels: { readonly rows: readonly string[]; readonly columns: readonly string[] };
  /** 깊이를 바꾼다 — 바뀐 깊이로 다시 센다. 준 축만 바뀐다. 경로보다 얕게 고르면 경로를 그만큼 거슬러 오른다 */
  setDepth(depth: PivotDepth): void;
  /** 축마다 들어간 갈래 — 위 단계부터 `{ value, label }`. 행 · 열 머리의 칩이 읽는다 */
  readonly path: { readonly rows: readonly PivotStep[]; readonly columns: readonly PivotStep[] };
  /** 한 축의 갈래를 통째로 정한다(빈 배열이면 전체). 깊이는 경로보다 한 단계 깊게 맞춘다 */
  setPath(axis: "rows" | "columns", path: readonly PivotStep[]): void;
  /**
   * 칸 하나의 원본 행 조건 — 표의 지금 조건 뒤에 걸 `filterStages`(두 모드 같은 행). 행 키 · 열 leaf 키(합계 칸이면 `null`).
   * 해 없는 월처럼 조건으로 못 적는 칸과, 표의 조건이 바뀌었는데 아직 앞 조건의 결과가 보이는 동안은 `null`. 칸을 눌러 그 칸의 주문 목록을 보일 때 쓴다.
   */
  cellFilter(rowKey: string | null, leafKey: string | null): FilterStage[] | null;
  /** 지금 보이는 깊이 · 갈래의 차트 모양과 긴 꼴 자료(`planChart`). 결과가 아직 없으면 `undefined` */
  chart(valueKey?: string, options?: PivotChartOptions): PivotChartPlan | undefined;
}

/** 들어간 갈래의 한 단계 — 축 값과 보일 이름 */
export interface PivotStep {
  /** 들어간 갈래의 축 값(변환한 값). */
  value: unknown;
  /** 화면에 보일 이름. */
  label: string;
}

/** 센 결과 — 그것을 센 조건 · 보기와 함께 둔다. 새 갈래를 세는 동안 앞 결과가 보이면 들어가기 · 칸 조건 · 차트도 앞 보기로 읽는다 */
interface Counted {
  result: PivotResult;
  where: TableConditions;
  view: PivotSpec;
  steps: ViewState["path"];
}

interface ViewState {
  key: string;
  depth: PivotDepth;
  path: { rows: readonly PivotStep[]; columns: readonly PivotStep[] };
}

/**
 * 표와 같은 조건의 교차표.
 *
 * ```tsx
 * const pivot = usePivot(table, spec, { getPivot: askPivot });
 * return <PivotTable pivot={pivot} />; // 세는 중 · 오류와 다시 시도 · 깊이 · 자세히 보기까지
 * ```
 * @param table - `useKokoTable` 의 표.
 * @param spec - 피벗 명세(축 · 값). 모듈 상수로 두거나 메모한다.
 * @param options - 서버 모드의 `getPivot`, 라벨 해석.
 */
export function usePivot<T extends RowData>(
  table: KokoTableInstance<T>,
  spec: PivotSpec,
  options: UsePivotOptions = {},
): PivotState {
  const { getPivot, labelOf, urlSync: pivotUrlSync = true } = options;
  if (table.mode === "server" && getPivot === undefined) {
    throw new Error("[kokotable] usePivot: 서버 모드에서는 피벗을 물을 함수(getPivot: (body, { signal }) => …)를 주세요.");
  }
  const bucketLabel = useKokoApp().bucketLabel ?? defaultBucketLabel;
  // 표 정의에 urlSync 가 켜져 있으면 깊이 · 갈래도 주소창(`pv`)에 — 켜는 곳은 표 정의 한 곳
  const urlSync = bundleOf(table).definition.urlSync;
  const param = urlSync && pivotUrlSync ? pivotParamKey(typeof urlSync === "object" ? urlSync.paramKey : undefined) : undefined;
  const readLink = () => {
    const text = param && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get(param) : null;
    return text ? decodePivotView(text) : undefined;
  };
  // 첫 계산부터 링크의 설정을 사용한다. 이후에는 외부 설정이 우선이다. 서버가 그린 화면은 그대로 이어받은 뒤에 읽는다.
  const hydrating = useHydrating();
  const firstLink = () => (hydrating ? undefined : readLink());
  const [linkedSpec, setLinkedSpec] = useState(() => options.onSpecChange ? firstLink()?.spec : undefined);
  const inputKey = stableKey(spec);
  // 앱이 명세를 `startTransition` 으로 늦게 바꿔도 그때까지 링크의 명세로 그리고 묻는다 — 같은 전환에서 놓아야 옛 명세로 돌아가 링크의 갈래를 지우지 않는다
  useEffect(() => {
    if (!linkedSpec) return;
    startTransition(() => {
      if (stableKey(linkedSpec) !== inputKey) options.onSpecChange?.(linkedSpec);
      setLinkedSpec(undefined);
    });
  }, [linkedSpec]); // eslint-disable-line react-hooks/exhaustive-deps
  const [local, setLocal] = useState<{ key: string; spec: PivotSpec }>();
  if (local && local.key !== inputKey) setLocal(undefined);
  const input = !options.onSpecChange && local?.key === inputKey ? local.spec : linkedSpec ?? spec;
  const change = options.onSpecChange ?? ((next: PivotSpec) => setLocal({ key: inputKey, spec: next }));
  spec = withoutDisplay(expandPivotSpec(input));
  const where = conditions(table.request);
  // 깊이 · 경로 — 명세의 depth · path 로 시작하고, 축이 바뀐 명세가 오면 다시 그것으로
  const positionKey = (target: PivotSpec) => stableKey([
    target.axes.map(axis => axis.map(({ filter: _filter, ...step }) => step)), target.depth, target.path,
  ]);
  const axesKey = positionKey(spec);
  // 링크가 만들어진 축 — 축이 다른 피벗(사용자가 축을 바꾼 화면 · 다른 피벗)은 그 링크의 갈래를 쓰지 않는다
  const axesMark = axesFingerprint(spec.axes);
  const columns = bundleOf(table).definition.columns;
  // 링크의 이름은 믿지 않는다 — 값으로 이 축의 라벨을 다시 만든다(서울 값에 '부산' 이름을 붙인 링크)
  const relabel = (spec: PivotSpec, axis: 0 | 1, linkSteps: ReadonlyArray<{ value: unknown }>): PivotStep[] => {
    const resolve = createLabelResolver(columns, labelOf);
    return linkSteps.map(({ value }, i) => {
      const spec_ = spec.axes[axis][i];
      const transform = (spec_?.transform ?? "none") as ColumnTransform;
      const label = transformedLabel(value, transform)
        ?? (spec_ ? resolve(spec_.source, value) : undefined)
        ?? (value == null ? "(비어 있음)" : String(value));
      const steps = spec.axes[axis];
      return { value, label: relabelBucket(pivotAxisLabel(steps, i, value, label), value, transform, bucketLabel, underParent(steps[i], steps[i - 1])) };
    });
  };
  // 여기서 지은 이름은 값의 글자로 적어 두고 그릴 때 짓는다 — 선택지가 늦게 오거나 언어가 바뀌어도 지금 이름이 나온다. 서버가 정한 이름만 그대로 남는다
  const unnamed = (axis: 0 | 1, steps: readonly PivotStep[]): PivotStep[] => {
    const now = relabel(spec, axis, steps);
    return steps.map((step, i) => (step.label === now[i]!.label ? { value: step.value, label: String(step.value) } : step));
  };
  const renamed = (axis: 0 | 1, steps: PivotStep[]): PivotStep[] => {
    const now = relabel(shownView, axis, steps);
    return steps.map((step, i) => (step.label === String(step.value) ? now[i]! : step));
  };
  const start = (decoded?: ReturnType<typeof readLink>, target = spec): ViewState => {
    const linked = decoded && decoded.axes === axesFingerprint(target.axes) ? decoded : undefined;
    return {
      key: positionKey(target),
      depth: { ...target.depth, ...linked?.depth },
      path: {
        rows: stepsOf(linked?.path.rows.length ? linked.path.rows.map((step) => step.value) : target.path?.rows),
        columns: stepsOf(linked?.path.columns.length ? linked.path.columns.map((step) => step.value) : target.path?.columns),
      },
    };
  };
  const [viewState, setViewState] = useState(() => start(firstLink()));
  if (viewState.key !== axesKey) setViewState(start());
  const state = viewState.key === axesKey ? viewState : start();
  const { columnOrder: _order, ...view } = pivotSpecAtDepth({
    ...spec, depth: state.depth,
    path: { rows: state.path.rows.map((step) => step.value), columns: state.path.columns.map((step) => step.value) },
  });
  // 고정 명세이면 달라진 깊이와 갈래만 싣는다.
  const viewText = param ? encodeSharedView(state, start(), axesMark, options.onSpecChange ? input : undefined) : "";
  useEffect(() => {
    if (!param || hydrating || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if ((url.searchParams.get(param) ?? "") === viewText) return;
    if (viewText) url.searchParams.set(param, viewText);
    else url.searchParams.delete(param);
    window.history.replaceState(window.history.state, "", url.toString());
  }, [param, viewText, hydrating]);
  const openLink = (link: ReturnType<typeof readLink>) => {
    const next = options.onSpecChange && link?.spec;
    if (next && stableKey(next) !== inputKey) setLinkedSpec(next);
    setViewState(start(link, next ? withoutDisplay(expandPivotSpec(next)) : spec));
  };
  useLayoutEffect(() => {
    const link = hydrating ? readLink() : undefined;
    if (link) openLink(link);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!param || typeof window === "undefined") return;
    const onPopState = () => openLink(readLink());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [param, axesKey, inputKey, options.onSpecChange]);
  const server = table.mode === "server";
  const { definition } = bundleOf(table);
  // 표가 첫 자료를 받기 전에는 세지 않는다. 표가 실패해도 피벗은 따로 센다 — 옛 결과를 다 센 것으로 두지 않게
  const ready = table.status !== "loading";
  const steps = state.path;
  // 서버 표의 요청 관리자를 같이 쓴다 — `table.refetch()` · `invalidateTables` 가 비우면 피벗도 다시 묻는다
  const ownCache = useRequestCache();
  const cache = (bundleOf(table) as Partial<ServerTableBundle<T>>).cache ?? ownCache;
  const id = useId();
  const scope = stableKey(["koko-pivot", id, definition.key, table.mode]);
  const query = useCachedRequest<{ response: ServerPivotLongResponse } & Omit<Counted, "result">>({
    cache,
    scope,
    request: { where, spec: view },
    enabled: server && ready,
    fetcher: async (signal) => ({ response: await getPivot!({ request: where, spec: toServerSpec(view) }, { signal }), where, view, steps }),
  });
  // 센 결과는 기억하지 않고 행 · 응답 · 열 · 불러온 선택지에서 바로 낸다 — 효과에서 다시 세면 rows 를 렌더마다 새로 만드는 앱이 끝없이 다시 그린다
  const asked = query.data;
  const rows = server || !ready ? undefined : definition.data;
  const edits = useRowEdits(rows);
  const [recounts, recount] = useReducer((n: number) => n + 1, 0);
  const optionLists = useSameList(flattenColumnDefs(columns).map(selectOptionsOf));
  const viewKey = server ? "" : stableKey([where, view]);
  // 앱의 `labelOf` 는 렌더마다 새 함수일 수 있다 — 센 결과에 쓴 이름이 달라졌을 때만 다시 센다
  const named = useRef<{ by: LabelResolver | undefined; seen: Map<string, [source: string, value: unknown, label: string | undefined]> }>({ by: labelOf, seen: new Map() });
  if (named.current.by !== labelOf) {
    const { by, seen } = named.current;
    const same = by && labelOf && [...seen.values()].every(([source, value, label]) => labelOf(source, value) === label);
    named.current = { by: labelOf, seen: same ? seen : new Map() };
  }
  const { seen } = named.current;
  const counted = useMemo((): { data?: Counted; error?: unknown } => {
    const labels = {
      columns,
      bucketLabel,
      labelOf: labelOf && ((source: string, value: unknown) => {
        const label = labelOf(source, value);
        seen.set(`${source}\u0000${typeof value}\u0000${String(value)}`, [source, value, label]);
        return label;
      }),
    };
    try {
      if (asked) {
        // 조건이 없어도 쪽 하나만으로는 전체 비중 · 순위 · 합계를 낼 수 없다.
        const { response, view: requested } = asked;
        if (response.total_row_groups != null) {
          throw new Error("[kokotable] usePivot: 페이지로 나누지 않은 전체 집계가 필요합니다. 서버에서 쪽을 나누려면 usePagedPivot을 사용하세요.");
        }
        return { data: { result: serverPivotResultFromLong(response, requested, labels), where: asked.where, view: requested, steps: asked.steps } };
      }
      if (!rows) return {};
      const { now, globalFilterFields } = definition;
      const matched = filterAndSortRows(rows, columns, where, { now, globalFilterFields });
      return { data: { result: runClientPivot(matched, view, labels), where, view, steps } };
    } catch (error) {
      return { error };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, rows, edits, recounts, columns, optionLists, viewKey, seen, bucketLabel]);
  // 요청 캐시에도 앞 응답이 남는다. 별칭이 같아도 집계가 다르면 앞 결과와 그때의 서식을 함께 유지한다.
  const current = counted.data && (!server || (stableKey(counted.data.view) === stableKey(view)
    && stableKey(counted.data.where) === stableKey(where))) ? counted.data : undefined;
  const last = useRef<{ scope: string; data: Counted; input: PivotSpec; position: ViewState; levels: PivotState["levels"]; presented: PivotResult; result: PivotResult }>(undefined);
  const previous = !current && last.current?.scope === scope ? last.current : undefined;
  const shown = current ?? previous?.data;
  const shownView = shown?.view ?? view;
  // 앞 조건의 결과가 남은 동안(다시 세는 중 · 실패) — 그 칸의 수는 표의 지금 조건으로 거른 행과 다르다
  const outdated = !!shown && stableKey(shown.where) !== stableKey(where);
  const shownLength = { rows: shownView.path?.rows?.length ?? 0, columns: shownView.path?.columns?.length ?? 0 };
  const shownSteps = shown?.steps ?? state.path;
  // 차트는 렌더마다 부를 수 있다 — 같은 결과 · 값 · 모양 · 축이면 다시 만들지 않는다
  const chartMemo = useRef<{ data: unknown; plans: Map<string, PivotChartPlan>; keys?: { rows: Map<string, unknown[]>; columns: Map<string, unknown[]> } }>({ data: undefined, plans: new Map() });

  // 칸마다 부르는 cellFilter 가 트리를 다시 훑지 않게 결과마다 한 번
  const keyMaps = () => {
    const memo = chartMemo.current;
    if (!memo.keys && shown) memo.keys = { rows: valuesByKey(shown.result.rows), columns: valuesByKey(shown.result.columns) };
    return memo.keys!;
  };
  // 열 순서는 다시 세지 않고 받은 결과만 재배치한다. 명세를 렌더마다 새로 만드는 앱에서도 같은 결과 객체를 준다
  const displayKey = stableKey([input.axes.map(axis => axis.map(a => a.display)), input.values.map(v => v.format)]);
  const presented = useMemo(() => {
    if (!current) return previous?.presented;
    const formatted = withValueFormats(current.result, { ...current.view, values: input.values }, columns);
    return options.fields ? displayPivot(formatted, input, options.fields) : formatted;
  }, [current, previous, displayKey, columns, options.fields]);
  if (chartMemo.current.data !== presented) chartMemo.current = { data: presented, plans: new Map() };
  const orderKey = stableKey(input.columnOrder);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const result = useMemo(() => previous?.result ?? (presented && orderPivotColumns(presented, { ...spec, columnOrder: input.columnOrder })), [previous, presented, orderKey]);
  const levels = previous?.levels ?? {
    rows: spec.axes[0].map(axis => levelName(columns, axis)), columns: spec.axes[1].map(axis => levelName(columns, axis)),
  };
  useLayoutEffect(() => {
    if (current && presented && result) last.current = { scope, data: current, input, position: state, levels, presented, result };
  }, [scope, current, input, state, levels, presented, result]);
  const error = (query.error ?? counted.error) as Error | undefined;
  const status = error !== undefined ? "error" : shown === undefined ? "loading" : query.isFetching || !ready ? "refreshing" : "ready";
  return {
    setRowSort: (rowSort) => {
      if (shown && rowSort?.leafKey !== undefined && !rowSort.column) {
        const values = keyMaps().columns.get(rowSort.leafKey);
        if (values) {
          const path = [...(shownView.path?.columns ?? []), ...values];
          const column = Object.fromEntries(shownView.axes[1].map((step, i) => [axisKeyOf(step), path[i]]));
          rowSort = { ...rowSort, column };
        }
      }
      change({ ...input, rowSort, prioritySort: undefined });
    },
    setShowAs: (key, showAs) => change({
      ...input, values: input.values.map(value => valueKeyOf(value) === key ? { ...value, showAs } : value),
    }),
    spec: input, setSpec: change, retainedSpec: previous?.input,
    result, status, error, refetch: server ? query.refetch : recount,
    restorePosition: error && previous && previous.position.key === axesKey && stableKey(previous.position) !== stableKey(state)
      ? () => setViewState(previous.position) : undefined,
    requestedPosition: previous && { path: view.path, depth: { rows: view.axes[0].length, columns: view.axes[1].length } },
    depth: { rows: shownView.axes[0].length, columns: shownView.axes[1].length },
    levels,
    path: { rows: renamed(0, shownSteps.rows.slice(0, shownLength.rows)), columns: renamed(1, shownSteps.columns.slice(0, shownLength.columns)) },
    chart: (valueKey, options = {}) => {
      if (!shown) return undefined;
      const key = stableKey([valueKey, options.mark, options.x ?? "rows"]);
      let plan = chartMemo.current.plans.get(key);
      if (!plan) chartMemo.current.plans.set(key, plan = planChart(presented ?? shown.result, shown.view, { ...options, valueKey, bucketLabel }));
      return plan;
    },
    cellFilter: (rowKey, leafKey) => {
      const result = shown?.result;
      if (!result || outdated) return null;
      const maps = keyMaps();
      const rowRel = rowKey === null ? [] : maps.rows.get(rowKey);
      const colRel = leafKey === null ? [] : maps.columns.get(leafKey);
      if (!rowRel || !colRel) return null;
      const stages = pivotCellStages(shownView.axes, [...(shownView.path?.rows ?? []), ...rowRel], [...(shownView.path?.columns ?? []), ...colRel]);
      return stages && stages.length + (where.filterStages?.length ?? 0) <= 8 ? stages : null;
    },
    setDepth: (next) => setViewState((prev) => {
      const base = prev.key === axesKey ? prev : start();
      const path = { ...base.path };
      for (const axis of ["rows", "columns"] as const) {
        const n = next[axis];
        if (n !== undefined && path[axis].length >= n) path[axis] = path[axis].slice(0, Math.max(0, n - 1));
      }
      return { key: axesKey, depth: { ...base.depth, ...next }, path };
    }),
    // 깊이는 그대로 둔다 — 보이는 깊이는 늘 경로보다 한 단계 깊고(pivotSpecAtDepth), '전체' 로 돌아오면 고른 깊이로 돌아온다
    setPath: (axis, next) => setViewState((prev) => {
      const base = prev.key === axesKey ? prev : start();
      return { ...base, key: axesKey, path: { ...base.path, [axis]: unnamed(axis === "rows" ? 0 : 1, next) } };
    }),
  };
}

/** 처음 보기와 다를 때만 `pv` 값 */
function encodeSharedView(state: ViewState, initial: ViewState, axes: string, spec?: PivotSpec): string {
  const view = { spec, depth: state.depth, path: { rows: [...state.path.rows], columns: [...state.path.columns] }, axes };
  const base = { depth: initial.depth, path: { rows: [...initial.path.rows], columns: [...initial.path.columns] }, axes };
  const text = encodePivotView(view);
  return text === encodePivotView(base) ? "" : text;
}

/** 축 명세의 짧은 지문 — 링크가 같은 축에서 만들어졌는지만 본다 */
function axesFingerprint(axes: PivotSpec["axes"]): string {
  let hash = 5381;
  for (const ch of stableKey(axes)) hash = ((hash * 33) ^ ch.charCodeAt(0)) >>> 0;
  return hash.toString(36);
}

function stepsOf(values: PivotPath["rows"]): PivotStep[] {
  return (values ?? []).map((value) => ({ value, label: String(value) }));
}

/** 축 단계의 이름 — 열 머리, 변환이 있으면 "주문일(연도)" */
function levelName(columns: ReadonlyArray<unknown>, axis: PivotColumnSpec): string {
  const header = headerOf(columns, axis.source) ?? axis.source;
  const transform = axis.transform && axis.transform !== "none" ? TRANSFORM_LABELS[axis.transform] : undefined;
  return transform ? `${header}(${transform})` : header;
}

function headerOf(columns: ReadonlyArray<unknown>, source: string): string | undefined {
  for (const column of columns) {
    const c = column as { key?: string; id?: string; accessorKey?: string; header?: unknown; columns?: ReadonlyArray<unknown> };
    if (c.columns) {
      const inner = headerOf(c.columns, source);
      if (inner) return inner;
      continue;
    }
    if (c.key === source || c.id === source || c.accessorKey === source) {
      if (typeof c.header === "string") return c.header;
      if (c.header && typeof (c.header as { label?: unknown }).label === "string") return (c.header as { label: string }).label;
      return undefined;
    }
  }
  return undefined;
}

/**
 * 서버 계약의 피벗 명세 — 백엔드 넷은 `max_pivot_values` 로 열 상한을 읽고(프론트 이름 그대로면 무시돼 상한이 50 으로 돌아갔다),
 * 집계는 대문자 계약 이름(`"SUM"`)만 받는다. 명세의 `agg: "sum"` 은 여기서 바꾼다.
 * 관계 축을 쓰거나 값 · having 에 고유 개수가 있으면 `subtotals: true` 를 실어 소계 · 총계 꼭짓점 fact 도 받는다. having 만 쓰는 원본은 값으로 함께 묻는다.
 */
export function toServerSpec(spec: PivotSpec): PivotSpec {
  // 경로는 서버에 싣지 않는다 — 경로 단계도 축에 둔 채 묻고, 받은 fact 를 갈래로 거른다(serverPivotResultFromLong)
  const { valueFilters: _filters, prioritySort: _sort, compare: _compare, columnOrder: _order, maxPivotValues, depth: _depth, path: _path, rowSort, topN: _top, ...rest } = expandPivotSpec(spec);
  rest.values = rest.values.filter(value => !value.ratio);
  if (rest.having?.some(c => c.valueKey !== undefined)) {
    rest.having = rest.having.filter(c => c.valueKey === undefined);
    if (!rest.having.length) delete rest.having;
  }
  const wireAxis = (steps: PivotColumnSpec[]) => steps.map(({ hierarchy: _hierarchy, filter: _filter, display: _display, ...step }) => step);
  rest.axes = [wireAxis(rest.axes[0]), wireAxis(rest.axes[1])];
  const upper = <S extends { agg: PivotAggFunc }>(item: S): S => ({ ...item, agg: contractAggOf(item.agg) });
  // 고유 개수는 칸끼리 접을 수 없다 — 소계 · 총계 꼭짓점을 원본에서 다시 세어 받는다
  // 행 거르기(having)도 고유 개수면 행마다 원본에서 다시 센 값이 있어야 클라이언트와 같은 행이 남는다
  const distinct = [...rest.values, ...(rest.having ?? [])].some((item) => contractAggOf(item.agg) === "COUNT_DISTINCT");
  // 점만으로는 N:1과 1:N을 구별할 수 없다. 관계를 아는 서버만 소계를 생략하고, 힌트를 모르는 서버는 원본에서 다시 센다.
  const { subtotals_if_many: conditional, ...base } = rest as PivotSpec & { subtotals?: boolean; subtotals_if_many?: boolean };
  const related = rest.axes.some(axis => axis.some(step => step.source.includes(".")));
  const ifMany = related && !distinct && (base.subtotals !== true || conditional === true);
  // having 만 쓰는 원본도 받아야 거를 수 있다 — 값으로 함께 묻는다(결과의 값 열은 명세의 values 만)
  const extra = (rest.having ?? [])
    .filter((condition) => !rest.values.some((value) => value.source === condition.source && contractAggOf(value.agg) === contractAggOf(condition.agg)))
    .map((condition) => ({ source: condition.source, agg: condition.agg }));
  const sorted = rest.values.find(v => valueKeyOf(v) === rowSort?.valueKey);
  const colNames = rest.axes[1].map(axisKeyOf);
  const column = rowSort?.column;
  const savedDepth = rowSort?.leafKey?.split(PIVOT_SEPARATOR).length ?? 0;
  // 깊이 변경으로 더는 없는 열, 열 키만 적은 정렬(빈 칸의 키는 글자 "null" 이라 서버가 열 타입으로 읽지 못한다), 계산 값, 라벨순은 응답을 받은 뒤 정렬한다.
  const sort = rest.axes[0].length > 0 && sorted && rowSort && ((!column && rowSort.leafKey === undefined) ||
    (column && savedDepth <= colNames.length && Object.keys(column).length === colNames.length && colNames.every(name => Object.hasOwn(column, name))))
    ? { value: sorted.source, agg: contractAggOf(sorted.agg), direction: rowSort.direction, ...(column && { column }) }
    : undefined;
  // 서버는 같은 원본을 한 번만 집계하고, 이전 서버는 첫 선언만 읽는다. 선언마다 다른 aggs와 having이 쓰는 집계를 원본별로 합쳐 싣는다.
  const asked: { source: string; agg: PivotAggFunc; aggs?: unknown }[] =
    [...rest.values.map(({ showAs: _, format: _format, ...v }) => v), ...extra].map(upper);
  const wireValues = asked.map((value, index) => {
    const same = asked.filter(item => item.source === value.source);
    if (!same.some(item => Array.isArray(item.aggs))) return value;
    // aggs를 생략한 값이 하나라도 있으면 첫 선언의 제한을 푼다. having만 쓰는 집계는 제한을 풀지 않는다.
    if (asked.indexOf(same[0]!) === index && rest.values.some((_, i) => asked[i]!.source === value.source && !Array.isArray(asked[i]!.aggs))) {
      const { aggs: _aggs, ...open } = value;
      return open;
    }
    const aggs = new Set(same.flatMap(({ agg, aggs }) => !Array.isArray(aggs) ? [agg] : aggs.includes(agg) ? aggs : [agg, ...aggs]));
    // 평균은 여러 칸에서 가중 평균을 낼 수 있어야 한다.
    if (same.some(item => item.agg === "AVG")) aggs.add("SUM").add("COUNT");
    return { ...value, aggs: [...aggs] };
  });
  const wire = {
    ...(sort && { sort }),
    ...base, values: wireValues,
    ...(rest.having && { having: rest.having.map(upper) }),
    ...(distinct && { subtotals: true }), ...(ifMany && { subtotals: true, subtotals_if_many: true }),
  };
  return (maxPivotValues === undefined ? wire : { ...wire, max_pivot_values: maxPivotValues }) as PivotSpec;
}

/** 앱 서버에서 페이지를 나누기 전에 요청할 전체 집계. 여러 그룹에 겹치는 원본의 소계도 DB에서 다시 센다. */
export function toServerPageSpec(spec: PivotSpec): PivotSpec & { subtotals: true } {
  const wire = toServerSpec(pivotSpecAtDepth(spec));
  const { group_pagination: _page, subtotals_if_many: _hint, ...whole } = wire as PivotSpec & {
    group_pagination?: unknown; subtotals_if_many?: boolean;
  };
  return { ...whole, subtotals: true };
}

'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { sanitizePivotSpec } from "../addons/preset";
import { orderPivotColumns, sanitizePivotAnalysis } from "./analysis";
import { planChart } from "./chart";
import { pivotCellStages } from "./cellFilter";
import { withValueFormats } from "./finishPivot";
import { displayPivot } from "./displayFormat";
import { withoutDisplay, expandPivotSpec, relabelPivot, valueKeyOf } from "./axes";
import { pivotSpecAtDepth, splitPivotPath, type PivotResult, type PivotSpec } from "./runClientPivot";
import { useAppDefaults, useKokoApp } from "../options/appDefaults";
import { stableKey } from "../server/requestCache";
import { valuesByKey } from "./axes";
import type { PivotState, UsePivotOptions } from "./usePivot";

/** 앱이 전체 자료를 집계한 뒤 자른 첫 행 축 그룹과 전체 그룹 수. */
export interface PivotPage {
  /** 이 쪽의 첫 행 그룹만 담은 결과. 소계와 총계는 전체 기준이어야 한다. */
  result: PivotResult;
  /** 첫 행 축의 전체 그룹 수 — 쪽 수를 정한다. */
  groupCount: number;
}

/** 조회와 출력에 각각 적용할 앱 권한. */
export type PivotAction = "query" | "copy" | "csv" | "xlsx" | "print" | "fullscreen";

/** 앱 전용 서버 연동. key에는 검색 조건, 모델, 자료와 권한 버전을 포함한다. */
export interface PagedPivotOptions {
  /** 페이지를 바꾸지 않고 행·열 이름에 적용할 표시 규칙. */
  fields?: UsePivotOptions["fields"];
  /** 검색 조건 · 자료 · 권한이 바뀌면 달라지는 글 — 달라지면 다시 조회한다. */
  key: string;
  /** 지금 피벗 명세. */
  spec: PivotSpec;
  /** 머리에서 정렬 · 열 순서 · 조건을 바꿨을 때 새 명세를 받는다. */
  onSpecChange(next: PivotSpec): void;
  /**
   * 처음 페이지 크기(첫 행 그룹 수). 사용자가 바꾼 크기는 이 값이 바뀔 때까지 유지된다.
   * @default `KokoProvider defaults.pageSize`, 없으면 30
   */
  pageSize?: number;
  /** 한 쪽을 조회한다. `page` 는 0부터다. */
  getPage(request: { spec: PivotSpec; page: number; pageSize: number; signal: AbortSignal }): Promise<PivotPage>;
  /** 쪽을 나누지 않은 전체를 조회한다 — CSV · 엑셀 · 인쇄가 쓴다. 없으면 전체 내보내기를 할 수 없다. */
  getAll?(request: { spec: PivotSpec; signal: AbortSignal }): Promise<PivotPage>;
  /** 조회나 출력을 허락할지. 없으면 모두 허락한다. */
  can?(action: PivotAction, spec: PivotSpec): boolean;
}

/** 적용된 명세로만 그룹 페이지를 조회한다. 앱은 결과와 소계 · 총계를 직접 제공한다. */
export function usePagedPivot(options: PagedPivotOptions) {
  const { key, onSpecChange, can } = options;
  const appPageSize = useAppDefaults().pageSize;
  const { bucketLabel } = useKokoApp();
  const base = options.pageSize ?? appPageSize ?? 30;
  const [sized, resize] = useState({ base, value: base });
  const pageSize = sized.base === base ? sized.value : base;
  const spec = sanitizePivotAnalysis(options.spec);
  const { columnOrder, ...query } = withoutDisplay(spec);
  const idFor = (size: number) => stableKey([key, size, query]);
  const id = idFor(pageSize);
  const [position, move] = useState({ id, page: 0 });
  if (position.id !== id) move({ id, page: 0 });
  const page = position.id === id ? position.page : 0;
  const [revision, reload] = useState(0);
  const token = stableKey([id, page, revision]);
  const [response, setResponse] = useState<{ token: string; data?: PivotPage; error?: Error }>();
  const distinct = new Set(spec.values.map(valueKeyOf));
  const allowed = distinct.size > 0 && distinct.size === spec.values.length && Number.isSafeInteger(pageSize) && pageSize > 0 && (can?.("query", spec) ?? true);
  const current = allowed && response?.token === token ? response : undefined;
  // 페이지 · 정렬 · 조건만 바뀌면 일반 표처럼 앞 결과를 둔 채 다시 받는다. 자료나 권한(key), 축과 값이 바뀌면 앞 결과를 보이지 않는다
  const shape = stableKey([key, query.axes, query.values, spec.path, spec.depth, spec.compare]);
  const last = useRef<{ shape: string; spec: PivotSpec; result: PivotResult; groupCount: number; page: number; pageSize: number }>(undefined);
  const retained = !current?.data && allowed && last.current?.shape === shape ? last.current : undefined;
  // 축 깊이만 바꾼 실패는 표를 잘못된 축으로 다시 그리지 않고 마지막 성공 위치로 돌아갈 수 있게 한다.
  // 조건 · 정렬을 바꿔도 경로는 같은 축에 속한다. 자료 · 권한이나 축 자체가 바뀔 때만 잊는다.
  const positionKey = stableKey([key, expandPivotSpec(query).axes.map(axis => axis.map(({ filter: _filter, ...step }) => step))]);
  const lastPosition = useRef<Pick<PivotSpec, "path" | "depth"> & { key: string }>(undefined);
  const prior = allowed && lastPosition.current?.key === positionKey ? lastPosition.current : undefined;
  const count = current?.data?.groupCount ?? retained?.groupCount;
  // 표와 페이지 막대는 항상 같은 응답의 좌표를 쓴다. 재시도만 실패한 요청의 좌표를 쓴다.
  const shownPage = retained?.page ?? page;
  const shownSize = retained?.pageSize ?? pageSize;
  const pageCount = count === undefined ? 0 : Math.ceil(count / shownSize);
  const setPage = (next: number) => {
    if (!Number.isInteger(next) || next < 0 || next >= pageCount) return;
    if (shownSize !== pageSize) resize({ base, value: shownSize });
    else if (next === page && current?.error) reload(n => n + 1);
    move({ id: idFor(shownSize), page: next });
  };
  const setPageSize = (next: number) => {
    if (!Number.isSafeInteger(next) || next <= 0) return;
    if (next === pageSize && current?.error) reload(n => n + 1);
    resize({ base, value: next });
  };
  useEffect(() => {
    if (!allowed) {
      setResponse(undefined);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const data = await options.getPage({ spec: query, page, pageSize, signal });
        if (signal.aborted) return;
        if (!data.result.colTotals || !data.result.grandTotal) throw new Error("서버 합계가 필요합니다.");
        if (!Number.isSafeInteger(data.groupCount) || data.groupCount < 0) throw new Error("전체 그룹 수가 올바르지 않습니다.");
        if (page && page * pageSize >= data.groupCount) move({ id, page: 0 });
        else setResponse({ token, data });
      } catch (reason) {
        if (!signal.aborted) setResponse({ token, error: reason instanceof Error ? reason : new Error(String(reason)) });
      }
    }
    void load();
    return () => controller.abort();
  }, [token, allowed]);

  // 열 순서는 다시 조회하지 않고 받은 결과만 재배치한다
  const orderKey = stableKey(columnOrder);
  const received = useMemo(() => {
    const data = current?.data;
    if (!data || data.result.rows.length >= data.groupCount) return data?.result;
    return { ...data.result, partialRows: true };
  }, [current]);
  const view = pivotSpecAtDepth(spec);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const labeled = useMemo(() => received && relabelPivot(orderPivotColumns(received, spec), bucketLabel, splitPivotPath(view).view.axes), [received, orderKey, bucketLabel]);
  const displayKey = stableKey([spec.axes.map(axis => axis.map(step => step.display)), spec.values.map(v => v.format)]);
  const present = (data: PivotResult) => {
    const formatted = withValueFormats(data, view);
    return options.fields ? displayPivot(formatted, spec, options.fields) : formatted;
  };
  const result = useMemo(() => labeled && present(labeled), [labeled, options.fields, displayKey]) ?? retained?.result;
  useLayoutEffect(() => {
    if (current?.data && result) last.current = { shape, spec, result, groupCount: current.data.groupCount, page, pageSize };
    else if (!retained) last.current = undefined;
    if (current?.data) lastPosition.current = { key: positionKey, path: spec.path, depth: spec.depth };
    else if (!prior) lastPosition.current = undefined;
  }, [current, result, shape, spec, retained, prior, positionKey, page, pageSize]);
  const axes = expandPivotSpec(spec).axes;
  const path = (values?: readonly unknown[]) => (values ?? []).map(value => ({ value, label: String(value ?? "") }));
  const labels = (index: 0 | 1) => axes[index].map(a => a.alias ?? a.source);
  const error = allowed ? current?.error : new Error("이 설정으로 조회할 수 없습니다.");
  const change = (next: PivotSpec) => {
    if (can?.("query", next) === false) return false;
    onSpecChange(next);
    return true;
  };
  const pivot: PivotState = {
    status: error ? "error" : current ? "ready" : result ? "refreshing" : "loading", result, error,
    refetch: () => reload(n => n + 1),
    spec, setSpec: change, retainedSpec: retained?.spec,
    restorePosition: error && prior && stableKey([prior.path, prior.depth]) !== stableKey([spec.path, spec.depth])
      ? () => change({ ...spec, path: prior.path, depth: prior.depth }) : undefined,
    levels: { rows: labels(0), columns: labels(1) },
    path: { rows: path(view.path?.rows), columns: path(view.path?.columns) },
    depth: { rows: view.axes[0].length, columns: view.axes[1].length },
    setDepth: depth => {
      const path = { ...spec.path };
      for (const axis of ["rows", "columns"] as const) {
        const n = depth[axis];
        if (n !== undefined && path[axis]) path[axis] = path[axis].slice(0, Math.max(0, n - 1));
      }
      change({ ...spec, path, depth: { ...spec.depth, ...depth } });
    },
    setShowAs: spec.compare ? undefined : (key, showAs) => change({
      ...spec, values: spec.values.map(value => valueKeyOf(value) === key ? { ...value, showAs } : value),
    }),
    setPath: (axis, steps) => change({ ...spec, path: { ...spec.path, [axis]: steps.map(step => step.value) } }),
    chart: (valueKey, settings) => result && planChart(result, retained ? pivotSpecAtDepth(retained.spec) : view, { ...settings, valueKey, bucketLabel }),
    cellFilter: (row, leaf) => {
      if (!result || retained) return null;
      const rows = row === null ? [] : valuesByKey(result.rows).get(row);
      const cols = leaf === null ? [] : valuesByKey(result.columns).get(leaf);
      return rows && cols ? pivotCellStages(view.axes, [...view.path?.rows ?? [], ...rows], [...view.path?.columns ?? [], ...cols]) : null;
    },
    paging: {
      page: shownPage, pageSize: shownSize, pageCount, groupCount: count, setPage, setPageSize, can: action => allowed && (action === "query" || !!current?.data) && can?.(action, spec) !== false,
      fetchAll: options.getAll && (async signal => {
        if (!allowed || !current?.data) throw new Error("조회가 끝나지 않았습니다.");
        const full = await options.getAll!({ spec: query, signal });
        if (!full.result.colTotals || !full.result.grandTotal || full.result.droppedColumns) throw new Error("열 또는 합계가 누락되었습니다.");
        if (full.groupCount !== count || full.result.rows.length !== count ||
          new Set(full.result.rows.map(row => row.key)).size !== count) throw new Error("전체 그룹 수와 결과가 다릅니다.");
        const all = relabelPivot(full.result, bucketLabel, splitPivotPath(view).view.axes);
        return present(all);
      }),
    },
  };
  return {
    pivot, activeSpec: spec, page: shownPage, pageSize: shownSize, pageCount, groupCount: count, setPage, setPageSize,
    importSpec(raw: unknown) {
      const next = sanitizePivotSpec(raw);
      return !!next && change(next);
    },
  };
}

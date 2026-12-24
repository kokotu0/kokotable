/**
 * 예제 파일이 가져오는 `kokotable/table` · `kokotable/table/virtual` 의 틀 쪽 얼굴 — vite.config 의 `example-frame` 이
 * `*.example.tsx` · `_shared/*` 의 그 import 만 이리로 돌린다. 예제 소스는 앱 코드 그대로 두고, 틀이 할 일을 여기서 얹는다.
 *
 * - `useKokoTable`: 틀이 준 문맥(`ExampleFrame`)으로 옵션을 다듬고(모드를 바꿔 다시 띄울 때 들고 간 조건 · 나란히 견주기의 이름 ·
 *   백엔드마다 캐시 가르기), 만든 표의 지금 상태를 기록 저장소에 싣는다(검색 상태 · 요청 · 응답 · URL 패널).
 * - `KokoTable` · `VirtualKokoTable`: 데모 설정의 화면 기본값(제목 · 모바일 접기 · 필터 칸 수 · 그룹 열 배치)을 예제 props 아래에 깐다.
 *
 * 문맥이 없으면(Storybook · 덱 · 시험이 예제를 그대로 부를 때) 원래 것과 같다.
 */
import { createContext, useContext, useLayoutEffect, useMemo, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import { type GetRows, type KokoTableOptions, type TableInitial } from "kokotable";
import { DEFAULT_URL_PARAM_KEY, toWireRequest, type SearchState, type TableBundle } from "kokotable/engine";
import { KokoTable as BaseTable, useKokoTable as useBaseTable, type KokoTableInstance, type KokoTableProps } from "kokotable/table";
import { VirtualKokoTable as BaseVirtualTable } from "kokotable/table/virtual";
import type { Recorder } from "./recorder";
import { FrameTools, PresetsTool } from "./tools";
import { FRAME_READER, type ExampleFeature, type ExamplePreset } from "../_shared/contract";
import { useApplyDraftWhenAuto } from "./searchMode";

export * from "kokotable/table";

/** 틀이 예제에 내려주는 것 — `LiveTable` 이 만든다 */
export interface ExampleFrameValue {
  recorder: Recorder;
  /** 예제 안의 행으로만 그리는가 — 응답 패널이 표의 행을 응답으로 보인다 */
  local: boolean;
  /** 나란히 견주기 — 같은 예제가 한 쪽에 두 번 뜨니 저장 이름(key)을 모드마다 가른다 */
  keySuffix?: string;
  /** 모드를 바꾸거나 컨트롤로 다시 띄울 때 앞 표에서 들고 온 조건 */
  carry?: TableInitial<unknown>;
  /** 앞 표의 시작 조건 — `keepStart` 인 표는 다시 띄워도 '초기화'가 여기로 간다 */
  resetTo?: SearchState;
  /** 들고 온 조건은 이 표의 초기화 기준이 아니다(피벗 · 첫 화면 주문 데모) */
  keepStart?: boolean;
  /** 앞 표에서 고쳐 두고 아직 걸지 않은 조건 · 그때 대기 중이었는가 */
  draft?: SearchState;
  pending?: boolean;
  /** 화면 기본값 — 예제가 준 props 가 이긴다 */
  screen: Partial<KokoTableProps<RowData>>;
  features?: ExampleFeature[];
  /** 표 도구 모음에 놓을 프리셋. 빈 배열이면 사용자가 저장한 프리셋만 보인다. */
  presets?: ExamplePreset[];
}

export const ExampleFrame = createContext<ExampleFrameValue | null>(null);

/** 표 객체 안의 안쪽 묶음 — 틀의 검색 상태 패널만 엔진 모양(SearchState)을 본다 */
const BUNDLE = Symbol.for("kokotable.bundle");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const bundleOf = (table: KokoTableInstance<any>) => (table as unknown as Record<symbol, TableBundle<any>>)[BUNDLE]!;

/** 선으로 나가는 모양 그대로 — `undefined` 칸을 뺀다 */
const plain = <V,>(value: V): V => (value === undefined ? value : JSON.parse(JSON.stringify(value)) as V);

/** 엔진 모양의 걸린 조건 → 표 옵션의 `initial` — 사람이 걸어 둔 필터 · 연산자 · 검색어 · 정렬만 */
export function carryOf(state: Partial<SearchState> | undefined): TableInitial<unknown> | undefined {
  if (!state) return undefined;
  const filters = Object.fromEntries((state.columnFilters ?? []).map((f) => [f.id, f.value]));
  const operators = Object.fromEntries(Object.entries(state.columnFilterFns ?? {}).filter(([, op]) => op !== undefined));
  return {
    ...(Object.keys(filters).length ? { filters } : {}),
    ...(Object.keys(operators).length ? { operators: operators as TableInitial<unknown>["operators"] } : {}),
    ...(state.globalFilter ? { search: state.globalFilter } : {}),
    ...(state.sorting?.length ? { sort: state.sorting.map((s) => (s.desc ? "-" : "") + s.id) } : {}),
    ...(state.filterStages !== undefined ? { filterStages: state.filterStages } : {}),
    // 모드를 바꿀 때는 쪽 · 묶기도 들고 간다(컨트롤로 다시 띄울 때는 keepConditions 가 이미 뺐다)
    ...(state.pagination ? { page: state.pagination.pageIndex, pageSize: state.pagination.pageSize } : {}),
    ...(state.grouping?.length ? {
      groupBy: state.grouping.map((id) => {
        const transform = state.groupingTransforms?.[id];
        const cascade = state.groupingCascade?.[id];
        return transform || cascade ? { id, ...(transform ? { transform } : {}), ...(cascade ? { cascade } : {}) } : id;
      }),
    } : {}),
  };
}

function adapt<T extends RowData>(options: KokoTableOptions<T>, frame: ExampleFrameValue): KokoTableOptions<T> {
  const next = { ...options };
  if (frame.keySuffix && options.key) next.key = `${options.key}:${frame.keySuffix}`;
  if (frame.carry) next.initial = { ...options.initial, ...frame.carry } as TableInitial<T>;
  if (options.getRows) {
    // 예제가 감싼 `readOrders` 가 이 예제의 백엔드(기록하는 조회)로 가게 ctx 에 싣는다
    const read: GetRows<T> = options.getRows;
    (next as { getRows: GetRows<T> }).getRows = (request, ctx) =>
      read(request, { ...ctx, columns: options.columns, [FRAME_READER]: (asked: typeof request, given: typeof ctx) =>
        frame.recorder.getRows(asked, { ...given, columns: options.columns } as typeof ctx) } as typeof ctx);
  }
  return next;
}

/** 들고 온 조건으로 다시 띄울 때 — 사람이 지운 조건도 적용한 결과다. 열 기본값(filter.defaultValue)으로 다시 채우지 않는다 */
function withoutFilterDefaults<T extends RowData>(columns: KokoTableOptions<T>["columns"]): KokoTableOptions<T>["columns"] {
  return columns.map((column) => {
    const filter = (column as { filter?: unknown }).filter;
    return filter && typeof filter === "object" && (filter as { defaultValue?: unknown }).defaultValue !== undefined
      ? { ...column, filter: { ...filter, defaultValue: undefined } }
      : column;
  }) as KokoTableOptions<T>["columns"];
}

export function useKokoTable<T extends RowData>(options: KokoTableOptions<T>): KokoTableInstance<T> {
  const frame = useContext(ExampleFrame);
  const carried = Boolean(frame?.carry);
  // 열 배열은 같은 참조여야 한다 — 렌더마다 새로 만들면 요청이 새 참조가 된다
  const columns = useMemo(() => (carried ? withoutFilterDefaults(options.columns) : options.columns), [carried, options.columns]);
  const table = useBaseTable(frame ? adapt({ ...options, columns }, frame) : options);
  const search = bundleOf(table).search;
  // 주문 데모 · 피벗은 모드 · 서버를 바꿔 다시 띄워도 '초기화'가 처음 표의 시작 조건으로 간다(들고 온 조건이 아니라)
  const keepStart = Boolean(frame && (frame.keepStart || options.key === "landing-orders"));
  const resetTo = keepStart ? (frame?.carry ? frame.resetTo : search.initialParams) : undefined;
  if (resetTo && frame?.carry) {
    // 화면의 초기화 단추는 렌더 때 search.reset 을 읽는다 — 그 전에 갈아 끼운다
    const target = resetTo;
    search.reset = () => search.setParams(plain(target));
  }
  // 앞 표의 입력칸 그대로 — 즉시 조회로 바뀌었고 대기 중이었으면 바로 건다
  const carriedDraft = frame?.draft;
  const carriedPending = frame?.pending;
  useLayoutEffect(() => {
    if (!carriedDraft) return;
    search.setDraft(carriedDraft);
    if (carriedPending && search.searchMode === "auto") search.apply();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carriedDraft]);
  useApplyDraftWhenAuto(search);
  const sync = options.urlSync;
  const paramKey = (typeof sync === "object" ? sync.paramKey : undefined) ?? DEFAULT_URL_PARAM_KEY;
  // urlSync 객체는 렌더마다 새로 써도 된다 — 효과는 켜짐 여부와 이름만 본다
  const synced = Boolean(sync);
  const shareUrl = table.urlSync ? window.location.href : undefined;
  const { status, error, fetching, refetch, rows, total, request } = table;
  // 응답 패널 — 표가 받은 계약 응답의 meta · groups
  const response = bundleOf(table).data;
  const latest = useRef(refetch);
  latest.current = refetch;
  useLayoutEffect(() => {
    if (!frame) return;
    const answered = frame.local ? status !== "error" : table.mode === "server" && !fetching && status !== "error";
    frame.recorder.setLive({
      params: plain(search.params),
      resetTo,
      draft: plain(search.draft),
      pending: search.pendingApply,
      infinite: Boolean(table.more),
      request: plain(toWireRequest(request)),
      response: answered ? { data: rows, meta: response.meta ?? { total_count: total }, ...(response.groups ? { groups: response.groups } : {}) } : undefined,
      url: synced ? { paramKey, shareUrl: shareUrl ?? "" } : undefined,
      error: status === "error" ? error : undefined,
      fetching,
      refetch: () => latest.current(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, resetTo, search.params, search.draft, search.pendingApply, request, rows, total, response.meta, response.groups, status, error, fetching, synced, paramKey, shareUrl]);
  return table;
}

/** 프리셋은 표 안에, 공유와 이력은 표 밖에 둔다 */
function Framed<T extends RowData>({ props, Table }: { props: KokoTableProps<T>; Table: typeof BaseTable }) {
  const frame = useContext(ExampleFrame);
  if (!frame) return <Table {...props} />;
  const base = frame.screen as Partial<KokoTableProps<T>>;
  const merged = {
    ...base,
    ...props,
    layoutProps: { ...base.layoutProps, ...props.layoutProps },
    filterProps: { ...base.filterProps, ...props.filterProps },
  } as KokoTableProps<T>;
  const { table } = props;
  if (table && frame.presets) {
    merged.toolbarLeft = <><PresetsTool table={table} examples={frame.presets} />{merged.toolbarLeft}</>;
  }
  return <>
    {table && frame.features?.length ? <FrameTools table={table} features={frame.features} /> : null}
    <Table {...merged} />
  </>;
}

export function KokoTable<T extends RowData>(props: KokoTableProps<T>) {
  return <Framed props={props} Table={BaseTable} />;
}

export function VirtualKokoTable<T extends RowData>(props: KokoTableProps<T>) {
  return <Framed props={props} Table={BaseVirtualTable as typeof BaseTable} />;
}

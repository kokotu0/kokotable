import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from "react";
import { useIsFetching, useQuery } from "@tanstack/react-query";
import { conditions, defineColumns, type KokoColumn, type PivotSpec, type RelationField, type TableColumnDefs, type TableResponse, type TableState } from "kokotable";
import { type FilterField, type SearchState } from "kokotable/engine";
import { runClientPivot } from "kokotable/engine";
import { FilterInput, KokoTable, PivotTable, useKokoTable, type KokoTableProps } from "kokotable/table";
import { bundleOf, serverPivotResultFromLong, toServerSpec, type ServerPivotLongResponse } from "kokotable/engine";
import { useFilterArea, usePivotExecution, type PivotExecutionMode } from "kokotable/renderers/core";
import { LivePanel, ResultMetrics, useAnalysis, measureKey, selectedMetric, sortResult, type Config as PivotConfig, type Dataset } from "../pivotConfig";
import { rowDetail } from "./details";
import { useKit } from "../../kits";

type Child = Record<string, string | number | boolean | null>;
type Row = Record<string, string | number | boolean | null | Child[]>;
type Config = {
  name: string;
  title: string;
  url: string;
  client: boolean;
  searchMode: "auto" | "button";
  unit: string; direction: string; related: string[];
  fields: { choices?: string[]; key: string; header: string; type: "text" | "date" | "number" | "boolean" }[];
  primary: string[];
  relation?: { key: string; header: string; join: string; source: string; fields: RelationField[] };
  preset?: { label: string; values: Record<string, number> };
  pivot: { spec: PivotSpec; executionMode: PivotExecutionMode };
  /** 자료 · 선언을 파일로 옮긴 원본(real/seoul/) — 있으면 열과 표본을 여기서 쓴다 */
  declared?: {
    columns: TableColumnDefs<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    load: (url: string, signal?: AbortSignal) => Promise<unknown[]>;
  };
};

async function read<T>(url: string, signal?: AbortSignal, body?: unknown): Promise<T> {
  const response = await fetch(url, body
    ? { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : { signal });
  if (!response.ok) throw new Error("자료 조회 실패 (" + response.status + ")");
  return response.json();
}

async function sampleRows({ url, relation }: Config, signal: AbortSignal): Promise<Row[]> {
  if (!relation) return read<Row[]>(url, signal);
  const { source, join, key } = relation;
  const [parents, children] = await Promise.all([
    read<Child[]>(url, signal),
    read<Child[]>(new URL(source + ".json", url).href, signal),
  ]);
  const byParent = new Map<string | number | boolean, Child[]>();
  for (const child of children) {
    const id = child[join];
    if (id == null || id === "") continue;
    const group = byParent.get(id) ?? [];
    group.push(child);
    byParent.set(id, group);
  }
  return parents.map(parent => {
    const id = parent[join];
    return { ...parent, [key]: id == null ? [] : byParent.get(id) ?? [] };
  });
}

/** 표 이름마다 남기는 조건 — 모드 · 서버를 바꿔도 이어 본다. `url` 은 남길 때의 주소(다르면 첫 쪽부터) */
export type Conditions = { state: TableState; mode: PivotExecutionMode; more: boolean; pivot: PivotConfig; url: string };
export type Tool = "relation" | "pivot";
type Props = { config: Config; action?: { tool: Tool; done: () => void }; memory?: RefObject<Record<string, Conditions>> };

// 고유값이 많은 두 원본은 필터 적용 전에도 가능한 조합의 상한을 먼저 확인한다.
function validatePivot(name: string, config: PivotConfig) {
  const sizes: Record<string, number> = name === "seoul"
    ? { district: 25, dong: 314, band: 4, link: 2, matchStatus: 3, signed: 363, built: 61, floor: 65, households: 775 }
    : { title: 531, artist: 218, observed: 582, position: 50, week: 87, album: 336, song: 631 };
  if (name === "seoul" || name === "spotify") {
    const buckets: Record<string, number> = { year: 3, quarter: 4, month: 12, day_of_week: 7, week: 53, year_month: 36, year_quarter: 12,
      range_10k: 200, range_100k: 20, range_1m: 2, range_10m: 2, range_100m: 2 };
    const [rows, columns] = config.axes.map(axis => axis.reduce((n, item) =>
      n * (buckets[item.transform ?? "none"] ?? sizes[item.source] ?? Infinity), 1));
    if (rows > 1000 || rows * columns > 5000) {
      return "예상 조합이 너무 많습니다. 행을 1,000개, 전체 조합을 5,000개 이내로 줄이려면 축을 빼거나 날짜·금액을 묶으세요.";
    }
  }
  if (name === "complexes" || name === "agencies") {
    const sizes: Record<string, number> = { sales: 134, district: 25, dong: 241, agency: 8, yr: 3,
      artist: 10, title: 46, position: 47, song: 53, observed: 512 };
    const count = config.axes[0].reduce((n, item) => n * (sizes[item.source] ?? 1512), 1);
    if (count > 1000) return "행 종류가 많습니다. 자치구·거래 건수 또는 소속사·연도처럼 적은 항목으로 행을 묶으세요.";
  }
  if (config.having.some(rule => rule.agg === "count_distinct") ||
      config.sort.some(rule => config.values.some(v => v.agg === "count_distinct" && rule.key === measureKey(v)))) {
    return "여러 셀의 고유 개수는 합칠 수 없습니다. 집계 조건이나 정렬에서 다른 값을 선택하세요.";
  }
  if (config.axes.some(axis => axis.length > 3) || config.values.length > 6) {
    return "행과 열은 각각 3단계, 값은 6개까지 선택하세요.";
  }
  return "";
}

function Analysis({ config, action, memory }: Props) {
  const local = useRef<Record<string, Conditions>>({});
  const carry = memory ?? local;
  const sample = useQuery({
    queryKey: [config.url, "sample"],
    enabled: config.client,
    staleTime: Infinity,
    queryFn: ({ signal }) => config.declared ? config.declared.load(config.url, signal) as Promise<Row[]> : sampleRows(config, signal),
  });
  if (!config.client) return <Result key={config.url} carry={carry} memory={memory} action={action} config={config} />;
  if (sample.isError) return <div role="alert">표본을 받지 못했습니다. <button onClick={() => void sample.refetch()}>다시 시도</button></div>;
  if (!sample.data) return <p role="status">표본을 불러오는 중…</p>;
  return <Result key={config.url} carry={carry} memory={memory} action={action} config={config} data={sample.data} />;
}

const WIDE = ["title", "artist", "album", "name"];
const MEDIUM = ["area", "band", "parking"];

function columnOf({ key, header, type, choices }: Config["fields"][number]): KokoColumn<Row> {
  if (type === "boolean") return { type, key, header, group: true };
  if (choices) return { type: "text", key, header, group: true, size: key === "band" ? 165 : 140, options: choices, filter: "multiSelect" };
  const size = WIDE.includes(key) ? 210 : MEDIUM.includes(key) ? 165 : 135;
  if (type === "text") return { type, key, header, size, group: true, filter: { operators: "all" } };
  if (type === "date") return { type, key, header, size, group: true, filter: { operators: "all" } };
  const agg = key === "sales" ? "sum" : ["best", "lowest"].includes(key) ? "min" : key === "highest" ? "max" : "avg";
  return { type, key, header, size, filter: { operators: "all" }, agg };
}

// 구역 부품은 모듈에 두고 바뀌는 값은 문맥으로 받는다 — 렌더마다 새 부품이면 필터 입력이 다시 마운트된다.
const View = createContext<{ filters: (fields: FilterField[]) => ReactElement; crossTab: ReactElement | null; reset?: () => void }>({ filters: () => <></>, crossTab: null });
const regions: KokoTableProps<Row>["components"] = {
  FilterArea: function Filters(props) {
    return useContext(View).filters(useFilterArea({ source: props.source }).fields);
  },
  // 피벗을 열면 본문 자리에 교차표를 그리고 쪽 · 묶기 막대를 뺀다
  TableContent: function Content({ Default, ...props }) {
    return useContext(View).crossTab ?? <Default {...props} />;
  },
  Pagination: function Pages({ Default, ...props }) {
    return useContext(View).crossTab ? null : <Default {...props} />;
  },
  // '조건 초기화'는 조건만 비우고 고른 페이지당 행 수는 남긴다
  SearchBar: function Search({ Default, ...props }) {
    return <Default {...props} onReset={useContext(View).reset} />;
  },
  GroupingBar: function Groups({ Default, ...props }) {
    return useContext(View).crossTab ? null : <Default {...props} />;
  },
};

function Result({ config, action: externalAction, memory: memoryProvided, data, carry }: Props & { data?: Row[]; carry: NonNullable<Props["memory"]> }) {
  const { Button } = useKit();
  const { name, title, fields, relation, url, preset, pivot, searchMode } = config;
  const [previous] = useState(() => carry.current[name]);
  const [localAction, setLocalAction] = useState<Props["action"]>();
  const action = externalAction ?? localAction;
  const open = (tool: Tool) => setLocalAction({ tool, done: () => setLocalAction(undefined) });
  const [inspect, setInspect] = useState(false);
  const [pivotOpen, setPivotOpen] = useState(false);
  const [more, setMore] = useState(previous?.more ?? false);
  const dataset = useMemo<Dataset>(() => ({
    id: "real." + name, label: title, rows: [],
    fields: fields.map(({ key, header, type }) => ({
      id: key, label: header, type: type === "boolean" ? "text" : type,
      ...(key === "price" && { units: ["range_10k", "range_100k"] }),   // 만원 — 1억 · 10억
    })),
    initial: { ...pivot.spec, filters: [], having: [], sort: [] },
    validate: next => validatePivot(name, next),
  }), [name, title, fields, pivot]);
  const editor = useAnalysis(dataset, false, previous?.pivot ?? dataset.initial);
  const settings = editor.config;
  const [blocked, setBlocked] = useState(false);
  const [editing, setEditing] = useState(false);
  const [joined, setJoined] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const filters = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!action) return;
    if (action.tool === "pivot") {
      action.done();
      setEditing(true);
      return;
    }
    setEditing(false);
    if (!relation) setJoined(true);
    // 다른 보기에서 돌아온 경우 저장된 검색 조건을 복원한 뒤 편집을 시작한다.
    const frame = requestAnimationFrame(() => {
      action.done();
      const input = filters.current?.querySelector<HTMLInputElement>(relation
        ? "[data-relation-filter] input:not([type=hidden])" : "[data-related-fields] input:not([type=hidden])");
      if (!input) return;
      input.scrollIntoView({ block: "center", behavior: "instant" });
      input.focus({ preventScroll: true });
      if (!relation) return;
      if (input.hasAttribute("aria-haspopup")) input.click();
      else input.closest("[data-relation-filter]")?.querySelector("button")?.click();
    });
    return () => cancelAnimationFrame(frame);
  }, [action]);
  useLayoutEffect(() => {
    if (editing) {
      panel.current?.scrollIntoView({ block: "start", behavior: "instant" });
      panel.current?.focus({ preventScroll: true });
    }
  }, [editing, action]);
  useLayoutEffect(() => {
    function alignEditor() {
      filters.current?.querySelector<HTMLInputElement>('[data-relation-filter] input[aria-expanded="true"]')
        ?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    window.addEventListener("resize", alignEditor);
    return () => window.removeEventListener("resize", alignEditor);
  }, []);
  const columns = useMemo(() => config.declared?.columns as TableColumnDefs<Row> | undefined ?? defineColumns<Row>([
    ...fields.map(columnOf),
    ...(relation ? [{ type: "relation", key: relation.key, header: relation.header, hidden: "always", fields: relation.fields } satisfies KokoColumn<Row>] : []),
  ]), [config]);
  const table = useKokoTable<Row>({
    features: { group: true },
    key: name, columns,
    // 클라이언트는 받은 표본을, 서버는 조건마다 `POST url/query`
    ...(data ? { rows: data } : { getRows: (request, { signal }) => read<TableResponse<Row>>(url + "/query", signal, request) }),
    searchIn: fields.filter(f => f.type === "text").map(f => f.key),
    apply: searchMode === "auto" ? "instant" : "button",
    initial: { pageSize: 50, sort: "-idx" },
    rowId: row => String(row.idx),
    detail: rowDetail(name),
  });
  // 보던 조건으로 돌아온다 — 다른 주소(모드 · 서버를 바꿈)에서 왔으면 첫 쪽부터
  const { restore } = table;
  useLayoutEffect(() => {
    if (!previous) return;
    const state = previous.state as unknown as SearchState;
    restore((previous.url === url ? state : { ...state, pagination: { ...state.pagination, pageIndex: 0 } }) as unknown as TableState);
  }, [previous, restore, url]);
  // 쪽, 그룹, 표시 순서와 합계 표시 여부는 원본 집계 요청에 포함하지 않는다.
  const source = conditions(table.request);
  const spec: PivotSpec = { axes: settings.axes, values: settings.values, having: settings.having, maxPivotValues: settings.maxPivotValues };
  const key = JSON.stringify([url, source, { ...spec, values: spec.values.map(measureKey).sort() }]);
  const busy = useIsFetching({ queryKey: ["practice-pivot"] }) > 0;
  const problem = validatePivot(name, settings);
  const execution = usePivotExecution({
    executionMode: previous?.mode ?? pivot.executionMode,
    autoEnabled: editing || pivotOpen,
    enabled: !blocked && !problem && !busy,
    key, input: { source, spec, settings, key },
  });
  const { executed, dirty, mode } = execution;
  useLayoutEffect(() => {
    carry.current[name] = { state: table.state, mode, more, pivot: settings, url };
  }, [carry, name, url, table.state, mode, more, settings]);
  useLayoutEffect(() => {
    if (executed) setPivotOpen(true);
  }, [executed]);
  const matrix = useQuery({
    queryKey: ["practice-pivot", executed?.key],
    enabled: !!executed, retry: false, retryOnMount: false, staleTime: Infinity,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const { spec, source } = executed!;
      // 클라이언트는 조건에 맞는 행 전부를 받아 브라우저가 센다
      if (table.mode === "client") return runClientPivot(await table.fetchAll(), spec, { columns });
      const response = await read<ServerPivotLongResponse>(url + "/pivot", signal, { request: source, spec: toServerSpec(spec) });
      return serverPivotResultFromLong(response, spec);
    },
  });
  const [success, setSuccess] = useState<{ snapshot: NonNullable<typeof executed>; grid: ReturnType<typeof runClientPivot> }>();
  useLayoutEffect(() => {
    if (executed && matrix.data) setSuccess({ snapshot: executed, grid: matrix.data });
  }, [matrix.data, executed]);
  const outdated = success && success.snapshot.key !== key;
  const [lastView, setLastView] = useState<{ key: string; settings: PivotConfig }>();
  useLayoutEffect(() => {
    if (success && !outdated) setLastView({ key, settings });
  }, [key, settings, success, outdated]);
  const shown = outdated
    ? lastView?.key === success.snapshot.key ? lastView.settings : success.snapshot.settings
    : settings;
  const selected = selectedMetric(shown);
  const metric = shown.values.find(value => measureKey(value) === selected)!;
  const grid = useMemo(() => success && sortResult(success.grid, shown), [success, shown.sort]);
  function run() {
    if (busy || blocked || problem) return;
    setPivotOpen(true);
    if (dirty) execution.run();
    else if (matrix.isError) void matrix.refetch({ cancelRefetch: false });
    requestAnimationFrame(() => result.current?.scrollIntoView({ block: "start", behavior: "instant" }));
  }
  const presetActive = preset && Object.entries(preset.values).every(([id, value]) =>
    table.filters.operators[id] === "greaterThanOrEqualTo" && table.filters.values[id] === value);
  const togglePreset = () => {
    if (!preset) return;
    for (const [id, value] of Object.entries(preset.values)) table.filters.set(id, presetActive ? undefined : value, "greaterThanOrEqualTo");
    table.apply();
  };
  const pending = table.mode === "server" && table.fetching;
  const failed = table.status === "error";
  const grouped = table.group.by.length > 0;
  const served = bundleOf(table).data;
  const nodes = served.groups?.nodes;
  // 맨 위 그룹이 여러 쪽이면 보이는 그룹의 건수를 전체로 표시할 수 없다.
  const rowCount = nodes && nodes.length === table.total
    ? nodes.reduce((count, node) => count + node.count, 0)
    : served.meta?.row_count;
  const status = <strong role="status" data-total={pending || failed ? "" : table.total}>
    {pending ? "조회 중…" : failed ? "조회 실패"
      : "결과 " + table.total.toLocaleString("ko-KR") + (grouped ? "개 상위 그룹" + (typeof rowCount === "number" ? " · " + rowCount.toLocaleString("ko-KR") + "행" : "") : "행")}
  </strong>;
  const related = joined ? config.related : [];
  // 주요 필터만 먼저 보이고 나머지는 '필터 더 보기'로 펼친다
  const renderFilters = (inputs: FilterField[]) => {
    const primary = [...related, ...config.primary.filter(id => !related.includes(id))].flatMap(id => inputs.filter(f => f.id === id));
    const extra = inputs.filter(f => !config.primary.includes(f.id) && !related.includes(f.id));
    return <>
      {joined && <div className="practice-bar">
        <strong>{config.direction} · 연결된 열로 {title} 필터링</strong>
        <button type="button" onClick={() => setJoined(false)}>관련 열 접기</button>
      </div>}
      <div ref={filters} style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(270px, 100%), 1fr))" }}>
        {[...primary, ...(more ? extra : [])].map(field =>
          <div key={field.id} role="group" aria-label={String(field.header)} data-filter-field={field.id} data-related-fields={related.includes(field.id) || undefined}>
            <div style={{ fontSize: 13, marginBottom: 4 }}>{field.header}</div>
            <FilterInput field={field} />
          </div>)}
      </div>
      {!!extra.length && <div className="practice-bar">
        <Button type="button" size="sm" variant="outline" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? "필터 접기" : "필터 더 보기"}</Button>
      </div>}
    </>;
  };
  const corner = shown.axes.map(axis => axis.map(item => fields.find(f => f.key === item.source)?.header).join(" / ")).join(" × ");
  const distinct = metric.agg === "count_distinct";
  const crossTab = pivotOpen ? <section aria-label="피벗 결과" className="practice-result" ref={result}>
    {(outdated || dirty || busy || matrix.isError) && <div className="practice-bar" role="status">
      {busy ? "집계 중…" : matrix.isError ? "피벗 조회 실패" : "실행 전 변경 사항"}
      {success && outdated && " · 이전 실행 결과 표시 중"}
      {matrix.isError && !dirty && <button type="button" disabled={busy} onClick={run}>다시 실행</button>}
      {dirty && !editing && <Button type="button" disabled={!!problem || busy} onClick={run}>피벗 실행</Button>}
    </div>}
    <div className="practice-bar">
      <strong>집계값</strong>
      <ResultMetrics config={shown} dataset={dataset} onChange={metric => {
        if (outdated) setLastView({ key: success.snapshot.key, settings: { ...shown, metric } });
        if (settings.values.some(v => measureKey(v) === metric)) editor.change({ ...settings, metric });
      }} />
      <small>실행한 조건에 맞는 전체 행 기준{distinct ? " · 고유 개수는 셀별로만 표시" : ""}
        {shown.having.length > 0 && " · 합계에는 집계 조건으로 숨긴 행도 포함"}</small>
    </div>
    <div className="practice-pivot">
      {grid && (!grid.rows.length ? "조건에 맞는 행이 없습니다."
        : <PivotTable result={grid} maxHeight={420} corner={corner}
          showTotal={!distinct && settings.totals !== false} valueKey={selected}
          totalLabel={metric.agg === "avg" ? "평균" : "전체"}
          formatValue={(v, ctx) => distinct && ctx.row?.children?.length ? "–" : typeof v === "number" ? v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }) : "–"} />)}
    </div>
  </section> : null;
  return <>
    {!memoryProvided && <div className="practice-bar">
      <Button type="button" variant="outline" onClick={() => open("relation")}>관계 필터</Button>
      <Button type="button" variant="default" onClick={() => open("pivot")}>피벗 설정</Button>
    </div>}
    {preset && <section aria-label="예시 조건" className="practice-bar practice-presets">
      <strong>예시 조건</strong>
      <Button type="button" size="sm" variant={presetActive ? "default" : "outline"} aria-pressed={presetActive} onClick={togglePreset}>{preset.label}</Button>
      <span>{name === "seoul" ? "건축년도 2015년 · 1,000세대 · 세대당 주차 1.3대 이상" : "50위 안에 든 주가 10주 이상"}</span>
      {presetActive && <button type="button" onClick={togglePreset}>예시 해제</button>}
    </section>}
    {editing && <div ref={panel} className="practice-settings" tabIndex={-1}>
      <LivePanel dataset={dataset} editor={editor} onClose={() => setEditing(false)}
        mode={mode} setMode={execution.setMode} failed={matrix.isError} dirty={dirty} busy={busy} onBlocked={setBlocked} onRun={run} />
    </div>}
    {failed && <div role="alert">서버를 확인하거나 클라이언트 모드에서 표본을 열어 보세요. <button onClick={() => void table.refetch()}>다시 시도</button></div>}
    <View.Provider value={{ filters: renderFilters, crossTab, reset: () => {
      const size = table.page.size;
      table.reset();
      table.page.set({ size });
    } }}>
      <KokoTable table={table} title={title} components={regions}
        toolbarLeft={<div className="practice-bar practice-status">{status}<small>{grouped ? "기준 행 · " : "한 행 · "}{config.unit}</small>
          <div className="practice-views" role="tablist" aria-label="결과 보기">
            <button type="button" role="tab" aria-selected={!pivotOpen} onClick={() => { setPivotOpen(false); setEditing(false); }}>표</button>
            <button type="button" role="tab" aria-selected={pivotOpen} disabled={!executed && (!!problem || blocked)}
              onClick={() => executed ? setPivotOpen(true) : run()}>피벗</button>
          </div>
        </div>}
        labels={{ ui: { booleanTrue: "예", booleanFalse: "아니요", reset: "조건 초기화", groupingPlaceholder: "+ 또는 열을 끌어 그룹핑" } }}
        contentProps={{ stickyHeader: true, maxHeight: "58vh" }} />
    </View.Provider>
    <details onToggle={e => setInspect(e.currentTarget.open)}><summary>요청 · 응답{data && " (브라우저 계산)"}</summary>
      {inspect && <pre>{JSON.stringify({ url, request: table.request, response: pending ? undefined : { data: table.rows, total: table.total, meta: served.meta, groups: served.groups } }, null, 2)}</pre>}
      {inspect && pivotOpen && success && <pre>{JSON.stringify({ url: data ? url : url + "/pivot", request: success.snapshot.source, spec: success.snapshot.spec, result: grid }, null, 2)}</pre>}
    </details>
  </>;
}

export default Analysis;

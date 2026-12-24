import { useMemo, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Button, Chip, Divider, Paper, Stack, Typography } from "#story-controls";
import { extractExportData, toCsv, type CellErrors, type TableRequest, type TableResponse } from "kokotable";

/** 이 이야기의 가짜 서버 — 계약 응답 본문을 돌려준다 */
type ServerFn<T> = (request: TableRequest, ctx: { signal: AbortSignal }) => Promise<TableResponse<T>>;
import { applyPresetState, extractPresetState, type PresetState } from "kokotable/engine";
import { createLabelResolver, getValue, runClientQuery } from "kokotable/engine";
import { serverPivotResult, type ServerPivotResponse } from "kokotable/engine";
import { applyVirtualColumns, errorStatus } from "kokotable/renderers/core";
import { KokoTable, PivotTable, useKokoTable } from "#kit";
import { VirtualKokoTable } from "#kit/virtual";
import { makeColumns, makeRows, type SalesRow } from "./data";
import { makeGroupColumns, makeGroupRows } from "./data.grouping";
import { createFakeServer, withRequestLog, type RequestLogEntry } from "./fakeServer";

/**
 * 서버 모드 기능 — `useKokoTable({ getRows })` 로 만든 표에서 기능별로
 * **요청에 무엇이 실리고 응답이 어떻게 그려지는지** 하나씩 본다. 각 스토리 오른쪽이 요청 JSON 이다.
 */
const meta: Meta = { title: "서버 모드 기능", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const COLUMNS = makeColumns();
const ROWS = makeRows(400);
/** 선택 · 펼침이 서버 순서가 바뀌어도 같은 행에 남도록 행 id 를 idx 로 */
const rowId = (row: { idx: number }) => String(row.idx);

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}><Typography variant="body2">{children}</Typography></Alert>;
}

function JsonPanel({ title, value, chips, maxHeight = 480 }: { title: string; value: unknown; chips?: React.ReactNode; maxHeight?: number }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, flex: "0 1 360px", minWidth: 300 }}>
      <Typography variant="subtitle2" gutterBottom>{title}</Typography>
      {chips && <Stack direction="row" spacing={0.5} sx={{ mb: 1, flexWrap: "wrap", gap: 0.5 }}>{chips}</Stack>}
      <Divider sx={{ mb: 1 }} />
      <Box component="pre" sx={{ m: 0, fontSize: 11, lineHeight: 1.45, overflow: "auto", maxHeight }}>
        {JSON.stringify(value ?? null, null, 2)}
      </Box>
    </Paper>
  );
}

/** 요청을 기록하는 서버 — `getRows` 에 그대로 넘긴다. 로그는 최근 것이 위 */
function useLoggedServer<T>(server: ServerFn<T>, limit = 8) {
  const [log, setLog] = useState<RequestLogEntry[]>([]);
  const data = useMemo(() => withRequestLog(server, (entry) => setLog((prev) => [entry, ...prev].slice(0, limit))), [server, limit]);
  return { log, data };
}

function requestSummary(entry: RequestLogEntry) {
  const r = entry.request;
  return {
    seq: entry.seq, kind: entry.kind,
    pagination: r.pagination, columnFilters: r.columnFilters, sorting: r.sorting, globalFilter: r.globalFilter,
    grouping: r.grouping, groupExpansion: r.groupExpansion,
    aggregation: r.aggregation, virtualColumns: r.virtualColumns,
  };
}

function Layout({ children, panel }: { children: React.ReactNode; panel: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
      <Box sx={{ flex: "1 1 680px", minWidth: 0 }}>{children}</Box>
      {panel}
    </Stack>
  );
}

const BASE_SERVER = createFakeServer(ROWS, COLUMNS, { latency: 300 });

// ─────────────────────────────────────────────────────────────────────────────
// 1. 식 열 — 요청에 실리고, 응답 값이 열로 보인다

/** 실제 백엔드 `fill_virtual_columns` 자리 — 요청의 식을 평가해 응답 행에 싣는다 */
const VC_SERVER: ServerFn<SalesRow> = async (request, context) => {
  const response = await BASE_SERVER(request, context);
  return { ...response, data: applyVirtualColumns(response.data, request.virtualColumns) };
};

function VirtualColumnScreen() {
  const { log, data } = useLoggedServer(VC_SERVER);
  const table = useKokoTable({ getRows: data, columns: COLUMNS, initial: { pageSize: 15 }, rowId, formulaColumns: true });
  return (
    <Stack spacing={2}>
      <Guide>
        <code>formulaColumns</code> — 필터 구역 끝의 식 열 섹션에서 카드를 추가·수정하면(예: <code>{"{amount} * {quantity}"}</code>) <code>request.virtualColumns</code> 가 바뀌어
        재조회되고, 서버가 응답 행에 실어 준 값이 <b>같은 슬롯 이름의 열</b>로 표에 보인다. 헤더를 눌러 식 열로 정렬하면 <code>sorting</code> 에 <code>vc_1</code> 이 실린다.
      </Guide>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} chips={<Chip size="small" label={`virtualColumns ${Object.keys(table.request.virtualColumns ?? {}).join(", ") || "없음"}`} />} />}>
        <KokoTable table={table} title="식 열" contentProps={{ maxHeight: 760 }} />
      </Layout>
    </Stack>
  );
}

export const 가상_열: Story = { render: () => <Box sx={{ p: 3 }}><VirtualColumnScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 2. 묶기 — 최상위 노드 우선 · aggregation · 더 보기

// 말단 행이 묶음당 100건을 넘어야 기본 배치(100)에서 "더 보기" 가 보인다
const GROUP_ROWS = makeGroupRows(3000);
const GROUP_COLUMNS = makeGroupColumns();
const GROUP_SERVER = createFakeServer(GROUP_ROWS, GROUP_COLUMNS, { latency: 300 });

function GroupingScreen() {
  const { log, data } = useLoggedServer(GROUP_SERVER);
  const table = useKokoTable({ features: { group: true }, getRows: data, columns: GROUP_COLUMNS, initial: { pageSize: 100, groupBy: ["channel", "region"] }, rowId });
  return (
    <Stack spacing={2}>
      <Guide>
        묶으면 첫 요청은 백엔드 계약대로 최상위에 <code>groupExpansion: {"{ path: [], offset: pageIndex*pageSize, limit: pageSize }"}</code> 를
        실어 <b>최상위 묶음만</b>(<code>groups.nodes</code>) 받고, <code>aggregation</code>(열의 <code>agg</code>, 칩으로 바꾸면 요청이 다시 나간다)이 실린다.
        묶음을 펼치면 그 경로를 <code>path</code> 에 실은 <code>groupExpansion</code> 이 나가고, 하위는 기본 배치 100 단위라 100건을 넘는 말단에 "더 보기 (받은/전체)" 가 붙는다.
        배치 크기는 사용자 설정이 아니다(앱 기본값 <code>{"<KokoProvider defaults={{ groupBatchSize }}>"}</code>). 필터·정렬을 바꾸면 받아 둔 하위는 버리고 최상위부터 다시 받는다.
      </Guide>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} chips={<Chip size="small" label={`최상위 노드 ${table.group.items.filter((item) => item.type === "group" && item.depth === 0).length}개`} />} />}>
        <KokoTable table={table} title="서버 묶기" contentProps={{ maxHeight: 760 }} />
      </Layout>
    </Stack>
  );
}

export const 그룹핑_최상위노드_더보기: Story = { render: () => <Box sx={{ p: 3 }}><GroupingScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 3. 프리셋 — applyPresetState 뒤 재조회

const SAMPLE_PRESET: PresetState = {
  columnVisibility: { memo: false, quantity: false, active: false },
  columnOrder: ["idx", "status", "customer", "amount", "channel", "region", "ordered_at", "quantity", "active", "memo"],
  columnPinning: { left: ["idx"], right: [] },
  columnFilters: [{ id: "status", value: ["완료"] }, { id: "amount", value: [1_000_000, null] }],
  columnFilterFns: { status: "inArray", amount: "betweenInclusive" },
  globalFilter: "",
  sorting: [{ id: "amount", desc: true }],
  grouping: [],
  density: "compact",
  pagination: { pageIndex: 0, pageSize: 10 },
};

function PresetScreen() {
  const { log, data } = useLoggedServer(BASE_SERVER);
  const table = useKokoTable({ getRows: data, columns: COLUMNS, initial: { pageSize: 15 }, rowId });
  const [saved, setSaved] = useState<PresetState | null>(null);
  const [density, setDensity] = useState<PresetState["density"]>("comfortable");
  return (
    <Stack spacing={2}>
      <Guide>
        <code>applyPresetState(table.tanstack, preset)</code> 는 검색 부분을 즉시 적용하므로 <b>요청이 다시 나간다</b>(오른쪽 로그) —
        열 숨김·순서·고정·밀도는 화면 상태라 재조회 없이 바뀐다. "현재 상태 저장" 은 <code>extractPresetState</code>, 저장한 것을 다시 불러오면 같은 조건이 복원된다.
      </Guide>
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button size="small" variant="contained" onClick={() => applyPresetState(table.tanstack, SAMPLE_PRESET, { setDensity })}>샘플 프리셋 적용 (완료 · 100만 이상 · 금액↓)</Button>
        <Button size="small" variant="outlined" onClick={() => setSaved(extractPresetState(table.tanstack, { density }))}>현재 상태 저장</Button>
        <Button size="small" variant="outlined" disabled={!saved} onClick={() => saved && applyPresetState(table.tanstack, saved, { setDensity })}>저장한 프리셋 불러오기</Button>
        <Button size="small" onClick={() => table.reset()}>초기화</Button>
        <Chip size="small" label={`density: ${density}`} />
      </Stack>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} />}>
        <KokoTable table={table} title="프리셋 (서버)" density={density} contentProps={{ maxHeight: 760 }} />
      </Layout>
      {saved && <JsonPanel title="저장된 프리셋 (extractPresetState)" value={saved} maxHeight={760} />}
    </Stack>
  );
}

export const 프리셋_재조회: Story = { render: () => <Box sx={{ p: 3 }}><PresetScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 4. export — 서버 전체 행

function ExportScreen() {
  const { log, data } = useLoggedServer(BASE_SERVER);
  const table = useKokoTable({ getRows: data, columns: COLUMNS, initial: { pageSize: 10 }, rowId });
  const [csv, setCsv] = useState<{ rows: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const exportAll = async () => {
    setBusy(true);
    try {
      const rows = await table.fetchAll();
      const { columnVisibility, columnOrder } = table.tanstack.getState();
      setCsv({ rows: rows.length, text: toCsv(extractExportData({ columns: COLUMNS, rows, columnVisibility, columnOrder })) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack spacing={2}>
      <Guide>
        <code>table.fetchAll()</code> 는 지금 조건(필터·정렬·전역검색)으로 <b>첫 쪽, 쪽 크기 999999</b>(<code>PAGE_SIZE_ALL</code>)를 한 번 더 조회한다(50,000건이 넘으면 나눠 받는다. 로그의 <code>pagination: {"{ pageIndex: 0, pageSize: 999999 }"}</code>).
        받은 행을 <code>extractExportData({"{ columns, rows, columnVisibility, columnOrder }"})</code> 에 넘기면 보이는 열·순서대로 머리글이 잡히고 <code>toCsv</code> 가 문자열을 만든다.
        열 보이기로 숨긴 열은 CSV 에서도 빠진다. 필터를 걸고 다시 눌러 보라.
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button size="small" variant="contained" disabled={busy} onClick={() => void exportAll()}>{busy ? "조회 중…" : "전체 행 CSV 만들기"}</Button>
        {csv && <Chip size="small" color="success" label={`${csv.rows.toLocaleString()}행 · ${csv.text.length.toLocaleString()}자`} />}
      </Stack>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} />}>
        <KokoTable table={table} title="export 전체 행" contentProps={{ maxHeight: 760 }} />
      </Layout>
      {csv && (
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography variant="subtitle2" gutterBottom>CSV 앞부분</Typography>
          <Box component="pre" sx={{ m: 0, fontSize: 11, maxHeight: 760, overflow: "auto" }}>{csv.text.split("\r\n").slice(0, 8).join("\n")}</Box>
        </Paper>
      )}
    </Stack>
  );
}

export const export_전체행: Story = { render: () => <Box sx={{ p: 3 }}><ExportScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 5. 펼침 + 선택 — 캐시 갱신 후에도 유지 (rowId)

function DetailSelectionScreen() {
  // 서버 데이터가 바뀌는 상황 — 배열을 제자리에서 뒤집어 행 순번이 달라지게 한다
  const mutable = useRef(makeRows(120));
  const server = useMemo(() => createFakeServer(mutable.current, COLUMNS, { latency: 250 }), []);
  const { log, data } = useLoggedServer(server);
  const table = useKokoTable({
    getRows: data,
    columns: COLUMNS,
    initial: { pageSize: 10 },
    rowId,
    select: {
      onRowClick: true,
      actions: (rows) => <Button size="small" onClick={() => alert(rows.map((r) => r.idx).join(", "))}>선택 idx 보기</Button>,
    },
    detail: {
      render: (row) => (
        <Stack spacing={0.5}>
          {row.items.map((item, i) => <Typography key={i} variant="body2">{item.name} x {item.quantity}</Typography>)}
        </Stack>
      ),
      can: (row) => row.items.length >= 2,
    },
    rowActions: { header: "액션", render: (row) => <Button size="small" onClick={() => alert(`idx ${row.idx}`)}>보기</Button> },
  });
  const { expanded } = table.tanstack.getState();
  const expandedIds = expanded === true ? ["전체"] : Object.keys(expanded);
  return (
    <Stack spacing={2}>
      <Guide>
        선택·펼침 상태는 <b>행 id</b> 로 든다. <code>rowId</code> 를 주었으므로 "서버 순서 뒤집고 재조회" 를 눌러 행 순번이 바뀌어도
        같은 idx 행에 체크와 패널이 남는다(<code>rowId</code> 가 없고 행에 <code>id</code> 도 없으면 순번이 id 가 되어 다른 행으로 옮겨 간다 — 콘솔에 경고가 나온다).
        쪽을 넘겨도 선택은 유지되고, 선택 막대가 개수와 <code>select.actions</code> 를 보여 준다.
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button size="small" variant="outlined" onClick={() => { mutable.current.reverse(); table.refetch(); }}>서버 순서 뒤집고 재조회</Button>
        <Button size="small" onClick={() => table.refetch()}>같은 조건 재조회</Button>
        <Chip size="small" label={`선택 idx: ${table.selection.ids.join(", ") || "(없음)"}`} />
        <Chip size="small" label={`펼친 idx: ${expandedIds.join(", ") || "(없음)"}`} />
      </Stack>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} />}>
        <KokoTable table={table} title="펼침 + 선택 유지" contentProps={{ maxHeight: 760 }} />
      </Layout>
    </Stack>
  );
}

export const detail_panel_선택_유지: Story = { render: () => <Box sx={{ p: 3 }}><DetailSelectionScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 6. URL 동기화

function UrlSyncScreen() {
  const { log, data } = useLoggedServer(BASE_SERVER);
  const table = useKokoTable({
    key: "server-features-url", getRows: data, columns: COLUMNS, initial: { pageSize: 10 }, rowId, urlSync: { paramKey: "tp" },
  });
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <Stack spacing={2}>
      <Guide>
        <code>urlSync</code>(<code>key</code> 필요) — 걸린 조건이 바뀔 때마다 주소창 <code>tp=</code> 가 갱신되고(서버 요청과 같은 조건), 뒤로/앞으로 가면 URL 을 읽어 재조회한다.
        마운트 시 URL 에 <code>tp</code> 가 있으면 그것이 처음 조건이 된다 — 아래 공유 URL 을 새 탭에 붙여 넣어 보라.
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button size="small" variant="outlined" onClick={async () => setCopied(await table.urlSync!.copyShareUrl())}>공유 URL 복사</Button>
        {copied !== null && <Chip size="small" color={copied ? "success" : "error"} label={copied ? "복사됨" : "복사 실패"} />}
      </Stack>
      <Typography variant="caption" sx={{ wordBreak: "break-all" }}>{table.urlSync?.shareUrl}</Typography>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} />}>
        <KokoTable table={table} title="URL 동기화 (서버)" contentProps={{ maxHeight: 760 }} />
      </Layout>
    </Stack>
  );
}

export const URL_동기화: Story = { render: () => <Box sx={{ p: 3 }}><UrlSyncScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 7. 적용 조건 창

function AppliedFiltersScreen() {
  const { log, data } = useLoggedServer(BASE_SERVER);
  const table = useKokoTable({
    getRows: data,
    columns: COLUMNS,
    initial: { pageSize: 10, filters: { status: ["진행", "완료"] }, sort: "-amount" },
    history: true,
    rowId,
  });
  return (
    <Stack spacing={2}>
      <Guide>
        툴바 오른쪽 눈 아이콘(적용 조건 수 배지)이 <b>걸린 조건</b>을 열 머리글·연산자·값으로 풀어 보인다(기본 켜짐, 끄기는 <code>{"features: { appliedFilters: false }"}</code>).
        필터를 바꾸고 검색을 누르지 않으면 "미적용" 칩이 붙고 창 안의 "편집 중인 조건 적용" 이 <code>table.apply</code> 를 부른다 — 서버 요청은 걸린 값으로만 나간다.
        검색 이력(<code>history</code>)으로 이전 조건에 되돌아갈 수 있다.
      </Guide>
      <Stack direction="row" spacing={1}>
        <Button size="small" disabled={!table.history?.canGoBack} onClick={() => table.history?.back()}>이전 조건</Button>
        <Button size="small" disabled={!table.history?.canGoForward} onClick={() => table.history?.forward()}>다음 조건</Button>
        <Chip size="small" label={`이력 ${table.history?.size ?? 0}`} />
      </Stack>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} />}>
        <KokoTable table={table} title="적용 조건 창" contentProps={{ maxHeight: 760 }} />
      </Layout>
    </Stack>
  );
}

export const 적용_조건_창: Story = { render: () => <Box sx={{ p: 3 }}><AppliedFiltersScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 8. cellErrors — 서버 응답 행에 칸 단위 오류

function FieldErrorsScreen() {
  const { log, data } = useLoggedServer(BASE_SERVER);
  // 행 id(idx) → 열 id → 오류
  const [cellErrors, setCellErrors] = useState<CellErrors>({
    "1": { amount: "금액이 한도(500만)를 넘습니다" },
    "3": { memo: "메모는 필수입니다", quantity: "수량은 1 이상" },
  });
  // cellErrors 가 바뀌어도 자료 · 열이 그대로라 검색 상태는 유지된다
  const table = useKokoTable({ getRows: data, columns: COLUMNS, initial: { pageSize: 8 }, rowId, rowNumbers: true, cellErrors });
  return (
    <Stack spacing={2}>
      <Guide>
        <code>cellErrors</code>(행 id → 열 → 메시지) 가 해당 칸에 빨간 테두리 + 툴팁으로 그려진다.
        키가 <b>행 id</b>(여기선 idx)라 서버 쪽을 넘기면 오류가 그 행과 함께 사라졌다가, 돌아오면 다시 보인다 — 저장 응답의 행 오류를 행 id 로 그대로 넘긴다.
      </Guide>
      <Stack direction="row" spacing={1}>
        <Button size="small" onClick={() => setCellErrors({})}>에러 모두 지우기</Button>
        <Button size="small" onClick={() => setCellErrors({ "2": { customer: "등록되지 않은 거래처" }, "5": { amount: "음수 불가" } })}>idx 2·5 에 에러</Button>
      </Stack>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} chips={<Chip size="small" label={`cellErrors ${Object.keys(cellErrors).length}행`} />} />}>
        <KokoTable table={table} title="cellErrors (서버)" contentProps={{ maxHeight: 760 }} />
      </Layout>
    </Stack>
  );
}

export const fieldErrors: Story = { render: () => <Box sx={{ p: 3 }}><FieldErrorsScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 9. 에러 400 / 500

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function httpError(status: number, message: string): Error {
  return Object.assign(new Error(message), { status, response: { status } });
}

function ErrorScreen() {
  const [mode, setMode] = useState<"ok" | "400" | "500">("400");
  const attempts = useRef(0);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const server = useMemo<ServerFn<SalesRow>>(() => async (request, context) => {
    attempts.current += 1;
    if (modeRef.current === "400" && (request.columnFilters?.length ?? 0) > 0) {
      await delay(300);
      throw httpError(400, "cannot mix ∨ and ∧ in one expression: customer");
    }
    if (modeRef.current === "500" && attempts.current % 3 !== 0) {
      await delay(300);
      throw httpError(500, `Internal Server Error (시도 ${attempts.current})`);
    }
    return BASE_SERVER(request, context);
  }, []);
  const { log, data } = useLoggedServer(server);
  const table = useKokoTable({
    getRows: data,
    columns: COLUMNS,
    initial: { pageSize: 10, filters: { customer: "배추 ∨ 김치 ∧ 무" } },
    rowId,
  });
  return (
    <Stack spacing={2}>
      <Guide>
        조회 실패는 던지지 않고 <code>table.status === "error"</code> · <code>table.error</code> 로 실려 표 자리에 오류 안내가 그려진다.
        <b>400</b> 은 "필터를 해석할 수 없습니다" + <b>필터 초기화</b>(<code>table.reset</code> → 필터 없는 요청) 이고, <b>500</b> 은 "다시 시도"(<code>table.refetch</code>) 로 세 번째에 성공한다.
        표는 재시도하지 않아 바로 오류다(재시도가 필요하면 함수 안에서 한다).
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center">
        {(["400", "500", "ok"] as const).map((m) => (
          <Button key={m} size="small" variant={mode === m ? "contained" : "outlined"} onClick={() => { setMode(m); attempts.current = 0; table.refetch(); }}>{m}</Button>
        ))}
        <Chip size="small" color={table.status === "error" ? "error" : "default"} label={`status ${table.status} · HTTP ${errorStatus(table.error) ?? "-"} · 시도 ${attempts.current}`} />
      </Stack>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} />}>
        <KokoTable table={table} title="에러 400 / 500" contentProps={{ maxHeight: 760 }} />
      </Layout>
    </Stack>
  );
}

export const 에러_400_500: Story = { render: () => <Box sx={{ p: 3 }}><ErrorScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 10. 가상화 — 서버 쪽 500행

const BIG_SERVER = createFakeServer(makeRows(5_000), COLUMNS, { latency: 250 });

function VirtualServerScreen() {
  const { log, data } = useLoggedServer(BIG_SERVER);
  const table = useKokoTable({ getRows: data, columns: COLUMNS, initial: { pageSize: 500 }, rowId, rowNumbers: true });
  return (
    <Stack spacing={2}>
      <Guide>
        서버 쪽을 500행으로 받아 <code>VirtualKokoTable</code> 로 그린다 — DOM 의 tr 은 보이는 만큼이다. 쪽 크기 선택에 500 이 없으면 목록에 추가돼 보인다.
        행 번호는 <code>pageIndex * pageSize + 1</code> 부터 이어진다. 5,000건 서버에서 쪽을 넘겨 보라.
      </Guide>
      <Layout panel={<JsonPanel title="요청 로그" value={log.map(requestSummary)} chips={<Chip size="small" label={`받은 행 ${table.rows.length}`} />} />}>
        <VirtualKokoTable
          table={table} title="가상화 · 서버 쪽 500행" maxHeight={760} estimateRowHeight={37}
          paginationProps={{ pageSizeOptions: [100, 250, 500, 1000] }}
        />
      </Layout>
    </Stack>
  );
}

export const 가상화_500행: Story = { render: () => <Box sx={{ p: 3 }}><VirtualServerScreen /></Box> };

// ─────────────────────────────────────────────────────────────────────────────
// 11. 피벗 — serverPivotResult

interface PivotRequest {
  rows: string[];
  columns: string[];
  values: Array<{ source: string; agg: "SUM" }>;
  filter?: TableRequest;
}

/** 가짜 `PivotBuilder` — 행 축 × 열 축으로 평평한 행과 열 메타를 만든다 */
async function fakePivotServer(request: PivotRequest): Promise<ServerPivotResponse> {
  await delay(300);
  const { filtered } = runClientQuery(GROUP_ROWS, GROUP_COLUMNS, { ...(request.filter ?? {}), pagination: undefined });
  const rowKey = request.rows[0]!;
  const colKey = request.columns[0]!;
  const value = request.values[0]!;
  const valueKey = `${value.source}_${value.agg}`;
  const colValues = [...new Set(filtered.map((row) => String(getValue(row, colKey))))].sort();
  const buckets = new Map<string, Record<string, unknown>>();
  for (const row of filtered) {
    const rv = String(getValue(row, rowKey));
    const cv = String(getValue(row, colKey));
    const amount = getValue(row, value.source);
    const bucket = buckets.get(rv) ?? { [rowKey]: getValue(row, rowKey), [valueKey]: 0 };
    if (typeof amount === "number") {
      bucket[cv] = ((bucket[cv] as number | undefined) ?? 0) + amount;
      bucket[valueKey] = (bucket[valueKey] as number) + amount;
    }
    buckets.set(rv, bucket);
  }
  const labelOf = createLabelResolver(GROUP_COLUMNS);
  return {
    data: [...buckets.values()],
    columns: [
      { key: rowKey, label: rowKey, type: "row" },
      ...colValues.map((cv) => ({ key: cv, label: labelOf(colKey, cv) ?? cv, type: "group" as const })),
      { key: valueKey, label: "합계", type: "value" },
    ],
    rowKeys: [rowKey],
    valueKeys: [valueKey],
    meta: { total_count: buckets.size },
  };
}

function PivotScreen() {
  const [request, setRequest] = useState<PivotRequest>({ rows: ["channel"], columns: ["status_code"], values: [{ source: "amount", agg: "SUM" }] });
  const [response, setResponse] = useState<ServerPivotResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (next: PivotRequest) => {
    setRequest(next);
    setBusy(true);
    try { setResponse(await fakePivotServer(next)); } finally { setBusy(false); }
  };
  const result = useMemo(
    () => (response ? serverPivotResult(response, { labelOf: createLabelResolver(GROUP_COLUMNS) }) : null),
    [response],
  );
  return (
    <Stack spacing={2}>
      <Guide>
        피벗은 테이블 정의와 별개의 계약이다 — 서버 <code>PivotBuilder</code> 응답(평평한 행 + 열 메타 트리)을 <code>serverPivotResult(response, {"{ labelOf }"})</code> 가
        클라이언트 계산과 같은 <code>PivotResult</code> 로 바꾸고 <code>PivotTable</code> 이 그린다. 상태 코드(S1…)는 컬럼 선택지로 "대기/진행…" 라벨이 된다. 열 합계·총합계는 응답 행을 더한 값이다.
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button size="small" variant="contained" disabled={busy} onClick={() => void run(request)}>{busy ? "조회 중…" : response ? "다시 조회" : "피벗 조회"}</Button>
        <Button size="small" variant="outlined" onClick={() => void run({ ...request, rows: request.columns, columns: request.rows })}>행/열 전환</Button>
        <Button size="small" variant="outlined" onClick={() => void run({ ...request, rows: ["region"], columns: ["channel"] })}>지역 × 채널</Button>
        <Button size="small" variant="outlined" onClick={() => void run({ ...request, filter: { columnFilters: [{ id: "active", value: true }], columnFilterFns: { active: "equals" } } })}>사용 중만</Button>
        <Button size="small" onClick={() => void run({ ...request, filter: undefined })}>필터 해제</Button>
      </Stack>
      <Layout panel={<JsonPanel title="피벗 요청" value={request} chips={response ? <Chip size="small" label={`응답 행 ${response.data.length} · 열 ${response.columns.length}`} /> : undefined} />}>
        {result ? <PivotTable result={result} showTotal maxHeight={760} /> : <Typography variant="body2" color="text.secondary">"피벗 조회" 를 누르세요.</Typography>}
      </Layout>
      {response && <JsonPanel title="서버 응답 (ServerPivotResponse)" value={response} maxHeight={760} />}
    </Stack>
  );
}

export const 피벗_serverPivotResult: Story = { render: () => <Box sx={{ p: 3 }}><PivotScreen /></Box> };

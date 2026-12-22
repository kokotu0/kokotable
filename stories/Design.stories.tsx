import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Button, Chip, Paper, Skeleton, Stack, TableCell, TableRow, DarkPanel, darkExample, Tooltip, Typography,
} from "#story-controls";
import { InboxIcon } from "#story-controls";
import { defineColumns } from "kokotable";
import { formatAggValue, tableMemoryStore, type CellAlign, type DensityLevel, type KokoTableLabelsInput, type RendererStyles } from "kokotable/renderers/core";
import { KokoProvider, KokoTable, useKokoTable, type KokoTableComponents } from "#kit";
import { TableErrorState, type TableErrorStateProps } from "../packages/renderers/core/src/view/content/TableErrorFallback";
import { type AggregateChipProps } from "../packages/renderers/core/src/view/kit";
import { makeColumns, makeRows, type SalesRow } from "./data";
import { makeGroupColumns, makeGroupRows } from "./data.grouping";
import { createFakeServer } from "./fakeServer";

const rows = makeRows();
const COLUMNS = makeColumns();

/**
 * 디자인 — 밀도·정렬·라벨(다국어)·컴포넌트 교체·기본값 Provider·어두운 테마.
 * 앱 테마와 공통 KokoProvider 의 역할을 확인한다.
 */
const meta: Meta = { title: "디자인", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>{children}</Alert>;
}

// ── 밀도 ──

const DENSITY_COLUMNS = defineColumns<SalesRow>([
  { type: "number", key: "idx", header: "참조번호", cell: { chip: true }, filter: false },
  { type: "text", key: "customer", header: "거래처", size: 140 },
  { type: "number", key: "amount", header: "금액", size: 120 },
  { type: "text", key: "status", header: "상태", options: [] },
]);

function DensityTable({ density }: { density: DensityLevel }) {
  const table = useKokoTable({
    rows, columns: DENSITY_COLUMNS, initial: { pageSize: 6 },
    features: { filters: false, search: false, columnMenu: false },
  });
  return <KokoTable table={table} density={density} />;
}

export const 밀도: Story = {
  render: () => {
    const densities: DensityLevel[] = ["compact", "comfortable", "spacious"];
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 같은 정의의 표를 `density` 만 바꿔 세 번 그렸다. compact = small + 여백 축소, comfortable = small, spacious = medium.
          칸 여백과 함께 툴바·쪽 막대 둘레 간격도 바뀐다. 프리셋의 `density` 문자열을 그대로 넘기면 된다.
        </Guide>
        <Stack direction={{ xs: "column", lg: "row" }} spacing={2}>
          {densities.map((density) => (
            <Stack key={density} spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
              <Chip size="small" label={density} sx={{ alignSelf: "flex-start" }} />
              <DensityTable density={density} />
            </Stack>
          ))}
        </Stack>
      </Stack>
    );
  },
};

// ── 정렬 ──

/**
 * 셀 정렬 — 숫자 열은 기본 오른쪽(열의 `align` 기본값), 나머지는 표 단위 `cellAlign`(`KokoTable contentProps.cellAlign`,
 * Provider `defaults.cellAlign`)을 따른다. 열에 적은 `align` 이 늘 우선한다.
 */
export const 정렬_cellAlign: Story = {
  render: () => {
    const [align, setAlign] = useState<CellAlign>("center");
    const columns = useMemo(() => defineColumns<SalesRow>([
      { type: "text", key: "customer", header: "거래처", size: 160 },
      { type: "text", key: "channel", header: "채널 (align: left)", size: 160, align: "left" },
      { type: "number", key: "amount", header: "금액 (숫자 → right)", size: 160 },
      { type: "number", key: "quantity", header: "수량", size: 100 },
      { type: "text", key: "status", header: "상태", options: [] },
    ]), []);
    const table = useKokoTable({ rows, columns, initial: { pageSize: 8 } });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2"><code>cellAlign</code> 표 기본값 — 숫자 열은 오른쪽, 채널은 <code>align: "left"</code> 로 고정</Typography>
            {(["left", "center", "right"] as CellAlign[]).map((a) => (
              <Button key={a} size="small" variant={align === a ? "contained" : "outlined"} onClick={() => setAlign(a)}>{a}</Button>
            ))}
          </Stack>
        </Guide>
        <KokoTable table={table} contentProps={{ cellAlign: align }} />
      </Stack>
    );
  },
};

// ── 라벨 ──

const ENGLISH: KokoTableLabelsInput = {
  operators: {
    fuzzy: "Contains (ignore spaces)", contains: "Contains", notContains: "Not contains", equals: "Equals",
    notEquals: "Not equals", startsWith: "Starts with", endsWith: "Ends with", empty: "Is empty",
    notEmpty: "Is not empty", isEmpty: "Is empty", between: "Between (exclusive)", betweenInclusive: "Between",
    outsideRange: "Outside range", lessThan: "Less than", lessThanOrEqualTo: "At most", greaterThan: "Greater than",
    greaterThanOrEqualTo: "At least", inPeriod: "In period", inArray: "Any of", notInArray: "None of",
  },
  aggregations: {
    sum: "Sum", avg: "Avg", median: "Median", min: "Min", max: "Max", stddev: "Std dev",
    count_distinct: "Distinct", count_true: "Count", ratio: "Ratio", mode: "Mode",
  },
  ui: {
    search: "Search", reset: "Reset", filterTitle: "Filters", detailConditions: "More filters",
    filterMode: (label) => `Operator: ${label}`, changeFilterMode: "Change operator",
    empty: "No rows to show", loading: "Loading…", retry: "Retry", loadFailed: "Failed to load",
    badRequest: "The server rejected these filters", resetFilters: "Reset filters",
    loadMore: (loaded, total) => (total != null ? `Load more (${loaded} / ${total})` : `Load more (${loaded})`),
    expand: "Expand", collapse: "Collapse", selectAll: "Select all", selectRow: "Select row",
    expandGroup: "Expand this group", collapseGroup: "Collapse this group",
    expandToDepth: (depth, name) => `Expand to level ${depth} (${name})`, expandChildren: "Expand children",
    sortHint: "Click: sort · Shift+click: add sort", columnMenu: "column menu",
    resizeHandle: (id) => `Resize ${id}`, sortAsc: "Sort ascending", sortDesc: "Sort descending",
    clearSort: "Clear sort", pinLeft: "Pin left", pinRight: "Pin right", unpin: "Unpin",
    moveLeft: "Move left", moveRight: "Move right", hide: "Hide column", groupBy: "Group by this column",
    ungroup: "Remove from grouping", resetColumnSize: "Reset width",
  },
};

const NO_ROWS: SalesRow[] = [];

/**
 * 라벨 다국어 — `labels` 로 연산자·UI 문구·집계 라벨을 한 번에 바꾼다.
 * 지정하지 않은 키는 기본 한국어가 남는다 (아래 `dateBetween` 처럼).
 */
export const 라벨_다국어: Story = {
  render: () => {
    const [english, setEnglish] = useState(true);
    function Screen() {
      // 빈 표라 빈 상태 문구가 보인다
      const table = useKokoTable({ rows: NO_ROWS, columns: COLUMNS, initial: { pageSize: 15 } });
      return (
        <Stack spacing={2}>
          <KokoTable table={table} />
          <TableErrorState error={Object.assign(new Error("column 'foo' does not exist"), { status: 400 })} onRetry={() => {}} onResetFilters={() => {}} compact />
        </Stack>
      );
    }
    return (
      <Stack spacing={2}>
        <Guide>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2">
              <code>{"<KokoProvider labels={{ operators, ui, aggregations }}>"}</code> — 연산자 메뉴·검색 바·빈 상태·에러·컬럼 메뉴 문구가 함께 바뀐다.
            </Typography>
            <Button size="small" variant="outlined" onClick={() => setEnglish((v) => !v)}>
              {english ? "한국어로" : "To English"}
            </Button>
          </Stack>
        </Guide>
        <KokoProvider labels={english ? ENGLISH : undefined}>
          <Screen />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

function BrandEmpty() {
  return (
    <Stack alignItems="center" spacing={1} sx={{ py: 2 }}>
      <InboxIcon sx={{ fontSize: 40, color: "text.disabled" }} />
      <Typography variant="subtitle2">표시할 주문이 없습니다</Typography>
      <Typography variant="caption" color="text.secondary">조건을 바꾸거나 필터를 초기화해 보세요</Typography>
    </Stack>
  );
}

function BrandError({ error, onRetry }: TableErrorStateProps) {
  return (
    <Alert
      severity="warning"
      action={onRetry && <Button color="inherit" size="small" onClick={onRetry}>다시</Button>}
    >
      서비스 점검 중입니다 — {error?.message}
    </Alert>
  );
}

/** 헤더 셀의 정렬·키보드 이벤트와 참조를 그대로 전달한다. */
function BrandHeaderCell(props: React.ComponentPropsWithRef<"th">) {
  return <th {...props} style={{ ...props.style, backgroundColor: "#1e3a8a", color: "#fff" }} />;
}

/** 집계 칩 교체 — 칩 대신 굵은 숫자 + 작은 함수 라벨 */
function PlainAggregate({ aggFn, value, columnLabel }: AggregateChipProps) {
  return (
    <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }} aria-label={`${columnLabel ?? ""} ${aggFn}`}>
      <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>{formatAggValue(value, aggFn)}</Typography>
      <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>{aggFn}</Typography>
    </Box>
  );
}

function BlockSkeleton({ rows: count, columnCount }: { rows: number; columnCount: number }) {
  return (
    <TableRow>
      <TableCell colSpan={columnCount} sx={{ p: 2 }}>
        <Stack spacing={1}>
          {Array.from({ length: count }, (_, i) => <Skeleton key={i} variant="rounded" height={28} />)}
        </Stack>
      </TableCell>
    </TableRow>
  );
}

// 부품 이름 → 바꿀 부품. 컴포넌트 밖에 두어야 렌더마다 부품이 새로 마운트되지 않는다
const BRAND: Partial<KokoTableComponents> = {
  HeaderCell: BrandHeaderCell, EmptyState: BrandEmpty, ErrorFallback: BrandError, LoadingFallback: BlockSkeleton,
  AggregateChip: PlainAggregate,
};

const GROUP_COLUMNS = makeGroupColumns();
/** 상태마다 서버 하나 — 받는 중은 끝나지 않는 요청이다 */
const SERVERS = {
  data: createFakeServer(makeGroupRows(60), GROUP_COLUMNS),
  empty: createFakeServer([], GROUP_COLUMNS),
  error: () => Promise.reject(new Error("503 Service Unavailable")),
  loading: () => new Promise<never>(() => {}),
};
type ServerState = keyof typeof SERVERS;

function BrandScreen({ state }: { state: ServerState }) {
  const table = useKokoTable({ features: { group: true }, getRows: SERVERS[state], columns: GROUP_COLUMNS, initial: { groupBy: ["channel"] } });
  return <KokoTable table={table} components={BRAND} />;
}

/**
 * 빈 상태·에러·헤더 셀·집계 칩·로딩을 앱에 맞게 바꾼다 — `components` 에 부품 이름으로 넘긴다.
 * 표 하나는 `KokoTable components`, 앱 전체는 `KokoProvider components`.
 */
export const 컴포넌트_교체: Story = {
  render: () => {
    const [state, setState] = useState<ServerState>("data");
    return (
      <Stack spacing={2}>
        <Guide>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2">헤더 교체 · 그룹 집계 · 빈 표 · 오류와 재시도 · 로딩</Typography>
            {(Object.keys(SERVERS) as ServerState[]).map((s) => (
              <Button key={s} size="small" variant={state === s ? "contained" : "outlined"} onClick={() => setState(s)}>{s}</Button>
            ))}
          </Stack>
        </Guide>
        {/* 상태를 바꾸면 표를 새로 마운트해 첫 조회부터 본다 */}
        <BrandScreen key={state} state={state} />
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 기본값 Provider — `defaults` 로 밀도·페이지 크기 선택지·스켈레톤 행 수·컬럼 메뉴·sticky 헤더를 화면 전체에 정한다.
 * 컴포넌트 prop 이 있으면 prop 이 이긴다. 중첩 Provider 는 바깥 위에 병합된다.
 */
export const 기본값_Provider: Story = {
  render: () => {
    const [loading, setLoading] = useState(false);
    function Screen({ label }: { label: string }) {
      // 행이 `undefined` 면 받는 중 — 스켈레톤 행이 보인다
      const table = useKokoTable({ rows: loading ? undefined : rows, columns: COLUMNS, initial: { pageSize: 10 } });
      return (
        <Stack spacing={1}>
          <Typography variant="subtitle2">{label}</Typography>
          <KokoTable table={table} contentProps={{ maxHeight: 760 }} />
        </Stack>
      );
    }
    return (
      <Stack spacing={2}>
        <Guide>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2">
              바깥: <code>density: "compact", pageSizeOptions: [10, 25, 50], skeletonRows: 3</code> · 안쪽: <code>density: "spacious", features: {"{ columnMenu: false }"}</code> 만 덮어씀 (페이지 크기·스켈레톤은 바깥 값 유지)
            </Typography>
            <Tooltip title="로딩 상태로 전환해 스켈레톤 행 수를 본다">
              <Button size="small" variant="outlined" onClick={() => setLoading((v) => !v)}>{loading ? "데이터" : "로딩"}</Button>
            </Tooltip>
          </Stack>
        </Guide>
        <KokoProvider defaults={{ density: "compact", pageSizeOptions: [10, 25, 50], skeletonRows: 3 }}>
          <Screen label="바깥 Provider — compact · 10/25/50 · 스켈레톤 3" />
          <KokoProvider defaults={{ density: "spacious", features: { columnMenu: false } }}>
            <Screen label="안쪽 Provider — spacious · 컬럼 메뉴 없음 · 10/25/50 · 스켈레톤 3 (상속)" />
          </KokoProvider>
        </KokoProvider>
      </Stack>
    );
  },
};

export const MUI_테마: Story = {
  name: "어두운 테마",
  render: () => {
    function Screen() {
      const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 10 } });
      return (
        <Paper sx={{ p: 2 }}>
          <KokoTable table={table} />
        </Paper>
      );
    }
    return (
      <Stack spacing={2}>
        <Guide><Typography variant="body2"><code>{darkExample}</code> — 필터·헤더·본문·페이지네이션이 모두 다크 팔레트를 따른다.</Typography></Guide>
        <DarkPanel>
          <KokoProvider defaults={{ density: "compact" }}>
            <Screen />
          </KokoProvider>
        </DarkPanel>
      </Stack>
    );
  },
};

// ── 사용자 설정 기억 ──

/**
 * 사용자 설정 기억 — `remember: true`(이름 `key` 가 필요하다). 컬럼 폭(리사이즈)·순서(드래그·메뉴)·표시·고정·페이지 크기·그룹 컬럼 배치를
 * 표 `key` 별로 localStorage(`koko-table-memory`)에 남기고, 다음 방문 때 되살린다. 프리셋(검색 조건)과는 별개다.
 */
export const 사용자_설정_기억: Story = {
  render: () => {
    const table = useKokoTable({ key: "design-remember", rows: rows, columns: COLUMNS, remember: true, initial: { pageSize: 10 } });
    const [, force] = useState(0);
    return (
      <Stack spacing={2} sx={{ p: 3 }}>
        <Guide>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2">
              컬럼 폭을 끌거나, 헤더를 드래그해 순서를 바꾸거나, 컬럼을 숨기거나 페이지 크기를 바꾼 뒤 <b>스토리를 새로고침</b>하면 그대로다.
              저장소 key: <code>koko-table-memory</code> → <code>tables["design-remember"]</code>.
            </Typography>
            <Button size="small" variant="outlined" onClick={() => { tableMemoryStore.getState().clear("design-remember"); force((n) => n + 1); }}>기억 지우기</Button>
          </Stack>
        </Guide>
        <KokoTable table={table} title="판매 주문 (기억)" />
        <Box component="pre" sx={{ fontSize: 12, m: 0, p: 1, bgcolor: "action.hover", borderRadius: 1, overflowX: "auto" }}>
          {JSON.stringify(tableMemoryStore.getState().tables["design-remember"] ?? {}, null, 1)}
        </Box>
      </Stack>
    );
  },
};

// ── 자리 스타일 ──

// 앱 진입점에 두는 값 — 컴포넌트 밖에 두어야 함수 꼴 `cell` 의 정체성이 지켜져, 행 하나를 선택해도 그 행만 다시 그려진다
const APP_STYLES: RendererStyles = {
  headerCell: { style: { backgroundColor: "#1e3a8a", color: "#fff" } },
  row: ({ selected }) => selected ? { style: { backgroundColor: "#fce7f3" } } : undefined,
  filterLabel: { style: { color: "#2563eb" } },
  pagination: { style: { backgroundColor: "#64748b18", borderRadius: 4 } },
  cell: ({ columnId, value }) => columnId === "amount" && Number(value) > 3_000_000
    ? { style: { color: "#dc2626", fontWeight: 700 } } : undefined,
};

const APP_SLOT_CODE = `<KokoProvider defaults={{ density: "compact" }} styles={{
  headerCell: { style: { backgroundColor: "#1e3a8a", color: "#fff" } },
  row: ({ selected }) => selected ? { style: { backgroundColor: "#fce7f3" } } : undefined,
  filterLabel: { style: { color: "#2563eb" } },
  pagination: { style: { backgroundColor: "#64748b18", borderRadius: 4 } },
  cell: ({ columnId, value }) => columnId === "amount" && Number(value) > 3_000_000
    ? { style: { color: "#dc2626", fontWeight: 700 } } : undefined,
}}>
  <KokoTable table={table} />
</KokoProvider>`;

const STYLED_ROWS = makeRows(40);

/**
 * 자리 스타일 — KokoProvider 의 styles 로 각 자리의 스타일을 정한다. 부품은 그대로이고 스타일만 얹힌다.
 * 헤더 짙은 파랑 · 선택 행 분홍(`"&.koko-selected"`) · 300만 원 넘는 금액 칸 빨강(함수 꼴) · 필터 이름표 파랑 ·
 * 페이지네이션 회색 바탕. 자리 이름과 class 는 demo-site/docs/theming.md '자리 스타일'.
 */
export const 자리_스타일: Story = {
  name: "자리 스타일",
  render: () => {
    const table = useKokoTable({
      rows: STYLED_ROWS, columns: COLUMNS, initial: { pageSize: 6 },
      rowId: (row) => String(row.idx), select: { onRowClick: true },
      // 처음 고른 행 — 옵션에 처음 선택 칸이 없어 엔진 탈출구로 준다
      tanstack: { initialState: { rowSelection: { "2": true, "4": true } } },
    });
    return (
      <Stack spacing={2} sx={{ p: 3, maxWidth: 1180 }}>
        <Guide>
          <Typography variant="body2">
            아래 코드 그대로 그렸다. 줄을 눌러 선택하면 분홍이 되고, 모든 자리에는 class <code>koko-&lt;자리&gt;</code> 가 붙어 앱 CSS 로도 노릴 수 있다.
            밀도 compact 는 표 칸과 함께 필터 구역·툴바·페이지네이션 여백까지 좁힌다.
          </Typography>
        </Guide>
        <Typography variant="subtitle2">사용자가 쓰는 코드</Typography>
        <Box component="pre" sx={{ m: 0, p: 1.5, fontSize: 12, lineHeight: 1.5, bgcolor: "action.hover", borderRadius: 1, overflowX: "auto", whiteSpace: "pre" }}>
          {APP_SLOT_CODE}
        </Box>
        <Typography variant="subtitle2">그 코드가 그리는 모습</Typography>
        <KokoProvider defaults={{ density: "compact" }} styles={APP_STYLES}>
          <KokoTable table={table} />
        </KokoProvider>
      </Stack>
    );
  },
};

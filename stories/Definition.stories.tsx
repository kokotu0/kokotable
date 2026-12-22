import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Button, Card, CardContent as MuiCardContent, Chip, Divider, Paper, Stack, Typography,
} from "#story-controls";
import { EditIcon, DeleteIcon } from "#story-controls";
import type { CellErrors } from "kokotable";
import {
  KokoTable, useKokoTable, type PaginationProps, type TableContentProps,
} from "#kit";
// 별도 진입점 — 가상화를 쓰는 화면만 import 한다 (메인 진입점에는 없다)
import { VirtualKokoTable } from "#kit/virtual";
import { makeColumns, makeRows, type SalesRow } from "./data";
import { createFakeServer, withRequestLog, type RequestLogEntry } from "./fakeServer";

/**
 * 표 선언 — **훅 하나로 표를 만들고, 화면 하나로 그린다.**
 *
 * ```tsx
 * const table = useKokoTable({ rows, columns });   // 서버 모드면 rows 대신 getRows 에 함수
 * return <KokoTable table={table} title="판매 주문" />;
 * ```
 *
 * 정렬 · 필터 · 검색 · 열 메뉴는 기본으로 켜져 있다.
 * `features.group`과 열의 `group`으로 묶기를 켠다. 행 선택 · 펼침 · 행 작업은 `select` · `detail` · `rowActions` 로 더한다.
 */
const meta: Meta = { title: "시작/테이블 정의", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const ROWS = makeRows(200);
const COLUMNS = makeColumns();

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}><Typography variant="body2">{children}</Typography></Alert>;
}

function JsonPanel({ title, value, chips }: { title: string; value: unknown; chips?: React.ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, flex: "0 1 340px", minWidth: 280 }}>
      <Typography variant="subtitle2" gutterBottom>{title}</Typography>
      {chips && <Stack direction="row" spacing={0.5} sx={{ mb: 1, flexWrap: "wrap", gap: 0.5 }}>{chips}</Stack>}
      <Divider sx={{ mb: 1 }} />
      <Box component="pre" sx={{ m: 0, fontSize: 11, lineHeight: 1.45, overflow: "auto", maxHeight: 760 }}>
        {JSON.stringify(value ?? null, null, 2)}
      </Box>
    </Paper>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

/** 컬럼 + 데이터만 — 내장 기본값을 쓰는 화면이 나온다 */
function MinimalScreen() {
  const table = useKokoTable({ rows: ROWS, columns: COLUMNS });
  return (
    <Stack spacing={2}>
      <Guide>
        두 줄: <code>{"useKokoTable({ rows, columns })"}</code> → <code>{"<KokoTable table={table} />"}</code>.
        필터 · 위쪽 검색창 · 정렬 · 열 메뉴 · 열 끌기 · 폭 조절 · 열 보이기 · 적용 조건 · 쪽 나누기가 기본으로 켜져 있다. 묶기는 따로 켠다.
        행 · 건수 · 조건은 <code>table.rows · total · request</code> 로 그대로 읽는다.
      </Guide>
      <KokoTable table={table} title="판매 주문 (최소 선언)" />
    </Stack>
  );
}

export const 최소_정의: Story = {
  render: () => <Box sx={{ p: 3 }}><MinimalScreen /></Box>,
};

/** 기능 끄기 — 값이 boolean 이라 조건부로도 끈다 */
function FeaturesOffScreen() {
  const [admin, setAdmin] = useState(false);
  const table = useKokoTable({
    rows: ROWS,
    columns: COLUMNS,
    features: { columnDrag: admin, columnResize: admin, columnMenu: admin, group: false, appliedFilters: false },
  });
  return (
    <Stack spacing={2}>
      <Guide>
        <code>features</code> 로 기능을 켜거나 끈다 — <code>{"{ group: false, appliedFilters: false }"}</code> 처럼 적고, 값이 boolean 이라
        <code>{"{ columnDrag: isAdmin }"}</code> 도 된다. 끄면 사용자가 바꾸는 도구만 사라지고, <code>initial</code> 로 준 상태는 그대로 걸린다.
      </Guide>
      <Button size="small" variant="outlined" sx={{ alignSelf: "flex-start" }} onClick={() => setAdmin((v) => !v)}>
        {admin ? "관리자 — 열 도구 켜짐" : "일반 — 열 도구 꺼짐"}
      </Button>
      <KokoTable table={table} title="판매 주문 (기능 끄기)" />
    </Stack>
  );
}

export const 기능_끄기: Story = {
  render: () => <Box sx={{ p: 3 }}><FeaturesOffScreen /></Box>,
};

// ─────────────────────────────────────────────────────────────────────────────

// 행 id(`rowId` 가 돌려주는 idx) → 열 id → 오류. 정렬·쪽 넘김 뒤에도 그 행에 붙는다
const FULL_CLIENT_ERRORS: CellErrors = {
  "1": { amount: "금액이 한도(500만)를 넘습니다" },
  "3": { memo: "메모는 필수입니다" },
};

function FullClientScreen() {
  const [log, setLog] = useState<string[]>([]);
  const push = (line: string) => setLog((prev) => [line, ...prev].slice(0, 6));
  const table = useKokoTable({
    features: { group: true },
    key: "definition-full-client",
    rows: ROWS,
    columns: COLUMNS,
    initial: { pageSize: 20, sort: "-ordered_at" },
    urlSync: { paramKey: "tp" },
    history: { limit: 20 },
    rowId: (row) => String(row.idx),
    rowNumbers: true,
    select: {
      multi: true, onRowClick: true, can: (row) => row.status !== "취소",
      actions: (rows) => (
        <Button size="small" onClick={() => push(`선택 ${rows.length}건 내보내기: ${rows.map((r) => r.idx).join(", ")}`)}>내보내기</Button>
      ),
    },
    detail: {
      render: (row) => (
        <Typography variant="body2">
          {row.customer} · {row.items.map((i) => `${i.name} x ${i.quantity}`).join(", ")}
        </Typography>
      ),
      can: (row) => row.items.length >= 2,
    },
    rowActions: {
      header: "액션", position: "last", size: 90,
      items: [
        { id: "edit", label: "수정", icon: <EditIcon fontSize="small" />, onClick: (row) => push(`수정 idx ${row.idx}`) },
        { id: "delete", label: "삭제", icon: <DeleteIcon fontSize="small" />, danger: true, onClick: (row) => push(`삭제 idx ${row.idx}`) },
      ],
    },
    cellErrors: FULL_CLIENT_ERRORS,
  });
  return (
    <Stack spacing={2}>
      <Guide>
        옵션을 전부 채웠다 — 행 번호 · 선택(취소 건 제외, 행 클릭 선택)과 일괄 작업(<code>select.actions</code>) · 펼침(품목 2개 이상) · 행 작업 ·
        URL 동기화(<code>key</code> 필요) · 검색 이력 · <code>cellErrors</code>(idx 1 금액, idx 3 메모 — 행 id 키). 밀도 · 묶은 열 배치는 화면의 몫이라 <code>KokoTable</code> props 다.
        오른쪽 JSON 은 <code>table.request</code> 로, 묶으면 <code>grouping</code>·<code>aggregation</code> 이 실린다.
      </Guide>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Box sx={{ flex: "1 1 720px", minWidth: 0 }}>
          <KokoTable
            table={table}
            title="판매 주문 (전체 선언 · client)"
            density="compact"
            groupedColumnMode="reorder"
            toolbarRight={
              <Stack direction="row" spacing={0.5}>
                <Button size="small" disabled={!table.history?.canGoBack} onClick={() => table.history?.back()}>이전 조건</Button>
                <Button size="small" disabled={!table.history?.canGoForward} onClick={() => table.history?.forward()}>다음 조건</Button>
              </Stack>
            }
            layoutProps={{ collapsible: true, storageKey: "definition-full-client" }}
            contentProps={{ maxHeight: 760 }}
          />
        </Box>
        <Stack spacing={2} sx={{ flex: "0 1 340px" }}>
          <JsonPanel
            title="table.request"
            value={table.request}
            chips={
              <>
                <Chip size="small" label={`선택 ${table.selection.ids.length}`} />
                <Chip size="small" label={`이력 ${table.history?.size ?? 0}`} />
                <Chip size="small" color={table.urlSync?.shareUrl ? "primary" : "default"} label="urlSync" />
              </>
            }
          />
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography variant="subtitle2" gutterBottom>액션 로그</Typography>
            <Box component="pre" sx={{ m: 0, fontSize: 12 }}>{log.join("\n") || "(아직 없음)"}</Box>
          </Paper>
        </Stack>
      </Stack>
    </Stack>
  );
}

export const 전체_정의_client: Story = {
  render: () => <Box sx={{ p: 3 }}><FullClientScreen /></Box>,
};

// ─────────────────────────────────────────────────────────────────────────────

const SERVER_400 = createFakeServer(makeRows(400), COLUMNS, { latency: 300 });

function FullServerScreen() {
  const [log, setLog] = useState<RequestLogEntry[]>([]);
  // 요청 번호를 이어 세려고 기록 함수는 한 번만 만든다
  const server = useMemo(() => withRequestLog(SERVER_400, (entry) => setLog((prev) => [entry, ...prev].slice(0, 8))), []);
  const table = useKokoTable({
    features: { group: true },
    getRows: server,
    columns: COLUMNS,
    initial: { pageSize: 20 },
    rowId: (row) => String(row.idx),
    rowNumbers: true,
    select: true,
    detail: (row) => <Typography variant="body2">{row.customer} — 품목 {row.items.length}건</Typography>,
    formulaColumns: true,
  });
  return (
    <Stack spacing={2}>
      <Guide>
        같은 선언에서 <code>rows</code> 대신 <code>getRows</code> 에 함수 <code>{"(request, { signal }) => Promise<TableResponse>"}</code> 를 넣었다 — 그러면 서버 모드다.
        화면 코드는 클라이언트와 같다. 묶으면 <code>groupExpansion: {"{ path: [] … }"}</code> 로 <b>최상위 묶음만</b> 받고 펼칠 때 그 경로의 <code>groupExpansion</code> 이 나간다.
        식 열(<code>formulaColumns</code>, 필터 구역 끝)은 요청에 <code>virtualColumns</code> 로 실리며, 실제 서버는 응답 행에 값을 실어 준다(이 가짜 서버는 식을 평가하지 않아 열이 비어 보인다 — "서버 모드 기능 › 가상 열" 참고).
      </Guide>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Box sx={{ flex: "1 1 720px", minWidth: 0 }}>
          <KokoTable table={table} title="판매 주문 (전체 선언 · server)" contentProps={{ maxHeight: 760 }} />
        </Box>
        <JsonPanel
          title={`요청 로그 (최근 ${log.length})`}
          value={log.map((e) => ({
            seq: e.seq, kind: e.kind,
            pagination: e.request.pagination, grouping: e.request.grouping,
            groupExpansion: e.request.groupExpansion, aggregation: e.request.aggregation, virtualColumns: e.request.virtualColumns,
          }))}
          chips={<Chip size="small" color={table.fetching ? "primary" : "default"} label={table.fetching ? "조회 중" : `총 ${table.total}건`} />}
        />
      </Stack>
    </Stack>
  );
}

export const 전체_정의_server: Story = {
  render: () => <Box sx={{ p: 3 }}><FullServerScreen /></Box>,
};

// ─────────────────────────────────────────────────────────────────────────────

/** 본문 → 카드 격자 */
function SalesCards({ table }: TableContentProps<SalesRow>) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 1.5 }}>
      {table!.getRowModel().rows.map(({ original: row }) => (
        <Card key={row.idx} variant="outlined">
          <MuiCardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="subtitle2">{row.customer}</Typography>
              <Chip size="small" label={row.status} />
            </Stack>
            <Typography variant="body2" color="text.secondary">{row.channel} · {row.region}</Typography>
            <Typography variant="h6">{row.amount == null ? "-" : row.amount.toLocaleString("ko-KR")}</Typography>
          </MuiCardContent>
        </Card>
      ))}
    </Box>
  );
}

/** 쪽 나눔 → 기본 부품을 감싸 처음 · 끝 단추를 뺀다 */
function CompactPagination({ Default, ...props }: PaginationProps<SalesRow> & { Default: React.ComponentType<PaginationProps<SalesRow>> }) {
  return <Default {...props} showEdges={false} />;
}

function EmptyOrders() {
  return <Typography variant="body2">조건에 맞는 주문이 없습니다 — 필터를 초기화하세요.</Typography>;
}

function ComponentsScreen() {
  const table = useKokoTable({ rows: ROWS, columns: COLUMNS, initial: { pageSize: 12 } });
  const [cards, setCards] = useState(true);
  return (
    <Stack spacing={2}>
      <Guide>
        <code>components</code> 로 구역 하나씩 갈아 끼운다: <code>TableContent</code> 는 카드 격자로(단추로 표와 비교),
        <code>Pagination</code> 은 기본 부품(<code>Default</code>)을 감싸 처음 · 끝 단추를 빼고, <code>EmptyState</code> 는 안내 문구로.
        바꾼 부품은 기본 부품과 같은 props 를 받는다. 자리를 옮기려면 <code>TableRoot</code> 안에 부품을 직접 놓는다.
      </Guide>
      <KokoTable
        table={table}
        title="판매 주문 (구역 바꾸기)"
        toolbarRight={<Button size="small" variant="outlined" onClick={() => setCards((v) => !v)}>{cards ? "표로 보기" : "카드로 보기"}</Button>}
        components={{ TableContent: cards ? SalesCards : undefined, Pagination: CompactPagination, EmptyState: EmptyOrders }}
      />
    </Stack>
  );
}

export const 구역_바꾸기: Story = {
  render: () => <Box sx={{ p: 3 }}><ComponentsScreen /></Box>,
};

// ─────────────────────────────────────────────────────────────────────────────

const BIG_ROWS = makeRows(5_000);

function VirtualScreen() {
  const table = useKokoTable({
    rows: BIG_ROWS,
    columns: COLUMNS,
    features: { page: false },
    rowId: (row) => String(row.idx),
    rowNumbers: true,
    detail: (row) => <span>{row.customer}</span>,
  });
  return (
    <Stack spacing={2}>
      <Guide>
        가상 스크롤은 표 옵션이 아니라 화면이다 — 같은 표를 <code>kokotable/table/virtual</code> 의 <code>VirtualKokoTable</code> 로 그린다.
        <code>{"features: { page: false }"}</code> 로 {BIG_ROWS.length.toLocaleString()}행을 한 번에 올렸지만 DOM 의 tr 은 화면 높이 + overscan 만큼이다. 펼침 열도 그대로 동작한다.
      </Guide>
      <VirtualKokoTable table={table} title="판매 주문 (VirtualKokoTable)" maxHeight={760} estimateRowHeight={37} />
    </Stack>
  );
}

export const 가상화_정의: Story = {
  render: () => <Box sx={{ p: 3 }}><VirtualScreen /></Box>,
};

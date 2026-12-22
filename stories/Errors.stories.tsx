import { useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Button, Chip, Paper, Stack, Typography } from "#story-controls";
import { defineColumns, type CellErrors, type TableRequest, type TableResponse } from "kokotable";
import { runClientQuery } from "kokotable/engine";
import { errorStatus } from "kokotable/renderers/core";
import { KokoTable, useKokoTable } from "#kit";
import { TableErrorState } from "../packages/renderers/core/src/view/content/TableErrorFallback";
import { makeColumns, makeRows, type SalesRow } from "./data";

const ALL = makeRows(200);
const COLUMNS = makeColumns();

/**
 * 상태·에러 — 로딩(초기/재조회)·빈 상태·조회 실패(400/500)·칸 단위 오류를 **제자리에서** 그린다.
 * 조회 실패를 throw 해 ErrorBoundary 로 올리지 않으므로 표 트리가 살아 있고, 재시도·필터 초기화로 그대로 복구된다.
 * 조회 상태는 두 모드 모두 `table.status` 하나다. 가짜 서버는 스토리 안의 로컬 함수다.
 */
const meta: Meta = { title: "상태·에러", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function Guide({ children }: { children: React.ReactNode }) {
  return <Typography variant="body2" color="text.secondary">{children}</Typography>;
}

/** 정상 응답 — 클라이언트 엔진으로 요청을 해석한다 */
async function answer(request: TableRequest, delayMs: number): Promise<TableResponse<SalesRow>> {
  await delay(delayMs);
  const result = runClientQuery(ALL, COLUMNS, request);
  return { data: result.rows, meta: { total_count: result.total }, groups: null };
}

function httpError(status: number, message: string): Error {
  // axios(`response.status`)·fetch 래퍼(`status`) 양쪽 모양을 모두 흉내낸다
  return Object.assign(new Error(message), { status, response: { status } });
}

// ── 로딩 ──

function SlowScreen() {
  const table = useKokoTable({ getRows: (request) => answer(request, 3000), columns: COLUMNS, initial: { pageSize: 10 } });
  return (
    <Stack spacing={1}>
      <Guide>확인: 첫 조회가 3초 걸린다. 그동안 <code>status: "loading"</code> 이고 <code>skeletonRows=8</code> 만큼 스켈레톤 행이 그려진다(헤더는 그대로). 응답이 오면 행으로 바뀐다. 재조회 땐 스켈레톤이 아니라 상단 진행바만 뜬다.</Guide>
      <Chip size="small" sx={{ alignSelf: "flex-start" }} label={`status: ${table.status} · fetching: ${table.fetching}`} />
      <KokoTable table={table} contentProps={{ skeletonRows: 8 }} />
    </Stack>
  );
}

export const 초기로딩_스켈레톤: Story = { render: () => <Box sx={{ p: 3 }}><SlowScreen /></Box> };

function KeepRowsScreen() {
  const table = useKokoTable({ getRows: (request) => answer(request, 1500), columns: COLUMNS, initial: { pageSize: 10 } });
  return (
    <Stack spacing={1}>
      <Guide>
        확인: 쪽을 넘기거나 정렬을 바꾸면 1.5초 동안 <b>이전 행이 그대로 남고</b>(<code>status: "refreshing"</code>) 표 위에 진행바만 흐른다.
        빈 표가 번쩍이지 않는다. 첫 조회만 스켈레톤이다. 같은 조건 재조회는 <code>status</code> 는 그대로 두고 <code>fetching</code> 만 참이 된다.
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center">
        <Chip size="small" label={`status: ${table.status}`} />
        <Chip size="small" color={table.fetching ? "primary" : "default"} label={`fetching: ${table.fetching}`} />
        <Button size="small" onClick={() => table.refetch()}>같은 조건 재조회</Button>
      </Stack>
      <KokoTable table={table} />
    </Stack>
  );
}

export const 재조회중_이전행유지: Story = { render: () => <Box sx={{ p: 3 }}><KeepRowsScreen /></Box> };

// ── 빈 상태 ──

function EmptyScreen() {
  // 존재하지 않는 거래처로 걸러 0건을 만든다
  const table = useKokoTable({ rows: ALL, columns: COLUMNS, initial: { filters: { customer: "존재하지않는거래처" } } });
  return (
    <Stack spacing={1}>
      <Guide>확인: 조건에 맞는 행이 0건이면 <code>components.EmptyState</code> 가 기본 안내 대신 그려진다. "필터 초기화" 를 누르면 행이 돌아온다.</Guide>
      <KokoTable
        table={table}
        components={{
          EmptyState: () => (
            <Stack spacing={1} alignItems="center">
              <Typography variant="subtitle1">조건에 맞는 주문이 없습니다</Typography>
              <Typography variant="body2" color="text.secondary">현재 필터: {JSON.stringify(table.filters.values)}</Typography>
              <Button size="small" variant="outlined" onClick={() => table.reset()}>필터 초기화</Button>
            </Stack>
          ),
        }}
      />
    </Stack>
  );
}

export const 빈상태: Story = { render: () => <Box sx={{ p: 3 }}><EmptyScreen /></Box> };

// ── 에러 ──

function BadFilterScreen() {
  const table = useKokoTable({
    getRows: async (request) => {
      // 필터가 하나라도 있으면 서버가 해석을 거부한다고 가정 — 초기화하면 정상 응답
      if ((request.columnFilters?.length ?? 0) > 0) {
        await delay(300);
        throw httpError(400, "cannot mix ∨ and ∧ in one expression: customer");
      }
      return answer(request, 300);
    },
    columns: COLUMNS,
    initial: { pageSize: 10, filters: { customer: "배추 ∨ 김치 ∧ 무" } },
  });
  return (
    <Stack spacing={1}>
      <Guide>
        확인: 서버가 <code>{"{ status: 400 }"}</code> 오류를 내면 제목이 "필터를 해석할 수 없습니다" 로 바뀌고 서버 메시지가 아래 붙는다.
        "필터 초기화" 단추가 <code>table.reset</code> 을 불러 필터 없는 요청이 나가고 표가 복구된다.
      </Guide>
      <Chip size="small" sx={{ alignSelf: "flex-start" }} label={`status: ${table.status} · 현재 필터: ${JSON.stringify(table.filters.values)}`} />
      <KokoTable table={table} />
    </Stack>
  );
}

export const 에러_400_필터해석불가: Story = { render: () => <Box sx={{ p: 3 }}><BadFilterScreen /></Box> };

function RetryScreen() {
  const attempts = useRef(0);
  const table = useKokoTable({
    getRows: async (request) => {
      attempts.current += 1;
      if (attempts.current < 3) {
        await delay(400);
        throw httpError(500, `Internal Server Error (시도 ${attempts.current})`);
      }
      return answer(request, 400);
    },
    columns: COLUMNS,
    initial: { pageSize: 10 },
  });
  return (
    <Stack spacing={1}>
      <Guide>
        확인: 처음 두 번은 500 으로 실패한다 — 제목 "조회에 실패했습니다" + 메시지 + "다시 시도" 단추(<code>table.refetch</code>).
        세 번째 시도에서 성공하면 같은 자리에서 행이 그려진다(트리 재마운트 없음).
      </Guide>
      <Chip size="small" sx={{ alignSelf: "flex-start" }} label={`시도 횟수: ${attempts.current} · status: ${table.status} · HTTP ${errorStatus(table.error) ?? "-"}`} />
      <KokoTable table={table} />
    </Stack>
  );
}

export const 에러_500_재시도: Story = { render: () => <Box sx={{ p: 3 }}><RetryScreen /></Box> };

/** 기본 오류 안내 대신 — 상태 코드로 문구를 고른다 */
function OrdersError({ error, onRetry }: { error?: Error | null; onRetry?: () => void }) {
  const code = errorStatus(error);
  return (
    <Alert severity={code === 403 ? "warning" : "error"} action={<Button color="inherit" size="small" onClick={onRetry}>재시도</Button>}>
      {code === 403 ? "이 목록을 볼 권한이 없습니다. 관리자에게 요청하세요."
        : code === 400 ? "검색 조건을 서버가 해석하지 못했습니다."
          : `조회 중 문제가 생겼습니다 (HTTP ${code ?? "?"})`}
      {" — "}{error?.message}
    </Alert>
  );
}

function CustomErrorScreen() {
  const [status, setStatus] = useState<400 | 403 | 500>(403);
  const table = useKokoTable({
    getRows: async () => { await delay(300); throw httpError(status, `서버 응답 ${status}`); },
    key: `custom-error-${status}`,   // 다른 상태면 다른 표 — 다시 부른다
    columns: COLUMNS,
    initial: { pageSize: 10 },
  });
  return (
    <Stack spacing={1}>
      <Guide>
        확인: <code>components.ErrorFallback</code> 이 있으면 기본 오류 안내 대신 그것을 그린다. 여기서는 <code>errorStatus(error)</code> 로 상태 코드를 읽어
        403 은 권한 안내, 400 은 필터 안내, 그 외는 일반 안내를 그린다. 단추로 서버 상태 코드를 바꿔 보라(표 <code>key</code> 가 바뀌어 다시 조회한다).
      </Guide>
      <Stack direction="row" spacing={1}>
        {([400, 403, 500] as const).map((s) => (
          <Button key={s} size="small" variant={status === s ? "contained" : "outlined"} onClick={() => setStatus(s)}>{s}</Button>
        ))}
      </Stack>
      <KokoTable table={table} components={{ ErrorFallback: OrdersError }} />
    </Stack>
  );
}

export const 에러_커스텀_ErrorFallback: Story = { render: () => <Box sx={{ p: 3 }}><CustomErrorScreen /></Box> };

// ── 칸 단위 오류 ──

const EDIT_COLUMNS = defineColumns<SalesRow>([
  { type: "number", key: "idx", header: "참조번호", cell: { chip: true }, filter: false },
  { type: "text", key: "customer", header: "거래처", size: 160, edit: true },
  { type: "number", key: "amount", header: "금액", size: 130, edit: true },
  { type: "number", key: "quantity", header: "수량", size: 100, edit: true },
  { type: "text", key: "memo", header: "메모", edit: true },
]);

function FieldErrorsScreen() {
  // 행 id(여기선 idx) → 열 id → 문구
  const [cellErrors, setCellErrors] = useState<CellErrors>({
    "1": { amount: "금액이 한도(500만)를 넘습니다" },
    "3": { memo: "메모는 필수입니다", quantity: "수량은 1 이상" },
    "6": { customer: "등록되지 않은 거래처" },
  });
  const table = useKokoTable({
    rows: ALL, columns: EDIT_COLUMNS, initial: { pageSize: 8 }, rowId: (row) => String(row.idx), cellErrors,
    edit: {
      onCommit: (value, row, columnId) => {
        (row as unknown as Record<string, unknown>)[columnId] = value;
        const id = String(row.idx);
        setCellErrors((prev) => {
          const rowErrors = { ...prev[id] };
          delete rowErrors[columnId];
          return { ...prev, [id]: rowErrors };
        });
      },
    },
  });
  return (
    <Stack spacing={1}>
      <Guide>
        확인: <code>cellErrors</code> 로 얹은 오류가 해당 칸에 빨간 배경 + 테두리(<code>aria-invalid</code>)로 그려지고, 마우스를 올리면 툴팁으로 메시지가 뜬다.
        키는 행 id(여기선 idx)와 열 id 다 — 정렬하거나 쪽을 넘겨도 그 행에 붙는다. 칸을 더블클릭해 값을 고치면 그 칸의 오류를 지운다.
      </Guide>
      <Stack direction="row" spacing={1}>
        <Button size="small" onClick={() => setCellErrors({})}>에러 모두 지우기</Button>
        <Button size="small" onClick={() => setCellErrors({ "2": { amount: "새 에러" } })}>idx 2 금액에 에러</Button>
      </Stack>
      <KokoTable table={table} />
      <Box component="pre" sx={{ fontSize: 12, m: 0 }}>{JSON.stringify(cellErrors, null, 1)}</Box>
    </Stack>
  );
}

export const 셀_fieldErrors: Story = { render: () => <Box sx={{ p: 3 }}><FieldErrorsScreen /></Box> };

// ── 단독 ──

export const TableErrorFallback_단독: Story = {
  render: () => (
    <Stack spacing={2} sx={{ p: 3, maxWidth: 720 }}>
      <Guide>확인: 표 밖에서도 쓸 수 있는 에러 UI. 400 은 "필터를 해석할 수 없습니다" + 필터 초기화, 500 은 일반 제목, `onRetry`/`onResetFilters` 가 없으면 버튼도 없다. `compact` 는 여백을 줄인다.</Guide>
      <Paper variant="outlined">
        <TableErrorState error={httpError(400, "unknown operator 'fuzzy2' for column customer")} onRetry={() => alert("retry")} onResetFilters={() => alert("reset")} />
      </Paper>
      <Paper variant="outlined">
        <TableErrorState error={httpError(500, "Internal Server Error")} onRetry={() => alert("retry")} />
      </Paper>
      <Paper variant="outlined">
        <TableErrorState error={new Error("Network Error")} title="네트워크에 연결할 수 없습니다" />
      </Paper>
      <Paper variant="outlined">
        <TableErrorState compact error={httpError(400, "compact 모드")} onRetry={() => alert("retry")} onResetFilters={() => alert("reset")} />
      </Paper>
    </Stack>
  ),
};

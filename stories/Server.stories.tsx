import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Chip, Divider, Paper, Stack, Typography } from "#story-controls";
import { type TableColumnDefs } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";
import { makeColumns } from "./data";
import {
  createFakeServer, failingQueryFn, fakeQueryFn, withRequestLog, type RequestLogEntry,
} from "./fakeServer";
import { makeGroupColumns, makeGroupRows, type GroupRow } from "./data.grouping";

/**
 * 서버 모드 — 걸린 조건(`TableRequest`)을 그대로 서버에 보낸다.
 *
 * 화면 코드는 클라이언트 모드와 **같다.** 자료 자리만 `rows` 대신 `getRows` 에 함수를 준다 —
 * 필터 · 본문 · 쪽 막대는 `<KokoTable>` 이 그대로 그린다.
 */
const meta: Meta = { title: "서버 모드", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const COLUMNS = makeColumns();

function ServerScreen() {
  const table = useKokoTable({ getRows: fakeQueryFn, columns: COLUMNS, initial: { pageSize: 15 } });
  return <KokoTable table={table} title="판매 주문 (서버)" />;
}

export const 목록조회: Story = {
  render: () => <Box sx={{ p: 3 }}><ServerScreen /></Box>,
};

function ServerGroupingScreen() {
  // 묶으면 표가 `groupExpansion: { path: [] … }` 를 실어 최상위 묶음만 받고, 말단 행은 펼칠 때 가져온다
  const table = useKokoTable({
    features: { group: true },
    getRows: fakeQueryFn, columns: COLUMNS, initial: { pageSize: 100, groupBy: ["channel", "region"] },
  });
  return <KokoTable table={table} title="판매 주문 (서버 묶기)" />;
}

/**
 * 서버 그룹핑 — 최상위 그룹 노드를 먼저 받고 펼칠 때 하위를 가져온다.
 * 배치는 기본 100 이다 — 400건 데이터라 "더 보기" 는 안 보이고, 더 보기 예시는 아래 "groupExpansion_최상위우선" 스토리에 있다.
 */
export const 서버그룹핑: Story = {
  render: () => <Box sx={{ p: 3 }}><ServerGroupingScreen /></Box>,
};

/** 조회 실패 — 표를 지우지 않고 제자리에 오류와 '다시 시도' 를 보인다 */
export const 조회실패: Story = {
  render: () => {
    function FailingScreen() {
      const table = useKokoTable({ getRows: failingQueryFn, columns: COLUMNS });
      return <KokoTable table={table} title="판매 주문 (실패하는 서버)" />;
    }
    return <Box sx={{ p: 3 }}><FailingScreen /></Box>;
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// 그룹핑 스토리 추가분 — 데이터는 `data.grouping.ts` (NULL·코드값 섞임)

const GROUP_ROWS = makeGroupRows(3000); // 말단이 그룹당 100건을 넘어야 기본 배치(100)에서 "더 보기" 가 보인다
const GROUP_COLUMNS: TableColumnDefs<GroupRow> = makeGroupColumns();
/** 요청의 `aggregation` 을 존중하는 가짜 서버 — 기본 집계는 없다 */
const groupServer = createFakeServer(GROUP_ROWS, GROUP_COLUMNS, { latency: 300 });

const KIND_LABEL: Record<RequestLogEntry["kind"], string> = {
  list: "목록",
  groupNodes: "최상위 그룹 노드 (groupExpansion.path [])",
  groupExpansion: "하위 확장 (groupExpansion.path)",
};

function RequestLog({ entries }: { entries: RequestLogEntry[] }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, flex: "0 1 400px", minWidth: 300 }}>
      <Typography variant="subtitle2" gutterBottom>요청 순서 ({entries.length})</Typography>
      <Divider sx={{ mb: 1 }} />
      <Stack spacing={1} sx={{ maxHeight: 760, overflow: "auto" }}>
        {entries.length === 0 && <Typography variant="body2" color="text.disabled">아직 요청이 없습니다</Typography>}
        {entries.map((entry) => (
          <Box key={entry.seq}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Chip size="small" label={`#${entry.seq}`} />
              <Chip
                size="small"
                color={entry.kind === "groupNodes" ? "primary" : entry.kind === "groupExpansion" ? "secondary" : "default"}
                label={KIND_LABEL[entry.kind]}
              />
            </Stack>
            <Box component="pre" sx={{ m: 0, mt: 0.5, fontSize: 11, lineHeight: 1.4, color: "text.secondary" }}>
              {JSON.stringify(
                {
                  pagination: entry.request.pagination,
                  grouping: entry.request.grouping,
                  groupExpansion: entry.request.groupExpansion,
                  aggregation: entry.request.aggregation,
                  sorting: entry.request.sorting,
                },
                null, 1,
              )}
            </Box>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}

/** 요청을 기록하는 서버 — `getRows` 에 그대로 넘긴다 */
function useLoggedServer(limit: number) {
  const [log, setLog] = useState<RequestLogEntry[]>([]);
  const getRows = useMemo(
    () => withRequestLog(groupServer, (entry) => setLog((prev) => [...prev.slice(-(limit - 1)), entry])),
    [limit],
  );
  return { log, getRows };
}

function HeaderFirstScreen() {
  const { log, getRows } = useLoggedServer(100);
  const table = useKokoTable({
    features: { group: true },
    getRows, columns: GROUP_COLUMNS, initial: { pageSize: 100, groupBy: ["channel", "region"] },
  });
  const headerCount = table.group.items.filter((item) => item.type === "group" && item.depth === 0).length;

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        <Typography variant="body2">
          첫 요청은 백엔드 계약대로 <code>groupExpansion: {"{ path: [], offset: pageIndex*pageSize, limit: pageSize }"}</code> 를
          실어 <b>최상위 그룹 노드만</b> 받습니다 — 응답 <code>data</code> 는 비어 있고 <code>groups.nodes</code> 에
          {headerCount}개 노드(건수·집계)만 옵니다(<code>groupHeaderOnly</code> 는 보내지 않습니다). 노드를 <b>펼칠 때</b>
          그 경로를 <code>path</code> 에 실은 <code>groupExpansion</code> 요청이 나가고, 하위는 100개씩 배치로 와서 <b>"더 보기 (받은/전체)"</b> 가 붙습니다.
          오른쪽 로그에서 순서를 확인하세요. 필터·정렬을 바꾸면 받아 둔 하위는 버리고 최상위부터 다시 받습니다.
        </Typography>
      </Alert>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Box sx={{ flex: "1 1 560px", minWidth: 0 }}>
          <KokoTable table={table} title="최상위 우선" contentProps={{ maxHeight: 760, stickyHeader: true }} />
        </Box>
        <RequestLog entries={log} />
      </Stack>
    </Stack>
  );
}

/** 최상위 노드 먼저 → 펼칠 때 하위 로드 → 배치 "더 보기". 요청 로그로 순서를 보인다 */
export const groupExpansion_최상위우선: Story = {
  render: () => <Box sx={{ p: 3 }}><HeaderFirstScreen /></Box>,
};

function MultiLevelAggScreen() {
  const { log, getRows } = useLoggedServer(20);
  // 처음 집계는 열의 `agg` 선언 — 묶기 막대 톱니의 집계 칩으로 바꾸면 요청이 다시 나간다
  const table = useKokoTable({
    features: { group: true },
    getRows, columns: GROUP_COLUMNS, initial: { pageSize: 100, groupBy: ["channel", "region", "status_code"] },
  });

  const lastAgg = log.length > 0 ? log[log.length - 1]!.request.aggregation : undefined;

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        <Typography variant="body2">
          3단 서버 그룹핑(채널 → 지역 → 상태). 가짜 서버는 요청의 <code>aggregation</code> 을 <b>그대로 존중</b>해
          각 레벨 노드의 <code>aggregates</code> 를 계산합니다 — 묶기 막대 톱니의 집계 칩을 바꾸면 요청이 다시 나가고 모든 단계의 집계가 바뀝니다.
          각 단계 헤더의 집계는 서버가 그 경로의 원본 행으로 계산한 값이라(하위 헤더를 다시 더한 것이 아님) AVG 도 정확합니다.
          상태 노드는 코드("S3")를 라벨("완료")로 보여 줍니다 (열의 <code>options</code>).
        </Typography>
      </Alert>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Stack spacing={2} sx={{ flex: "1 1 560px", minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" component="pre" sx={{ m: 0 }}>
            마지막 요청의 aggregation = {JSON.stringify(lastAgg)}
          </Typography>
          <KokoTable table={table} title="다단 집계" contentProps={{ maxHeight: 760, stickyHeader: true }} />
        </Stack>
        <RequestLog entries={log} />
      </Stack>
    </Stack>
  );
}

/** 서버 3단 그룹핑 — 요청 `aggregation` 이 각 레벨 노드 집계에 그대로 반영된다 */
export const 서버그룹핑_다단_집계: Story = {
  render: () => <Box sx={{ p: 3 }}><MultiLevelAggScreen /></Box>,
};

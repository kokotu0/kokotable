import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Chip, Divider, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography,
} from "#story-controls";
import { defineColumns, type AggregationId } from "kokotable";
import { AGG_LABELS, type AggFnKey } from "kokotable/engine";
import { type GroupRowLayout } from "kokotable/renderers/core";
import {
  KokoProvider, KokoTable, SortControl, useKokoTable, type KokoTableInstance,
} from "#kit";
import { orderNumber } from "./data";
import { CHANNELS, REGIONS, STATUS_OPTIONS, makeGroupColumns, makeGroupRows, type GroupRow } from "./data.grouping";
import { createFakeServer, withRequestLog, type RequestLogEntry } from "./fakeServer";

const rows = makeGroupRows(200);

/**
 * 그룹핑 — 기준 바(드래그·키보드) · 집계 함수 선택 · 다단 롤업 · NULL 그룹 · 정렬과의 관계 ·
 * 서버 요청에 실리는 `aggregation`.
 *
 * 처음 묶기는 표 옵션 `initial.groupBy`, 처음 집계는 열의 `agg` 선언이다. 묶기 막대와 오른쪽 톱니(그룹 설정)는
 * `<KokoTable>` 이 그린다 — 클라이언트 모드는 표 엔진이 묶고, 서버 모드는 같은 값이 요청에 실린다.
 */
const meta: Meta = { title: "그룹핑", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

type AggKey = "idx" | "status_code" | "amount" | "quantity" | "active";

/**
 * 스토리마다 처음 집계를 달리하려고 `makeGroupColumns` 와 같은 열을 `agg` 만 바꿔 선언한다.
 * 준 열만 집계한다 — 나머지는 톱니 · 헤더 메뉴에서 더할 수 있다.
 */
function groupColumns(agg: Partial<Record<AggKey, AggregationId[]>>) {
  return defineColumns<GroupRow>([
    { ...orderNumber, group: false, agg: agg.idx },
    { type: "text", key: "customer", group: true, header: "거래처", size: 150 },
    { type: "text", key: "channel", group: true, header: "채널", options: CHANNELS },
    { type: "text", key: "region", group: true, header: "지역", options: REGIONS },
    { type: "text", key: "status_code", group: true, header: "상태", options: STATUS_OPTIONS, agg: agg.status_code },
    { type: "number", key: "amount", header: "금액", size: 130, agg: agg.amount, group: false },
    { type: "number", key: "quantity", header: "수량", size: 90, agg: agg.quantity, group: false },
    { type: "boolean", key: "active", group: true, header: "사용", agg: agg.active },
    { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 150, group: false },
  ]);
}

/** 클라이언트 묶기 표 — 한 쪽에 다 올린다 */
function useGroupTable(columns: ReturnType<typeof groupColumns>, groupBy: string[]) {
  return useKokoTable({ features: { group: true }, rows, columns, initial: { pageSize: 500, groupBy } });
}

/** 지금 펼쳐 보이는 맨 위 묶음 노드 */
function topGroups<T>(table: KokoTableInstance<T & object>) {
  return table.group.items.flatMap((item) => (item.type === "group" && item.depth === 0 ? [item.node] : []));
}

const CONTENT = { maxHeight: 760, stickyHeader: true } as const;

function Guide({ children }: { children: React.ReactNode }) {
  return (
    <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>
      {children}
    </Alert>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

const DRAG_COLUMNS = makeGroupColumns();

function DragScreen() {
  const table = useGroupTable(DRAG_COLUMNS, []);
  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
            <Typography variant="body2" component="div">
              1. <b>헤더 셀</b>(채널·지역·상태·거래처)을 잡아 아래 바에 놓으세요 — 바가 파랗게 바뀌며 "여기에 놓아 그룹 추가" 가 뜹니다.
              금액·수량·주문일 헤더는 놓으면 바가 붉어지며 거절됩니다(값이 행마다 달라 그룹이 의미 없음).<br />
              2. 바 안의 <b>칩(⋮⋮ 손잡이)을 끌어</b> 다른 칩 앞뒤에 놓으면 계층 순서가 바뀝니다 (파란 세로선이 놓일 자리, 점선은 제자리).<br />
              3. 칩의 <b>x</b> 를 누르거나, 칩을 <b>바 밖으로 끌어내</b> 놓으면 그 기준이 해제됩니다.<br />
              4. 화살표 버튼과 + 메뉴는 키보드용으로 그대로 남아 있습니다.<br />
              5. 오른쪽 <b>톱니(그룹 설정)</b> 에 그룹 컬럼 배치(앞으로 모으기 / 본문에서 빼기)와 집계 함수가 있습니다 — 보통은 만질 일이 없습니다.
              단계 펼치기는 그룹이 생기면 첫 데이터 컬럼 <b>헤더의 이중 화살표</b>(좌클릭 순환·우클릭 메뉴)입니다.
            </Typography>
        </Guide>
        <Typography variant="caption" color="text.secondary">
          table.group.by = {JSON.stringify(table.group.by)}
        </Typography>
        <KokoTable table={table} showEmptyGroupingBar title="묶기 막대 끌기" contentProps={CONTENT} />
      </Stack>
    </Box>
  );
}

/**
 * 그룹핑 바 드래그.
 * - 헤더 셀을 끌어 바에 놓으면 그룹 기준이 된다 (`HeaderCell draggableGroup`, `text/koko-column`)
 * - 바 안의 칩을 끌어 다른 틈에 놓으면 계층 순서가 바뀐다
 * - 칩의 x 를 누르거나, 칩을 바 밖으로 끌어내 놓으면 해제된다
 * 좌우 화살표 버튼·+ 메뉴는 그대로 있어 키보드로도 같은 조작이 된다.
 */
export const 그룹핑바_드래그: Story = { render: () => <DragScreen /> };

// ─────────────────────────────────────────────────────────────────────────────

const ALL_FN_COLUMNS = groupColumns({
  amount: ["sum", "avg", "min", "max"],
  quantity: ["sum"],
  status_code: ["count_distinct"],
  active: ["count_true"],
});

function HeaderAggScreen() {
  const table = useGroupTable(ALL_FN_COLUMNS, ["channel"]);
  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
            <Typography variant="body2">
              그룹 행이 <b>컬럼별 셀</b>로 그려집니다 — 그룹값은 채널 컬럼 아래, 집계는 <b>그 컬럼 아래</b> 칩으로
              (<code>합계: 1,234</code> 꼴, 함수별 색). 금액처럼 함수가 둘 이상이면 <b>칩을 눌러</b> 합계 → 평균 → 최소 → 최대로
              바꿀 수 있습니다. 집계 함수를 바꾸려면 오른쪽 톱니(집계 설정) 또는 헤더 우클릭 메뉴의 "집계" 를 씁니다 — 보통은 컬럼 정의의 `setAgg` 초기값으로 충분해 만질 일이 없습니다. 상태(enum)는 고유 개수만,
              사용(boolean)은 참 개수만 뜹니다. NULL 금액은 SQL 처럼 집계에서 빠집니다 (평균의 분모에도 안 들어감).
              점선 칩(중간값·표준편차·점유율·최빈값)은 클라이언트 전용이라 서버 모드에서는 보내지 않습니다.
            </Typography>
        </Guide>
        <Typography variant="caption" color="text.secondary" component="pre" sx={{ m: 0 }}>
          table.request.aggregation = {JSON.stringify(table.request.aggregation)}
        </Typography>
        <KokoTable table={table} title="그룹 헤더 집계" contentProps={CONTENT} />
      </Stack>
    </Box>
  );
}

/**
 * 그룹 헤더에 집계가 붙는다. 집계 설정(톱니)·헤더 메뉴 "집계" 로 함수를 켜고 끄면 즉시 반영된다.
 * COUNT 는 그룹 헤더의 `(n)` 이 담당하므로 별도 함수가 없다.
 */
export const 그룹헤더_집계: Story = { render: () => <HeaderAggScreen /> };

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 펼쳐 보이는 묶음마다 "상위 count = 하위 묶음 count 합" · "상위 합계 = 하위 합계의 합" 을 확인한다.
 * 화면 순서 목록(`table.group.items`)의 `parentIndex` 로 부모를 찾으므로 펼친 단계만 본다.
 */
function verifyRollup<T>(table: KokoTableInstance<T & object>): { nodes: number; ok: boolean } {
  const items = table.group.items;
  let nodes = 0;
  let ok = true;
  for (const item of items) {
    if (item.type !== "group") continue;
    nodes += 1;
    const children = items.flatMap((child) => (child.type === "group" && child.parentIndex === item.index ? [child.node] : []));
    if (children.length === 0) continue;
    if (children.reduce((acc, child) => acc + child.count, 0) !== item.node.count) ok = false;
    const sumAmount = children.reduce((acc, child) => acc + (Number(child.aggregates?.amount?.sum) || 0), 0);
    if (Math.round(sumAmount) !== Math.round(Number(item.node.aggregates?.amount?.sum) || 0)) ok = false;
  }
  return { nodes, ok };
}

const ROLLUP_COLUMNS = groupColumns({ amount: ["sum", "avg"], quantity: ["sum"] });

function RollupScreen() {
  const table = useGroupTable(ROLLUP_COLUMNS, ["channel", "region", "status_code"]);
  const check = verifyRollup(table);
  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
            <Typography variant="body2">
              채널 → 지역 → 상태 3단. 오른쪽 <b>펼치기</b> 를 누르면 한 계층씩 열립니다. 그룹 행 배경은 depth 마다 한 단계씩
              어두워지고, 그룹값은 <b>그 depth 의 그룹 컬럼 아래</b>(채널 → 지역 → 상태 셀)에, 집계 칩은 금액·수량 컬럼 아래에 놓입니다.
              각 행의 <code>(n)</code> 은 하위 말단 행 수이고 <b>합계</b> 는 하위 합의 합입니다 — 아래 검증은 펼친
              노드마다 "상위 = 하위 합" 을 확인한 결과입니다. 금액 칩을 눌러 <b>평균</b> 으로 바꾸면 말단 행 기준(가중 평균)이라
              하위 평균을 단순 평균한 값과 다릅니다. 상태는 코드("S3")가 아니라 라벨("완료")로 보입니다.
            </Typography>
        </Guide>
        <Chip
          size="small" sx={{ alignSelf: "flex-start" }}
          color={check.ok ? "success" : "error"}
          label={check.ok ? `롤업 검증 통과 (펼친 ${check.nodes} 노드)` : "롤업 불일치"}
        />
        <KokoTable table={table} title="다단 롤업" contentProps={CONTENT} />
      </Stack>
    </Box>
  );
}

/**
 * 3단 그룹(채널 → 지역 → 상태). 상위 헤더의 `(n)` 은 그 아래 말단 행 수고, SUM 은 하위 SUM 의 합이다.
 * AVG 는 하위 평균의 평균이 **아니라** 말단 행 기준 평균이다(가중). 단계 펼치기로 한 층씩 연다.
 */
export const 다단_rollup: Story = { render: () => <RollupScreen /> };

// ─────────────────────────────────────────────────────────────────────────────

const NULL_COLUMNS = groupColumns({ amount: ["sum", "avg"], idx: ["count_distinct"] });

function NullGroupScreen() {
  const table = useGroupTable(NULL_COLUMNS, ["region"]);
  const nullCount = useMemo(() => rows.filter((row) => row.region === null).length, []);
  const tops = topGroups(table);
  const last = tops[tops.length - 1];
  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
            <Typography variant="body2">
              지역이 비어 있는 행 {nullCount}건이 <b>"(비어 있음)"</b> 그룹으로 묶여 <b>맨 마지막</b>에 옵니다
              (현재 마지막 그룹: <code>{String(last?.groupValue)}</code> / {last?.count}건).
              금액이 NULL 인 행은 합·평균에서 빠지고 <code>(n)</code> 에는 포함됩니다 — SQL 의 COUNT(*) 대 SUM(col) 관계와 같습니다.
              지역 → 채널로 바꿔도 NULL 은 각 단계의 마지막입니다.
            </Typography>
        </Guide>
        <KokoTable table={table} title="NULL 그룹" contentProps={CONTENT} />
      </Stack>
    </Box>
  );
}

/**
 * NULL 그룹. `region` 이 비어 있는 행이 12% 섞여 있다 — 그룹 헤더는 "(비어 있음)" 이고
 * 값 오름차순 정렬 뒤 **마지막**에 온다 (정렬 규칙과 같은 NULLS LAST). 금액 NULL 은 집계에서 무시된다.
 */
export const NULL_그룹: Story = { render: () => <NullGroupScreen /> };

// ─────────────────────────────────────────────────────────────────────────────

const SORT_COLUMNS = groupColumns({ amount: ["sum"] });

function SortThenGroupScreen() {
  const table = useGroupTable(SORT_COLUMNS, ["channel"]);
  const sorting = table.sort.by;
  // 첫 그룹의 말단 순서가 정렬을 따르는지 확인
  const firstLeaf = topGroups(table)[0]?.rows ?? [];
  const sortedOk = useMemo(() => {
    const first = sorting[0];
    if (!first) return null;
    const desc = first.startsWith("-");
    const id = (desc ? first.slice(1) : first) as keyof GroupRow;
    for (let i = 1; i < firstLeaf.length; i += 1) {
      const a = firstLeaf[i - 1]![id];
      const b = firstLeaf[i]![id];
      if (a === null || b === null) continue;
      if (desc ? a < b : a > b) return false;
    }
    return true;
  }, [firstLeaf, sorting]);

  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            헤더를 눌러 정렬을 바꾸세요 (Shift+클릭으로 다중 정렬). 그룹 헤더 순서는 그대로 그룹 값 오름차순이지만,
            그룹을 펼치면 <b>말단 행은 정렬 순서</b>로 보입니다. 정렬이 먼저 끝나고 그룹핑은 그 결과를 묶기만
            하기 때문입니다 — 서버 모드에서도 `sorting` 이 `groupExpansion` 요청에 그대로 실려 같은 결과가 됩니다.
          </Typography>
        </Guide>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="caption" color="text.secondary">
            table.sort.by = {JSON.stringify(sorting)}
          </Typography>
          {sortedOk !== null && (
            <Chip size="small" color={sortedOk ? "success" : "error"} label={sortedOk ? "첫 그룹 말단 순서 = 정렬" : "정렬 불일치"} />
          )}
        </Stack>
        {/* 완성 화면 안의 부품은 그 화면의 표를 본다 — 정렬 막대에 props 가 없다 */}
        <KokoTable table={table} title="정렬 후 그룹" toolbarRight={<SortControl />} contentProps={CONTENT} />
      </Stack>
    </Box>
  );
}

/**
 * 정렬 후 그룹. 정렬(금액 내림차순 등)이 먼저 적용되고 그룹핑은 그 결과를 묶는다 —
 * 그룹 순서는 그룹 값 기준이지만, 각 그룹 **안의 말단 행 순서는 정렬을 그대로 따른다.**
 */
export const 정렬후_그룹: Story = { render: () => <SortThenGroupScreen /> };

// ─────────────────────────────────────────────────────────────────────────────

const SERVER_COLUMNS = makeGroupColumns();
const groupServer = createFakeServer(rows, SERVER_COLUMNS, { latency: 250 });

function RequestAggregationScreen() {
  const [sent, setSent] = useState<RequestLogEntry | undefined>();
  // 실제로 나간 본문을 잡는다 — 펼침(하위 확장) 요청은 빼고 목록 · 최상위 요청만
  const getRows = useMemo(
    () => withRequestLog(groupServer, (entry) => { if (entry.kind !== "groupExpansion") setSent(entry); }),
    [],
  );
  const table = useKokoTable({
    features: { group: true },
    getRows, columns: SERVER_COLUMNS, initial: { pageSize: 100, groupBy: ["channel", "region"] },
  });
  const sentRequest = sent?.request;

  return (
    <Stack spacing={2}>
      <Guide>
        <Typography variant="body2">
          서버 모드. 오른쪽 JSON 이 실제로 나간 본문(<code>getRows</code> 가 받은 <code>request</code>)입니다. <b>grouping 이 있을 때만</b>
          <code>aggregation</code> 이 실리고(열의 <code>agg</code> 선언에서 파생, 칩으로 바꾸면 그 값이 우선),
          백엔드 계약대로 <code>groupExpansion: {"{ path: [], offset: pageIndex*pageSize, limit: pageSize }"}</code> 가 붙습니다
          (<code>groupHeaderOnly</code> 는 보내지 않습니다). "해제" 로 그룹을 모두 빼면 두 키가 함께 사라집니다.
          중간값·표준편차 같은 클라이언트 전용 함수는 서버 화면이라 칩에서 숨겨집니다.
        </Typography>
      </Guide>
      <Stack direction="row" spacing={2} alignItems="flex-start" sx={{ flexWrap: "wrap", gap: 2 }}>
        <Box sx={{ flex: "1 1 560px", minWidth: 0 }}>
          <KokoTable table={table} title="요청 aggregation" contentProps={CONTENT} />
        </Box>
        <Paper variant="outlined" sx={{ flex: "0 1 380px", p: 1.5, minWidth: 300 }}>
          <Typography variant="subtitle2" gutterBottom>요청 본문 (wire)</Typography>
          <Stack direction="row" spacing={0.5} sx={{ mb: 1, flexWrap: "wrap", gap: 0.5 }}>
            <Chip size="small" color={sentRequest?.grouping?.length ? "primary" : "default"} label={`grouping ${sentRequest?.grouping?.length ? "있음" : "없음"}`} />
            <Chip size="small" color={sentRequest?.aggregation ? "primary" : "default"} label={`aggregation ${sentRequest?.aggregation ? "실림" : "안 실림"}`} />
            <Chip size="small" color={sentRequest?.groupExpansion ? "primary" : "default"} label={`groupExpansion ${sentRequest?.groupExpansion ? "path []" : "없음"}`} />
          </Stack>
          <Divider sx={{ mb: 1 }} />
          <Box component="pre" sx={{ m: 0, fontSize: 12, lineHeight: 1.45, overflow: "auto", maxHeight: 760 }}>
            {JSON.stringify(sentRequest ?? null, null, 2)}
          </Box>
          {sentRequest?.aggregation && (
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
              {Object.entries(sentRequest.aggregation).map(([col, fns]) => (
                <div key={col}>{col}: {(fns as AggFnKey[]).map((fn) => AGG_LABELS[fn] ?? fn).join(", ")}</div>
              ))}
            </Typography>
          )}
        </Paper>
      </Stack>
    </Stack>
  );
}

/**
 * 서버 모드에서 실제 wire 본문을 옆에 JSON 으로 보여 준다 — `grouping` 이 있으면
 * `aggregation`·`groupExpansion` 이 함께 실리고, 없으면 둘 다 빠진다.
 */
export const 요청_aggregation_확인: Story = {
  render: () => <Box sx={{ p: 3 }}><RequestAggregationScreen /></Box>,
};

// ─────────────────────────────────────────────────────────────────────────────

const MODE_COLUMNS = groupColumns({ amount: ["sum"] });

function GroupedColumnModeScreen() {
  const table = useGroupTable(MODE_COLUMNS, ["channel", "region"]);
  const headerOrder = table.tanstack.getVisibleLeafColumns().map((column) => column.id);
  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
            <Typography variant="body2">
              채널 → 지역 2단 그룹. 바 오른쪽 톱니(그룹 설정)의 <b>그룹 컬럼 배치</b>로 앞으로 모으기(reorder) / 본문에서 빼기(remove) 를 바꿔 보세요(<code>false</code> 는 코드 옵션) — 헤더·말단 행·
              <b>그룹 행</b>의 열 순서가 함께 바뀌고 TanStack 컬럼 순서(<code>getVisibleLeafColumns</code>)는 그대로입니다.
              <b>remove</b> 에서는 그룹 컬럼이 빠지므로 첫 데이터 컬럼 셀이 그룹값을 맡고, <b>false</b> 에서는 그룹값이 선언 위치의
              채널·지역 셀에 놓입니다. 그룹핑 바에서 기준을 바꾸면 배치도 따라갑니다. 열 가상화나 2단 헤더에서는 배치를 건너뜁니다.
            </Typography>
        </Guide>
        <Typography variant="caption" color="text.secondary">
          table.group.by = {JSON.stringify(table.group.by)} · TanStack 순서 = {JSON.stringify(headerOrder)}
        </Typography>
        {/* 처음 배치만 prop 으로 준다 — 그 뒤로는 톱니가 바꾼다 */}
        <KokoTable table={table} title="groupedColumnMode" groupedColumnMode="reorder" contentProps={CONTENT} />
      </Stack>
    </Box>
  );
}

/**
 * 그룹 컬럼 배치(`groupedColumnMode`). 그룹핑이 켜지면 그룹 기준 컬럼을
 * - `reorder`: 맨 앞(왼쪽 고정 컬럼 다음)으로 당기거나
 * - `remove`(Provider 기본값): 헤더·본문에서 빼거나 (값은 그룹 행 헤더에 이미 보인다)
 * - `false`: 선언 순서 그대로 둔다.
 * TanStack 상태는 건드리지 않고 **렌더 순서만** 바꾼다. 이 스토리는 `groupedColumnMode="reorder"` 로 시작한다.
 */
export const groupedColumnMode: Story = { render: () => <GroupedColumnModeScreen /> };

// ─────────────────────────────────────────────────────────────────────────────

const CHIP_COLUMNS = groupColumns({
  amount: ["sum", "avg", "min", "max"], quantity: ["sum", "avg", "max"], status_code: ["count_distinct"], active: ["count_true", "ratio"],
});

function AggChipScreen() {
  const table = useGroupTable(CHIP_COLUMNS, ["channel", "region"]);
  const [selection, setSelection] = useState<Record<string, AggFnKey>>({ amount: "sum" });
  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
            <Typography variant="body2">
              금액 컬럼 아래 <b>"합계: …" 칩을 누르면</b> 합계·평균·최소·최대 메뉴(아이콘 + 라벨)가 뜹니다 — 고르면 모든 그룹 행의
              금액 칩이 그 함수로 바뀌고 색도 바뀝니다(합계 파랑 / 평균 하늘 / 최소 초록 / 최대 주황). 수량·사용 컬럼도 같습니다.
              상태는 고유 개수 하나뿐이라 메뉴가 없습니다(읽기 전용). 아래 JSON 이 제어 상태 <code>aggregateSelection</code> 입니다.
            </Typography>
        </Guide>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", gap: 1 }}>
          <Typography variant="caption" color="text.secondary" component="pre" sx={{ m: 0 }}>
            aggregateSelection = {JSON.stringify(selection)}
          </Typography>
          {(["sum", "avg", "min", "max"] as AggFnKey[]).map((fn) => (
            <Chip
              key={fn} size="small" variant={selection.amount === fn ? "filled" : "outlined"}
              label={`금액 → ${AGG_LABELS[fn]}`}
              onClick={() => setSelection((prev) => ({ ...prev, amount: fn }))}
            />
          ))}
        </Stack>
        <KokoTable
          table={table} title="집계 칩 전환"
          contentProps={{
            ...CONTENT,
            aggregateSelection: selection,
            onAggregateSelectionChange: (columnId, fn) => setSelection((prev) => ({ ...prev, [columnId]: fn })),
          }}
        />
      </Stack>
    </Box>
  );
}

/**
 * 집계 칩 전환 — 컬럼에 집계가 둘 이상이면 그룹 행의 칩을 눌러 함수를 바꾼다.
 * 선택은 **컬럼 단위**라 모든 그룹 행이 같이 바뀐다. `contentProps` 의
 * `aggregateSelection` / `onAggregateSelectionChange` 로 제어하면 화면이 선택을 저장(프리셋)할 수 있고,
 * 안 주면 본문 내부 상태로 관리한다.
 */
export const 집계칩_전환: Story = { render: () => <AggChipScreen /> };

// ─────────────────────────────────────────────────────────────────────────────

const INLINE_COLUMNS = groupColumns({ amount: ["sum", "avg"], quantity: ["sum"], active: ["count_true"] });

function InlineRowScreen() {
  const table = useGroupTable(INLINE_COLUMNS, ["channel"]);
  const [layout, setLayout] = useState<GroupRowLayout>("inline");
  return (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
            <Typography variant="body2">
              <b>inline</b> 은 이전 표기입니다 — 한 셀에 "amount 합 1,234 · amount 평균 … · quantity 합 …" 캡션이 이어집니다.
              <b>columns</b>(기본) 는 같은 집계를 <b>해당 컬럼 아래 칩</b>으로 놓아 어느 컬럼의 값인지 헤더로 바로 읽힙니다.
              토글로 바꿔 비교하세요.
            </Typography>
        </Guide>
        <ToggleButtonGroup
          size="small" exclusive value={layout} sx={{ alignSelf: "flex-start" }}
          onChange={(_, next: GroupRowLayout | null) => { if (next) setLayout(next); }}
        >
          <ToggleButton value="columns">columns</ToggleButton>
          <ToggleButton value="inline">inline</ToggleButton>
        </ToggleButtonGroup>
        {/* 그룹 행 배치는 앱 기본값(`defaults.groupRowLayout`) — 이 구역만 바꾸려고 Provider 를 한 겹 두른다 */}
        <KokoProvider defaults={{ groupRowLayout: layout }}>
          <KokoTable table={table} title="그룹 행 inline" contentProps={CONTENT} />
        </KokoProvider>
      </Stack>
    </Box>
  );
}

/**
 * 옛 방식 비교 — `groupRowLayout: "inline"` 은 그룹 행을 한 셀(colSpan)로 그리고 집계를 캡션으로 줄줄이 붙인다.
 * 열이 적은 카드형·좁은 화면에서 쓴다. 기본값 `"columns"` 와 나란히 놓고 비교한다.
 */
export const 그룹행_inline: Story = { render: () => <InlineRowScreen /> };

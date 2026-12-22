import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Chip, CircularProgress, Paper, Stack, Typography } from "#story-controls";
import { defineColumns, type ApplyMode, type TableColumnDefs, type TableRequest } from "kokotable";
import { KokoProvider, KokoTable, SearchField, useKokoTable, type KokoRegionProps } from "#kit";
import { makeRows, type SalesRow } from "./data";

const rows = makeRows();

/**
 * 검색 — 표 옵션 `apply` 가 먼저다.
 *
 * - `"button"`(기본): 조건은 입력칸에만 쌓이고 검색 버튼(Enter)을 눌러야 조회.
 * - `"instant"`: 값이 바뀌면 `debounceMs` 뒤 자동 조회 — 검색 버튼이 없다. debounce 는 코어 한 곳이 든다.
 *
 * 앱 전체 기본은 `<KokoProvider defaults={{ apply, debounceMs, pageSize }}>` 로 한 번에 정한다(MUI createTheme 처럼).
 * 컬럼 단위 `filter.apply: "instant"` 는 button 모드에서 특정 컬럼만 즉시 조회하게 두는 예외 — 보통 필요 없다.
 * 요청 카운터는 `table.request` 가 바뀐 횟수 — 서버 모드라면 그만큼 요청이 나갔을 것이다.
 */
const meta: Meta = {
  title: "필터/검색 방식",
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

// ─────────────────────────────────────────────────────────────
// 공용 조각
// ─────────────────────────────────────────────────────────────

function Note({ children }: { children: ReactNode }) {
  return (
    <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
      <Typography variant="body2">{children}</Typography>
    </Alert>
  );
}

/** `request` 참조가 바뀐 횟수 = 조회 횟수. 첫 렌더는 세지 않는다 */
function useRequestCounter(request: TableRequest) {
  const [count, setCount] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setCount((c) => c + 1);
    const filters = (request.columnFilters ?? []).map((f) => `${f.id}=${JSON.stringify(f.value)}`).join(", ");
    setLog((prev) => [...prev.slice(-7), `#${count + 1} 필터[${filters || "-"}] 전역[${request.globalFilter ?? "-"}]`]);
    // count 는 로그 번호용 — 의존성에 넣으면 스스로 재실행된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);
  return { count, log };
}

function RequestPanel({ count, log, pending }: { count: number; log: string[]; pending: boolean }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, mb: 2, bgcolor: "grey.50" }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <Chip size="small" color="primary" label={`조회 ${count}회`} />
        {pending ? (
          <Chip size="small" color="warning" icon={<CircularProgress size={12} color="inherit" />} label="unapplied — 적용 대기 중" />
        ) : (
          <Chip size="small" variant="outlined" label="대기 없음" />
        )}
      </Stack>
      {log.length === 0 ? (
        <Typography variant="caption" color="text.disabled">아직 조회 없음</Typography>
      ) : log.map((line, i) => (
        <Typography key={i} variant="caption" component="div" sx={{ fontFamily: "ui-monospace, Menlo, monospace" }}>
          {line}
        </Typography>
      ))}
    </Paper>
  );
}

/** 전역 검색 칸에 props 를 주려면 검색 막대 구역을 감싸 `start` 자리에 직접 놓는다 */
function DebouncedSearchBar({ Default, ...props }: KokoRegionProps<"SearchBar", SalesRow>) {
  return <Default {...props} start={<SearchField applyOnChange debounceMs={400} />} />;
}

function EnterOnlySearchBar({ Default, ...props }: KokoRegionProps<"SearchBar", SalesRow>) {
  return <Default {...props} start={<SearchField applyOnEnter />} />;
}

// ─────────────────────────────────────────────────────────────
// 0. 표 단위 검색 방식 — button / instant
// ─────────────────────────────────────────────────────────────

function plainColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    { type: "text", key: "customer", header: "거래처", size: 200 },
    { type: "text", key: "channel", header: "채널", options: ["쿠팡", "네이버", "자사몰", "오프라인"] },
    { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"] },
    { type: "number", key: "amount", header: "금액", size: 130 },
    { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 150 },
  ]);
}

const PLAIN_COLUMNS = plainColumns();

function ModeTable({ apply }: { apply: ApplyMode }) {
  const table = useKokoTable({ rows, columns: PLAIN_COLUMNS, apply, initial: { pageSize: 10 } });
  const counter = useRequestCounter(table.request);
  return (
    <>
      <RequestPanel count={counter.count} log={counter.log} pending={table.unapplied} />
      <KokoTable table={table} title="판매 주문" />
    </>
  );
}

function ModeScreen({ apply, debounceMs }: { apply: ApplyMode; debounceMs?: number }) {
  return (
    <Box sx={{ p: 3 }}>
      <Note>
        {apply === "button" ? (
          <>
            <code>{'useKokoTable({ apply: "button" })'}</code>(기본) — 어떤 조건을 바꿔도 입력칸에만 쌓이고
            검색 버튼(또는 전역검색 Enter)을 눌러야 조회된다. 컬럼마다 따로 정하는 것이 없다.
          </>
        ) : (
          <>
            <code>{'useKokoTable({ apply: "instant" })'}</code> + <code>{`<KokoProvider defaults={{ debounceMs: ${debounceMs} }}>`}</code> — 필터든 전역검색이든
            값이 바뀌면 <code>debounceMs</code> 뒤 자동 조회. 검색 버튼이 사라지고 초기화만 남는다. debounce 는 코어 한 곳이 들고,
            검색 칸은 자기 타이머를 겹치지 않는다.
          </>
        )}
      </Note>
      {debounceMs === undefined ? <ModeTable apply={apply} /> : (
        <KokoProvider defaults={{ debounceMs }}><ModeTable apply={apply} /></KokoProvider>
      )}
    </Box>
  );
}

/** 검색 버튼 모드(기본) — 조건은 draft 에만, 버튼을 눌러야 조회 */
export const 검색_버튼_모드: Story = {
  render: () => <ModeScreen apply="button" />,
  parameters: { docs: { description: { story: 'apply "button" (기본). 어떤 조건을 바꿔도 검색 버튼을 눌러야 조회된다.' } } },
};

/** 자동 조회 모드 — 입력하면 debounce 뒤 조회, 검색 버튼 없음 */
export const 자동_조회_모드: Story = {
  render: () => <ModeScreen apply="instant" debounceMs={400} />,
  parameters: { docs: { description: { story: 'apply "instant" + debounceMs 400. 필터·전역검색 어느 것이든 손을 뗀 뒤 한 번만 조회되고, 검색 버튼 대신 안내 문구가 놓인다.' } } },
};

/** 표 옵션 한 줄 — `apply: "instant"` 면 `KokoTable` 이 검색 버튼을 알아서 감춘다 */
function InstantScreen() {
  const table = useKokoTable({ rows: rows, columns: PLAIN_COLUMNS, apply: "instant", initial: { pageSize: 10 } });
  const counter = useRequestCounter(table.request);
  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{'useKokoTable({ rows, columns, apply: "instant" })'}</code> — 표 옵션 하나로 검색 방식을 정하면
        <code>KokoTable</code> 이 검색 버튼을 감추고 입력 뒤 <code>debounceMs</code>(앱 기본 300ms)가 지나면 조회한다.
      </Note>
      <RequestPanel count={counter.count} log={counter.log} pending={table.unapplied} />
      <KokoTable table={table} title="판매 주문" />
    </Box>
  );
}
export const 표_옵션_instant: Story = {
  render: () => <InstantScreen />,
  parameters: { docs: { description: { story: 'apply: "instant" — KokoTable 이 검색 버튼을 감추고 입력 즉시(debounce 뒤) 조회한다.' } } },
};

/** 옵션이 하나도 없는 표 — 검색 방식 · debounce · 쪽 크기가 전부 앱 기본값 */
function AppDefaultsTable() {
  const table = useKokoTable({ rows: rows, columns: PLAIN_COLUMNS });
  const counter = useRequestCounter(table.request);
  return (
    <>
      <RequestPanel count={counter.count} log={counter.log} pending={table.unapplied} />
      <KokoTable table={table} title="판매 주문" />
    </>
  );
}

/** 앱 전체 기본값 — `KokoProvider defaults` 를 앱 진입점에 한 번 두면 모든 표가 옵션 없이 그 값을 쓴다 */
export const 앱_전체_기본값: Story = {
  render: () => (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{'<KokoProvider defaults={{ apply: "instant", debounceMs: 250, pageSize: 5 }}>'}</code> 를 앱 진입점에 한 번 —
        이 표는 <code>useKokoTable({"{ rows, columns }"})</code> 뿐인데도 자동 조회·250ms·5행이다 (MUI <code>createTheme</code> 처럼 기본값을 한 번에).
        밀도·정렬 같은 모양 기본값도 같은 <code>defaults</code> 에 둔다.
      </Note>
      <KokoProvider defaults={{ apply: "instant", debounceMs: 250, pageSize: 5 }}>
        <AppDefaultsTable />
      </KokoProvider>
    </Box>
  ),
  parameters: { docs: { description: { story: "KokoProvider defaults 로 apply·debounceMs·pageSize 를 한 번에 — 표는 옵션 없이 그 값을 쓴다." } } },
};

// ─────────────────────────────────────────────────────────────
// 1. 컬럼 단위 예외 — button 모드에서 특정 컬럼만 filter.apply: "instant"
// ─────────────────────────────────────────────────────────────

function columnDebounceColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    // 텍스트: 즉시 조회 + 300ms debounce — 타이핑이 멈춘 뒤 한 번만 나간다
    { type: "text", key: "customer", header: "거래처 (apply instant 300ms)", size: 200, filter: { apply: "instant", debounceMs: 300 } },
    // select: 즉시 조회, 지연 없음 — 클릭은 연타가 아니다
    { type: "text", key: "channel", header: "채널 (apply instant 즉시)", options: ["쿠팡", "네이버", "자사몰", "오프라인"], filter: { apply: "instant" } },
    // 일반 컬럼: 검색 버튼을 기다린다
    { type: "text", key: "status", header: "상태 (검색 버튼)", options: ["대기", "진행", "완료", "취소"] },
    { type: "number", key: "amount", header: "금액", size: 130 },
    { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 150 },
  ]);
}

const COLUMN_DEBOUNCE_COLUMNS = columnDebounceColumns();

function ColumnDebounceScreen() {
  const table = useKokoTable({ rows, columns: COLUMN_DEBOUNCE_COLUMNS, initial: { pageSize: 10 } });
  const counter = useRequestCounter(table.request);

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        거래처에 빠르게 타이핑해 보라 — <code>filter.debounceMs: 300</code> 이라 손을 뗀 뒤 한 번만 조회된다.
        채널은 <code>apply: "instant"</code> 만 있어 클릭 즉시, 상태는 검색 버튼을 기다린다(그동안 <code>table.unapplied</code> 가 켜진다).
        검색 버튼(명시 <code>apply()</code>)은 대기 중인 타이머를 취소하고 즉시 적용한다.
      </Note>
      <RequestPanel count={counter.count} log={counter.log} pending={table.unapplied} />
      <KokoTable table={table} title="판매 주문" />
    </Box>
  );
}

/** 컬럼 단위 예외 — button 모드에서 특정 컬럼만 `filter.apply: "instant"`(+`debounceMs`). 표 전체가 자동이면 `apply: "instant"` 를 쓴다 */
export const 컬럼_예외_applyOnChange: Story = {
  render: () => <ColumnDebounceScreen />,
  parameters: {
    docs: { description: { story: "filter.apply instant 텍스트 컬럼에 debounceMs 300 을 주면 타이핑이 멈춘 뒤 한 번만 조회된다. 조회 횟수와 적용 대기(unapplied)를 표시한다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 2. 전역검색 debounce
// ─────────────────────────────────────────────────────────────

function GlobalDebounceScreen() {
  const table = useKokoTable({ rows, columns: COLUMN_DEBOUNCE_COLUMNS, initial: { pageSize: 10 } });
  const counter = useRequestCounter(table.request);

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{"<SearchField applyOnChange debounceMs={400} />"}</code> — 타이핑만으로 조회한다. 마지막 입력 뒤 400ms 가 지나면
        검색어 반영과 <code>apply</code> 가 한 번에 나가고, 대기 중에는 입력 끝에 스피너가 돈다. Enter 는 대기를 건너뛰고 즉시.
        칸에 props 를 주려고 <code>{"components={{ SearchBar }}"}</code> 로 검색 막대를 감싸 <code>start</code> 자리에 칸을 직접 놓았다.
      </Note>
      <RequestPanel count={counter.count} log={counter.log} pending={table.unapplied} />
      <KokoTable table={table} title="판매 주문" components={{ SearchBar: DebouncedSearchBar }} />
    </Box>
  );
}

/** 전역검색 debounce — 필드가 타이머를 들고 `setGlobalFilter` + `apply` 를 한 번에 낸다 */
export const 전역검색_debounce: Story = {
  render: () => <GlobalDebounceScreen />,
  parameters: {
    docs: { description: { story: "SearchField applyOnChange + debounceMs. 타이핑이 멈춘 뒤 한 번만 조회되고 대기 중 스피너가 보인다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 3. 명시 apply 즉시
// ─────────────────────────────────────────────────────────────

function explicitApplyColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    { type: "text", key: "customer", header: "거래처 (apply instant)", size: 200, filter: { apply: "instant" } },
    { type: "text", key: "memo", header: "메모 (apply instant)", filter: { apply: "instant" } },
    {
      type: "text",
      key: "region", header: "지역 (apply instant)", options: ["서울", "부산", "대구", "광주"],
      filter: { variant: "multiSelect", apply: "instant" },
    },
    { type: "number", key: "amount", header: "금액", size: 130 },
  ]);
}

const EXPLICIT_APPLY_COLUMNS = explicitApplyColumns();

function ExplicitApplyTable() {
  const table = useKokoTable({ rows, columns: EXPLICIT_APPLY_COLUMNS, initial: { pageSize: 10 } });
  const counter = useRequestCounter(table.request);
  return (
    <>
      <RequestPanel count={counter.count} log={counter.log} pending={table.unapplied} />
      <KokoTable table={table} title="판매 주문" components={{ SearchBar: EnterOnlySearchBar }} />
    </>
  );
}

function ExplicitApplyScreen() {
  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{"<KokoProvider defaults={{ debounceMs: 1500 }}>"}</code> — 컬럼에 값이 없으면 앱 기본 지연을 따른다
        (일부러 길게 잡았다). 값을 바꾸고 1.5초 안에 검색 버튼을 누르면 타이머가 취소되고 즉시 한 번만 조회된다 —
        조회 횟수가 2 가 아니라 1 만 늘어난다. 전역검색 칸(<code>applyOnEnter</code>)은 입력하는 동안에는 찾지 않고 Enter 에 바로 조회한다.
      </Note>
      {/* 옵션 기본값 1500ms — 컬럼에 debounceMs 가 없으므로 세 컬럼 모두 이 값을 따른다 */}
      <KokoProvider defaults={{ debounceMs: 1500 }}><ExplicitApplyTable /></KokoProvider>
    </Box>
  );
}

/** 명시 `apply()` — 대기 중인 타이머를 취소하고 즉시. 옵션 기본 debounce 와 전역검색 훅 옵션도 함께 */
export const 명시_apply_즉시: Story = {
  render: () => <ExplicitApplyScreen />,
  parameters: {
    docs: { description: { story: "옵션 debounceMs 1500 을 걸고 검색 버튼을 누르면 타이머가 취소되며 즉시 한 번만 조회된다." } },
  },
};

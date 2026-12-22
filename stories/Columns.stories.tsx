import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button, Stack, Typography } from "#story-controls";
import type { ColumnResizeMode } from "@tanstack/react-table";
import { defineColumns, type KokoTableOptions, type TableColumnDefs } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";
import { makeColumns, makeRows, orderNumber, type SalesRow } from "./data";

const rows = makeRows();

/**
 * 컬럼 단위 기능 — 고정(pinning)·리사이즈·순서·표시 토글·footer·셀 정의(`cell` 의 link/chip/placeholder/format/tooltip, `display` 열). 밀도·정렬은 "디자인", 드래그는 "드래그" 절.
 * 상태는 전부 TanStack 것이고, 렌더러는 그것을 그대로 그린다(헤더 메뉴가 바꾼다). 스토리는 `table.tanstack.getState()` 로 그 상태를 보인다.
 */
const meta: Meta = { title: "컬럼", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

/** 이 절의 표 — 같은 자료에 열과 몇 가지 옵션만 바꾼다 */
function useTable(columns: TableColumnDefs<SalesRow>, extra: Partial<KokoTableOptions<SalesRow>> = {}, pageSize = 12) {
  return useKokoTable<SalesRow>({ rows, columns, initial: { pageSize }, ...extra } as KokoTableOptions<SalesRow>);
}

function Guide({ children }: { children: React.ReactNode }) {
  return <Typography variant="body2" color="text.secondary">{children}</Typography>;
}

function StateJson({ label, value }: { label: string; value: unknown }) {
  return (
    <Box component="pre" sx={{ fontSize: 12, m: 0, p: 1, bgcolor: "action.hover", borderRadius: 1, overflowX: "auto" }}>
      {label}: {JSON.stringify(value)}
    </Box>
  );
}

// ── 고정 ──

export const 고정_좌우: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      ...makeColumns(),
      { type: "text", key: "planned_process_date", header: "예정 시작", size: 140 },
      { type: "text", key: "planned_finish_date", header: "예정 종료", size: 140 },
      { type: "text", key: "actual_process_date", header: "실제 시작", size: 140 },
    ]), []);
    // 처음 고정은 표 옵션에 칸이 없어 TanStack 탈출구로 준다
    const table = useTable(columns, {
      tanstack: { initialState: { columnPinning: { left: ["idx", "customer"], right: ["active"] } } },
    });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 표를 700px 로 좁혀 가로 스크롤이 생긴다. 참조번호·거래처는 왼쪽, 사용은 오른쪽에 sticky 로 붙고 경계에 그림자가 있다.
          헤더 메뉴(⋮)의 "왼쪽 고정 / 오른쪽 고정 / 고정 해제" 로 바꾸면 아래 상태 JSON 이 따라온다.
        </Guide>
        <StateJson label="columnPinning" value={table.tanstack.getState().columnPinning} />
        <Box sx={{ maxWidth: 700 }}>
          <KokoTable table={table} title="고정" contentProps={{ maxHeight: 760 }} />
        </Box>
      </Stack>
    );
  },
};

// ── 리사이즈 ──

export const 리사이즈: Story = {
  render: () => {
    const columns = useMemo(() => makeColumns(), []);
    const [mode, setMode] = useState<ColumnResizeMode>("onChange");
    // 폭 조절은 기본으로 켜져 있다 — 반영 시점만 TanStack 옵션으로 바꾼다
    const table = useTable(columns, { tanstack: { columnResizeMode: mode } });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 헤더 오른쪽 가장자리(6px)를 끌어 폭을 바꾼다. onChange 는 끄는 동안 즉시, onEnd 는 놓을 때 반영된다.
          더블클릭하면 기본 폭으로 돌아간다. 아래 `columnSizing` 이 바뀐 컬럼만 담는다. 표시 전용 열은 리사이즈 대상이 아니다.
        </Guide>
        <Stack direction="row" spacing={1} alignItems="center">
          {(["onChange", "onEnd"] as ColumnResizeMode[]).map((m) => (
            <Button key={m} size="small" variant={mode === m ? "contained" : "outlined"} onClick={() => setMode(m)}>{m}</Button>
          ))}
          <Button size="small" onClick={() => table.tanstack.resetColumnSizing()}>전체 초기화</Button>
        </Stack>
        <StateJson label="columnSizing" value={table.tanstack.getState().columnSizing} />
        <KokoTable table={table} title="리사이즈" contentProps={{ maxHeight: 760 }} />
      </Stack>
    );
  },
};

// ── 순서 ──

export const 순서변경_메뉴: Story = {
  render: () => {
    const columns = useMemo(() => makeColumns(), []);
    const table = useTable(columns);
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 헤더 메뉴의 "왼쪽으로 이동 / 오른쪽으로 이동" 이 인접한 보이는 컬럼과 자리를 바꾼다(숨긴 컬럼은 건너뛴다).
          맨 왼쪽 컬럼은 왼쪽 이동이, 맨 오른쪽은 오른쪽 이동이 비활성이다. 키보드·메뉴만으로도 순서를 바꿀 수 있게 드래그("드래그/컬럼 순서")와 함께 둔다.
        </Guide>
        <Stack direction="row" spacing={1} alignItems="center">
          <Button size="small" onClick={() => table.tanstack.setColumnOrder([])}>순서 초기화</Button>
        </Stack>
        <StateJson label="columnOrder" value={table.tanstack.getState().columnOrder} />
        <StateJson label="보이는 순서" value={table.tanstack.getVisibleLeafColumns().map((c) => c.id)} />
        <KokoTable table={table} title="순서" />
      </Stack>
    );
  },
};

// ── 표시 토글 ──

export const 표시토글: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      ...makeColumns(),
      // 값 보관 전용 — 토글 목록에도 없고 절대 보이지 않는다
      { type: "text", key: "planned_finish_date", header: "(숨김 보관) 예정 종료", hidden: "always", filter: false },
    ]), []);
    const table = useTable(columns);
    const hidden = table.tanstack.getAllLeafColumns().filter((c) => !c.getIsVisible()).map((c) => c.id);
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 툴바 오른쪽 "컬럼" 버튼(열 표시 메뉴, 기본으로 붙는다)이 MRT ShowHideColumnsMenu 자리다. "메모" 는 기본 숨김이라 체크가 꺼져 있고 켜면 나타난다.
          `hidden: "always"` 컬럼 "(숨김 보관) 예정 종료" 는 목록에 없다. 헤더 메뉴의 "숨기기" 로 숨긴 것도 여기서 되살린다.
        </Guide>
        <StateJson label="숨긴 컬럼" value={hidden} />
        <KokoTable table={table} title="컬럼 표시/숨김" searchPlacement="toolbar" />
      </Stack>
    );
  },
};

// ── footer ──

export const footer: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      { type: "number", key: "idx", header: "참조번호", cell: { chip: true }, filter: false, props: { footer: "합계" } },
      { type: "text", key: "customer", header: "거래처", size: 160, props: { footer: (ctx) => `${(ctx as { table: { getRowModel(): { rows: unknown[] } } }).table.getRowModel().rows.length}건` } },
      { type: "text", key: "status", header: "상태", options: ["대기", "진행", "완료", "취소"] },
      { type: "number", key: "amount", header: "금액", size: 140, props: { footer: (ctx) => {
        const table = (ctx as { table: { getRowModel(): { rows: Array<{ original: SalesRow }> } } }).table;
        const sum = table.getRowModel().rows.reduce((acc, r) => acc + (r.original.amount ?? 0), 0);
        return sum.toLocaleString("ko-KR");
      } } },
      { type: "number", key: "quantity", header: "수량", size: 100, props: { footer: (ctx) => {
        const table = (ctx as { table: { getRowModel(): { rows: Array<{ original: SalesRow }> } } }).table;
        return table.getRowModel().rows.reduce((acc, r) => acc + r.original.quantity, 0).toLocaleString("ko-KR");
      } } },
      { type: "boolean", key: "active", header: "사용" },
    ]), []);
    const table = useTable(columns, { tanstack: { initialState: { columnPinning: { left: ["idx"] } } } }, 10);
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: `props.footer` 가 하나라도 있으면 `TableFooter` 가 그려진다(굵은 글씨, 위 2px 선). 금액·수량 footer 는 현재 페이지 합계로,
          정렬·필터·페이지가 바뀌면 다시 계산된다. 고정 컬럼(참조번호)의 footer 도 sticky 다. "상태"·"사용" 처럼 footer 없는 열은 빈 칸이다.
        </Guide>
        <KokoTable table={table} title="footer" contentProps={{ maxHeight: 760 }} />
      </Stack>
    );
  },
};

// ── 셀 메타 ──

export const 링크_칩_플레이스홀더: Story = {
  render: () => {
    const [log, setLog] = useState<string[]>([]);
    const columns = useMemo(() => defineColumns<SalesRow>([
      orderNumber,
      { type: "text", key: "customer", header: "거래처 (link)", cell: { link: { to: ({ row }) => `/customer/${row.idx}` } } },
      {
        type: "text",
        key: "memo", header: "메모 (link + placeholder)",
        cell: { link: { to: ({ row }) => `/memo/${row.idx}` }, placeholder: "(메모 없음)" },
      },
      {
        type: "text",
        key: "status", header: "상태 (chip)", cell: { chip: true },
        options: ["대기", "진행", "완료", "취소"],
      },
      { type: "number", key: "amount", header: "금액 (placeholder)", size: 140, cell: { placeholder: "미정" } },
    ]), []);
    const table = useTable(columns);
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: `cell.link` 를 준 셀은 &lt;a href&gt; 로 그려지고 `contentProps.onNavigate` 가 있으면 기본 이동을 막고 콜백(로그)을 부른다.
          `meta.chip`(참조번호·상태) 은 Chip, 빈 값은 `meta.placeholder`(메모 없음 / 미정) 로 흐리게 그린다 — 빈 값엔 링크를 걸지 않는다.
        </Guide>
        <KokoTable
          table={table} title="링크 · 칩 · 빈 값"
          contentProps={{ onNavigate: (href, row) => setLog((prev) => [`navigate ${href} (idx ${row.idx})`, ...prev].slice(0, 5)) }}
        />
        <Box component="pre" sx={{ fontSize: 12, m: 0, p: 1, bgcolor: "action.hover", borderRadius: 1, minHeight: 40 }}>
          {log.length ? log.join("\n") : "(링크를 눌러 보세요)"}
        </Box>
      </Stack>
    );
  },
};

// ── 셀 정의: 숫자 표기 · 라벨 · 툴팁 · 그리기만 하는 열 ──

const STATUS_DESC: Record<string, string> = {
  대기: "입금 전이라 출고를 기다림",
  진행: "입금 확인, 출고 준비 중",
  완료: "배송까지 끝남",
  취소: "주문이 취소됨",
};

/**
 * 칸이 보이는 법은 열의 `cell` 하나에 모인다(demo-site/docs/cell-definition.md). 그리는 차례: 값 → 라벨 → 포맷 → 빈 값 글자 → 앱 렌더러 → 칩·링크.
 */
export const 셀정의_표기_라벨_툴팁: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      orderNumber,
      { type: "text", key: "customer", header: "거래처", size: 130 },
      { type: "number", key: "amount", header: "금액 (소수 2)", size: 140, cell: { format: { decimals: 2 }, placeholder: "-" } },
      {
        type: "text",
        key: "status", header: "상태 (라벨 · 툴팁)", size: 140,
        options: ["대기", "진행", "완료", "취소"].map((v) => ({ label: `${v} 상태`, value: v })),
        cell: { tooltip: ({ value }) => STATUS_DESC[String(value)] },
      },
      { type: "boolean", key: "active", header: "사용 (참거짓 라벨)", size: 130 },
      {
        type: "text",
        key: "memo", header: "메모 (말줄임 + 툴팁)", size: 140,
        cell: { ellipsis: true, tooltip: true, placeholder: "(없음)" },
      },
      {
        type: "display",
        id: "contact", header: "그리기만 (display)",
        cell: ({ row }) => `${row.customer} · ${row.channel}`,
      },
    ]), []);
    const table = useTable(columns);
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 금액은 `format.decimals` 대로 소수 둘째 자리까지. 상태는 데이터 종류가 글자여도 선택지의 <b>라벨</b>("완료 상태")을 그리고,
          마우스를 올리면 함수 `tooltip` 이 뜻 풀이를 띄운다. 사용 열은 "참"·"거짓". 메모는 잘린 글 전체가 툴팁으로 뜨고 빈 칸은 "(없음)".
          마지막 열은 값 없이 두 칸을 합쳐 그리는 `display` 열이라 정렬·필터·내보내기에서 빠진다.
        </Guide>
        <KokoTable table={table} title="셀 정의" />
      </Stack>
    );
  },
};

// ── 컬럼 메뉴 끄기 ──

export const 컬럼메뉴끄기: Story = {
  render: () => {
    const columns = useMemo(() => makeColumns(), []);
    const [enabled, setEnabled] = useState(false);
    const table = useTable(columns, { features: { columnMenu: enabled } });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>확인: `features: {"{ columnMenu: false }"}` 면 헤더에 ⋮ 버튼이 없다. 정렬(헤더 클릭)은 그대로 된다. 토글로 켜면 메뉴가 나타난다.</Guide>
        <Button size="small" variant="outlined" sx={{ alignSelf: "flex-start" }} onClick={() => setEnabled((v) => !v)}>
          columnMenu: {String(enabled)}
        </Button>
        <KokoTable table={table} title="컬럼 메뉴 끄기" />
      </Stack>
    );
  },
};

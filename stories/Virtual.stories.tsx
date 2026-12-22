import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button, Chip, Stack, Typography } from "#story-controls";
import { useKokoTable } from "#kit";
// 별도 진입점 — 가상화를 쓰는 화면만 import 한다 (메인 진입점에는 없다)
import { VirtualKokoTable } from "#kit/virtual";
import { makeColumns, makeRows } from "./data";
import { WIDE_COLUMN_COUNT, makeWideColumns, makeWideRows } from "./data.wide";

/**
 * 가상화 — `VirtualKokoTable` 은 `@tanstack/react-virtual` 로 **보이는 행(·열)만** 그린다.
 * `features: { page: false }` 로 전량을 한 쪽에 올려도 DOM 의 tr 수는 화면 높이 + overscan 에 머문다.
 * 스크롤 상자 높이(`maxHeight`)가 가상 스크롤의 기준이다 — 없으면 Provider 기본값 → 520.
 */
const meta: Meta = { title: "가상화", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const COLUMNS = makeColumns();

function Guide({ children }: { children: React.ReactNode }) {
  return <Typography variant="body2" color="text.secondary">{children}</Typography>;
}

/** 컨테이너 안의 실제 DOM 수를 센다 — 가상화가 "정말" 덜 그리는지 눈으로 확인하는 장치 */
function useDomCount(ref: RefObject<HTMLElement | null>, selector: string): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setCount(el.querySelectorAll(selector).length);
    update();
    const observer = new MutationObserver(update);
    observer.observe(el, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [ref, selector]);
  return count;
}

function Counter({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <Chip
      size="small"
      color={value < total ? "success" : "default"}
      label={`${label}: 그려진 ${value.toLocaleString()} / 전체 ${total.toLocaleString()}`}
    />
  );
}

// ── 행 가상화 ──

function RowVirtualScreen({ count }: { count: number }) {
  const big = useMemo(() => makeRows(count), [count]);
  const table = useKokoTable({ rows: big, columns: COLUMNS, features: { page: false } });
  const ref = useRef<HTMLDivElement>(null);
  const rendered = useDomCount(ref, "tbody tr[data-index]");
  return (
    <Stack spacing={1} sx={{ p: 3 }}>
      <Guide>
        확인: {count.toLocaleString()}행을 <code>{"features: { page: false }"}</code> 로 한 쪽에 올렸다. 스크롤해도 옆의 "그려진 tr" 수는 수십 개에 머문다.
        정렬(헤더 클릭)·필터도 전량에 걸리며 스크롤 위치는 위·아래 패딩 행이 유지한다.
      </Guide>
      <Stack direction="row" spacing={1}>
        <Counter label="tr" value={rendered} total={table.total} />
      </Stack>
      <Box ref={ref}>
        <VirtualKokoTable table={table} title={`판매 주문 ${count.toLocaleString()}행`} maxHeight={760} estimateRowHeight={37} overscan={10} />
      </Box>
    </Stack>
  );
}

export const 행가상화_1k: Story = { render: () => <RowVirtualScreen count={1_000} /> };
export const 행가상화_10k: Story = { render: () => <RowVirtualScreen count={10_000} /> };
export const 행가상화_50k: Story = { render: () => <RowVirtualScreen count={50_000} /> };

// ── 그룹핑 + 가상화 ──

function GroupingVirtualScreen() {
  const big = useMemo(() => makeRows(10_000), []);
  const table = useKokoTable({
    rows: big, columns: COLUMNS, features: { group: true, page: false }, initial: { groupBy: ["channel", "region"], expand: "all" },
  });
  const ref = useRef<HTMLDivElement>(null);
  const rendered = useDomCount(ref, "tbody tr[data-index]");
  return (
    <Stack spacing={1} sx={{ p: 3 }}>
      <Guide>
        확인: 채널 &gt; 지역 2단 그룹을 전부 펼친 상태(그룹 행 + 말단 1만 행)다. 평탄화 항목 단위로 가상화되므로 그룹 행도 말단 행도
        보이는 범위만 그려진다. 그룹 행을 눌러 접으면 항목 수가 줄고 스크롤 높이가 즉시 따라온다.
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center">
        <Counter label="tr" value={rendered} total={table.group.items.length} />
      </Stack>
      <Box ref={ref}>
        <VirtualKokoTable table={table} title="채널 > 지역 묶음" maxHeight={760} />
      </Box>
    </Stack>
  );
}

export const 가상화_그룹핑: Story = { render: () => <GroupingVirtualScreen /> };

// ── detail panel + 가상화 ──

function DetailVirtualScreen() {
  const big = useMemo(() => makeRows(5_000), []);
  const table = useKokoTable({
    rows: big, columns: COLUMNS, features: { page: false }, rowNumbers: true,
    detail: (row) => (
      <Typography variant="body2">
        {row.customer} · {row.items.map((i) => `${i.name} x ${i.quantity}`).join(", ")}
      </Typography>
    ),
  });
  const ref = useRef<HTMLDivElement>(null);
  const rendered = useDomCount(ref, "tbody tr[data-index]");
  const panels = useDomCount(ref, "tbody tr.koko-detail-row");
  const expanded = table.tanstack.getState().expanded;
  return (
    <Stack spacing={1} sx={{ p: 3 }}>
      <Guide>
        확인: 5,000행 가상화 위에서 확장 토글을 누르면 그 행 아래 패널이 열린다. 패널 행은 가상 항목이 아니라 본문 행에 딸린 것이라
        본문 행이 그려질 때만 함께 그려진다(스크롤해 나가면 사라지고 돌아오면 다시 열린 상태다). 헤더 "모두 펼치기" 도 동작한다.
      </Guide>
      <Stack direction="row" spacing={1}>
        <Counter label="tr" value={rendered} total={table.total} />
        <Chip size="small" label={`열린 패널(DOM): ${panels}`} />
        <Chip size="small" label={`expanded 상태: ${expanded === true ? "전체" : Object.keys(expanded as object).length}`} />
      </Stack>
      <Box ref={ref}>
        <VirtualKokoTable table={table} title="행 펼침" maxHeight={760} />
      </Box>
    </Stack>
  );
}

export const 가상화_detail_panel: Story = { render: () => <DetailVirtualScreen /> };

// ── 열 가상화 ──

const WIDE_COLUMNS = makeWideColumns(WIDE_COLUMN_COUNT);

function ColumnVirtualScreen() {
  const wideRows = useMemo(() => makeWideRows(2_000), []);
  const [enabled, setEnabled] = useState(true);
  const table = useKokoTable({
    rows: wideRows, columns: WIDE_COLUMNS, features: { page: false },
    // 처음 고정 열 — 표 옵션에 고정 자리가 없어 TanStack 탈출구로 준다
    tanstack: { initialState: { columnPinning: { left: ["idx", "name"] } } },
  });
  const ref = useRef<HTMLDivElement>(null);
  const renderedRows = useDomCount(ref, "tbody tr[data-index]");
  const renderedHeaders = useDomCount(ref, "thead th:not([data-testid])");
  const totalColumns = table.tanstack.getVisibleLeafColumns().length;
  return (
    <Stack spacing={1} sx={{ p: 3 }}>
      <Guide>
        확인: {WIDE_COLUMN_COUNT + 2}열 x 2,000행. <code>virtualizeColumns</code> 가 켜져 있으면 가로 스크롤 범위에 보이는 가운데 열만 그리고
        좌·우는 패딩 셀 하나가 폭을 대신한다 — 옆의 "th" 수가 전체보다 적다. 왼쪽 고정(참조번호·품목)은 항상 그려지고 sticky 다.
        셀 값은 <code>행*1000 + 열</code> 이라 어느 좌표가 그려져 있는지 바로 보인다. 토글을 끄면 62열 전부 그린다.
      </Guide>
      <Stack direction="row" spacing={1} alignItems="center">
        <Counter label="tr" value={renderedRows} total={table.total} />
        <Counter label="th" value={renderedHeaders} total={totalColumns} />
        <Button size="small" variant="outlined" onClick={() => setEnabled((v) => !v)}>virtualizeColumns: {String(enabled)}</Button>
      </Stack>
      <Box ref={ref}>
        <VirtualKokoTable
          table={table} title="넓은 표" maxHeight={760} estimateRowHeight={37} overscan={6}
          virtualizeColumns={enabled ? { overscan: 2 } : false}
        />
      </Box>
    </Stack>
  );
}

export const 열가상화: Story = { render: () => <ColumnVirtualScreen /> };

import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Chip, Stack, Typography } from "#story-controls";
import { defineColumns } from "kokotable";
import {
  CardContent, FilterArea, KokoTable, SearchBar, SortControl, TableRoot, useKokoTable, useTableRoot, type KokoTableProps,
} from "#kit";
import { makeAdvancedColumns, makeColumns, makeRows, type SalesRow } from "./data";

const rows = makeRows();
const COLUMNS = makeColumns();
const ADVANCED_COLUMNS = makeAdvancedColumns();
// 묶은 줄의 집계는 열 정의의 `agg` 가 정한다
const GROUP_COLUMNS = defineColumns<SalesRow>([
  { type: "text", key: "customer", group: true, header: "거래처", size: 160 },
  { type: "text", key: "channel", group: true, header: "채널" },
  { type: "text", key: "region", group: true, header: "지역" },
  { type: "text", key: "status", group: true, header: "상태" },
  { type: "number", key: "amount", header: "금액", size: 130, agg: ["sum", "avg"] },
  { type: "number", key: "quantity", header: "수량", size: 90, agg: "sum" },
]);

/**
 * 화면은 **필터 / 콘텐츠 / 페이지네이션** 세 구역이다.
 * `<KokoTable table={table} />` 이 세 구역을 다 그리고, 구역 하나는 `components` 로 바꾸며,
 * 자리까지 정하려면 `TableRoot` 안에 부품을 직접 놓는다. 같은 표 객체로 테이블 화면도 카드 화면도 만든다.
 */
const meta: Meta = {
  title: "시작/화면 세 구역",
  // 표가 잘리지 않게 캔버스를 꽉 쓴다
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

/** 테이블 화면 — 표 객체 하나에 세 구역이 모두 붙는다 */
function TableScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 15 } });
  return (
    <KokoTable
      table={table}
      title="판매 주문"
      layout="top"
      layoutProps={{ collapsible: true, defaultCollapsed: false }}
    />
  );
}

export const 테이블: Story = {
  render: () => <Box sx={{ p: 3 }}><TableScreen /></Box>,
};

/** 사이드 필터 레이아웃 — 같은 구역을 배치만 바꾼다 */
function SideScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 15 } });
  return <KokoTable table={table} title="판매 주문" layout="side" />;
}

export const 사이드필터: Story = {
  render: () => <Box sx={{ p: 3 }}><SideScreen /></Box>,
};

function SalesCard({ row }: { row: SalesRow }) {
  return (
    <Stack spacing={0.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle2">{row.customer}</Typography>
        <Chip size="small" label={row.status} />
      </Stack>
      <Typography variant="body2" color="text.secondary">
        {row.channel} · {row.region}
      </Typography>
      <Typography variant="h6">
        {row.amount == null ? "-" : row.amount.toLocaleString("ko-KR")}
      </Typography>
      <Typography variant="caption" color="text.disabled">
        {row.ordered_at.slice(0, 10)}
      </Typography>
    </Stack>
  );
}

// 모듈 상수 — 새 부품이면 본문이 다시 마운트된다
const CARD_COMPONENTS: NonNullable<KokoTableProps<SalesRow>["components"]> = {
  TableContent: () => <CardContent renderCard={(row: SalesRow) => <SalesCard row={row} />} />,
};

/**
 * 카드 화면 — 본문 구역만 `components.TableContent` 로 카드 격자로 바꾼다.
 * 필터 · 페이지네이션은 테이블 화면과 똑같은 부품이고, 정렬은 머리글 대신 `SortControl` 로 고른다.
 */
function CardScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 12 } });
  return <KokoTable table={table} title="판매 주문 (카드)" toolbarRight={<SortControl />} components={CARD_COMPONENTS} />;
}

export const 카드모드: Story = {
  render: () => <Box sx={{ p: 3 }}><CardScreen /></Box>,
};

function MatchCount() {
  const table = useTableRoot();
  return (
    <Typography variant="body2" color="text.secondary">
      조건에 맞는 행: {table.total.toLocaleString("ko-KR")}건
    </Typography>
  );
}

/** 필터만 — `TableRoot` 안에 필터 구역만 놓는다. 결과를 아예 그리지 않아도 성립한다 */
function FilterOnly() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 15 } });
  return (
    <TableRoot table={table}>
      <Stack spacing={2}>
        <FilterArea direction="column" />
        <SearchBar />
        <MatchCount />
      </Stack>
    </TableRoot>
  );
}

export const 필터만: Story = {
  render: () => <Box sx={{ p: 3, maxWidth: 420 }}><FilterOnly /></Box>,
};

/** 그룹핑 — 기준 바로 계층을 바꾸고, 모두 접힌 묶음에서 시작해 한 층씩 연다 */
function GroupingScreen() {
  const table = useKokoTable({
    features: { group: true },
    rows, columns: GROUP_COLUMNS,
    initial: { pageSize: 100, groupBy: ["channel", "region"], expand: 0 },
  });
  return <KokoTable table={table} />;
}

export const 그룹핑: Story = {
  render: () => <Box sx={{ p: 3 }}><GroupingScreen /></Box>,
};

/** 관계·선형 등 커스텀 필터까지 전부 */
function AllFilters() {
  const table = useKokoTable({ rows, columns: ADVANCED_COLUMNS, initial: { pageSize: 15 } });
  return (
    <TableRoot table={table}>
      <Stack spacing={2}>
        <FilterArea direction="column" />
        <SearchBar />
      </Stack>
    </TableRoot>
  );
}

export const 전체필터: Story = {
  render: () => <Box sx={{ p: 3, maxWidth: 460 }}><AllFilters /></Box>,
};

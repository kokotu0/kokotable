import { useMemo } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Button, Chip, IconButton, Stack, Tooltip, Typography } from "#story-controls";
import { TuneIcon, LockIcon, NorthIcon, SouthIcon } from "#story-controls";
import { defineColumns, customOf, type TableColumnDefs } from "kokotable";
import { columnDataType } from "kokotable/engine";
import { defineHeader, type HeaderDef } from "kokotable/renderers/core";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { makeColumns, makeRows, type SalesRow } from "./data";

const rows = makeRows(40);
const COLUMNS = makeColumns();

/**
 * 새 header 정의하기 — `defineHeader({ id, render?, slots?, rules?, when? })`.
 * 적용 순서는 **컬럼 `meta.header` > Provider `headers[]` 중 `when` 이 참인 첫 정의 > 기본 헤더**.
 * 기본 헤더도 같은 API 로 정의돼 있다(`defaultHeader`) — 슬롯 다섯 개(content · sortIndicator · resizeHandle · menuTrigger · pinIndicator)를 조합한다.
 */
const meta: Meta = { title: "헤더/정의하기", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>{children}</Alert>;
}

/** 열 폭 조절 · 열 메뉴와 함께 묶기를 켠다 — 헤더 정의가 그 도구들과 함께 그려지는 것을 본다 */
function Screen({ columns = COLUMNS, showGrouping }: { columns?: TableColumnDefs<SalesRow>; showGrouping?: boolean }) {
  const table = useKokoTable({ features: { group: true }, rows, columns, initial: { pageSize: 15 } });
  return (
    <Stack spacing={1}>
      {showGrouping && (
        <Typography variant="body2">그룹 기준: {table.group.by.length ? table.group.by.join(", ") : "없음"}</Typography>
      )}
      <KokoTable table={table} />
    </Stack>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

/** 정렬 표시와 메뉴 트리거만 바꾼 정의 — 나머지 자리(content · resizeHandle · pinIndicator)는 기본 슬롯 */
const arrowsAndTune: HeaderDef<SalesRow> = defineHeader<SalesRow>({
  id: "arrows-and-tune",
  slots: {
    sortIndicator: (ctx) => {
      if (!ctx.can.canSort) return null;
      const Icon = ctx.sortState?.desc ? SouthIcon : NorthIcon;
      return (
        <Chip
          size="small" variant={ctx.sortState ? "filled" : "outlined"} color={ctx.sortState ? "primary" : "default"}
          icon={<Icon sx={{ fontSize: 12 }} />}
          label={ctx.sortState ? (ctx.multiSortIndex ?? "") : ""}
          sx={{ ml: 0.5, height: 18, "& .MuiChip-label": { px: ctx.sortState ? 0.5 : 0 } }}
        />
      );
    },
    menuTrigger: (ctx) => ctx.menuEnabled ? (
      <Tooltip title="컬럼 설정">
        <IconButton
          size="small" aria-label={`${ctx.column.id} ${ctx.labels.ui.columnMenu}`}
          onClick={(event) => { event.stopPropagation(); ctx.openMenu(event.currentTarget); }}
          sx={{ ml: 0.5, p: 0.25 }}
        >
          <TuneIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Tooltip>
    ) : null,
  },
});

/**
 * 슬롯 교체 — `slots.sortIndicator`(칩 모양 화살표)와 `slots.menuTrigger`(항상 보이는 설정 아이콘)만 바꾼다.
 * 헤더 클릭 정렬·우클릭 메뉴·리사이즈는 기본 배치 그대로다.
 */
export const 슬롯_교체: Story = {
  render: () => (
    <Stack spacing={2}>
      <Guide>
        <Typography variant="body2">
          <code>{"defineHeader({ id, slots: { sortIndicator, menuTrigger } })"}</code> 를 <code>{"<KokoProvider headers={[…]}>"}</code> 에 넣는다.
          정렬 표시가 칩으로, 메뉴 버튼이 설정 아이콘으로 바뀌었다. 헤더 클릭·Shift+클릭 다중 정렬은 그대로.
        </Typography>
      </Guide>
      <KokoProvider headers={[arrowsAndTune]}>
        <Screen />
      </KokoProvider>
    </Stack>
  ),
};

// ─────────────────────────────────────────────────────────────────────────────

/** 규칙 — `idx` 는 고정·숨김·그룹핑 금지, `amount` 는 정렬 금지 */
const locked: HeaderDef<SalesRow> = defineHeader<SalesRow>({
  id: "locked",
  rules: {
    canPin: (ctx) => ctx.column.id !== "idx",
    canHide: (ctx) => ctx.column.id !== "idx",
    canGroup: (ctx) => ctx.column.id !== "idx",
    canSort: (ctx) => ctx.column.id !== "amount",
  },
  slots: {
    pinIndicator: (ctx) => ctx.column.id === "idx"
      ? <Tooltip title="고정·숨김·그룹핑 금지"><LockIcon sx={{ fontSize: 12, color: "text.disabled", mr: 0.5 }} /></Tooltip>
      : null,
  },
});

/**
 * 규칙 — `rules.canPin/canHide/canGroup/canSort` 이 거짓이면 메뉴 항목이 사라지고 헤더 클릭 정렬도 막힌다.
 * 결과는 TanStack `column.getCanHide()` 류에도 되써져 컬럼 표시 메뉴 등 다른 UI 도 같은 답을 낸다.
 */
export const 규칙: Story = {
  render: () => {
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            <b>#(idx)</b> 헤더 메뉴에는 고정·숨기기·그룹 기준 항목이 없다(자물쇠 표시). <b>금액</b>은 클릭해도 정렬되지 않고 정렬 항목도 없다.
            다른 컬럼은 그대로.
          </Typography>
        </Guide>
        <KokoProvider headers={[locked]}>
          <Screen showGrouping />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

/** 전체 교체 — `render(ctx, slots)` 로 셀 내용을 통째로 그린다. 슬롯은 필요한 것만 골라 쓴다 */
const stacked: HeaderDef<SalesRow> = defineHeader<SalesRow>({
  id: "stacked",
  render: (ctx, slots) => {
    const unit = customOf<{ unit?: string }>(ctx.column.columnDef)?.unit;
    const sortable = ctx.can.canSort && !!ctx.sort;
    return (
      <Box
        onClick={sortable ? (event) => ctx.sort?.toggleSort(ctx.column.id, { multi: event.shiftKey }) : undefined}
        sx={{ display: "flex", flexDirection: "column", alignItems: "flex-start", cursor: sortable ? "pointer" : undefined, lineHeight: 1.2 }}
      >
        <Stack direction="row" alignItems="center" sx={{ width: "100%" }}>
          <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>{ctx.defaultContent}</Typography>
          {slots.sortIndicator(ctx)}
          <Box sx={{ flex: 1 }} />
          {slots.menuTrigger(ctx)}
        </Stack>
        <Typography component="span" variant="caption" color="text.secondary">
          {ctx.column.id}{unit ? ` · ${unit}` : ""}{ctx.column.getIsPinned() ? " · 고정" : ""}
        </Typography>
        {slots.resizeHandle(ctx)}
      </Box>
    );
  },
});

/**
 * 전체 교체 — `render` 가 헤더 셀 내용을 통째로 바꾼다(두 줄: 라벨 + 컬럼 id/단위).
 * 바깥 `<th>`(폭·고정·colSpan·우클릭)는 유지되고, 두 번째 인자 `slots` 로 기본 정렬 표시·메뉴 버튼·리사이즈 핸들을 골라 쓴다.
 */
export const 전체_교체: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      { type: "text", key: "customer", header: "거래처", size: 180 },
      { type: "number", key: "amount", header: "금액", size: 150, custom: { unit: "원" } },
      { type: "number", key: "quantity", header: "수량", size: 120, custom: { unit: "EA" } },
      { type: "date", key: "ordered_at", header: "주문일", size: 150 },
    ]), []);
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            <code>{"defineHeader({ id, render: (ctx, slots) => … })"}</code>. 두 줄 헤더 — 라벨 옆에 기본 정렬 표시, 아래에 컬럼 id 와 단위.
            <code>slots.menuTrigger(ctx)</code> · <code>slots.resizeHandle(ctx)</code> 를 재사용했다.
          </Typography>
        </Guide>
        <KokoProvider headers={[stacked]}>
          <Screen columns={columns} />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

const providerLevel: HeaderDef<SalesRow> = defineHeader<SalesRow>({
  id: "provider-numbers",
  when: (ctx) => columnDataType(ctx.column.columnDef) === "number",
  slots: { content: (ctx) => <Box component="span" sx={{ color: "primary.main" }}>{ctx.defaultContent} (Provider)</Box> },
});

const columnLevel: HeaderDef<SalesRow> = defineHeader<SalesRow>({
  id: "column-inline",
  slots: { content: (ctx) => <Box component="span" sx={{ color: "error.main" }}>{ctx.defaultContent} (컬럼)</Box> },
  rules: { canHide: () => false },
});

/**
 * 컬럼 단위 vs Provider — `meta.header` 에 정의(또는 id 문자열 `"compact"`)를 넣으면 Provider `headers[]` 보다 우선한다.
 * Provider 정의는 `when` 으로 숫자 컬럼에만 붙는다. 나머지는 기본 헤더.
 */
export const 컬럼단위_vs_Provider: Story = {
  render: () => {
    const columns = useMemo(() => defineColumns<SalesRow>([
      { type: "text", key: "customer", header: "거래처", size: 180 },
      // 컬럼 단위 정의 — Provider(숫자 컬럼 규칙)보다 우선
      { type: "number", key: "amount", header: { label: "금액", def: columnLevel }, size: 160 },
      // Provider 의 when(숫자) 이 참 → "(Provider)"
      { type: "number", key: "quantity", header: "수량", size: 160 },
      // 내장 id — 메뉴 버튼·리사이즈 핸들 없음 (우클릭 메뉴는 열린다)
      { type: "date", key: "ordered_at", header: { label: "주문일 (compact)", def: "compact" }, size: 170 },
      { type: "text", key: "memo", header: "메모" },
    ]), []);
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            금액: <code>meta.header = defineHeader(…)</code> (빨강, 숨기기 금지) · 수량: Provider <code>when</code>(숫자) (파랑) ·
            주문일: <code>meta.header: "compact"</code> (메뉴 버튼 없음) · 거래처/메모: 기본. 우선순위 <b>컬럼 &gt; Provider &gt; 기본</b>.
          </Typography>
        </Guide>
        <KokoProvider headers={[providerLevel]}>
          <Screen columns={columns} />
        </KokoProvider>
        <Button size="small" sx={{ alignSelf: "flex-start" }} onClick={() => alert(JSON.stringify({ column: "meta.header", provider: "headers[]", fallback: "defaultHeader" }))}>
          해석 순서 보기
        </Button>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 메타 규칙 — 헤더 정의 규칙을 컬럼 메타(`header: { label, tooltip }` · `align: { cell, header }` → `meta.headerTooltip`·`headerAlign`·`align`)와
 * `renderHeader`(단위·필수 표시)로 덮어쓴다. 셀 기본 정렬은 가운데(표 `cellAlign`)이고 컬럼 `meta.align` 이 우선한다.
 */
export const 메타_규칙_renderHeader: Story = {
  render: () => {
    function Screen() {
      const columns = useMemo(() => defineColumns<SalesRow>([
        {
          type: "text",
          key: "customer", header: { label: "거래처", tooltip: "세금계산서 상호 기준" }, size: 160, custom: { required: true },
        },
        { type: "text", key: "channel", header: "채널", align: "center", options: ["쿠팡", "네이버", "자사몰", "오프라인"] },
        { type: "number", key: "amount", header: "금액", size: 140, custom: { unit: "원" } },
        { type: "number", key: "quantity", header: "수량", size: 100, custom: { unit: "EA" }, align: { cell: "left", header: "left" } },
        { type: "date", key: "ordered_at", header: { label: "주문일", tooltip: "KST 기준" }, size: 140, align: { header: "center" } },
      ]), []);
      const table = useKokoTable({ rows, columns, initial: { pageSize: 15 } });
      return (
        <KokoTable
          table={table}
          styles={{ headerCell: ({ columnId }) => columnId === "amount" ? { style: { backgroundColor: "#fde68a" } } : undefined }}
          contentProps={{ renderHeader: ({ header, defaultContent }) => {
            const custom = customOf<{ unit?: string; required?: boolean }>(header.column.columnDef);
            return (
              <>
                {custom?.required && <Box component="span" sx={{ color: "error.main", mr: 0.25 }}>*</Box>}
                {defaultContent}
                {custom?.unit && (
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>({custom.unit})</Typography>
                )}
              </>
            );
          } }}
        />
      );
    }
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            거래처: 필수 표시(*) + 툴팁 · 금액/수량: 단위 첨부 (`renderHeader`) · 수량: <code>meta.align: "left"</code> 로 표 기본(center) 을 덮어씀 ·
            채널: 가운데 정렬 · 주문일: 헤더만 가운데 + 툴팁 · 금액 헤더 배경은 <code>styles.headerCell</code>.
          </Typography>
        </Guide>
        <Screen />
      </Stack>
    );
  },
};

import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Chip, LinearProgress, Paper, Stack, Typography } from "#story-controls";
import {
  defineAggregation, defineColumns, defineExportFormatter, extractTableData, toCsv,
  type AggregationDef, type ExportFormatterDef, type TableColumnDefs,
} from "kokotable";
import { aggregations } from "kokotable/engine";
import { useExportFormatters } from "kokotable/renderers/core";
import { ExportButtons, KokoProvider, KokoTable, defineCellRenderer, useKokoTable } from "#kit";
import { makeColumns, makeRows, type SalesRow } from "./data";
import { makeGroupRows, type GroupRow } from "./data.grouping";

/**
 * 셀 렌더러 · 집계 함수 · export 포맷터 — 세 확장점은 모두 `{ id, when?, … }` 항목의 **레지스트리**다(설계 문서 4절).
 * 내장 세트도 같은 API 로 등록돼 있고(`cellRenderers` · `aggregations` · `exportFormatters`),
 * 앱 전체는 `registry.register(def)`, 화면 단위는 `KokoProvider` 의 `cellRenderers / aggregations / exportFormatters` 로 얹는다.
 * 표는 모두 `useKokoTable` + `<KokoTable>` 이다 — 표 화면이 Provider 의 레지스트리를 읽어 셀 · 그룹 줄 · 내보내기에 쓴다.
 * 우선순위는 어디서나 **컬럼 단위 선언 → Provider → 내장 기본**.
 */
const meta: Meta = { title: "확장/셀·집계·export 레지스트리", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const rows = makeRows(60);
const groupRows = makeGroupRows(120);

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>{children}</Alert>;
}

/** 내장 열 중 몇 개만 — 이야기마다 보여 줄 열이 다르다 */
function pickColumns(ids: string[]): TableColumnDefs<SalesRow> {
  return makeColumns().filter((c) => ids.includes(String(c.id ?? (c as { accessorKey?: string }).accessorKey)));
}

// ─────────────────────────────────────────────────────────────
// 셀 렌더러
// ─────────────────────────────────────────────────────────────

const STATUS_COLOR: Record<string, "default" | "info" | "success" | "error"> = {
  대기: "default", 진행: "info", 완료: "success", 취소: "error",
};

/** 통화 — dataType id 로 등록: number 컬럼 전부에 적용된다 (when 없음) */
const currencyRenderer = defineCellRenderer<SalesRow>({
  id: "number",
  render: ({ renderedValue, meta }) => (
    <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>
      {renderedValue}{meta?.format?.currency ?? "원"}
    </Box>
  ),
});

/** 진행률 바 — `when` 으로 컬럼을 고른다(수량). when 정의는 dataType 일치보다 먼저다 */
const progressRenderer = defineCellRenderer<SalesRow>({
  id: "progress",
  when: ({ columnId }) => columnId === "quantity",
  render: ({ value }) => {
    const pct = Math.min(100, Number(value) * 10);
    return (
      <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 80 }}>
        <LinearProgress variant="determinate" value={pct} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
        <Typography variant="caption" sx={{ minWidth: 24, textAlign: "right" }}>{String(value)}</Typography>
      </Stack>
    );
  },
});

/** 상태 배지 — enum 컬럼 중 `status` 만. `order` 가 작을수록 먼저 */
const statusBadge = defineCellRenderer<SalesRow>({
  id: "status-badge",
  order: 1,
  when: ({ columnId, meta }) => columnId === "status" && (meta?.dataType === "enum" || meta?.dataType === "select"),
  render: ({ value, renderedValue }) => (
    <Chip size="small" color={STATUS_COLOR[String(value)] ?? "default"} label={renderedValue} />
  ),
});

const CELL_COLUMNS = pickColumns(["idx", "customer", "status", "amount", "quantity", "active"]);
const CELL_RENDERERS = [currencyRenderer, progressRenderer, statusBadge];

function CellTable({ columns }: { columns: TableColumnDefs<SalesRow> }) {
  const table = useKokoTable({ rows, columns, initial: { pageSize: 8 } });
  return <KokoTable table={table} title="판매 주문" />;
}

export const 셀_렌더러_등록: Story = {
  render: () => {
    const [on, setOn] = useState(true);
    return (
      <Box sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Guide>
            <Typography variant="body2">
              세 정의를 <code>{"<KokoProvider cellRenderers={[…]}>"}</code> 로 얹었습니다 — <b>통화</b>는 <code>id: "number"</code>(dataType 일치),
              <b>진행률 바</b>는 <code>when: columnId === "quantity"</code>, <b>상태 배지</b>는 <code>when</code> + <code>order: 1</code>.
              해석 순서는 <b>컬럼 <code>cell</code> 결과 → <code>when</code> 참인 것 중 order 순 → dataType id → 기본</b> 이라
              수량은 number 렌더러(통화)가 아니라 진행률 바로 그려집니다. <code>link / chip / placeholder</code> 는 컬럼 meta 플래그가 있을 때
              id 로 찾는 장식 슬롯이라 IDX(칩) 는 통화 결과를 칩이 감쌉니다.
            </Typography>
          </Guide>
          <Stack direction="row" spacing={1}>
            <Chip label={on ? "레지스트리 적용 중" : "내장 기본만"} color={on ? "primary" : "default"} onClick={() => setOn((v) => !v)} />
          </Stack>
          <KokoProvider cellRenderers={on ? CELL_RENDERERS : undefined}>
            <CellTable columns={CELL_COLUMNS} />
          </KokoProvider>
        </Stack>
      </Box>
    );
  },
};

// ─────────────────────────────────────────────────────────────
// 집계
// ─────────────────────────────────────────────────────────────

const percentile = (values: unknown[], q: number): number | null => {
  const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  return nums[Math.min(nums.length - 1, Math.floor(nums.length * q))]!;
};

const p90: AggregationDef = defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90",
  applies: (dataType) => dataType === "number",
  compute: (values) => percentile(values, 0.9),
  // server 미지정 → 클라이언트 전용 (칩이 점선으로 표시, 서버 그룹핑 화면(serverOnly)에서는 숨김)
});

/** 내장 `median` 을 같은 id 로 교체 — 라벨·포맷만 바꾸고 계산은 그대로 */
const medianKrw: AggregationDef = defineAggregation({
  ...aggregations.get("median")!,
  label: "중앙값(원)", shortLabel: "중앙",
  format: (value) => (typeof value === "number" ? `${Math.round(value).toLocaleString("ko-KR")}원` : String(value ?? "")),
});

/** 집계는 열에 선언한다(`agg`) — 등록한 id(`p90`)도 내장 이름과 똑같이 적는다 */
function aggColumns(amount: string[], quantity?: string[]): TableColumnDefs<GroupRow> {
  return defineColumns<GroupRow>([
    { type: "text", key: "customer", group: true, header: "거래처", size: 150 },
    { type: "text", key: "channel", group: true, header: "채널" },
    { type: "text", key: "region", group: true, header: "지역" },
    { type: "number", key: "amount", header: "금액", size: 130, agg: amount, group: false },
    { type: "number", key: "quantity", header: "수량", size: 90, agg: quantity ?? ["sum"], group: false },
    { type: "date", key: "ordered_at", header: "주문일", withTime: true, size: 150, group: false },
  ]);
}
const AGG_COLUMNS = aggColumns(["sum", "p90", "median"], ["sum", "p90"]);
const AGG_COLUMNS_SHORT = aggColumns(["sum", "p90"]);

function GroupScreen({ columns }: { columns: TableColumnDefs<GroupRow> }) {
  const table = useKokoTable({ features: { group: true }, rows: groupRows, columns, initial: { pageSize: 500, groupBy: ["channel"] } });
  return <KokoTable table={table} title="채널별 주문" contentProps={{ maxHeight: 760, stickyHeader: true }} />;
}

export const 집계_함수_등록: Story = {
  render: () => (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            <code>defineAggregation</code> 으로 <b>p90</b>(90분위) 를 만들고 내장 <b>median</b> 을 같은 id 로 교체했습니다(라벨·포맷만).
            <code>applies: dataType === "number"</code> 라 금액·수량 칩 목록에만 뜨고, <code>server</code> 가 없어 <b>점선(클라이언트 전용)</b> 으로
            표시됩니다 — 서버 그룹핑 화면(<code>serverOnly</code>)에서는 숨겨져 400 을 막습니다. 열의 <code>agg</code> 에 id 를 적으면 그룹 헤더 칩에
            <code>90분위: …</code> 가 계산돼 뜨고, 묶기 막대의 톱니(집계 설정)에서 다른 함수로 바꿀 수 있습니다.
          </Typography>
        </Guide>
        <KokoProvider aggregations={[p90, medianKrw]}>
          <GroupScreen columns={AGG_COLUMNS} />
        </KokoProvider>
      </Stack>
    </Box>
  ),
};

// ─────────────────────────────────────────────────────────────
// export 포맷터
// ─────────────────────────────────────────────────────────────

const dateDots: ExportFormatterDef = defineExportFormatter({
  id: "date",
  format: (value) => (typeof value === "string" ? value.slice(0, 10).replace(/-/g, ".") : String(value ?? "")),
});
const won: ExportFormatterDef = defineExportFormatter({
  id: "won",
  when: (column) => column.dataType === "number" && column.id === "amount",
  format: (value) => (value == null ? "" : `${Number(value).toLocaleString("ko-KR")} 원`),
});
const yesNo: ExportFormatterDef = defineExportFormatter({
  id: "boolean",
  format: (value) => (value === true ? "예" : value === false ? "아니오" : ""),
});

const EXPORT_COLUMNS = pickColumns(["idx", "customer", "status", "amount", "ordered_at", "active"]);

/** 표의 지금 쪽을 CSV 로 — `extractTableData(table)` → `toCsv(data, { formatters })` */
function CsvPreview({ useRegistry }: { useRegistry: boolean }) {
  const table = useKokoTable({ rows, columns: EXPORT_COLUMNS, initial: { pageSize: 5 } });
  const provided = useExportFormatters();
  // formatters 를 안 주면 내장 기본만 쓴다
  const csv = toCsv(extractTableData(table), { bom: false, formatters: useRegistry ? provided : undefined });
  return (
    <Paper variant="outlined" sx={{ p: 1.5, overflow: "auto" }}>
      <Typography variant="caption" color="text.secondary">{useRegistry ? "Provider 포맷터 적용" : "내장 기본만"}</Typography>
      <Box component="pre" sx={{ m: 0, fontSize: 12 }}>{csv}</Box>
    </Paper>
  );
}

/** 내보내기 단추는 Provider 의 포맷터를 그대로 쓴다 */
function ExportTable() {
  const table = useKokoTable({ rows, columns: EXPORT_COLUMNS, initial: { pageSize: 5 } });
  return <KokoTable table={table} title="판매 주문" toolbarRight={<ExportButtons fileName="orders" />} />;
}

export const export_포맷터: Story = {
  render: () => (
    <Box sx={{ p: 3 }}>
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            <code>defineExportFormatter</code> 세 개 — <b>date</b>(dataType id: 문자열 날짜를 <code>2026.01.02</code> 로),
            <b>won</b>(<code>when: id === "amount"</code>), <b>boolean</b>(예/아니오). 표 툴바의 <code>ExportButtons</code> 는 Provider 의 포맷터를 그대로 쓰고,
            <code>toCsv</code> 를 직접 부를 때는 <code>useExportFormatters()</code> 가 준 것을 <code>toCsv(extractTableData(table), {"{ formatters }"})</code> 에 넘깁니다.
            해석은 <b><code>when</code> 참인 것 → dataType id → <code>formatValueForExport</code></b>.
          </Typography>
        </Guide>
        <KokoProvider exportFormatters={[dateDots, won, yesNo]}>
          <ExportTable />
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mt: 2 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}><CsvPreview useRegistry={false} /></Box>
            <Box sx={{ flex: 1, minWidth: 0 }}><CsvPreview useRegistry /></Box>
          </Stack>
        </KokoProvider>
      </Stack>
    </Box>
  ),
};

// ─────────────────────────────────────────────────────────────
// Provider 한 곳
// ─────────────────────────────────────────────────────────────

const PROVIDER_COLUMNS = pickColumns(["idx", "customer", "status", "amount", "quantity", "ordered_at", "active"]);

export const Provider_한_곳: Story = {
  render: () => {
    return (
      <Box sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Guide>
            <Typography variant="body2">
              셋 다 <code>KokoProvider</code> 한 곳에 — <code>cellRenderers=[…]</code> · <code>aggregations=[…]</code> ·
              <code>exportFormatters=[…]</code>. Provider 항목은 <b>내장 세트 위에 같은 id 로 얹히고</b>(안쪽 Provider 가 이긴다),
              표 화면이 셋을 읽어 셀 · 그룹 줄 · 내보내기에 쓰고, 직접 만든 부품은 <code>useCellRenderers() / useAggregations() / useExportFormatters()</code> 로 읽습니다.
              내장 항목을 빼려면 <code>cellRenderers.with({"{ remove: [...] }"})</code> 결과를 Provider 나 컴포넌트에 직접 넘깁니다.
              각 렌더러의 <code>id</code>로 같은 종류의 기본 표시를 교체합니다.
            </Typography>
          </Guide>
          <KokoProvider
            cellRenderers={[currencyRenderer, progressRenderer, statusBadge]}
            aggregations={[p90, medianKrw]}
            exportFormatters={[dateDots, won, yesNo]}
          >
            <Typography variant="subtitle2">셀 렌더러</Typography>
            <CellTable columns={PROVIDER_COLUMNS} />
            <Typography variant="subtitle2">집계</Typography>
            <GroupScreen columns={AGG_COLUMNS_SHORT} />
            <Typography variant="subtitle2">export 포맷터</Typography>
            <CsvPreview useRegistry />
          </KokoProvider>
          <Typography variant="caption" color="text.secondary">
            `toCsv` 미리보기의 값이 위 표의 셀 표시와 다른 것은 의도입니다 — 셀 렌더러는 화면, export 포맷터는 파일을 위한 별개 레지스트리입니다.
          </Typography>
        </Stack>
      </Box>
    );
  },
};

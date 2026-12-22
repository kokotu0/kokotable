import { useMemo, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, Paper, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Typography,
} from "#story-controls";
import { describeColumns, extractTableData, toCsv } from "kokotable";
import { applyPresetState, bundleOf, extractColumnMeta, extractPresetState, type PresetDensity, type PresetState } from "kokotable/engine";
import { OPERATOR_LABELS } from "kokotable/renderers/core";
import { KokoTable, useKokoTable } from "#kit";
import { makeAdvancedColumns, makeColumns, makeRows } from "./data";
import { shallowJsonDiff } from "./data.addons";

const rows = makeRows();
const COLUMNS = makeColumns();
const ADVANCED_COLUMNS = makeAdvancedColumns();

/**
 * 표에서 추출한 데이터와 요청 본문을 확인한다.
 * 컬럼 메타(AI / 요약), 프리셋 왕복, export 추출 데이터, 요청 본문 모양.
 * 화면은 `useKokoTable` + `<KokoTable>` 이고, 옆 패널은 변환 함수에 표 객체(`table` · `table.tanstack`)를 넘겨 결과를 보인다.
 */
const meta: Meta = {
  id: "data-contracts",
  title: "데이터 변환",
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

function JsonView({ value, maxHeight = 360, title }: { value: unknown; maxHeight?: number; title?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "grey.50", overflow: "auto", maxHeight }}>
      {title && <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>{title}</Typography>}
      <Box component="pre" sx={{ m: 0, fontSize: 12, lineHeight: 1.5, fontFamily: "ui-monospace, Menlo, monospace" }}>
        {value === undefined ? "undefined" : JSON.stringify(value, null, 2)}
      </Box>
    </Paper>
  );
}

function MiniTable({ title, columns, rows: body, caption }: {
  title: string;
  columns: string[];
  rows: ReactNode[][];
  caption?: string;
}) {
  return (
    <Paper variant="outlined" sx={{ flex: 1, minWidth: 0 }}>
      <Box sx={{ px: 1.5, py: 1, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="subtitle2">{title}</Typography>
        {caption && <Typography variant="caption" color="text.secondary">{caption}</Typography>}
      </Box>
      <TableContainer sx={{ maxHeight: 760 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>{columns.map((c) => <TableCell key={c} sx={{ whiteSpace: "nowrap", fontSize: 12 }}>{c}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {body.map((cells, i) => (
              <TableRow key={i}>
                {cells.map((cell, j) => <TableCell key={j} sx={{ fontSize: 12, verticalAlign: "top" }}>{cell}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

// ─────────────────────────────────────────────────────────────
// 1. 컬럼 메타
// ─────────────────────────────────────────────────────────────

function ColumnMetaScreen() {
  const columns = useMemo(() => makeAdvancedColumns(), []);
  const [strip, setStrip] = useState(true);
  const ai = useMemo(() => extractColumnMeta(columns, { stripSentinels: strip }), [columns, strip]);
  const described = useMemo(() => describeColumns(columns), [columns]);

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        같은 컬럼 세트(관계·선형 포함 {columns.length}개) 에 대해
        <b> extractColumnMeta</b>(AI 계약) ·
        <b> describeColumns</b>(어댑터용 요약 — 연산자·dataType·sortExpandsTo 포함). 두 갈래의 행 수·타입 어휘 차이를 나란히 본다.
        옛 MRT 모양 변환(<code>toLegacyColumnDefs</code>)은 1.0 에서 없앴다.
      </Note>
      <FormControlLabel
        sx={{ mb: 1 }}
        control={<Checkbox size="small" checked={strip} onChange={(e) => setStrip(e.target.checked)} />}
        label={<Typography variant="body2">stripSentinels — "전체"/"(비어있음)" 센티널을 AI 옵션에서 뺀다</Typography>}
      />
      <Stack direction={{ xs: "column", xl: "row" }} spacing={2} alignItems="stretch">
        <MiniTable
          title={`extractColumnMeta — ${ai.length}행`}
          caption="type 7종. cascade 는 레벨 키로 펼치고 relation 은 inner 를 동봉"
          columns={["key", "header", "type", "options / inner"]}
          rows={ai.map((m) => [
            <code key="k">{m.key}</code>, m.header, <Chip key="t" size="small" label={m.type} />,
            m.options ? m.options.map((o) => o.label).join(", ")
              : m.inner ? m.inner.map((i) => `${i.key}:${i.type}`).join(", ") : "-",
          ])}
        />
        <MiniTable
          title={`describeColumns — ${described.length}행`}
          caption="variant + operators + sortExpandsTo + filterHidden"
          columns={["id", "variant", "dataType", "operators (기본)", "기타"]}
          rows={described.map((d) => [
            <code key="k">{d.id}</code>,
            <Chip key="t" size="small" variant="outlined" label={d.variant} />,
            d.dataType ?? "-",
            <span key="o">{d.operators.length}개 (<b>{d.defaultOperator}</b>)</span>,
            <Stack key="e" spacing={0.25}>
              {d.sortExpandsTo && <span>sortExpandsTo: {d.sortExpandsTo.join(",")}</span>}
              {d.filterHidden && <span>filterHidden</span>}
              {d.visibility !== "visible" && <span>{d.visibility}</span>}
              {d.relationColumns && <span>relation: {d.relationColumns.map((r) => r.key).join(",")}</span>}
            </Stack>,
          ])}
        />
      </Stack>
    </Box>
  );
}

/** 컬럼 메타 — AI 계약 / 어댑터 요약 두 표 */
export const 컬럼메타_두갈래: Story = {
  render: () => <ColumnMetaScreen />,
  parameters: {
    docs: { description: { story: "extractColumnMeta · describeColumns 를 같은 컬럼 세트로 나란히 비교한다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 2. 프리셋 상태 왕복
// ─────────────────────────────────────────────────────────────

/** 판매 주문에 저장한 프리셋 예시 */
const SAMPLE_PRESET: PresetState = {
  columnVisibility: { memo: false, quantity: false },
  columnOrder: ["idx", "ordered_at", "customer", "channel", "region", "status", "amount", "quantity", "active", "memo"],
  columnSizing: { customer: 220 },
  columnPinning: { left: ["idx", "ordered_at"], right: [] },
  columnFilters: [
    { id: "channel", value: ["쿠팡", "네이버"] },
    { id: "amount", value: [500_000, 3_000_000] },
  ],
  columnFilterFns: { channel: "inArray", amount: "betweenInclusive" },
  globalFilter: "",
  sorting: [{ id: "amount", desc: true }],
  grouping: [],
  density: "compact",
  pagination: { pageIndex: 0, pageSize: 10 },
};

function PresetRoundTripScreen() {
  const kokoTable = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 10 } });
  // 프리셋 변환은 TanStack 표 상태를 읽고 쓴다
  const table = kokoTable.tanstack;
  const [density, setDensity] = useState<PresetDensity>("comfortable");
  const [snapshot, setSnapshot] = useState<{ before: PresetState; after: PresetState } | null>(null);

  const roundTrip = () => {
    const before = extractPresetState(table, { density });
    applyPresetState(table, before, { setDensity });
    // apply 는 상태 setter 를 부르므로 다음 렌더 이후에 다시 추출해야 한다
    setTimeout(() => setSnapshot({ before, after: extractPresetState(table, { density }) }), 0);
  };

  const applySample = () => {
    applyPresetState(table, SAMPLE_PRESET, { setDensity });
    setTimeout(() => setSnapshot({ before: SAMPLE_PRESET, after: extractPresetState(table, { density: "compact" }) }), 0);
  };

  const diff = snapshot ? shallowJsonDiff(snapshot.before as Record<string, unknown>, snapshot.after as Record<string, unknown>) : null;
  const current = extractPresetState(table, { density });

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <b>extract → apply → extract</b> 가 같은 JSON 을 낸다(무손실). 표를 조작한 뒤 "왕복 검사" 를 누르면 두 추출 결과의
        최상위 키 diff 를 보인다 — 비어 있어야 한다. "샘플 프리셋 적용" 은 저장돼 있던 <code>state_json</code> 을 적용하고 다시 추출한 것과 비교한다
        (<code>columnFilterFns</code> 는 컬럼 기본값이 보완돼 키가 늘어나는 것이 정상이다 — 아래 diff 에 그 항목만 남는다).
      </Note>
      <Stack direction={{ xs: "column", lg: "row" }} spacing={2} alignItems="flex-start">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <KokoTable
            table={kokoTable}
            title="판매 주문"
            density={density}
            toolbarLeft={
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="contained" onClick={roundTrip}>왕복 검사</Button>
                <Button size="small" variant="outlined" onClick={applySample}>샘플 프리셋 적용</Button>
                <Button size="small" onClick={() => { kokoTable.reset(); table.resetColumnVisibility(); table.setColumnPinning({ left: [], right: [] }); table.resetColumnOrder(); table.resetColumnSizing(); setDensity("comfortable"); setSnapshot(null); }}>초기화</Button>
              </Stack>
            }
          />
        </Box>
        <Stack spacing={1.5} sx={{ width: { xs: "100%", lg: 400 }, flexShrink: 0 }}>
          {diff && (
            <Alert severity={diff.length === 0 || diff.every((d) => d.key === "columnFilterFns") ? "success" : "warning"} variant="outlined">
              {diff.length === 0
                ? "diff 없음 — extract → apply → extract 무손실"
                : diff.every((d) => d.key === "columnFilterFns")
                  ? "columnFilterFns 만 다름 — 프리셋에 없던 컬럼의 기본 연산자가 보완됐다 (정상)"
                  : `diff ${diff.length}개: ${diff.map((d) => d.key).join(", ")}`}
            </Alert>
          )}
          {diff && diff.length > 0 && (
            <JsonView title="키별 diff (before → after)" value={diff} maxHeight={760} />
          )}
          <JsonView title="현재 extractPresetState(table, { density })" value={current} maxHeight={760} />
        </Stack>
      </Stack>
    </Box>
  );
}

/** 프리셋 왕복 — extract → apply → extract 의 JSON diff 가 비어 있다 */
export const 프리셋_상태_왕복: Story = {
  render: () => <PresetRoundTripScreen />,
  parameters: {
    docs: { description: { story: "extractPresetState / applyPresetState 왕복이 무손실인지 키별 diff 로 확인한다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 3. export 추출 데이터
// ─────────────────────────────────────────────────────────────

function ExportDataScreen() {
  // 선택 · 행 번호 열은 표시 전용 열 — excludeDisplayColumns 로 뺄 수 있다
  const table = useKokoTable({
    rows, columns: COLUMNS, initial: { pageSize: 8 },
    rowId: (r) => String(r.idx), select: { onRowClick: true }, rowNumbers: true,
    features: { filters: false, search: false },
  });
  const [visibleOnly, setVisibleOnly] = useState(true);
  const [excludeDisplay, setExcludeDisplay] = useState(true);
  const [selectedOnly, setSelectedOnly] = useState(false);

  const extracted = extractTableData(table, {
    visibleOnly, excludeDisplayColumns: excludeDisplay,
    selectedRows: selectedOnly ? table.tanstack.getSelectedRowModel().rows : undefined,
  });
  const csv = toCsv(extracted);
  const csvLines = csv.split("\r\n");

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>extractTableData(table, options)</code> → <code>{"{ headers, columnKeys, rows }"}</code>. <code>toCsv</code> 는 RFC 4180 + BOM. 옵션을 바꾸면 헤더·행이 어떻게
        달라지는지 본다(숨긴 컬럼·display 컬럼·선택 행).
      </Note>
      <Stack direction={{ xs: "column", lg: "row" }} spacing={2} alignItems="flex-start">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <KokoTable
            table={table}
            title="판매 주문"
            toolbarLeft={
              <Stack direction="row" spacing={0} sx={{ flexWrap: "wrap" }}>
                <FormControlLabel control={<Checkbox size="small" checked={visibleOnly} onChange={(e) => setVisibleOnly(e.target.checked)} />} label={<Typography variant="body2">visibleOnly</Typography>} />
                <FormControlLabel control={<Checkbox size="small" checked={excludeDisplay} onChange={(e) => setExcludeDisplay(e.target.checked)} />} label={<Typography variant="body2">excludeDisplayColumns</Typography>} />
                <FormControlLabel control={<Checkbox size="small" checked={selectedOnly} onChange={(e) => setSelectedOnly(e.target.checked)} />} label={<Typography variant="body2">selectedRows ({table.selection.ids.length})</Typography>} />
              </Stack>
            }
          />
        </Box>
        <Stack spacing={1.5} sx={{ width: { xs: "100%", lg: 460 }, flexShrink: 0 }}>
          <JsonView
            title={`extractTableData — headers ${extracted.headers.length} / rows ${extracted.rows.length} (앞 3행)`}
            value={{ headers: extracted.headers, columnKeys: extracted.columnKeys, rows: extracted.rows.slice(0, 3) }}
            maxHeight={760}
          />
          <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "grey.50", overflow: "auto", maxHeight: 760 }}>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
              toCsv — {csv.length.toLocaleString()} chars, {csvLines.length} lines (BOM {csv.charCodeAt(0) === 0xfeff ? "있음" : "없음"}), 앞 6줄
            </Typography>
            <Box component="pre" sx={{ m: 0, fontSize: 11, fontFamily: "ui-monospace, Menlo, monospace", whiteSpace: "pre" }}>
              {csvLines.slice(0, 6).join("\n")}
            </Box>
          </Paper>
        </Stack>
      </Stack>
    </Box>
  );
}

/** export 추출 — headers/columnKeys/rows 미리보기와 CSV 텍스트 */
export const export_추출데이터: Story = {
  render: () => <ExportDataScreen />,
  parameters: {
    docs: { description: { story: "extractTableData 옵션(visibleOnly·excludeDisplayColumns·selectedRows) 별 결과와 toCsv 출력을 확인한다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 4. 요청 모양
// ─────────────────────────────────────────────────────────────

function RequestShapeScreen() {
  const table = useKokoTable({ features: { group: true }, rows, columns: ADVANCED_COLUMNS, initial: { pageSize: 10 } });
  // 이 스토리는 UI 상태(params)와 요청(request)의 차이를 보는 것이라 엔진의 검색 상태를 직접 읽고 쓴다
  const search = bundleOf(table).search;

  const channelFilter = search.params.columnFilters.find((f) => f.id === "channel");
  const memoOperator = search.operators.memo;
  const dateSorted = search.params.sorting.some((s) => s.id === "planned_process_date");

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>search.request</code> 라이브 뷰 — 서버 <code>QueryBuilder</code> 로 가는 본문. 버튼으로 네 규칙을 확인한다:
        (1) 단일 select 의 스칼라 값이 <code>inArray</code> 에서 <b>배열로 감싸진다</b>,
        (2) 값 없는 연산자(<code>empty</code>) 는 항목이 <b>value: true</b> 로 남는다,
        (3) 묶기 막대로 그룹핑을 켜면 <code>aggregation</code> 이 <code>meta.enableAgg</code> 에서 파생돼 실린다,
        (4) 예정 시작일로 정렬하면 <code>sortExpandsTo</code>에 따라 같은 날짜 안에서는 참조번호 순으로 정렬한다. 상태(<code>params</code>)와 요청이 어떻게 다른지 옆에 둔다.
      </Note>
      <Stack direction={{ xs: "column", lg: "row" }} spacing={2} alignItems="flex-start">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <KokoTable
            table={table}
            title="판매 주문"
            toolbarLeft={
              <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
                <Button
                  size="small" variant={channelFilter ? "contained" : "outlined"}
                  onClick={() => search.patchParams({
                    columnFilters: channelFilter
                      ? search.params.columnFilters.filter((f) => f.id !== "channel")
                      : [...search.params.columnFilters, { id: "channel", value: "쿠팡" }],
                  })}
                >
                  (1) channel = "쿠팡" (스칼라)
                </Button>
                <Button
                  size="small" variant={memoOperator === "empty" ? "contained" : "outlined"}
                  onClick={() => {
                    search.setOperator("memo", memoOperator === "empty" ? "fuzzy" : "empty");
                    search.apply();
                  }}
                >
                  (2) memo 연산자 empty
                </Button>
                <Button
                  size="small" variant={dateSorted ? "contained" : "outlined"}
                  onClick={() => table.sort.set(dateSorted ? [] : "planned_process_date")}
                >
                  (4) 예정 시작일 정렬 (sortExpandsTo)
                </Button>
                <Button size="small" onClick={table.reset}>초기화</Button>
              </Stack>
            }
          />
        </Box>
        <Stack spacing={1.5} sx={{ width: { xs: "100%", lg: 420 }, flexShrink: 0 }}>
          <JsonView
            title="search.request (서버로 가는 본문)"
            value={{
              ...search.request,
              // 연산자 완전 맵은 길어서 요청에 있다는 사실만 남긴다
              columnFilterFns: `{ ${Object.keys(search.request.columnFilterFns ?? {}).length} keys }`,
            }}
            maxHeight={760}
          />
          <JsonView
            title="search.params (UI 상태) — 필터·정렬만"
            value={{ columnFilters: search.params.columnFilters, sorting: search.params.sorting, grouping: search.params.grouping }}
            maxHeight={760}
          />
          <Typography variant="caption" color="text.secondary">
            연산자 라벨 예: inArray → "{OPERATOR_LABELS.inArray}", empty → "{OPERATOR_LABELS.empty}"
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
}

/** 요청 모양 — 리스트 연산자 배열 감싸기 · valueless true · aggregation · sortExpandsTo */
export const 요청_모양: Story = {
  render: () => <RequestShapeScreen />,
  parameters: {
    docs: { description: { story: "search.request 를 조작하며 배열 감싸기·valueless true·aggregation·sortExpandsTo 네 규칙을 확인한다." } },
  },
};

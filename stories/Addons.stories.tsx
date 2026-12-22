import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography,
} from "#story-controls";
import { AutoAwesomeIcon, ContentCopyIcon, DownloadIcon, UndoIcon, RedoIcon, AddIcon } from "#story-controls";
import { createLocalStoragePresetStore, extractTableData, toCsv, usePresets } from "kokotable";
import { extractColumnMeta, type AiColumnMeta, type ExportAdapter, type PresetDensity } from "kokotable/engine";
import { ExportButtons, KokoTable, PresetBar, SearchField, useKokoTable, type KokoRegionProps } from "#kit";
import { makeColumns, makeRows, type SalesRow } from "./data";
import {
  PRESET_STORAGE_KEY,
  downloadText,
} from "./data.addons";

const rows = makeRows();
const COLUMNS = makeColumns();

/**
 * 애드온 — `useKokoTable` 표에 **바깥에서 얹는** 훅 · 옵션 · 부품.
 * 프리셋(`usePresets` + `PresetBar`) · 내보내기(`ExportButtons` · `toCsv`) · URL 동기화(`urlSync`) · 검색 이력(`history`) ·
 * AI 버튼 슬롯(`SearchField actions`) · 툴바 두 슬롯(`toolbarLeft` / `toolbarRight`). 표는 모두 `<KokoTable table={table} />` 이다.
 */
const meta: Meta = {
  title: "애드온",
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

// ─────────────────────────────────────────────────────────────
// 공용 조각
// ─────────────────────────────────────────────────────────────

/** 스토리 상단 한 줄 설명 */
function Note({ children }: { children: ReactNode }) {
  return (
    <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
      <Typography variant="body2">{children}</Typography>
    </Alert>
  );
}

/** JSON 미리보기 */
function JsonView({ value, maxHeight = 360, title }: { value: unknown; maxHeight?: number; title?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "grey.50", overflow: "auto", maxHeight }}>
      {title && <Typography variant="caption" color="text.secondary">{title}</Typography>}
      <Box component="pre" sx={{ m: 0, fontSize: 12, lineHeight: 1.5, fontFamily: "ui-monospace, Menlo, monospace" }}>
        {value === undefined ? "undefined" : JSON.stringify(value, null, 2)}
      </Box>
    </Paper>
  );
}

// ─────────────────────────────────────────────────────────────
// 1. 프리셋 저장 · 불러오기
// ─────────────────────────────────────────────────────────────

/** 스토리 전용 localStorage 저장소 — 표마다 `${PRESET_STORAGE_KEY}:${tableKey}` 에 남는다 */
const presetStore = createLocalStoragePresetStore(PRESET_STORAGE_KEY);

function PresetScreen() {
  // 프리셋은 표의 key("sales")로 묶여 저장된다
  const table = useKokoTable({ key: "sales", rows, columns: COLUMNS, initial: { pageSize: 10 } });
  const [density, setDensity] = useState<PresetDensity>("comfortable");
  // 저장·불러오기·기본 지정·삭제가 전부 이 훅 하나 — 저장소만 갈아끼우면 서버로 간다
  const presets = usePresets({ table, store: presetStore, density, setDensity });

  const shown = presets.activePreset?.state ?? presets.extractCurrent();

  // 열 고정은 화면 도구가 없어 TanStack 탈출구(table.tanstack)로 바꾼다
  const pinning = table.tanstack.getState().columnPinning;
  const isPinned = (id: string) => pinning.left?.includes(id);

  // 프리셋 스토리의 "전체 초기화" 는 컬럼 UI 상태까지 되돌려 왕복이 보이게 한다
  const resetAll = () => {
    table.reset();
    table.tanstack.resetColumnVisibility();
    table.tanstack.setColumnPinning({ left: [], right: [] });
    table.tanstack.resetColumnOrder();
    setDensity("comfortable");
    presets.setActiveId(null);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        표 상태를 바꾼 뒤 "+" 로 저장 → 전체 초기화 → 칩 클릭으로 되돌아온다.
        <code>usePresets({"{ table, store, density, setDensity }"})</code> 가 표의 상태를 뽑고 되살리며, 프리셋은 표의 <code>key</code> 로 묶여
        <code>createLocalStoragePresetStore("{PRESET_STORAGE_KEY}")</code> 가 저장한다. 칩 메뉴에서 덮어쓰기·이름 변경·기본 지정·삭제.
        서버 저장소·기본 프리셋 자동 적용은 "프리셋" 스토리에 있다.
      </Note>

      <Stack direction={{ xs: "column", lg: "row" }} spacing={2} alignItems="flex-start">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <KokoTable
            table={table}
            title="판매 주문"
            density={density}
            toolbarLeft={<PresetBar presets={presets} />}
            toolbarRight={
              <Stack direction="row" spacing={1} alignItems="center">
                <ToggleButtonGroup
                  size="small" exclusive value={density}
                  onChange={(_, v: PresetDensity | null) => v && setDensity(v)}
                >
                  <ToggleButton value="compact">촘촘</ToggleButton>
                  <ToggleButton value="comfortable">보통</ToggleButton>
                  <ToggleButton value="spacious">넓게</ToggleButton>
                </ToggleButtonGroup>
                <Button
                  size="small"
                  variant={isPinned("customer") ? "contained" : "outlined"}
                  onClick={() => table.tanstack.setColumnPinning({
                    left: isPinned("customer") ? [] : ["idx", "customer"], right: [],
                  })}
                >
                  거래처 고정
                </Button>
                <Button size="small" variant="outlined" onClick={() => table.sort.set("-amount")}>
                  금액 내림차순
                </Button>
                <Button size="small" onClick={resetAll}>전체 초기화</Button>
              </Stack>
            }
          />
        </Box>

        <Box sx={{ width: { xs: "100%", lg: 380 }, flexShrink: 0 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            {presets.activePreset ? `프리셋 "${presets.activePreset.name}" 의 state` : "현재 상태 (extractCurrent)"}
          </Typography>
          <JsonView value={shown} maxHeight={760} />
        </Box>
      </Stack>
    </Box>
  );
}

/** 프리셋 — 표 상태를 `PresetState` JSON 으로 저장하고 되살린다 */
export const 프리셋_저장_불러오기: Story = {
  render: () => <PresetScreen />,
  parameters: {
    docs: { description: { story: "PresetBar + usePresets + localStorage 저장소. 컬럼 숨김·고정·정렬·필터·density 가 복원되는지 확인한다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 2. export 훅
// ─────────────────────────────────────────────────────────────

// XLSX/PDF 변환은 소비 앱이 라이브러리를 들고 있다 — 여기서는 받은 모양만 보여 주는 스텁
// 표 안의 ExportButtons 는 행 타입을 모른다(unknown) — 행 내용을 읽지 않는 스텁이라 그대로 맞춘다
const EXPORT_ADAPTER: ExportAdapter<unknown> = {
  toXlsx: async (d) => alert(`[XLSX 어댑터 스텁]\n행 ${d.rows.length}개 × 컬럼 ${d.columnKeys.length}개\n헤더: ${d.headers.join(", ")}`),
  toPdf: async (d) => alert(`[PDF 어댑터 스텁]\n행 ${d.rows.length}개 × 컬럼 ${d.columnKeys.length}개\n헤더: ${d.headers.join(", ")}`),
};

function ExportScreen() {
  const table = useKokoTable({
    rows, columns: COLUMNS, initial: { pageSize: 10 },
    rowId: (row) => String(row.idx),
    rowNumbers: true,
    select: { multi: true, onRowClick: true },
  });
  const preview = extractTableData(table);

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{"<ExportButtons adapter={adapter} />"}</code> — CSV 는 koko 가 문자열을 만들어 Blob 으로 내려받고,
        XLSX/PDF 는 <code>adapter.toXlsx/toPdf</code> 에 <code>{"{ headers, columnKeys, rows }"}</code> 를 넘긴다(변환은 소비 앱 몫).
        행을 고르면 메뉴에 "고른 행만" 줄이 생긴다. display 컬럼(선택·번호)은 자동으로 빠진다.
        단추 없이 직접 만들 때는 <code>toCsv(extractTableData(table, {"{ rows }"}))</code> — 지금 쪽 대신 넘긴 행을 쓴다.
      </Note>

      <KokoTable
        table={table}
        title="판매 주문"
        toolbarRight={
          <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", rowGap: 1 }}>
            <ExportButtons fileName="sales" adapter={EXPORT_ADAPTER} />
            <Button size="small" startIcon={<DownloadIcon />} onClick={() => downloadText("sales-all.csv", toCsv(extractTableData(table, { rows })))}>
              CSV (거르기 전 원본 {rows.length}건)
            </Button>
          </Stack>
        }
      />

      <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: "block" }}>
        extractTableData(table) 결과 — headers {preview.headers.length}개 / rows {preview.rows.length}행. 컬럼을 숨기면 headers 에서도 빠진다.
      </Typography>
      <JsonView value={{ headers: preview.headers, columnKeys: preview.columnKeys, rowCount: preview.rows.length }} maxHeight={760} />
    </Box>
  );
}

/** 내보내기 — CSV 는 koko 가, XLSX/PDF 는 어댑터가 */
export const export_훅: Story = {
  render: () => <ExportScreen />,
  parameters: {
    docs: { description: { story: "ExportButtons 로 CSV Blob 다운로드·선택 행만·어댑터 스텁(XLSX/PDF) 호출. 어댑터가 받는 행·컬럼 수를 alert 로 확인한다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 3. URL 동기화 · 공유
// ─────────────────────────────────────────────────────────────

function UrlSyncScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, urlSync: true, initial: { pageSize: 10 } });
  const urlSync = table.urlSync!; // urlSync 옵션을 켰으니 늘 있다
  const [copied, setCopied] = useState<boolean | null>(null);

  const tp = useMemo(() => {
    try {
      return urlSync.shareUrl ? new URL(urlSync.shareUrl).searchParams.get("tp") ?? "" : "";
    } catch {
      return "";
    }
  }, [urlSync.shareUrl]);

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{"useKokoTable({ urlSync: true })"}</code> — 조건을 적용하면 이 iframe 의 URL <code>tp=</code> 가 바뀐다(개발자 도구에서
        <code>window.location.search</code> 확인). 주소는 바꿔 쓰기(<code>replaceState</code>)라 조건마다 방문 기록이 쌓이지 않아, 브라우저 뒤로 가기는 조건을 되돌리지 않고 페이지를 떠난다. 복사 버튼은 <code>table.urlSync.copyShareUrl()</code>.
      </Note>

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="subtitle2" sx={{ whiteSpace: "nowrap" }}>shareUrl</Typography>
            <TextField
              size="small" fullWidth value={urlSync.shareUrl} slotProps={{ input: { readOnly: true } }}
              sx={{ "& input": { fontSize: 12, fontFamily: "ui-monospace, Menlo, monospace" } }}
            />
            <Tooltip title={copied === null ? "복사" : copied ? "복사됨" : "복사 실패 (클립보드 권한)"}>
              <IconButton
                size="small" color={copied ? "success" : "default"} aria-label="공유 주소 복사"
                onClick={async () => {
                  setCopied(await urlSync.copyShareUrl());
                  setTimeout(() => setCopied(null), 1500);
                }}
              >
                <ContentCopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
          <Typography variant="caption" color="text.secondary">tp= ({tp.length} chars, UTF-8 base64 URL-safe)</Typography>
          <Box component="code" sx={{ fontSize: 11, wordBreak: "break-all", color: "text.secondary" }}>{tp || "(비어 있음)"}</Box>
        </Stack>
      </Paper>

      <KokoTable table={table} title="판매 주문" />
    </Box>
  );
}

/** URL 동기화 — 적용된 조건이 `tp=` 로 실리고 공유 URL 을 복사한다 */
export const URL_동기화_공유: Story = {
  render: () => <UrlSyncScreen />,
  parameters: {
    docs: { description: { story: "조건 적용 시 iframe URL 의 tp= 가 갱신되고 shareUrl/copyShareUrl 로 공유 링크를 만든다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 5. 검색 이력
// ─────────────────────────────────────────────────────────────

function HistoryScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, history: { limit: 20 }, initial: { pageSize: 10 } });
  const history = table.history!; // history 옵션을 켰으니 늘 있다
  const [log, setLog] = useState<string[]>([]);

  // 걸린 조건이 바뀔 때마다 요약을 남긴다 — 어느 시점으로 돌아갔는지 눈으로 보려고
  const { request } = table;
  useEffect(() => {
    const filters = (request.columnFilters ?? []).map((f) => `${f.id}=${JSON.stringify(f.value)}`).join(", ");
    const sort = (request.sorting ?? []).map((s) => `${s.id}${s.desc ? "↓" : "↑"}`).join(",");
    setLog((prev) => [...prev.slice(-9), `필터[${filters || "-"}] 정렬[${sort || "-"}] 전역[${request.globalFilter || "-"}] p${(request.pagination?.pageIndex ?? 0) + 1}`]);
  }, [request]);

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{"useKokoTable({ history: { limit: 20 } })"}</code> — 걸린 조건만 <code>table.history</code> 스택에 쌓인다. 필터 적용·정렬·페이지 이동 뒤
        뒤로/앞으로 버튼으로 이동한다. 이동 자체는 기록되지 않아 앞으로 가기가 살아 있다.
      </Note>
      <KokoTable
        table={table}
        title="판매 주문"
        toolbarLeft={
          <Stack direction="row" spacing={1} alignItems="center">
            <Button size="small" startIcon={<UndoIcon />} disabled={!history.canGoBack} onClick={history.back}>뒤로</Button>
            <Button size="small" startIcon={<RedoIcon />} disabled={!history.canGoForward} onClick={history.forward}>앞으로</Button>
            <Chip size="small" label={`스택 ${history.size}`} />
          </Stack>
        }
      />
      <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: "block" }}>적용 로그 (최근 10건)</Typography>
      <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "grey.50" }}>
        {log.map((line, i) => (
          <Typography key={i} variant="caption" component="div" sx={{ fontFamily: "ui-monospace, Menlo, monospace" }}>
            {i === log.length - 1 ? "▶ " : "  "}{line}
          </Typography>
        ))}
      </Paper>
    </Box>
  );
}

/** 검색 이력 — 뒤로/앞으로 */
export const 검색_이력: Story = {
  render: () => <HistoryScreen />,
  parameters: { docs: { description: { story: "history 옵션(table.history)으로 걸린 조건 스택을 뒤로/앞으로 이동한다." } } },
};

// ─────────────────────────────────────────────────────────────
// 6. 전역검색 + AI 버튼 슬롯
// ─────────────────────────────────────────────────────────────

const AI_META = extractColumnMeta(COLUMNS, { stripSentinels: true });

function AiSlotScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 10 } });
  const [open, setOpen] = useState(false);
  // 검색 칸에 actions 를 주려고 검색 막대 구역을 감싼다 — setOpen 만 쓰므로 한 번 만들어 둔다
  const SearchBarWithAi = useMemo(() => function SearchBarWithAi({ Default, ...props }: KokoRegionProps<"SearchBar", SalesRow>) {
    return (
      <Default
        {...props}
        start={
          <SearchField
            actions={
              <Tooltip title="AI 검색">
                <IconButton size="small" color="primary" onClick={() => setOpen(true)} aria-label="AI 검색">
                  <AutoAwesomeIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            }
          />
        }
      />
    );
  }, []);

  // AI 응답을 검색 조건으로 적용한다
  const applyExample = () => {
    table.filters.set({ channel: ["쿠팡"], status: ["완료"] });
    table.filters.set("amount", 1_000_000, "greaterThanOrEqualTo");
    table.apply();
    setOpen(false);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>SearchField actions</code> 슬롯에 AI 검색 버튼을 꽂는다 — <code>{"components={{ SearchBar }}"}</code> 로 검색 막대를 감싸 <code>start</code> 자리에 칸을 놓았다.
        누르면 <code>extractColumnMeta(columns)</code> — AI 컨텍스트에 올라가는 컬럼 메타 — 를 보이고, "적용 예시" 가
        <code>table.filters.set(…)</code> + <code>table.apply()</code> 로 조건을 넣는다.
      </Note>
      <KokoTable table={table} title="판매 주문" components={{ SearchBar: SearchBarWithAi }} />

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>AI 검색 — 컬럼 컨텍스트 (extractColumnMeta)</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {AI_META.length}개 컬럼. display 컬럼·visibility never 는 빠지고, select/multiSelect 는 옵션을 동봉한다.
          </Typography>
          <AiMetaTable meta={AI_META} />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: "block" }}>
            적용 예시 = "쿠팡 채널에서 완료된 100만원 이상 주문" → channel ∈ [쿠팡], status ∈ [완료], amount ≥ 1,000,000
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>닫기</Button>
          <Button variant="contained" onClick={applyExample}>적용 예시</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function AiMetaTable({ meta }: { meta: AiColumnMeta[] }) {
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>key</TableCell><TableCell>header</TableCell><TableCell>type</TableCell><TableCell>options / inner</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {meta.map((m) => (
          <TableRow key={m.key}>
            <TableCell><code>{m.key}</code></TableCell>
            <TableCell>{m.header}</TableCell>
            <TableCell><Chip size="small" label={m.type} /></TableCell>
            <TableCell sx={{ fontSize: 12 }}>
              {m.options ? m.options.map((o) => o.label).join(", ") : m.inner ? m.inner.map((i) => `${i.key}:${i.type}`).join(", ") : "-"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** 전역검색 입력의 actions 슬롯 — AI 버튼이 컬럼 메타를 받아 조건을 patch 한다 */
export const 전역검색_AI버튼슬롯: Story = {
  render: () => <AiSlotScreen />,
  parameters: {
    docs: { description: { story: "SearchField actions 에 AI 버튼. extractColumnMeta 결과를 다이얼로그로 보이고 table.filters.set 으로 조건을 넣는다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 7. 툴바 두 슬롯
// ─────────────────────────────────────────────────────────────

function TwoSlotToolbarScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 10 } });

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>KokoTable toolbarLeft</code>(전역검색·커스텀 버튼) 와 <code>toolbarRight</code>(내보내기 — 컬럼 토글은 화면이 그 뒤에 붙인다).
        전역검색은 <code>searchPlacement="toolbar"</code> 로 왼쪽 슬롯 앞에 놓인다. 좁은 폭에서는 줄바꿈된다.
      </Note>
      <KokoTable
        table={table}
        title="판매 주문"
        searchPlacement="toolbar"
        toolbarLeft={
          <>
            <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => alert("신규 등록 (커스텀 버튼)")}>
              신규 등록
            </Button>
            <Button size="small" variant="outlined" onClick={() => alert("일괄 처리 (커스텀 버튼)")}>일괄 처리</Button>
          </>
        }
        toolbarRight={<ExportButtons fileName="sales" label="내보내기" />}
      />
    </Box>
  );
}

/** 툴바 두 슬롯 — 좌: 전역검색·커스텀 버튼 / 우: 컬럼 토글·내보내기 */
export const 툴바_두슬롯: Story = {
  render: () => <TwoSlotToolbarScreen />,
  parameters: { docs: { description: { story: "toolbarLeft / toolbarRight 슬롯에 툴바 요소를 배치한다." } } },
};

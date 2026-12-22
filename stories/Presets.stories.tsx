import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, Box, Button, Chip, CircularProgress, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography,
} from "#story-controls";
import { createLocalStoragePresetStore, createMemoryPresetStore, usePresets, type PresetStore, type TableInitial, type TablePreset } from "kokotable";
import { KokoTable, PresetBar, useKokoTable } from "#kit";
import { makeColumns, makeRows, type SalesRow } from "./data";

const rows = makeRows();
const COLUMNS = makeColumns();
type Density = NonNullable<TablePreset["state"]["density"]>;

/**
 * 프리셋 — `PresetStore` 계약 + `usePresets({ table })` 훅 + `PresetBar` UI. 표는 `useKokoTable({ key })` 로 만들고
 * 프리셋 막대는 `<KokoTable toolbarLeft>` 자리에 놓는다.
 *
 * 저장소는 localStorage / 메모리(서버 흉내) 둘 다 같은 네 메서드(`list/save/remove/setDefault`) 라
 * 앱의 서버 API 도 같은 모양으로 감싸면 그대로 붙는다.
 */
const meta: Meta = {
  title: "프리셋",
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

function JsonView({ value, title, maxHeight = 420 }: { value: unknown; title?: string; maxHeight?: number }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "grey.50", overflow: "auto", maxHeight }}>
      {title && <Typography variant="caption" color="text.secondary">{title}</Typography>}
      <Box component="pre" sx={{ m: 0, fontSize: 12, lineHeight: 1.5, fontFamily: "ui-monospace, Menlo, monospace" }}>
        {value === undefined ? "undefined" : JSON.stringify(value, null, 2)}
      </Box>
    </Paper>
  );
}

interface PresetScreenProps {
  store: PresetStore;
  tableKey: string;
  autoApplyDefault?: boolean;
  initial?: TableInitial<SalesRow>;
  note: ReactNode;
  /** 표 위에 추가로 그릴 것 */
  extra?: ReactNode;
}

/** 프리셋 바 + 표 + 현재 상태 JSON. 네 스토리가 저장소만 바꿔 쓴다 */
function PresetScreen({ store, tableKey, autoApplyDefault, initial, note, extra }: PresetScreenProps) {
  const table = useKokoTable({ key: tableKey, rows, columns: COLUMNS, initial: { pageSize: 10, ...initial } });
  const [density, setDensity] = useState<Density>("comfortable");
  const presets = usePresets<SalesRow>({ store, table, density, setDensity, autoApplyDefault });

  const pinning = table.tanstack.getState().columnPinning;
  const isPinned = (id: string) => pinning.left?.includes(id);
  const shown = presets.activePreset?.state ?? presets.extractCurrent();
  // 검색 조건과 함께 열 표시 · 고정 · 순서 · 밀도 · 고른 프리셋까지 처음으로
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
      <Note>{note}</Note>
      {extra}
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
                  onChange={(_, v: Density | null) => v && setDensity(v)}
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
                <Button size="small" variant="outlined" onClick={resetAll}>전체 초기화</Button>
              </Stack>
            }
          />
        </Box>
        <Box sx={{ width: { xs: "100%", lg: 360 }, flexShrink: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            <Typography variant="subtitle2">
              {presets.activePreset ? `프리셋 "${presets.activePreset.name}" 의 state` : "현재 상태 (extractCurrent)"}
            </Typography>
            {presets.loading && <Chip size="small" label="loading" color="warning" />}
            {presets.busy && <Chip size="small" label="busy" color="info" />}
          </Stack>
          <JsonView value={shown} maxHeight={760} />
        </Box>
      </Stack>
    </Box>
  );
}

// ─────────────────────────────────────────────────────────────
// 1. 로컬 저장소
// ─────────────────────────────────────────────────────────────

const localStore = createLocalStoragePresetStore("koko-story:presets");

/** localStorage 저장소 — 새로고침해도 남는다 */
export const 로컬저장소: Story = {
  render: () => (
    <PresetScreen
      store={localStore}
      tableKey="sales"
      note={
        <>
          <code>createLocalStoragePresetStore("koko-story:presets")</code> + <code>usePresets({"{ store, table, density, setDensity }"})</code>(이름은 표의 <code>key</code>) +
          <code>{"<KokoTable toolbarLeft={<PresetBar presets={presets} />} />"}</code>. 표 상태를 바꾸고 "+" 로 저장 → 전체 초기화 → 칩 클릭으로 되돌아온다.
          칩의 점 세 개 메뉴에서 덮어쓰기·이름 변경·기본 지정·삭제. 새로고침해도 <code>localStorage</code> 에 남는다.
        </>
      }
    />
  ),
  parameters: {
    docs: { description: { story: "PresetBar + localStorage 저장소. 저장·적용·관리 메뉴가 모두 usePresets 하나로 돈다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 2. 기본 프리셋 자동 적용
// ─────────────────────────────────────────────────────────────

const seeded = (): TablePreset[] => [
  {
    id: "default-coupang", tableKey: "sales", name: "쿠팡 완료건", isDefault: true, scope: "shared",
    state: {
      columnFilters: [{ id: "channel", value: ["쿠팡"] }, { id: "status", value: ["완료"] }],
      columnFilterFns: { channel: "inArray", status: "inArray" },
      sorting: [{ id: "amount", desc: true }],
      columnVisibility: { memo: false, quantity: false },
      density: "compact",
    },
  },
  {
    id: "big", tableKey: "sales", name: "100만원 이상", scope: "user",
    state: {
      columnFilters: [{ id: "amount", value: [1_000_000, null] }],
      columnFilterFns: { amount: "betweenInclusive" },
      density: "comfortable",
    },
  },
];

function AutoDefaultScreen() {
  const store = useMemo(() => createMemoryPresetStore({ seed: seeded() }), []);
  return (
    <PresetScreen
      store={store}
      tableKey="sales"
      autoApplyDefault
      note={
        <>
          <code>usePresets({"{ autoApplyDefault: true }"})</code> — 목록이 처음 도착하면 <code>isDefault</code> 프리셋("쿠팡 완료건")을
          <code>applyPresetState</code> 로 적용한다. 별표 칩이 기본이다. 다른 칩을 기본으로 바꿔도 이미 열린 표는 따라가지 않는다(자동 적용은 첫 로드 한 번).
          마운트 시점부터 초기값으로 쓰려면 "초기값으로_복원" 을 보라.
        </>
      }
    />
  );
}

/** 기본 프리셋 — 첫 로드 때 자동 적용 */
export const 기본프리셋_자동적용: Story = {
  render: () => <AutoDefaultScreen />,
  parameters: {
    docs: { description: { story: "isDefault 프리셋이 첫 목록 로드 직후 표에 적용된다. 마운트 후 적용이라 첫 조회가 한 번 더 나간다." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 3. 서버 저장소 흉내
// ─────────────────────────────────────────────────────────────

function SlowServerScreen() {
  const [delayMs, setDelayMs] = useState(800);
  const store = useMemo(() => createMemoryPresetStore({ seed: seeded(), delayMs }), [delayMs]);
  return (
    <PresetScreen
      store={store}
      tableKey="sales"
      note={
        <>
          <code>createMemoryPresetStore({"{ delayMs }"})</code> — 모든 호출이 {delayMs}ms 늦는 서버 흉내.
          목록을 읽는 동안 <code>presets.loading</code>(스피너), 저장·삭제·기본 지정 중에는 <code>presets.busy</code>(버튼 비활성) 가 켜진다.
          앱의 프리셋 API를 같은 네 메서드로 감싸 <code>store</code> 로 넘기면 된다 — 훅과 UI 는 그대로다.
        </>
      }
      extra={
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
          <Typography variant="body2">응답 지연</Typography>
          <ToggleButtonGroup size="small" exclusive value={delayMs} onChange={(_, v: number | null) => v !== null && setDelayMs(v)}>
            <ToggleButton value={0}>0ms</ToggleButton>
            <ToggleButton value={800}>800ms</ToggleButton>
            <ToggleButton value={2500}>2.5s</ToggleButton>
          </ToggleButtonGroup>
          <Typography variant="caption" color="text.secondary">바꾸면 저장소가 새로 만들어져 다시 읽는다</Typography>
        </Stack>
      }
    />
  );
}

/** 서버 저장소 흉내 — 지연이 있는 메모리 저장소로 loading / busy 표시 확인 */
export const 서버저장소_흉내: Story = {
  render: () => <SlowServerScreen />,
  parameters: {
    docs: { description: { story: "지연 있는 memory store. 목록 로드 중 스피너, 조작 중 busy. 서버 API 를 PresetStore 로 감싸는 자리." } },
  },
};

// ─────────────────────────────────────────────────────────────
// 4. 초기값으로 복원 (기본 프리셋 → initial)
// ─────────────────────────────────────────────────────────────

/** 프리셋 state 의 검색 부분을 표 옵션 `initial` 모양으로 옮긴다 */
function presetToInitial(state: TablePreset["state"]): TableInitial<SalesRow> {
  return {
    ...(state.columnFilters ? { filters: Object.fromEntries(state.columnFilters.map((f) => [f.id, f.value])) } : {}),
    ...(state.columnFilterFns ? { operators: state.columnFilterFns as TableInitial<SalesRow>["operators"] } : {}),
    ...(state.sorting ? { sort: state.sorting.map((s) => (s.desc ? `-${s.id}` : s.id)) } : {}),
  };
}

function InitialFromDefaultScreen() {
  const store = useMemo(() => createMemoryPresetStore({ seed: seeded(), delayMs: 600 }), []);
  const [loaded, setLoaded] = useState<{ preset: TablePreset | null } | null>(null);

  // 표를 만들기 **전에** 기본 프리셋을 읽는다 — 라우트 loader 나 상위 컴포넌트의 자리
  useEffect(() => {
    let alive = true;
    void store.list("sales").then((list) => { if (alive) setLoaded({ preset: list.find((p) => p.isDefault) ?? null }); });
    return () => { alive = false; };
  }, [store]);

  if (!loaded) {
    return (
      <Box sx={{ p: 3 }}>
        <Note>
          <code>store.list("sales")</code> 에서 기본 프리셋을 기다리는 중 — 표는 아직 마운트되지 않았다. 기본 프리셋이 초기값이 되므로
          "기본프리셋_자동적용" 과 달리 첫 조회가 한 번뿐이다.
        </Note>
        <Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={18} /><Typography variant="body2">기본 프리셋 읽는 중</Typography></Stack>
      </Box>
    );
  }

  const initial = loaded.preset ? presetToInitial(loaded.preset.state) : undefined;
  return (
    <PresetScreen
      store={store}
      tableKey="sales"
      initial={initial}
      note={
        <>
          기본 프리셋의 검색 부분(필터·연산자·정렬)을 <code>useKokoTable({"{ initial }"})</code> 모양으로 옮겨 넣었다
          ({loaded.preset ? `"${loaded.preset.name}"` : "기본 없음"}). 처음 상태가 되므로 <b>검색 막대의 초기화가 프리셋으로 돌아간다</b>.
          컬럼 표시·고정·density 는 검색 상태가 아니라 이 경로로는 오지 않는다 — 필요하면 <code>tanstack.initialState</code> 와 density 초기값에 따로 넣는다.
        </>
      }
      extra={
        <Box sx={{ mb: 2 }}>
          <JsonView title="presetToInitial(preset.state)" value={initial} maxHeight={760} />
        </Box>
      }
    />
  );
}

/** 초기값으로 복원 — 마운트 전에 기본 프리셋을 읽어 `initial` 로 넣는다 */
export const 초기값으로_복원: Story = {
  render: () => <InitialFromDefaultScreen />,
  parameters: {
    docs: { description: { story: "store.list → 기본 프리셋 → useKokoTable({ initial }). 검색 막대의 초기화가 프리셋 상태로 돌아간다." } },
  },
};

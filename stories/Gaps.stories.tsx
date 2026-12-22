import { useMemo, useState, type ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Alert, AlertTitle, Box, Button, Chip, Paper, Snackbar, Stack, Typography,
} from "#story-controls";
import { NotificationsIcon } from "#story-controls";
import { bundleOf } from "kokotable/engine";
import { countActiveConditions, createSearchStore, useSearchStore, useSearchStoreBridge, type SearchStore } from "kokotable/renderers/core";
import { FilterModalButton, KokoTable, Pagination, ShareMenu, TableContent, TableRoot, TopFilterLayout, useKokoTable } from "#kit";
import { makeAdvancedColumns, makeColumns, makeRows } from "./data";

const rows = makeRows();
const COLUMNS = makeColumns();
const ADVANCED_COLUMNS = makeAdvancedColumns();

/** 필터 상태, 공유, 패널과 검색 스토어를 조합한다. */
const meta: Meta = {
  id: "미충족-항목-대응",
  title: "애드온 조합",
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

// ─────────────────────────────────────────────────────────────
// 공용 조각
// ─────────────────────────────────────────────────────────────

function GapNote({ addon, title, children }: { addon: string; title: string; children: ReactNode }) {
  return (
    <Alert severity="success" variant="outlined" sx={{ mb: 2 }}>
      <AlertTitle sx={{ fontSize: 14 }}>
        {title} · <b>{addon}</b>
      </AlertTitle>
      <Typography variant="body2">{children}</Typography>
    </Alert>
  );
}

function JsonView({ value, maxHeight = 320, title }: { value: unknown; maxHeight?: number; title?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "grey.50", overflow: "auto", maxHeight }}>
      {title && <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>{title}</Typography>}
      <Box component="pre" sx={{ m: 0, fontSize: 12, lineHeight: 1.5, fontFamily: "ui-monospace, Menlo, monospace" }}>
        {value === undefined ? "undefined" : JSON.stringify(value, null, 2)}
      </Box>
    </Paper>
  );
}

// ─────────────────────────────────────────────────────────────
// 필터 상태 모달
// ─────────────────────────────────────────────────────────────

function FilterStatusScreen() {
  const table = useKokoTable({ features: { group: true }, rows, columns: ADVANCED_COLUMNS, initial: { pageSize: 10 } });

  return (
    <Box sx={{ p: 3 }}>
      <GapNote addon="FilterStatusModal" title="FilterStatusModal(적용 조건 확인)">
        툴바의 <code>AppliedFiltersButton</code>(배지 = 적용 조건 수) 이 <code>FilterStatusModal</code> 을 연다 — <code>KokoTable</code> 이 기본으로 놓고,
        끄려면 <code>{"features: { appliedFilters: false }"}</code>. 내용은 컬럼 헤더 · 연산자 라벨 ·
        값(선택지 라벨, 배열 쉼표, 관계/선형 요약, 값 없는 연산자 "-") · 전역검색 · 정렬 · 그룹핑 · 페이지를 요약한 표. 필터를 바꾸고 검색을 누르지
        않은 채 열면 그 행이 <b>미적용</b> 으로 표시되고 "편집 중인 조건 적용" 버튼이 생긴다. 품목(관계)·구성(선형) 컬럼도 요약 문구로 보인다.
      </GapNote>
      <KokoTable table={table} title="판매 주문" />
    </Box>
  );
}

/** 적용 조건을 FilterStatusModal 애드온으로 */
export const 필터상태모달: Story = {
  render: () => <FilterStatusScreen />,
  parameters: { docs: { description: { story: "AppliedFiltersButton → FilterStatusModal. summarizeSearch 가 params/draft 를 헤더·연산자 라벨·값 표로 요약한다." } } },
};

// ─────────────────────────────────────────────────────────────
// 공유 드롭다운
// ─────────────────────────────────────────────────────────────

function ShareScreen() {
  const table = useKokoTable({ features: { group: true }, rows, columns: COLUMNS, urlSync: true, initial: { pageSize: 10 } });
  const urlSync = table.urlSync!; // urlSync 옵션을 켰으니 늘 있다
  const [toast, setToast] = useState<string | null>(null);
  const [failCopy, setFailCopy] = useState(false);
  // 클립보드 실패 폴백을 눈으로 보려고 copyShareUrl 을 강제로 실패시킬 수 있게 한다
  const sync = useMemo(
    () => (failCopy ? { shareUrl: urlSync.shareUrl, copyShareUrl: async () => false } : urlSync),
    [failCopy, urlSync],
  );

  return (
    <Box sx={{ p: 3 }}>
      <GapNote addon="ShareMenu" title="ShareMenu(URL 복사 · 알림 공유)">
        <code>{"useKokoTable({ urlSync: true })"}</code> 를 켜고 툴바에 <code>ShareMenu</code> 를 놓는다 — 표 안이라 <code>urlSync</code> 를 넘기지 않아도 되지만,
        여기서는 실패 흉내를 위해 바꾼 값을 넘겼다. URL 복사는 <code>copyShareUrl()</code> 성공 시 스낵바, 실패 시 URL 을 보여 주는
        다이얼로그로 폴백한다. "알림으로 공유" 같은 앱 액션은 <code>extraActions</code> 로 꽂고 <code>onClick(shareUrl)</code> 을 받는다.
      </GapNote>
      <KokoTable
        table={table}
        title="판매 주문"
        toolbarRight={
          <>
            <Button size="small" variant={failCopy ? "contained" : "outlined"} color="warning" onClick={() => setFailCopy((v) => !v)}>
              {failCopy ? "클립보드 실패 모드 켜짐" : "클립보드 실패 흉내"}
            </Button>
            <ShareMenu
              urlSync={sync}
              extraActions={[{
                key: "notify", label: "알림으로 공유", icon: <NotificationsIcon fontSize="small" />,
                onClick: (url) => setToast(`[알림 공유 스텁] ${url.slice(0, 80)}${url.length > 80 ? "…" : ""}`),
              }]}
            />
          </>
        }
      />
      <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: "block", wordBreak: "break-all" }}>
        shareUrl: {urlSync.shareUrl}
      </Typography>
      <Snackbar open={!!toast} autoHideDuration={2500} onClose={() => setToast(null)} message={toast} />
    </Box>
  );
}

/** useUrlSync 위에 ShareMenu 애드온 */
export const 공유_드롭다운: Story = {
  render: () => <ShareScreen />,
  parameters: { docs: { description: { story: "ShareMenu 이 useUrlSync 의 shareUrl/copyShareUrl 을 받아 URL 복사·앱 액션 메뉴를 그린다. 실패 시 URL 다이얼로그." } } },
};

// ─────────────────────────────────────────────────────────────
// 반응형 · 패널 접기 · 폭 조절
// ─────────────────────────────────────────────────────────────

function CollapsibleSideScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 12 } });
  const [width, setWidth] = useState(300);

  return (
    <Box sx={{ p: 3 }}>
      <GapNote addon='layout="side" + layoutProps' title="반응형(Side/Top 전환 · 모바일) — 패널 접기 · 폭 조절">
        <code>{'<KokoTable layout="side" layoutProps={{ collapsible, resizable, … }} />'}</code> — <code>collapsible</code>(접기 버튼 → 세로 탭) ·
        <code> resizable</code>(안쪽 변 드래그, <code>minWidth/maxWidth</code>, <code>onFilterWidthChange</code>) · <code>filterPosition</code> ·
        <code> storageKey</code>(접힘·폭 기억). 접힌 탭의 적용 조건 수는 화면이 채운다. 위쪽 배치(<code>layout="top"</code>)에는
        <code> collapsible</code> + <code>collapsedSummary</code>. xs 화면은 자동으로 접힌 채 시작한다. 더 많은 변형은 "레이아웃" 스토리에 있다.
      </GapNote>
      <KokoTable
        table={table}
        title="판매 주문"
        layout="side"
        layoutProps={{ collapsible: true, resizable: true, filterWidth: width, minWidth: 220, maxWidth: 520, onFilterWidthChange: setWidth }}
        toolbarRight={<Chip size="small" variant="outlined" label={`패널 폭 ${width}px`} />}
      />
    </Box>
  );
}

/** SideFilterLayout 의 collapsible · resizable */
export const 반응형_패널접기: Story = {
  render: () => <CollapsibleSideScreen />,
  parameters: { docs: { description: { story: "layout=\"side\" + layoutProps collapsible/resizable — 접기 탭과 드래그 폭 조절이 레이아웃 prop 이다." } } },
};

// ─────────────────────────────────────────────────────────────
// 검색 상태 스토어 (zustand 없이 useSyncExternalStore)
// ─────────────────────────────────────────────────────────────

/** 표와 무관한 위치의 구독자 1 — 적용 조건 수 */
function ActiveFilterBadge({ store }: { store: SearchStore }) {
  const count = useSearchStore(store, (s) => countActiveConditions(s.params));
  const dirty = useSearchStore(store, (s) => s.isDirty);
  return (
    <Stack direction="row" spacing={1}>
      <Chip size="small" color={count ? "primary" : "default"} label={`적용 조건 ${count}개 (구독자 A)`} />
      {dirty && <Chip size="small" color="warning" label="미적용 변경 있음" />}
    </Stack>
  );
}

/** 구독자 2 — 요청 요약 + 원격 조작 */
function RemotePanel({ store }: { store: SearchStore }) {
  const params = useSearchStore(store, (s) => s.params);
  const bound = useSearchStore(store, (s) => s.bound);
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>구독자 B — 표 트리 밖의 컴포넌트 {bound ? "" : "(브리지 대기 중)"}</Typography>
      <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: "wrap", rowGap: 1 }}>
        <Button size="small" variant="outlined" onClick={() => store.patchParams({ columnFilters: [{ id: "channel", value: ["쿠팡"] }] })}>채널=쿠팡 적용</Button>
        <Button size="small" variant="outlined" onClick={() => store.patchParams({ sorting: [{ id: "amount", desc: true }] })}>금액 내림차순</Button>
        <Button size="small" variant="outlined" onClick={() => store.patchDraft({ globalFilter: "한 빛" })}>전역검색 draft 만</Button>
        <Button size="small" variant="outlined" onClick={() => store.apply()}>apply</Button>
        <Button size="small" onClick={() => store.reset()}>reset</Button>
      </Stack>
      <JsonView value={{ columnFilters: params.columnFilters, sorting: params.sorting, globalFilter: params.globalFilter, pageIndex: params.pagination.pageIndex }} maxHeight={760} />
    </Paper>
  );
}

function StoreTableScreen({ store }: { store: SearchStore }) {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 10 } });
  // 스토어 브리지는 안쪽 검색 상태를 받는다 — 표 객체에서 bundleOf 로 꺼낸다
  useSearchStoreBridge(store, bundleOf(table).search);
  return <KokoTable table={table} title="판매 주문" />;
}

function SearchStoreScreen() {
  const store = useMemo(() => createSearchStore(), []);
  return (
    <Box sx={{ p: 3 }}>
      <GapNote addon="createSearchStore" title="검색 상태 스토어(createTableFilterStore · useTableFilterState)">
        <code>createSearchStore()</code>(zustand 무의존, <code>useSyncExternalStore</code>) — 표 화면의 <code>useSearchStoreBridge(store, bundleOf(table).search)</code> 가
        <code> params/draft/isDirty</code> 를 밀어넣고, 표 밖 컴포넌트는 <code>useSearchStore(store, selector)</code> 로 구독한다.
        <code> store.patchParams/patchDraft/apply/reset</code> 은 브리지가 연결한 search 메서드로 되돌아간다. 타입은 <code>SearchState</code> 만 쓴다.
      </GapNote>
      <Stack direction={{ xs: "column", lg: "row" }} spacing={2} alignItems="flex-start">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ mb: 1 }}><ActiveFilterBadge store={store} /></Box>
          <StoreTableScreen store={store} />
        </Box>
        <Box sx={{ width: { xs: "100%", lg: 380 }, flexShrink: 0 }}>
          <RemotePanel store={store} />
        </Box>
      </Stack>
    </Box>
  );
}

/** createSearchStore 로 여러 컴포넌트가 같은 search 를 구독·조작 */
export const 검색상태_스토어: Story = {
  render: () => <SearchStoreScreen />,
  parameters: { docs: { description: { story: "createSearchStore + useSearchStoreBridge + useSearchStore — 표 밖 컴포넌트가 params/draft 를 구독하고 원격 조작한다." } } },
};

// ─────────────────────────────────────────────────────────────
// 필터 모달
// ─────────────────────────────────────────────────────────────

function FilterModalScreen() {
  const table = useKokoTable({ rows, columns: COLUMNS, initial: { pageSize: 12 } });

  return (
    <Box sx={{ p: 3 }}>
      <GapNote addon="FilterModal" title="필터 모달(ModalFilter · HeadlessFilterModal)">
        필터 구역 없이 단추만 두려고 <code>KokoTable</code> 대신 <code>{"<TableRoot table={table}>"}</code> 안에 배치 틀과 부품을 직접 놓았다 — 안의 부품은 표를 props 로 받지 않는다.
        <code> FilterModalButton</code>(배지 = 적용 조건 수) 이 <code>FilterModal</code> 을 연다 — 필터 칸을 Dialog 에 두고
        검색은 적용 뒤 닫힘, 취소(배경·ESC 포함) 는 편집 중인 값을 되돌림, 초기화는 <code>reset()</code>.
        <code> gridCols</code> 와 <code>direction="grid"</code> 로 넓은 모달도 된다.
      </GapNote>
      <TableRoot table={table}>
        <TopFilterLayout
          title="판매 주문"
          toolbarLeft={
            <>
              <FilterModalButton label="필터" />
              <FilterModalButton label="넓은 필터" title="검색 조건 (grid)" direction="grid" gridCols={{ xs: 1, sm: 2, md: 3 }} className="sm:max-w-3xl" tooltip="넓은 필터 설정" />
            </>
          }
          content={<TableContent />}
          pagination={<Pagination />}
        />
      </TableRoot>
    </Box>
  );
}

/** FilterModal 애드온 */
export const 필터_모달: Story = {
  render: () => <FilterModalScreen />,
  parameters: { docs: { description: { story: "TableRoot 안의 FilterModalButton → FilterModal. 검색/취소/초기화가 표의 검색 상태에 연결돼 있다." } } },
};

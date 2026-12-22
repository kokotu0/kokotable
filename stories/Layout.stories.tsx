import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MINIMAL_VIEWPORTS } from "storybook/viewport";
import { Alert, Box, Chip, Stack, Typography } from "#story-controls";
import { KokoTable, useKokoTable, type KokoTableInstance } from "#kit";
import { makeColumns, makeRows, type SalesRow } from "./data";

const rows = makeRows();
const COLUMNS = makeColumns();

/**
 * 레이아웃 — `layout="top" | "side"` 와 `layoutProps` 로 바꾸는 접기·폭 조절·위치·모바일 동작.
 * 레이아웃은 세 구역을 배치만 하므로, 여기 스토리는 같은 `<KokoTable>` 에 레이아웃 props 만 바꾼다.
 */
const meta: Meta = {
  title: "시작/레이아웃",
  parameters: { layout: "fullscreen" },
};
export default meta;

type Story = StoryObj;

function useSales(pageSize = 12) {
  return useKokoTable({ rows, columns: COLUMNS, initial: { pageSize } });
}

/** 입력칸에 값이 있는 조건 수 — 위쪽 검색어도 하나로 센다 */
function activeConditions(table: KokoTableInstance<SalesRow>) {
  const filled = Object.values(table.filters.values).filter((v) => v != null && v !== "" && !(Array.isArray(v) && v.length === 0));
  return filled.length + (table.search.text ? 1 : 0);
}

function Note({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" variant="outlined" sx={{ mb: 2 }}><Typography variant="body2">{children}</Typography></Alert>;
}

// ─────────────────────────────────────────────────────────────

function SideCollapsibleResizable() {
  const table = useSales();
  const [width, setWidth] = useState(320);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>collapsible</code> + <code>resizable</code>. 패널 안쪽 변(왼쪽) 을 끌어 폭을 바꾸고(220~560px), 헤더의 화살표로 접으면 세로 탭이 된다.
        여기서는 <code>collapsed</code>/<code>filterWidth</code> 를 제어 모드로 넘겨 툴바 칩에 상태를 비춘다. <code>storageKey</code> 를 주면 폭은 새로고침 뒤에 되살아나지만, 접힘은 여기처럼 제어(<code>collapsed</code>)로 넘기면 앱 상태를 따르므로 되살아나지 않는다(제어하지 않을 때만 접힘도 기억한다).
      </Note>
      <KokoTable
        table={table}
        title="판매 주문"
        layout="side"
        searchPlacement="toolbar"
        layoutProps={{
          collapsible: true, resizable: true,
          collapsed, onCollapsedChange: setCollapsed,
          filterWidth: width, minWidth: 220, maxWidth: 560, onFilterWidthChange: setWidth,
          storageKey: "koko-story-layout-side",
        }}
        toolbarRight={<Chip size="small" variant="outlined" label={collapsed ? "접힘" : `폭 ${width}px`} />}
      />
    </Box>
  );
}

/** 사이드 패널 접기 + 드래그 폭 조절 (제어 모드) */
export const 사이드_접기_폭조절: Story = {
  render: () => <SideCollapsibleResizable />,
  parameters: { docs: { description: { story: "layout=side · layoutProps collapsible/resizable — collapsed·filterWidth 를 제어 모드로 쓰고 storageKey 로 폭을 기억한다(접힘은 제어라 새로고침 뒤 되살아나지 않는다)." } } },
};

// ─────────────────────────────────────────────────────────────

function SideLeft() {
  const table = useSales();
  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>filterPosition="left"</code> — 패널이 본문 왼쪽에 오고, 접기 화살표·드래그 핸들 방향이 뒤집힌다(오른쪽 변을 끌면 넓어진다).
        비제어 모드: <code>defaultCollapsed={"{false}"}</code>, 폭은 <code>filterWidth</code> 초기값에서 시작한다.
      </Note>
      <KokoTable
        table={table}
        title="판매 주문"
        layout="side"
        layoutProps={{
          filterPosition: "left", collapsible: true, resizable: true, defaultCollapsed: false,
          filterWidth: 280, minWidth: 220, maxWidth: 480,
        }}
      />
    </Box>
  );
}

/** 패널을 왼쪽에 */
export const 사이드_왼쪽: Story = {
  render: () => <SideLeft />,
  parameters: { docs: { description: { story: "layout=side · layoutProps.filterPosition=left — 핸들과 접기 방향이 뒤집힌다." } } },
};

// ─────────────────────────────────────────────────────────────

function TopCollapsible() {
  const table = useSales();
  const count = activeConditions(table);
  const summary = count > 0
    ? `${count}개 조건 적용 중${table.unapplied ? " · 미적용 변경 있음" : ""}`
    : "조건 없음 — 헤더를 눌러 펼치세요";
  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>{"layoutProps={{ collapsible: true }}"}</code> — 필터 Paper 에 접기 헤더가 생기고, 접힌 상태에는 <code>collapsedSummary</code>(없으면 <code>activeCount</code> 로 "N개 조건 적용 중") 만 남는다.
        <code> defaultCollapsed</code> 로 접힌 채 시작한다. 조건을 걸고 검색한 뒤 접어 보면 요약이 바뀐다.
      </Note>
      <KokoTable
        table={table}
        title="판매 주문"
        layoutProps={{ collapsible: true, defaultCollapsed: true, collapsedSummary: summary }}
      />
    </Box>
  );
}

/** 상단 필터 접기 + 요약 문구 */
export const 상단_접기: Story = {
  render: () => <TopCollapsible />,
  parameters: { docs: { description: { story: "layoutProps collapsible/defaultCollapsed/collapsedSummary — 접힌 헤더에 적용 조건 요약." } } },
};

// ─────────────────────────────────────────────────────────────

function MobileAutoCollapse() {
  const side = useSales(8);
  const top = useSales(8);
  return (
    <Box sx={{ p: 1.5 }}>
      <Note>
        xs 화면(600px 미만) 에서는 <code>defaultCollapsed</code> 를 주지 않으면 <b>자동으로 접힌 채</b> 시작한다 — 사이드 패널은 가로 막대,
        상단 필터는 요약 헤더가 된다. 뷰포트를 넓히면 다시 펼쳐진다(<code>useMediaQuery</code>). 상단 툴바의 뷰포트 메뉴로 확인한다.
      </Note>
      <Stack spacing={3}>
        <KokoTable
          table={side}
          title="사이드(모바일)"
          layout="side"
          layoutProps={{ collapsible: true, resizable: true }}
          contentProps={{ maxHeight: 760, stickyHeader: true }}
        />
        <KokoTable
          table={top}
          title="상단(모바일)"
          layoutProps={{ collapsible: true }}
          contentProps={{ maxHeight: 760, stickyHeader: true }}
        />
      </Stack>
    </Box>
  );
}

/** xs 뷰포트 — 자동 접힘 */
export const 모바일_자동접힘: Story = {
  render: () => <MobileAutoCollapse />,
  parameters: {
    viewport: { options: MINIMAL_VIEWPORTS },
    docs: { description: { story: "xs 화면에서 defaultCollapsed 없이 collapsible 이면 자동으로 접힌 채 시작한다. viewport 파라미터로 mobile1 을 기본으로 둔다." } },
  },
  globals: { viewport: { value: "mobile1", isRotated: false } },
};

// ─────────────────────────────────────────────────────────────

function ToolbarAboveContent() {
  const top = useSales(8);
  const side = useSales(8);
  return (
    <Box sx={{ p: 3 }}>
      <Note>
        <code>layoutProps.toolbarPlacement="aboveContent"</code> — 툴바 줄(제목·좌·우 슬롯) 을 필터 아래, <b>표 바로 위</b>로 내린다.
        표 헤더와의 간격이 8px 로 좁아지고, 컨테이너 맨 위가 아니라서 outlined <code>TextField</code> 의 떠 있는 라벨(전역검색) 이 잘리지 않는다.
        기본값 <code>"top"</code> 은 예전 자리(필터보다 위) 그대로다. 접기는 <code>keepFilterMounted</code>(기본 <code>true</code>) 라 다시 펴도 필터를 새로 만들지 않는다.
      </Note>
      <Stack spacing={4}>
        <KokoTable
          table={top}
          title="상단 · 툴바를 표 위로"
          searchPlacement="toolbar"
          layoutProps={{ toolbarPlacement: "aboveContent", collapsible: true }}
        />
        <KokoTable
          table={side}
          title="사이드 · 툴바를 표 위로"
          layout="side"
          searchPlacement="toolbar"
          layoutProps={{ toolbarPlacement: "aboveContent", collapsible: true, resizable: true }}
        />
      </Stack>
    </Box>
  );
}

/** 툴바를 표 바로 위로 */
export const 툴바_표_바로_위: Story = {
  render: () => <ToolbarAboveContent />,
  parameters: { docs: { description: { story: "layoutProps.toolbarPlacement=aboveContent — 툴바가 필터 아래·표 바로 위로 내려간다. 전역검색의 떠 있는 라벨이 잘리지 않고, 표 헤더와의 간격이 8px 로 좁아진다." } } },
};

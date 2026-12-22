import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Button, Stack, Typography } from "#story-controls";
import { KokoTable, useKokoTable } from "#kit";
import { makeColumns, makeRows } from "./data";
import { makeGroupColumns, makeGroupRows } from "./data.grouping";

const rows = makeRows();
const COLUMNS = makeColumns();
const GROUP_ROWS = makeGroupRows(300);
const GROUP_COLUMNS = makeGroupColumns();

/**
 * 드래그 — 라이브러리 없이 HTML5 DnD 만 쓴다. 헤더 드래그는 하나이고 **놓는 곳이 동작을 정한다**:
 * 다른 헤더 위 → 컬럼 순서, 그룹핑 바 → 그룹 기준. 바 안의 칩 드래그는 계층 순서, 바 밖으로 끌어내면 해제.
 */
const meta: Meta = { title: "드래그", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>{children}</Alert>;
}

function StateJson({ label, value }: { label: string; value: unknown }) {
  return (
    <Box component="pre" sx={{ fontSize: 12, m: 0, p: 1, bgcolor: "action.hover", borderRadius: 1, overflowX: "auto" }}>
      {label}: {JSON.stringify(value)}
    </Box>
  );
}

// ── 컬럼 순서 ──

function ColumnOrderScreen() {
  const table = useKokoTable({ features: { group: true }, rows, columns: COLUMNS, initial: { pageSize: 12 } });
  return (
    <Stack spacing={1} sx={{ p: 3 }}>
      <Guide><Typography variant="body2">
        확인: 헤더를 끌어 다른 헤더의 왼쪽/오른쪽 절반에 놓으면 그 자리로 옮겨진다(놓을 자리는 세로 선). 기본으로 켜져 있고
        표 옵션 <code>features: {"{ columnDrag: false }"}</code>(앱 전체는 Provider <code>defaults.features</code>)로 끈다.
        행 번호·선택 같은 표시 전용 열, 고정 상태가 다른 열 사이, 그룹핑 중인 열은 대상이 아니다. 같은 드래그를 그룹핑 바에 놓으면 그룹 기준이 된다.
      </Typography></Guide>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button size="small" onClick={() => table.tanstack.setColumnOrder([])}>순서 초기화</Button>
      </Stack>
      <StateJson label="columnOrder" value={table.tanstack.getState().columnOrder} />
      <KokoTable table={table} />
    </Stack>
  );
}

export const 컬럼_순서: Story = {
  render: () => <ColumnOrderScreen />,
};

// ── 헤더 → 그룹핑 바 · 칩 순서 ──

function GroupingBarScreen() {
  const table = useKokoTable({ features: { group: true }, rows: GROUP_ROWS, columns: GROUP_COLUMNS, initial: { pageSize: 500 } });
  return (
    <Stack spacing={2} sx={{ p: 3 }}>
      <Guide>
        <Typography variant="body2" component="div">
          1. 헤더(채널·지역·상태)를 그룹핑 바에 놓으면 그룹 기준 — 금액·수량은 붉게 거절된다.<br />
          2. 같은 헤더를 <b>다른 헤더 위</b>에 놓으면 컬럼 순서가 바뀐다(세로 선이 놓일 자리).<br />
          3. 바 안의 칩을 끌어 순서를 바꾸고, 바 밖으로 끌어내면 해제된다. 묶은 열의 배치는 바의 톱니에서 바꾼다.
        </Typography>
      </Guide>
      <StateJson label="grouping" value={table.group.by} />
      <StateJson label="columnOrder" value={table.tanstack.getState().columnOrder} />
      <KokoTable table={table} showEmptyGroupingBar groupedColumnMode="reorder" contentProps={{ maxHeight: 760, stickyHeader: true }} />
    </Stack>
  );
}

/**
 * 헤더를 그룹핑 바에 놓으면 그룹 기준, 바 안의 칩을 끌면 계층 순서, 바 밖으로 끌어내면 해제.
 * 같은 헤더를 다른 헤더 위에 놓으면 컬럼 순서가 된다 — 드래그 하나, 드롭 위치가 동작을 정한다.
 */
export const 헤더_그룹핑바_칩: Story = {
  render: () => <GroupingBarScreen />,
};

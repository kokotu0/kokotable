import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Chip, FormControlLabel, Stack, Switch, Typography } from "#story-controls";
import { defineColumns, type KokoColumn, type KokoColumnInput } from "kokotable";
import { ROW_ACTIONS_COLUMN_ID } from "kokotable/renderers/core";
import { KokoTable, useKokoTable } from "#kit";

/**
 * 묶음 머리(다단 헤더) — 품목별 분기 실적을 보여 준다.
 *
 * 품목(코드·이름) × 1~3분기 × 합계이고 각 분기·합계가 수량·금액 두 잎이다. `defineColumns` 에
 * 묶음 `{ header, columns }` 을 그대로 적는다 — 필터·검색·컬럼 토글은 잎을 보고, 머리만 묶여 그려진다.
 *
 * 여기서 확인하는 것들:
 * - 순서 드래그 — 묶음 안에서만, 묶음끼리는 블록째. 놓을 수 없는 자리에서는 안내선이 안 뜬다
 * - 묶음 머리 우클릭 → "이 그룹 숨기기"
 * - 묶음 경계선(`groupBoundary`) · placeholder 위아래 한 칸 · 손잡이가 두 줄에 걸친 한 막대.
 *   선은 **머리 모든 줄과 본문을 관통**하고, 2단 중첩을 켜면 **안쪽 묶음끼리도 갈린다** — 표의 맨 오른쪽 뒤에는 긋지 않는다
 * - 고정(#·체크박스가 같이 들어간다) · 선택·호버 행의 고정 칸 배경
 * - 세로 스크롤에서 머리 두 줄이 서로 올라타지 않는다
 */
const meta: Meta = { title: "묶음 머리", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

interface GridRow {
  idx: number;
  item_code: string;
  item_name: string;
  q1_qty: number; q1_amount: number;
  q2_qty: number; q2_amount: number;
  q3_qty: number; q3_amount: number;
  total_qty: number; total_amount: number;
}

const make = (idx: number, code: string, name: string, q: [number, number, number], price: number): GridRow => ({
  idx, item_code: code, item_name: name,
  q1_qty: q[0], q1_amount: q[0] * price,
  q2_qty: q[1], q2_amount: q[1] * price,
  q3_qty: q[2], q3_amount: q[2] * price,
  total_qty: q[0] + q[1] + q[2],
  total_amount: (q[0] + q[1] + q[2]) * price,
});

const ROWS: GridRow[] = [
  make(1, "A300-1", "F15 알뜰형 필터 수축 ASSY", [1200, 1850, 1430], 2300),
  make(2, "A300-3", "F15 알뜰형 필터 3개입 (판매용)", [420, 380, 905], 7900),
  make(3, "A302-3", "F15 고급형 필터 3개입 (판매용)", [160, 240, 310], 12400),
  make(4, "B110-0", "샤워기 헤드 본체", [2400, 2110, 1980], 5600),
  make(5, "B110-7", "샤워기 헤드 세트 (화이트)", [780, 940, 1020], 18900),
  make(6, "C050-2", "교체용 카트리지 2개입", [3100, 2850, 3420], 3400),
  make(7, "D001-0", "포장박스 중형", [5200, 4800, 6100], 420),
  make(8, "D001-1", "포장박스 대형", [1900, 2250, 2080], 610),
];

const QUARTERS = [{ id: "q1", label: "1분기" }, { id: "q2", label: "2분기" }, { id: "q3", label: "3분기" }] as const;

const code = { type: "text", key: "item_code", header: "코드", size: 110 } as const;
const name = { type: "text", key: "item_name", header: "이름", size: 260 } as const;
const total: KokoColumn<GridRow>[] = [
  { type: "number", key: "total_qty", header: "수량", size: 110 },
  { type: "number", key: "total_amount", header: "금액", size: 150 },
];
const quarterLeaves = (q: (typeof QUARTERS)[number]): KokoColumn<GridRow>[] => [
  { type: "number", key: `${q.id}_qty`, header: "수량", size: 100 },
  { type: "number", key: `${q.id}_amount`, header: "금액", size: 140 },
];

/** 평탄한 한 줄 머리 — 대조용 */
const FLAT = defineColumns<GridRow>([code, name, ...QUARTERS.flatMap(quarterLeaves), ...total]);

/**
 * 묶음 머리 — `{ header, columns }` 로 잎을 묶는다.
 *
 * `loose` 면 "이름" 을 어느 묶음에도 넣지 않는다 — 위 줄에 placeholder 칸으로 혼자 서는 열이다
 */
function groupedColumns(nested: boolean, loose: boolean) {
  const quarters = QUARTERS.map((q) => ({ id: q.id, header: q.label, columns: quarterLeaves(q) }));
  const columns: KokoColumnInput<GridRow>[] = [
    ...(loose ? [{ id: "item", header: "품목", columns: [code] }, name] : [{ id: "item", header: "품목", columns: [code, name] }]),
    // 2단 중첩 — 분기 셋을 "분기별" 아래로 한 번 더 묶는다
    ...(nested ? [{ id: "byQuarter", header: "분기별", columns: quarters }] : quarters),
    { id: "total", header: "합계", columns: total },
  ];
  return defineColumns<GridRow>(columns);
}

interface Opts {
  grouped: boolean;
  nested: boolean;
  boundary: boolean;
  resizing: boolean;
  pinActions: boolean;
  /** 어느 묶음에도 안 들어간 열을 하나 둔다 — 위 줄이 placeholder 가 된다 */
  loose?: boolean;
  /** 폭 조절 방식 — 기본은 지금의 `onChange` */
  resizeMode?: "onChange" | "guide";
}

function Grid({ grouped, nested, boundary, resizing, pinActions, loose = false, resizeMode = "onChange" }: Opts) {
  const columns = useMemo(() => (grouped ? groupedColumns(nested, loose) : FLAT), [grouped, nested, loose]);
  const table = useKokoTable({
    rows: ROWS,
    columns,
    rowId: (row) => String(row.idx),
    rowNumbers: true,
    select: true,
    rowActions: { render: () => <Chip size="small" label="수정" /> },
    features: { columnResize: resizing },
    tanstack: {
      columnResizeMode: resizeMode === "guide" ? "onEnd" : "onChange",
      ...(pinActions ? { initialState: { columnPinning: { right: [ROW_ACTIONS_COLUMN_ID] } } } : {}),
    },
  });
  return (
    <KokoTable
      table={table}
      title="품목 × 분기"
      layoutProps={{ fillHeight: true }}
      contentProps={{
        maxHeight: "100%",
        groupBoundary: boundary,
        columnResizeMode: resizeMode,
        columnResizeSpill: resizing && resizeMode !== "guide" ? "right" : "none",
      }}
    />
  );
}

/**
 * 화면 한 장 높이 — 미리보기 틀(.storybook/preview.tsx)이 이미 사방 16px 를 두므로 그만큼 빼야 페이지가 스크롤하지 않는다.
 */
const FRAME_SX = { height: "calc(100vh - 32px)", minHeight: 0 } as const;
/**
 * 표 자리 — 세로 flex 라야 `fillHeight` 표의 바깥 틀(`flex: 1`)이 이 높이를 잇고 표 몸통만 스크롤한다.
 * 그냥 블록이면 표가 행 수만큼 늘어나 화면 전체가 스크롤한다.
 */
const TABLE_SLOT_SX = { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } as const;

function Playground() {
  const [grouped, setGrouped] = useState(true);
  const [nested, setNested] = useState(false);
  const [boundary, setBoundary] = useState(true);
  const [resizing, setResizing] = useState(true);
  const [pinActions, setPinActions] = useState(false);

  return (
    <Stack spacing={1} sx={FRAME_SX}>
      <Typography variant="body2" color="text.secondary">
        묶음 머리를 끄면 같은 데이터가 한 줄 머리로 그려진다 — 대조용이다. 머리를 끌어 순서를 바꿔 보면
        묶음 안에서만 움직이고, 묶음끼리는 블록째 움직인다. 놓을 수 없는 자리에서는 안내선이 뜨지 않는다.
        <br />
        경계선을 켜고 <b>2단 중첩</b>도 켜 보라 — 선이 머리 두 줄을 끊기지 않고 내려오고, "분기별" 안의
        1분기·2분기·3분기 사이에도 선이 선다. 표의 맨 오른쪽(합계 금액) 뒤에는 긋지 않는다.
      </Typography>
      <Stack direction="row" spacing={2} flexWrap="wrap">
        <FormControlLabel control={<Switch checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />} label="묶음 머리" />
        <FormControlLabel control={<Switch checked={nested} onChange={(e) => setNested(e.target.checked)} disabled={!grouped} />} label="2단 중첩" />
        <FormControlLabel control={<Switch checked={boundary} onChange={(e) => setBoundary(e.target.checked)} />} label="묶음 경계선" />
        <FormControlLabel control={<Switch checked={resizing} onChange={(e) => setResizing(e.target.checked)} />} label="폭 조절" />
        <FormControlLabel control={<Switch checked={pinActions} onChange={(e) => setPinActions(e.target.checked)} />} label="행 액션 고정" />
      </Stack>
      <Box sx={TABLE_SLOT_SX}>
        {/* 고정 · 폭 조절은 처음 상태라 바꾸면 표를 새로 마운트한다 */}
        <Grid key={`${resizing}-${pinActions}`} grouped={grouped} nested={nested} boundary={boundary} resizing={resizing} pinActions={pinActions} />
      </Box>
    </Stack>
  );
}

/** 토글로 묶음 머리·중첩·경계선·폭 조절·행 액션 고정을 바꿔 본다 */
export const 묶음머리: Story = { render: () => <Playground /> };

/**
 * 2단 중첩 경계선 — 안쪽 묶음 사이에도 선이 그어지는지 본다.
 *
 * 선은 **그 자리가 갈라지는 줄부터 본문까지** 끊기지 않아야 하고, "분기별" 안의 1분기|2분기|3분기
 * 사이에도 서야 한다. 표의 맨 오른쪽(합계 금액) 뒤에는 없어야 한다.
 */
export const 중첩경계선: Story = {
  render: () => (
    <Stack spacing={1} sx={FRAME_SX}>
      <Typography variant="body2" color="text.secondary">
        품목 | 분기별(1분기 | 2분기 | 3분기) | 합계. 세로선이 서야 하는 자리는 넷이다 —
        품목|분기별, 1분기|2분기, 2분기|3분기, 분기별|합계. 선은 <b>그 자리가 갈라지는 줄부터 본문까지</b>
        끊기지 않고 내려온다: 최상위 경계(품목|분기별, 분기별|합계)는 머리 세 줄 전부, 분기끼리의 경계는
        둘째 줄부터다(첫 줄은 "분기별" 한 칸이라 그 안에는 자리가 없다).
        합계 금액 뒤에는 선이 없다 — 표 바깥 테두리와 겹친다.
      </Typography>
      <Box sx={TABLE_SLOT_SX}>
        <Grid grouped nested boundary resizing={false} pinActions={false} />
      </Box>
    </Stack>
  ),
};

/** 고정 — 열 머리 메뉴에서 "왼쪽 고정" 을 걸면 #·체크박스가 같이 들어간다 */
export const 고정과행상태: Story = {
  render: () => (
    <Stack spacing={1} sx={FRAME_SX}>
      <Typography variant="body2" color="text.secondary">
        코드 열 머리 메뉴에서 "왼쪽 고정" 을 걸어 보라 — 번호·체크박스가 고정 구역에 같이 들어간다.
        행을 선택하거나 올려 보면 고정 칸도 같은 색을 받는다(전에는 흰 칸으로 끊겼다). 가로로 스크롤하면
        묶음 머리(윗줄)도 아랫줄과 같이 붙어 있다.
      </Typography>
      <Box sx={TABLE_SLOT_SX}>
        <Grid grouped nested={false} boundary resizing pinActions />
      </Box>
    </Stack>
  ),
};

/**
 * 안내선 폭 조절 + 묶이지 않은 열.
 *
 * "이름" 은 어느 묶음에도 안 들어가 위 줄에 빈 칸(placeholder)으로 선다. 그 빈 칸 높이에서도
 * 손잡이가 잡혀야 한다 — 전에는 **진짜 묶음**의 오른쪽 끝 잎만 손잡이가 위로 늘어나서,
 * 묶이지 않은 열은 아래 줄에서만 잡혔다.
 *
 * 폭 조절은 안내선 모드다: 끄는 동안 파란 선 하나만 움직이고 표는 다시 그려지지 않는다.
 * 놓을 때 끄는 열과 **바로 오른쪽 이웃**만 바뀌므로 왼쪽 열은 제자리다.
 */
export const 안내선과묶이지않은열: Story = {
  render: () => (
    <Stack spacing={1} sx={FRAME_SX}>
      <Typography variant="body2" color="text.secondary">
        품목(코드) | <b>이름</b>(묶이지 않음) | 1분기 | 2분기 | 3분기 | 합계.
        "이름" 열의 손잡이를 <b>위 줄 빈 칸 높이</b>에서 잡아 보라 — 묶음 열과 같은 한 막대다.
        끄는 동안 표는 다시 그려지지 않고 파란 안내선만 따라온다. 놓으면 그 자리에서 폭이 정해지고,
        <b>왼쪽 열은 움직이지 않는다</b>.
      </Typography>
      <Box sx={TABLE_SLOT_SX}>
        <Grid grouped nested={false} boundary resizing pinActions={false} loose resizeMode="guide" />
      </Box>
    </Stack>
  ),
};

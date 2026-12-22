import { useMemo, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button, Chip, Stack, ToggleButton, ToggleButtonGroup, Typography } from "#story-controls";
import { defineColumns, type TableColumnDefs } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";

/**
 * 열 폭을 조절할 때의 렌더 비용.
 *
 * 50행 × 9열에 폭 조절을 켜 두고, **셀 렌더러가 몇 번 불렸는지**를 화면에 띄운다.
 * 손잡이를 끌면서 숫자가 얼마나 뛰는지 보면 폭 조절 방식에 따른 효과가 눈으로 보인다
 *
 * 쓰는 법: "세기 초기화" 를 누르고 → 손잡이를 한 번 끌고 → 숫자를 읽는다.
 * Chrome Performance 탭을 같이 열면 long task 도 함께 볼 수 있다.
 */
const meta: Meta = { title: "렌더 비용", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

interface CostRow {
  idx: number;
  code: string; name: string; customer: string; status: string;
  qty: number; price: number; memo: string; owner: string;
}

const ROWS = 50;

function makeRows(count: number): CostRow[] {
  const status = ["대기", "진행", "완료"];
  return Array.from({ length: count }, (_, i) => ({
    idx: i + 1,
    code: `SKU-${String(i + 1).padStart(4, "0")}`,
    name: `품목 ${i + 1}`,
    customer: `거래처 ${(i % 7) + 1}`,
    status: status[i % 3]!,
    qty: (i % 13) * 7,
    price: (i % 29) * 1300,
    memo: i % 4 === 0 ? "확인 필요" : "",
    owner: `담당 ${(i % 5) + 1}`,
  }));
}

/** 셀 렌더러 호출을 ref 에 센다 — 세는 일로 다시 렌더되지 않게 상태가 아니라 ref 다 */
function countingColumns(tick: { current: number }): TableColumnDefs<CostRow> {
  const bump = <V,>(value: V): V => { tick.current += 1; return value; };
  return defineColumns<CostRow>([
    { type: "number", key: "idx", header: "번호", size: 72, cell: (p) => bump(String(p.value)) },
    { type: "text", key: "code", header: "코드", size: 130, cell: (p) => bump(String(p.value)) },
    { type: "text", key: "name", header: "품목", size: 160, cell: (p) => bump(String(p.value)) },
    { type: "text", key: "customer", header: "거래처", size: 140, cell: (p) => bump(String(p.value)) },
    {
      type: "text",
      key: "status", header: "상태", size: 110,
      options: [{ label: "대기", value: "대기" }, { label: "진행", value: "진행" }, { label: "완료", value: "완료" }],
      cell: (p) => bump(<Chip size="small" label={String(p.value)} />),
    },
    { type: "number", key: "qty", header: "수량", size: 100, cell: (p) => bump(p.renderedValue) },
    { type: "number", key: "price", header: "단가", size: 120, cell: (p) => bump(p.renderedValue) },
    { type: "text", key: "memo", header: "메모", size: 150, cell: (p) => bump(String(p.value ?? "")) },
    { type: "text", key: "owner", header: "담당", size: 110, cell: (p) => bump(String(p.value)) },
  ]);
}

type ResizeMode = "onChange" | "guide";

function Harness() {
  const tick = useRef(0);
  /**
   * 표가 **몇 번 다시 그려졌는가** — 셀 렌더러 호출만으로는 안 보인다.
   * 폭만 바뀌면 셀 내용은 그대로라 메모된 셀이 다시 안 불리지만, 표 본체·`colgroup` 은 매번 다시 그려진다.
   * `onChange` 는 mousemove 마다 여기가 한 번씩 올라가고, 안내선 모드는 놓을 때 한 번만 올라간다.
   */
  const renders = useRef(0);
  renders.current += 1;
  const [shown, setShown] = useState(0);
  const [shownRenders, setShownRenders] = useState(0);
  const [mode, setMode] = useState<ResizeMode>("onChange");
  const columns = useMemo(() => countingColumns(tick), []);
  const data = useMemo(() => makeRows(ROWS), []);
  const table = useKokoTable({
    rows: data, columns,
    initial: { pageSize: ROWS },
    // 재는 대상만 남긴다 — 필터 · 검색 구역은 끈다
    features: { filters: false, search: false },
    // 안내선 모드는 TanStack 이 모르는 방식이라 자기 핸들러가 아무것도 안 하도록 onEnd 로 둔다
    tanstack: { columnResizeMode: mode === "guide" ? "onEnd" : "onChange" },
  });

  const cells = ROWS * columns.length;

  return (
    <Stack spacing={1} sx={{ p: 2, height: "100vh", minHeight: 0 }}>
      <Typography variant="body2" color="text.secondary">
        {ROWS}행 × {columns.length}열 = 셀 {cells.toLocaleString("ko-KR")}개. 한 번 다 그리면 셀 렌더러가 {cells.toLocaleString("ko-KR")}번 불린다.
        <strong>onChange</strong> 는 mousemove 마다 그만큼 더 불린다. <strong>안내선</strong> 은 끄는 동안
        0번이고 놓을 때 한 벌이다 — 세기 초기화 → 손잡이를 한 번 끌었다 놓기 → 숫자 읽기로 비교한다.
      </Typography>
      <ToggleButtonGroup size="small" exclusive value={mode}
        onChange={(_, next: ResizeMode | null) => { if (next) { setMode(next); tick.current = 0; renders.current = 0; setShown(0); setShownRenders(0); } }}>
        <ToggleButton value="onChange">onChange (지금)</ToggleButton>
        <ToggleButton value="guide">안내선</ToggleButton>
      </ToggleButtonGroup>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button size="small" variant="outlined" onClick={() => { tick.current = 0; renders.current = 0; setShown(0); setShownRenders(0); }}>
          세기 초기화
        </Button>
        <Button size="small" variant="contained" onClick={() => { setShown(tick.current); setShownRenders(renders.current); }}>
          지금까지 센 값 읽기
        </Button>
        <Chip size="small" color={shownRenders > 2 ? "warning" : "success"} label={`표 렌더 ${shownRenders}회`} />
        <Chip
          size="small"
          color={shown > cells ? "warning" : "default"}
          label={`셀 렌더러 호출 ${shown.toLocaleString("ko-KR")}회 (한 벌 = ${cells.toLocaleString("ko-KR")})`}
        />
        <Button
          size="small"
          onClick={() => { tick.current = 0; table.tanstack.setColumnSizing({ name: 200 }); setTimeout(() => setShown(tick.current), 0); }}
        >
          폭 한 번 바꿔 보기
        </Button>
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        <KokoTable table={table} layoutProps={{ fillHeight: true }} contentProps={{ columnResizeMode: mode }} />
      </Box>
    </Stack>
  );
}

/** 50행 × 9열 · 폭 조절 on — 손잡이를 끌면서 셀 렌더러 호출 수를 읽는다. onChange ↔ 안내선을 바꿔 가며 잰다 */
export const 폭조절비용: Story = { render: () => <Harness /> };

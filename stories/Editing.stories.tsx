import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Stack, Switch, Typography } from "#story-controls";
import { EditIcon, SaveIcon, CloseIcon } from "#story-controls";
import { defineColumns, type TableColumnDefs } from "kokotable";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { makeColumns, makeRows, type SalesRow } from "./data";

const rows = makeRows();
const STATUSES = ["대기", "진행", "완료", "취소"];
const CHANNELS = ["쿠팡", "네이버", "자사몰", "오프라인"];
/** 필터 없는 참조번호 열 */
const idx = { type: "number", key: "idx", header: "참조번호", cell: { chip: true }, filter: false } as const;

/**
 * 편집 — 셀 단위(엑셀처럼 더블클릭) · 행 단위(연필 → 행 전체 입력) · 모달. MRT `enableEditing` 대응.
 * 컬럼은 `edit: true` / `edit: { variant, onCommit }` 로 편집 가능 여부를 선언하고(입력 종류는 데이터 종류와 선택지에서 —
 * 선택지 → 고르기, 날짜 → 날짜 입력, 참거짓 → 스위치), 
 * 표 옵션 `edit: { mode, activate, onCommit, … }` 가 방식과 확정 값을 정한다. **데이터 갱신은 소비 화면 몫**이다.
 */
const meta: Meta = { title: "편집", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

/** 행 id 는 참조번호 — 편집 중인 행 · 칸 오류가 정렬 뒤에도 그 행에 붙는다 */
const rowId = (row: SalesRow) => String(row.idx);

function Guide({ children }: { children: React.ReactNode }) {
  return <Typography variant="body2" color="text.secondary">{children}</Typography>;
}

function Log({ lines }: { lines: string[] }) {
  return (
    <Box component="pre" sx={{ fontSize: 12, m: 0, p: 1, bgcolor: "action.hover", borderRadius: 1, minHeight: 40 }}>
      {lines.length ? lines.join("\n") : "(아직 없음)"}
    </Box>
  );
}

function useLog(limit = 6) {
  const [lines, setLines] = useState<string[]>([]);
  const push = (line: string) => setLines((prev) => [line, ...prev].slice(0, limit));
  return { lines, push };
}

function editableColumns(): TableColumnDefs<SalesRow> {
  return defineColumns<SalesRow>([
    idx,
    { type: "text", key: "customer", header: "거래처 (text)", size: 180, edit: true },
    { type: "number", key: "amount", header: "금액 (number)", size: 140, edit: true },
    // 고르기 목록은 열의 선택지 — 편집용 목록을 따로 적지 않는다
    { type: "text", key: "status", header: "상태 (select/chip)", options: STATUSES, edit: { variant: "chip" } },
    { type: "text", key: "channel", header: "채널 (select/dropdown)", options: CHANNELS, edit: { variant: "dropdown" } },
    { type: "date", key: "planned_finish_date", header: "납기 (date)", size: 170, edit: true },
    { type: "boolean", key: "active", header: "사용 (switch)", size: 110, edit: true },
    { type: "text", key: "memo", header: "메모 (편집 불가)" },
  ]);
}

/**
 * 엑셀처럼 셀에서 바로 고친다. 확정 콜백(표 옵션 `edit.onCommit` 이나 열의 `onCommit`)이 있으면 표는 `onCommit(value, row, columnId)` 로
 * 알려 줄 뿐 데이터를 건드리지 않고, 배열을 새로 만들어 넣든(여기) 서버에 PATCH 하고 재조회하든 소비 화면이 정한다.
 * 콜백이 없으면 표가 행 객체(`row[columnId]`)에 값을 직접 쓰고 다시 계산해, 고친 값이 칸에 남고 거르기·정렬도 그 값으로 다시 된다.
 * 여기서는 콜백을 두고 행 배열을 state 로 들고 불변 갱신한다.
 */
export const 인라인편집_cell: Story = {
  render: () => {
    const columns = useMemo(() => editableColumns(), []);
    const [data, setData] = useState<SalesRow[]>(() => makeRows());
    const [single, setSingle] = useState(false);
    const [appWide, setAppWide] = useState(false);
    const { lines, push } = useLog(8);
    const table = useKokoTable({
      rows: data, columns, rowId, initial: { pageSize: 10 },
      edit: {
        mode: "cell",
        // 스위치를 안 켜면 `activate` 를 아예 주지 않는다 — 그래야 앱 기본값이 드러난다
        ...(single ? { activate: "singleClick" as const } : {}),
        onCommit: (value, row, columnId) => {
          setData((prev) => prev.map((r) => (r.idx === row.idx ? { ...r, [columnId]: value } : r)));
          push(`idx ${row.idx} · ${columnId} = ${JSON.stringify(value)} (${typeof value})`);
        },
      },
    });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 편집 가능 셀은 hover 시 배경이 바뀐다. text/number 는 입력창(Enter/blur 확정, Escape 취소),
          select 는 칩/드롭다운 즉시 확정. 확정마다 `onCommit(value, row, columnId)` 가 불리고, 이 스토리는 그 값으로 행 배열을 새로 만들어
          표에 바로 반영한다(정렬·필터도 새 값 기준). "메모" 열은 편집 불가.
          <br />
          스위치 둘이 편집 진입 몸짓이다. 왼쪽은 <b>이 표만</b>(표 옵션 `edit.activate`), 오른쪽은
          <b>앱 전체</b>(`KokoProvider defaults` 의 `editActivate`) 다. 앱 기본값을 켜면 옵션을 안 준 표가
          전부 한 번 클릭이 되고, 표가 준 값은 그 위에 덮인다 — 왼쪽을 켜 두고 오른쪽을 꺼 보면 보인다.
          한 번 클릭이면 커서가 <b>pointer</b>, 더블클릭이면 <b>text</b> 다. 한 번 클릭 쪽에서도 더블클릭은 그대로 먹는다.
          읽기 위주 표에서 켜 보면 왜 라이브러리 기본이 아닌지 느껴진다 — 스쳐 눌러도 편집기가 열린다.
        </Guide>
        <Stack direction="row" spacing={2} alignItems="center">
          <FormControlLabel
            control={<Switch checked={single} onChange={(e) => setSingle(e.target.checked)} />}
            label={`activate: ${single ? "singleClick" : "doubleClick"}`}
          />
          <FormControlLabel
            control={<Switch checked={appWide} onChange={(e) => setAppWide(e.target.checked)} />}
            label={`앱 기본값 editActivate: ${appWide ? "singleClick" : "doubleClick"}`}
          />
        </Stack>
        <KokoProvider defaults={{ editActivate: appWide ? "singleClick" : "doubleClick" }}>
          <KokoTable table={table} />
        </KokoProvider>
        <Log lines={lines} />
      </Stack>
    );
  },
};

export const 편집_row모드: Story = {
  render: () => {
    const columns = useMemo(() => editableColumns(), []);
    const [data, setData] = useState<SalesRow[]>(() => makeRows());
    const [editingRowId, setEditingRowId] = useState<string | null>(null);
    const [pending, setPending] = useState<Record<string, unknown>>({});
    const { lines, push } = useLog(8);
    const table = useKokoTable({
      rows: data, columns, rowId, initial: { pageSize: 10 },
      rowActions: {
        header: "편집",
        position: "first",
        size: 110,
        render: (row, ctx) => ctx.id === editingRowId ? (
          <>
            <IconButton size="small" color="primary" aria-label="저장" onClick={() => {
              // EditCell 은 blur 때 onCommit 을 부르므로 이 클릭 시점에는 pending 이 다 모여 있다
              setData((prev) => prev.map((r) => (r.idx === row.idx ? { ...r, ...pending } : r)));
              push(`저장 idx ${row.idx}: ${JSON.stringify(pending)}`);
              setPending({}); setEditingRowId(null);
            }}><SaveIcon fontSize="small" /></IconButton>
            <IconButton size="small" aria-label="취소" onClick={() => {
              push(`취소 idx ${row.idx} (버린 값 ${Object.keys(pending).length}개)`);
              setPending({}); setEditingRowId(null);
            }}><CloseIcon fontSize="small" /></IconButton>
          </>
        ) : (
          <IconButton size="small" aria-label="편집" disabled={editingRowId !== null} onClick={() => setEditingRowId(ctx.id)}>
            <EditIcon fontSize="small" />
          </IconButton>
        ),
      },
      edit: {
        mode: "row",
        rowId: editingRowId,
        onEditRow: (row) => { if (editingRowId === null) setEditingRowId(String(row.idx)); },
        onCommit: (value, _row, columnId) => setPending((prev) => ({ ...prev, [columnId]: value })),
        onCancel: () => { setPending({}); setEditingRowId(null); },
      },
    });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 표 옵션 `edit.rowId` 를 밖에서 제어한다. 연필(`rowActions.render`)을 누르면 그 행의 편집 가능 셀이 전부 입력으로 바뀌고(행 배경 강조),
          값은 pending 에 모아 두다가 저장 때 반영·취소 때 버린다. 행 더블클릭으로도 `onEditRow` 가 불려 편집에 들어간다.
        </Guide>
        <Typography variant="body2">편집 중 행 id: {editingRowId ?? "(없음)"} · pending: {JSON.stringify(pending)}</Typography>
        <KokoTable table={table} />
        <Log lines={lines} />
      </Stack>
    );
  },
};

export const 편집_modal: Story = {
  render: () => {
    const columns = useMemo(() => makeColumns(), []);
    const { lines, push } = useLog();
    const table = useKokoTable({
      rows, columns, initial: { pageSize: 10 },
      edit: { mode: "modal", onEditRow: (row) => push(`onEditRow idx ${row.idx}`) },
    });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>확인: 행을 더블클릭하면 `onEditRow` 가 불리고 `contentProps.renderEditDialog(row, close)` 가 다이얼로그를 그린다. 내용은 소비자 몫이다.</Guide>
        <KokoTable table={table} contentProps={{
          renderEditDialog: (row, close) => (
            <Dialog open onClose={close} maxWidth="xs" fullWidth>
              <DialogTitle>{row.original.customer} 편집</DialogTitle>
              <DialogContent>
                <Alert severity="info">여기에 폼을 그립니다. 행 데이터: idx {row.original.idx}, 금액 {row.original.amount?.toLocaleString() ?? "-"}</Alert>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => { push(`저장 idx ${row.original.idx}`); close(); }}>저장</Button>
                <Button onClick={close}>닫기</Button>
              </DialogActions>
            </Dialog>
          ),
        }} />
        <Log lines={lines} />
      </Stack>
    );
  },
};

/**
 * 기다리는 확정 — `onCommit` 이 Promise 를 돌려주면 칸이 기다리는 동안 고친 값을 흐리게 그리고,
 * 거부되면 값을 되돌리고 칸에 오류(빨간 테두리 · 툴팁 · `koko-error`)를 보인다. 앱이 실패를 따로 그리지 않아도 된다.
 */
export const 기다리는확정: Story = {
  render: () => {
    const [data, setData] = useState<SalesRow[]>(() => makeRows());
    const { lines, push } = useLog(6);
    const columns = useMemo(() => defineColumns<SalesRow>([
      idx,
      { type: "text", key: "customer", header: "거래처", size: 160 },
      { type: "number", key: "quantity", header: "수량 (100 넘으면 실패)", size: 180, edit: {
        onCommit: (value, row) => new Promise<void>((resolve, reject) => {
          setTimeout(() => {
            if (typeof value === "number" && value > 100) {
              push(`idx ${row.idx} · 실패: ${value}`);
              reject(new Error(`재고 부족: ${value} 을 저장하지 못함`));
              return;
            }
            setData((prev) => prev.map((r) => (r.idx === row.idx ? { ...r, quantity: value as number } : r)));
            push(`idx ${row.idx} · 저장: ${value}`);
            resolve();
          }, 1000);
        }),
      } },
    ]), []);
    const table = useKokoTable({ rows: data, columns, rowId, initial: { pageSize: 10 }, edit: { mode: "cell" } });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 수량을 두 번 눌러 고치고 Enter. 1초 동안 칸이 흐리게 고친 값을 보이고, 100 이하면 저장되어 그대로 남는다.
          100 을 넘기면 값이 원래대로 돌아가고 칸에 빨간 테두리가 생기며, 마우스를 올리면 오류 문구가 뜬다. 다시 고치면 오류가 걷힌다.
        </Guide>
        <KokoTable table={table} />
        <Log lines={lines} />
      </Stack>
    );
  },
};

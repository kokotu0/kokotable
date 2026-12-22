import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box, Button, Stack, Typography } from "#story-controls";
import { EditIcon, DeleteIcon } from "#story-controls";
import { type KokoTableOptions } from "kokotable";
import { KokoTable, useKokoTable } from "#kit";
import { type RowProps } from "../packages/renderers/core/src/view/content/TableContent";
import { makeColumns, makeRows, type SalesRow } from "./data";

const rows = makeRows();

/**
 * 행 단위 기능 — MRT 의 `enableRowSelection / renderDetailPanel / renderRowActions /
 * enableRowNumbers / muiTableBodyRowProps` 에 대응하는 것들을 하나씩 본다. 편집(`enableEditing`)은 "편집" 절.
 * 선택 · 펼침 · 번호 · 행 작업은 표 옵션(`select` · `detail` · `rowNumbers` · `rowActions`)이고, 표시 전용 열은 표가 끼운다.
 */
const meta: Meta = { title: "행", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

const COLUMNS = makeColumns();

/** 이 절의 표 — 같은 자료 · 열에 행 옵션만 바꾼다 */
function useTable(extra: Partial<KokoTableOptions<SalesRow>> = {}, initial: KokoTableOptions<SalesRow>["initial"] = { pageSize: 15 }) {
  return useKokoTable<SalesRow>({ rows, columns: COLUMNS, rowId: (row) => String(row.idx), initial, ...extra } as KokoTableOptions<SalesRow>);
}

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

// ── detail panel ──

export const detail_panel: Story = {
  render: () => {
    const table = useTable({
      detail: {
        // 품목이 2개 이상인 행만 펼칠 수 있다 — 나머지는 토글이 그려지지 않는다
        can: (row) => row.items.length >= 2,
        render: (row, ctx) => (
          <Stack spacing={0.5}>
            <Typography variant="subtitle2">
              {row.customer} 의 품목 {row.items.length}건 (이 페이지 {ctx.index + 1}번째 행)
            </Typography>
            {row.items.map((item, i) => (
              <Typography key={i} variant="body2">{item.name} x {item.quantity} (SKU {item.sku_idx})</Typography>
            ))}
          </Stack>
        ),
      },
    });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 토글로 행 아래 전체 폭 패널이 열리고, 헤더의 "모두 펼치기" 가 전부 연다.
          `detail.can` 으로 품목 2개 이상인 행만 토글이 있고, `contentProps.getDetailPanelProps` 로 패널 배경이 연한 파랑이다.
        </Guide>
        <KokoTable
          table={table} title="상세 패널"
          contentProps={{
            getDetailPanelProps: () => ({
              row: { className: "story-detail-row" },
              cell: { style: { backgroundColor: "#dbeafe" } },
            }),
          }}
        />
      </Stack>
    );
  },
};

// ── 행 선택 ──

export const 행선택_다중: Story = {
  render: () => {
    const { lines, push } = useLog();
    const table = useTable({
      select: {
        multi: true,
        onRowClick: true,
        // 취소 건은 선택할 수 없다 — 체크박스가 비활성
        can: (row) => row.status !== "취소",
        actions: (selected) => (
          <>
            <Button size="small" onClick={() => push(`내보내기: ${selected.map((r) => r.idx).join(", ")}`)}>내보내기</Button>
            <Button size="small" color="error" onClick={() => push(`삭제: ${selected.length}건`)}>삭제</Button>
          </>
        ),
      },
    });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 체크박스로 선택, 헤더 체크박스는 일부 선택 시 indeterminate. `select.onRowClick` 이라 행 아무 곳을 눌러도 토글된다
          (체크박스를 눌러도 두 번 토글되지 않는다). 취소 상태 행은 선택 불가. 선택되면 위에 일괄 작업 막대(`select.actions`)가 나타난다.
        </Guide>
        <KokoTable table={table} title="다중 선택" />
        <Log lines={lines} />
      </Stack>
    );
  },
};

export const 행선택_단일: Story = {
  render: () => {
    const table = useTable({ select: { multi: false, onRowClick: true } });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>확인: `select: {"{ multi: false }"}` 면 라디오로 그려지고 헤더 전체 선택이 없다. 하나를 고르면 이전 선택이 풀린다.</Guide>
        <Typography variant="body2">선택된 idx: {table.selection.ids.length ? table.selection.ids.join(", ") : "(없음)"}</Typography>
        <KokoTable table={table} title="단일 선택" />
      </Stack>
    );
  },
};

export const 행선택_외부제어: Story = {
  render: () => {
    const [ids, setIds] = useState<string[]>(["3", "7"]);
    const table = useTable({ select: { selected: ids, onSelectedChange: setIds } });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: 선택 상태를 스토리가 `useState` 로 들고 `select.selected + onSelectedChange` 로 넘긴다.
          초기 선택 3·7 이 체크돼 있고, 밖의 버튼으로 바꿔도 표가 따라온다. 페이지를 넘겨도 선택이 유지된다(`rowId` 기준).
        </Guide>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
          <Typography variant="body2">선택 id: {ids.length ? ids.join(", ") : "(없음)"}</Typography>
          <Button size="small" onClick={() => setIds(["1", "2", "3"])}>1·2·3 선택</Button>
          <Button size="small" onClick={() => setIds([])}>모두 해제</Button>
        </Stack>
        <KokoTable table={table} title="외부 제어 선택" />
      </Stack>
    );
  },
};

// ── 행 액션 · 행 번호 · 행 props ──

export const 행액션_앞뒤: Story = {
  render: () => {
    const { lines, push } = useLog();
    const [position, setPosition] = useState<"first" | "last">("first");
    const table = useTable({
      select: { onRowClick: true },
      rowActions: {
        header: "액션",
        position,
        items: [
          { id: "edit", label: "수정", icon: <EditIcon fontSize="small" />, onClick: (row) => push(`수정 ${row.idx}`) },
          { id: "delete", label: "삭제", icon: <DeleteIcon fontSize="small" />, danger: true, onClick: (row) => push(`삭제 ${row.idx}`) },
        ],
      },
    });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: `rowActions.position` 이 first 면 맨 앞(선택 열보다 앞), last 면 맨 뒤에 액션 열이 놓인다. 같은 작업이 행 오른쪽 클릭 메뉴에도 생긴다.
          액션 버튼을 눌러도 행 클릭 선택(`select.onRowClick`)이 함께 일어나지 않는다 — 로그에 액션만 찍히고 체크박스는 그대로다.
        </Guide>
        <Stack direction="row" spacing={1}>
          <Button size="small" variant={position === "first" ? "contained" : "outlined"} onClick={() => setPosition("first")}>first</Button>
          <Button size="small" variant={position === "last" ? "contained" : "outlined"} onClick={() => setPosition("last")}>last</Button>
        </Stack>
        <KokoTable table={table} title="행 작업" />
        <Log lines={lines} />
      </Stack>
    );
  },
};

export const 행번호_페이지오프셋: Story = {
  render: () => {
    // 2페이지(page 1) · 30행 → 첫 행 번호가 31
    const table = useTable({ rowNumbers: true }, { page: 1, pageSize: 30 });
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>확인: 페이지 크기 30 의 2페이지에서 시작하므로 행 번호가 31 부터다. 페이지를 옮기면 번호가 `pageIndex * pageSize + 1` 부터 이어진다.</Guide>
        <KokoTable table={table} title="행 번호" contentProps={{ maxHeight: 760 }} />
      </Stack>
    );
  },
};

export const 행props: Story = {
  render: () => {
    const [activeIdx, setActiveIdx] = useState<number | null>(null);
    const table = useTable();
    return (
      <Stack spacing={1} sx={{ p: 3 }}>
        <Guide>
          확인: `contentProps.getRowProps(row, table)` 이 MRT `muiTableBodyRowProps` 자리다. 행을 클릭하면 그 행이 `selected` 로 강조되고,
          취소 상태는 흐리게, 금액 300만 이상은 연한 노랑 배경(조건부 스타일). `data-status` 같은 임의 속성도 얹힌다.
        </Guide>
        <Typography variant="body2">클릭한 행: {activeIdx ?? "(없음)"}</Typography>
        <KokoTable
          table={table} title="행 props"
          contentProps={{
            getRowProps: (row): RowProps => ({
              onClick: () => setActiveIdx(row.original.idx),
              "aria-selected": row.original.idx === activeIdx,
              "data-status": row.original.status,
              style: {
                cursor: "pointer",
                outline: row.original.idx === activeIdx ? "2px solid #2563eb" : undefined,
                ...(row.original.status === "취소" ? { opacity: 0.5 } : {}),
                ...((row.original.amount ?? 0) >= 3_000_000 ? { backgroundColor: "#fef3c7" } : {}),
              },
            } as RowProps),
          }}
        />
      </Stack>
    );
  },
};

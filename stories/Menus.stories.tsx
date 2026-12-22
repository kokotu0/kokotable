import { useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Stack, Typography } from "#story-controls";
import { ContentCopyIcon, AccountTreeIcon } from "#story-controls";
import { type ColumnMenuItemDef, type RowMenuItemDef } from "kokotable/renderers/core";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { makeGroupColumns, makeGroupRows, type GroupRow } from "./data.grouping";

/**
 * 컨텍스트 메뉴 — 헤더(버튼·우클릭)와 본문 행(우클릭). 항목은 Provider `menus.column` / `menus.row` 레지스트리에서 오고,
 * `KokoTable` 의 `contentProps.columnMenuItems` / `rowMenuItems` 가 그 결과(`defaultItems`)를 마지막으로 손본다. 레지스트리 조작은 "컨텍스트 메뉴/확장".
 */
const meta: Meta = { title: "컨텍스트 메뉴/기본", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>{children}</Alert>;
}

/**
 * 헤더 컨텍스트 메뉴 — 헤더 우클릭이 컬럼 메뉴(버튼과 같은 항목)를 커서 위치에 연다.
 * 항목은 Provider `menus.column` 레지스트리에서 온다 — `add`("이 컬럼으로만 그룹핑"·"컬럼 값 복사"), `remove: ["hide"]`.
 * 묶기가 켜져 있어 기본 항목 `group.add`/`group.remove` 가, 폭 조절이 켜져 있어 `resize.reset` 이 보인다.
 * `contentProps.columnMenuItems` 는 그 결과(`defaultItems`)를 마지막으로 손보는 자리로 남아 있다.
 */
export const 헤더_컨텍스트메뉴: Story = {
  render: () => {
    const [log, setLog] = useState<string[]>([]);
    const groupOnly: ColumnMenuItemDef<GroupRow> = {
      id: "group.only", label: "이 컬럼으로만 그룹핑", icon: <AccountTreeIcon fontSize="small" />,
      when: (ctx) => ctx.column.id !== "idx" && !!ctx.setGrouping,
      run: (ctx) => ctx.setGrouping?.([ctx.column.id]),
    };
    const copyValues: ColumnMenuItemDef<GroupRow> = {
      id: "copy.values", label: "컬럼 값 복사", icon: <ContentCopyIcon fontSize="small" />,
      run: (ctx) => {
        const values = ctx.table.getRowModel().rows.map((r) => String(r.getValue(ctx.column.id)));
        ctx.copy(values.join("\n"));
        setLog((prev) => [`${ctx.column.id}: ${values.length}건 복사 (${values.slice(0, 3).join(", ")}…)`, ...prev].slice(0, 5));
      },
    };
    function Screen() {
      const columns = useMemo(() => makeGroupColumns(), []);
      const rows = useMemo(() => makeGroupRows(80), []);
      // 폭 조절과 묶기를 켜서 "컬럼 너비 초기화" · "그룹 기준에 추가/제거" 가 보인다
      const table = useKokoTable<GroupRow>({ features: { group: true }, rows, columns, initial: { pageSize: 200 } });
      return <KokoTable table={table} title="헤더 메뉴" />;
    }
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            헤더를 <b>우클릭</b>하거나 메뉴 버튼을 누른다. 위쪽 두 항목은 <code>menus.column.add</code>, "숨기기" 는 <code>remove</code>.
            리사이즈가 켜져 있어 "컬럼 너비 초기화" 가 있고, 묶기가 켜져 있어 "그룹 기준에 추가/제거" 가 있다.
          </Typography>
          {log.length > 0 && <Box component="pre" sx={{ m: 0, mt: 1, fontSize: 12 }}>{log.join("\n")}</Box>}
        </Guide>
        <KokoProvider menus={{ column: { add: [groupOnly, copyValues], remove: ["hide"], order: ["group.only", "copy.values"] } }}>
          <Screen />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 행 컨텍스트 메뉴 — Provider `menus.row` 레지스트리. 말단 행은 `ctx.row`, 그룹 행은 `ctx.group`.
 * 기본 항목: 말단 `copy.row` / 그룹 `expand · collapse · expandToDepth`.
 * `contentProps.rowMenuItems` 는 그 결과(`defaultItems`)를 마지막으로 손보는 자리다 — 여기서는 "삭제" 를 그렇게 붙였다.
 */
export const 행_컨텍스트메뉴: Story = {
  render: () => {
    const [log, setLog] = useState<string[]>([]);
    const push = (line: string) => setLog((prev) => [line, ...prev].slice(0, 5));
    const items: Array<RowMenuItemDef<GroupRow>> = [
      {
        id: "filter.group", label: (ctx) => `"${String(ctx.group?.node.label ?? ctx.group?.node.groupValue)}" 로 필터`,
        when: (ctx) => !!ctx.group,
        run: (ctx) => push(`필터: ${ctx.group!.node.groupKey} = ${String(ctx.group!.node.groupValue)}`),
      },
      {
        id: "open", label: "상세 열기", when: (ctx) => !!ctx.row,
        run: (ctx) => push(`상세: #${ctx.row!.original.idx} ${ctx.row!.original.customer}`),
      },
    ];
    function Screen() {
      const columns = useMemo(() => makeGroupColumns(), []);
      const rows = useMemo(() => makeGroupRows(120), []);
      const table = useKokoTable<GroupRow>({
        features: { group: true },
        rows, columns, initial: { pageSize: 200, groupBy: ["channel", "region", "status_code"] },
      });
      return (
        <KokoTable
          table={table} title="행 메뉴"
          contentProps={{ rowMenuItems: ({ row, defaultItems }) => (row
            ? [
                ...defaultItems,
                { key: "divider-r", divider: true },
                { key: "delete", label: "삭제", disabled: () => row.original.active, onClick: () => push(`삭제: #${row.original.idx}`) },
              ]
            : defaultItems) }}
        />
      );
    }
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            그룹 행 우클릭: 기본 항목(펼치기/접기 · 1단계까지 · 2단계까지 · 하위 펼치기) + "… 로 필터". 말단 행 우클릭: 행 복사(기본) · 상세 열기 · 삭제(사용 중이면 비활성).
          </Typography>
          {log.length > 0 && <Box component="pre" sx={{ m: 0, mt: 1, fontSize: 12, whiteSpace: "pre-wrap" }}>{log.join("\n")}</Box>}
        </Guide>
        <KokoProvider menus={{ row: { add: items } }}>
          <Screen />
        </KokoProvider>
      </Stack>
    );
  },
};

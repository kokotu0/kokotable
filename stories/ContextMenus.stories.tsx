import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert, Box, Stack, Typography } from "#story-controls";
import { AccountTreeIcon, ContentCopyIcon, InfoOutlinedIcon, FunctionsIcon } from "#story-controls";
import { columnDataType } from "kokotable/engine";
import { type ColumnMenuItemDef, type RowMenuItemDef } from "kokotable/renderers/core";
import { KokoProvider, KokoTable, useKokoTable } from "#kit";
import { makeGroupColumns, makeGroupRows, type GroupRow } from "./data.grouping";

/**
 * 컨텍스트 메뉴 확장 — 컬럼 메뉴(헤더 버튼·우클릭)와 행 메뉴(본문 우클릭)는 **레지스트리**다.
 * `KokoProvider menus={{ column: { add, remove, replace, order }, row: { … } }}` 로 항목을 더하고 빼고 바꾼다.
 * 기본 세트 id — 컬럼: `sort.asc · sort.desc · sort.clear · pin.left · pin.right · pin.clear · move.left · move.right · hide ·
 * group.add · group.remove · filter.open · resize.reset · copy.header` / 행: `copy.row · expand · collapse · expandToDepth`.
 */
const meta: Meta = { title: "컨텍스트 메뉴/확장", parameters: { layout: "fullscreen" } };
export default meta;

type Story = StoryObj;

function Guide({ children }: { children: React.ReactNode }) {
  return <Alert severity="info" sx={{ "& .MuiAlert-message": { width: "100%" } }}>{children}</Alert>;
}

function useLog() {
  const [log, setLog] = useState<string[]>([]);
  const push = (line: string) => setLog((prev) => [line, ...prev].slice(0, 6));
  const view = log.length > 0 ? <Box component="pre" sx={{ m: 0, mt: 1, fontSize: 12, whiteSpace: "pre-wrap" }}>{log.join("\n")}</Box> : null;
  return { push, view };
}

const COLUMNS = makeGroupColumns();
const ROWS = makeGroupRows(80);

function Screen({ grouping = [] }: { grouping?: string[] }) {
  const table = useKokoTable({ features: { group: true }, rows: ROWS, columns: COLUMNS, initial: { pageSize: 200, groupBy: grouping } });
  return <KokoTable table={table} />;
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 항목 추가·제거 — `menus.column.add` 로 "이 컬럼으로 그룹핑"(레지스트리 항목, `run(ctx)` 가 `ctx.setGrouping` 을 쓴다),
 * `remove: ["hide"]` 로 "숨기기" 를 뺀다. `order` 로 새 항목을 맨 앞에 둔다.
 */
export const 항목_추가_제거: Story = {
  render: () => {
    const { push, view } = useLog();
    const groupOnly: ColumnMenuItemDef<GroupRow> = {
      id: "group.only",
      label: (ctx) => `"${typeof ctx.column.columnDef.header === "string" ? ctx.column.columnDef.header : ctx.column.id}" 로 그룹핑`,
      icon: <AccountTreeIcon fontSize="small" />,
      when: (ctx) => !!ctx.setGrouping && ctx.can.canGroup,
      run: (ctx) => { ctx.setGrouping?.([ctx.column.id]); push(`그룹핑: ${ctx.column.id}`); },
    };
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            헤더 우클릭 또는 메뉴 버튼. 맨 위 "… 로 그룹핑" 은 <code>menus.column.add</code>, "숨기기" 는 <code>remove: ["hide"]</code>.
            <code>{"order: [\"group.only\"]"}</code> 로 맨 앞.
          </Typography>
          {view}
        </Guide>
        <KokoProvider menus={{ column: { add: [groupOnly], remove: ["hide"], order: ["group.only"] } }}>
          <Screen />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 조건부 노출 — `when(ctx)` 으로 숫자 컬럼에만 "합계 복사" 가 보인다. `disabled(ctx)` 는 상태를 본다.
 */
export const 조건부_노출: Story = {
  render: () => {
    const { push, view } = useLog();
    const copySum: ColumnMenuItemDef<GroupRow> = {
      id: "copy.sum", group: "copy",
      label: "합계 복사", icon: <FunctionsIcon fontSize="small" />,
      when: (ctx) => columnDataType(ctx.column.columnDef) === "number",
      disabled: (ctx) => ctx.table.getRowModel().rows.length === 0,
      run: (ctx) => {
        const sum = ctx.table.getRowModel().rows.reduce((acc, row) => acc + (Number(row.getValue(ctx.column.id)) || 0), 0);
        ctx.copy(String(sum));
        push(`${ctx.column.id} 합계 ${sum.toLocaleString()} 복사`);
      },
    };
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            숫자 컬럼(금액·수량) 메뉴에만 "합계 복사" 가 있다 — <code>{"when: (ctx) => dataType === \"number\""}</code>. 텍스트 컬럼에는 없다.
          </Typography>
          {view}
        </Guide>
        <KokoProvider menus={{ column: { add: [copySum] } }}>
          <Screen />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 행 메뉴 — 말단 행 우클릭: 기본 `copy.row`(보이는 셀 값을 탭으로 이어 복사) + 사용자 항목 "상세 보기".
 * 그룹 행 우클릭: `expand · collapse · expandToDepth`(단계마다) 기본 항목 + 그룹 값으로 필터.
 */
export const 행_메뉴: Story = {
  render: () => {
    const { push, view } = useLog();
    const detail: RowMenuItemDef<GroupRow> = {
      id: "detail", label: "상세 보기", icon: <InfoOutlinedIcon fontSize="small" />,
      when: (ctx) => !!ctx.row,
      run: (ctx) => push(`상세: #${ctx.row!.original.idx} ${ctx.row!.original.customer}`),
    };
    const filterByGroup: RowMenuItemDef<GroupRow> = {
      id: "filter.group", group: "filter",
      label: (ctx) => `"${String(ctx.group?.node.label ?? ctx.group?.node.groupValue)}" 로 필터`,
      when: (ctx) => !!ctx.group,
      run: (ctx) => push(`필터: ${ctx.group!.node.groupKey} = ${String(ctx.group!.node.groupValue)}`),
    };
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            말단 행 우클릭: <b>행 복사</b>(기본 <code>copy.row</code>) + <b>상세 보기</b>(추가). 그룹 행 우클릭: 펼치기/접기 · N단계까지 펼치기 · 하위 펼치기 + "… 로 필터".
            <code>ctx.row</code> / <code>ctx.group</code> 으로 구분한다.
          </Typography>
          {view}
        </Guide>
        <KokoProvider menus={{ row: { add: [detail, filterByGroup] } }}>
          <Screen grouping={["channel", "region"]} />
        </KokoProvider>
      </Stack>
    );
  },
};

// ─────────────────────────────────────────────────────────────────────────────

/**
 * 교체(replace) — 같은 id 의 기본 항목을 제자리에서 바꾼다. `copy.header` 를 "헤더 + 값 복사" 로,
 * `hide` 를 확인 문구가 있는 항목으로. 안쪽 Provider 는 바깥 패치 위에 쌓인다(중첩).
 */
export const 교체_replace: Story = {
  render: () => {
    const { push, view } = useLog();
    const copyColumn: ColumnMenuItemDef<GroupRow> = {
      id: "copy.header", group: "copy",
      label: "헤더 + 값 복사", icon: <ContentCopyIcon fontSize="small" />,
      run: (ctx) => {
        const header = typeof ctx.column.columnDef.header === "string" ? ctx.column.columnDef.header : ctx.column.id;
        const values = ctx.table.getRowModel().rows.map((row) => String(row.getValue(ctx.column.id) ?? ""));
        ctx.copy([header, ...values].join("\n"));
        push(`${header} + ${values.length}건 복사`);
      },
    };
    const confirmHide: ColumnMenuItemDef<GroupRow> = {
      id: "hide", group: "visibility",
      label: (ctx) => `${ctx.labels.ui.hide} (확인)`,
      when: (ctx) => ctx.can.canHide,
      run: (ctx) => { if (window.confirm(`${ctx.column.id} 컬럼을 숨길까요?`)) { ctx.column.toggleVisibility(false); push(`숨김: ${ctx.column.id}`); } },
    };
    return (
      <Stack spacing={2}>
        <Guide>
          <Typography variant="body2">
            바깥 Provider: <code>{"replace: [copy.header → \"헤더 + 값 복사\"]"}</code> · 안쪽 Provider: <code>{"replace: [hide → \"숨기기 (확인)\"]"}</code>. 둘 다 적용된다.
          </Typography>
          {view}
        </Guide>
        <KokoProvider menus={{ column: { replace: [copyColumn] } }}>
          <KokoProvider menus={{ column: { replace: [confirmHide] } }}>
            <Screen />
          </KokoProvider>
        </KokoProvider>
      </Stack>
    );
  },
};

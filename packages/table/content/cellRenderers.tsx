'use client';
// 칸 값의 내장 장식 — 빈 값 글자 · 칩 · 링크. 값 → 글자(라벨 · 서식)와 고르는 차례는 kokotable/renderers/core `renderCellContent`.
import type { ReactNode } from "react";
import { safeLinkHref } from "kokotable";
import {
  createRegistry, defineCellRenderer, isModifiedClick, layerRegistry, useKokoHeadlessConfig,
  type CellContext, type CellRendererDef, type Registry,
} from "kokotable/renderers/core";
import { titleWhenCut } from "../kit";

const passthrough = (ctx: CellContext): ReactNode => ctx.renderedValue;

/** 빈 값, 링크와 칩을 포함한 기본 셀 표시 규칙. */
export const BUILTIN_CELL_RENDERERS: readonly CellRendererDef[] = [
  ...["number", "date", "datetime", "boolean", "enum", "text"].map((id) => defineCellRenderer({ id, render: passthrough })),
  defineCellRenderer({
    id: "placeholder",
    render: (ctx) => <span className="text-muted-foreground/70">{ctx.renderedValue}</span>,
  }),
  defineCellRenderer({
    id: "chip",
    render: (ctx) => (
      <span className="inline-flex h-5 max-w-full items-center rounded-full border px-2 text-xs"><span className="min-w-0 truncate" onMouseEnter={event => titleWhenCut(event.currentTarget)}>{ctx.renderedValue}</span></span>
    ),
  }),
  defineCellRenderer({
    id: "link",
    render: (ctx) => {
      const { onNavigate, row } = ctx;
      // 슬롯을 직접 부르는 자리를 위해 한 번 더 거른다 — 통과하지 못하면 글자만
      const href = safeLinkHref(ctx.href, { allowExternal: true });
      if (href === undefined) return ctx.renderedValue;
      return (
        <a
          href={href}
          className="text-primary underline-offset-4 hover:underline"
          onClick={(event) => {
            // 행 클릭(선택 · 상세)으로 번지지 않게, 새 탭 · 새 창은 브라우저에 맡긴다
            event.stopPropagation();
            if (isModifiedClick(event)) return;
            if (onNavigate) {
              event.preventDefault();
              onNavigate(href, row, event);
            }
          }}
        >
          {ctx.renderedValue}
        </a>
      );
    },
  }),
];

/** 기본 셀 표시 규칙을 이름으로 찾는 레지스트리. */
export const cellRenderers: Registry<CellRendererDef> = createRegistry([...BUILTIN_CELL_RENDERERS]);

/** 내장 세트 위에 Provider `cellRenderers` 를 얹은 것 */
export function useCellRenderers(): Registry<CellRendererDef> {
  return layerRegistry(cellRenderers, useKokoHeadlessConfig().registries.cells);
}

import type { Cell, RowData } from "@tanstack/react-table";
import { renderCellContent, type CellContentOptions, type CellValueOverride } from "kokotable/renderers/core";

/** 셀 장식과 표시 값, 링크 이동을 바꾸는 옵션. */
export type CellValueOptions<T extends RowData> = CellContentOptions<T>;

/** 기본 장식과 앱의 셀 렌더러를 적용한 표시 값을 만든다. */
export function renderCellValue<T extends RowData>(
  cell: Cell<T, unknown>, options: CellValueOptions<T> = {}, override?: CellValueOverride,
): ReactNode {
  return renderCellContent(cell, options, override, cellRenderers);
}

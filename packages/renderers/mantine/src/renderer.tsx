'use client';
import type { Renderer, RendererPrimitives } from "kokotable/renderers/core";
import * as p from "./primitives";

const { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } = p;
const primitives = { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } satisfies RendererPrimitives;

/** Mantine 렌더러 — 앱의 Mantine 테마로 그린다. 둥근 틀, 채운 입력칸, 알약 모양 전체 건수. `<KokoProvider renderer={mantineRenderer}>` 로 넘긴다. */
export const mantineRenderer: Renderer = {
  parts: { ...primitives, SingleSelect: p.SingleSelect },
  styles: {
    root: { style: { borderRadius: 14, padding: "4px 10px", border: "1px solid var(--mantine-color-default-border)", gap: 0 } },
    toolbar: { style: { paddingInline: 4, paddingBottom: 12 } },
    table: { className: "rounded-xl border-0 text-(--koko-kit-ink)" },
    pagination: { style: { paddingInline: 4 } },
    paginationTotal: { className: "rounded-full bg-(--mantine-primary-color-light) px-3 py-1 text-(--mantine-primary-color-light-color)" },
    filterTrigger: { className: "rounded-lg border-transparent bg-(--mantine-color-default-hover)" },
  },
  defaults: {
    density: { cellPx: 1.5, cellPy: 1.125, filterPadding: "12px 4px", paginationPy: 1.5 },
    filterInput: { variant: "filled" },
  },
  Boundary: p.KitBoundary,
};

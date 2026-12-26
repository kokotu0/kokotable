'use client';
import type { Renderer, RendererPrimitives } from "kokotable/renderers/core";
import * as p from "./primitives";

const { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } = p;
const primitives = { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } satisfies RendererPrimitives;

/** MUI 렌더러 — 앱의 MUI 테마로 그린다. 테마 모서리 · 그림자로 감싼 틀, 넉넉한 여백, 상자 입력칸. `<KokoProvider renderer={muiRenderer}>` 로 넘긴다. */
export const muiRenderer: Renderer = {
  parts: { ...primitives, SingleSelect: p.SingleSelect },
  styles: {
    root: { style: { borderRadius: "var(--koko-radius)", boxShadow: "var(--koko-shadow)", background: "var(--background)", color: "var(--foreground)", gap: 0 } },
    toolbar: { style: { paddingInline: 20, paddingBottom: 16 } },
    title: { className: "text-xl font-medium" },
    table: { className: "rounded-(--koko-radius) border-0 shadow-(--koko-shadow)" },
    pagination: ({ narrow }) => ({ style: { paddingInline: narrow ? 8 : 20, justifyContent: "flex-end", gap: 16 } }),
    filterTrigger: { className: "border-(--input) [.koko-outlined_&]:rounded-[var(--koko-radius,4px)]!" },
  },
  defaults: {
    density: { cellPx: 2, cellPy: 1.375, filterPadding: 2.5, paginationPy: 2 },
  },
  Boundary: p.KitBoundary,
};

'use client';
import type { Renderer, RendererPrimitives } from "kokotable/renderers/core";
import * as p from "./primitives";

const { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } = p;
const primitives = { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } satisfies RendererPrimitives;

/** Tailwind 렌더러 — 각진 틀, 주요 색을 옅게 섞은 도구 띠, 촘촘한 칸. `<KokoProvider renderer={tailwindRenderer}>` 로 넘긴다. */
export const tailwindRenderer: Renderer = {
  parts: { ...primitives, SingleSelect: p.SingleSelect, buttonVariants: p.buttonVariants },
  styles: {
    root: { style: { borderRadius: 2, border: "1px solid var(--border)", gap: 0 } },
    toolbar: { style: { backgroundColor: "var(--koko-toolbar)", color: "var(--koko-toolbar-ink)", paddingInline: 12, paddingBottom: 10 } },
    searchBar: { style: { backgroundColor: "var(--koko-toolbar)", color: "var(--koko-toolbar-ink)", padding: "6px 10px" } },
    searchHint: { className: "whitespace-normal text-inherit opacity-75" },
    table: { className: "rounded-xs" },
    pagination: { style: { paddingInline: 12, backgroundColor: "var(--koko-heading)" } },
    filterTrigger: { className: "rounded-sm" },
  },
  defaults: {
    density: { cellPx: 1, cellPy: 0.375, filterPadding: 1.5, paginationPy: 1 },
  },
  Boundary: p.KitBoundary,
};

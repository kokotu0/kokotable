'use client';
import type { Renderer, RendererPrimitives } from "kokotable/renderers/core";
import * as p from "./primitives";

const { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } = p;
const primitives = { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell } satisfies RendererPrimitives;

/** shadcn/ui 렌더러 — 테두리 두른 표, 구역 사이 간격, 점선 선택 단추. `<KokoProvider renderer={shadcnRenderer}>` 로 넘긴다. */
export const shadcnRenderer: Renderer = {
  parts: { ...primitives, buttonVariants: p.buttonVariants },
  styles: {
    filterTrigger: { className: "border-dashed" },
  },
  Boundary: p.KitBoundary,
};

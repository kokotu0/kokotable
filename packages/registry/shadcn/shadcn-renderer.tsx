'use client';
// shadcn 레지스트리판 렌더러 — 부품은 앱의 @/components/ui/* 를 이미 쓰므로(ui.tsx) 구역 모양만 적는다.
// npm 판 `kokotable/renderers/shadcn` 의 shadcnRenderer 와 같은 이름 · 같은 모양이다.
import type { Renderer } from "kokotable/renderers/core";

export const shadcnRenderer: Renderer = {
  styles: {
    filterTrigger: { className: "border-dashed" },
  },
};

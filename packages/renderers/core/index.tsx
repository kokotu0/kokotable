"use client";

import type { ComponentPropsWithRef, ComponentType, ReactNode } from "react";

/**
 * 렌더러를 처음부터 만들 때 꼭 줄 기본 부품 12개. `satisfies RendererPrimitives` 로 빠진 부품과 props 를 확인한다.
 * 나머지 부품(`RendererParts`)은 주지 않으면 이 12개로 그린 공통 구현을 쓴다.
 *
 * ```tsx
 * import { defineRenderer, htmlRenderer } from "kokotable/renderers/core";
 * export const myRenderer = defineRenderer(htmlRenderer, {
 *   parts: { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell },
 * });
 * ```
 */
export interface RendererPrimitives {
  /** variant와 size를 키트 속성으로 바꾸고 클릭, disabled, ref를 전달한다. */
  Button: ComponentType<RendererButtonProps>;
  /** 상태와 조건의 요약을 표시한다. */
  Badge: ComponentType<RendererBadgeProps>;
  /** value, onChange, 키보드·한글 조합 이벤트와 ref를 실제 입력칸에 연결한다. */
  Input: ComponentType<ComponentPropsWithRef<"input">>;
  /** htmlFor가 가리키는 입력칸으로 초점을 옮긴다. */
  Label: ComponentType<ComponentPropsWithRef<"label">>;
  /** 로딩 중에도 요청한 크기를 유지한다. */
  Skeleton: ComponentType<ComponentPropsWithRef<"div">>;
  /** 필터 영역을 나누는 구분선. */
  Separator: ComponentType;

  /** 머리글 행을 담는 영역. 개별 머리 칸은 TableHead가 담당한다. */
  TableHeader: ComponentType<ComponentPropsWithRef<"thead">>;
  /** 데이터 행을 담는 영역. */
  TableBody: ComponentType<ComponentPropsWithRef<"tbody">>;
  /** 합계 행을 담는 영역. */
  TableFooter: ComponentType<ComponentPropsWithRef<"tfoot">>;
  /** 선택 상태와 행 이벤트를 전달한다. */
  TableRow: ComponentType<ComponentPropsWithRef<"tr">>;
  /** 머리 칸의 정렬 상태, 열 너비와 ref를 전달한다. */
  TableHead: ComponentType<ComponentPropsWithRef<"th">>;
  /** 본문 칸의 colSpan, 스타일과 편집 이벤트를 전달한다. */
  TableCell: ComponentType<ComponentPropsWithRef<"td">>;

  /** 키트에 테마 Provider가 필요할 때만 사용한다. */
  KitBoundary?: ComponentType<{ children: ReactNode }>;
}

/** 키트가 실제 버튼에 연결할 속성과 공통 모양 옵션. */
export type RendererButtonProps = ComponentPropsWithRef<"button"> & {
  size?: "sm" | "icon" | "default";
  variant?: "default" | "ghost" | "outline" | "destructive";
};

/** 상태 배지에 연결할 속성과 공통 모양 옵션. */
export type RendererBadgeProps = ComponentPropsWithRef<"span"> & {
  variant?: "default" | "secondary" | "outline";
};

// 렌더러(부품 · 구역 모양 · 기본값)와 Provider. 표 화면은 kokotable/table 에 있다.
export {
  defineRenderer, RendererBoundary, RendererProvider, useRenderer, resolveRendererFilter, type RendererComponents,
  type Renderer, type RendererParts, type RendererStyles, type RendererPivotStyles, type RendererFilters, type RendererState,
} from "./src/renderer";
export { htmlComponents, htmlRenderer } from "./src/html/components";
export * from "./src/index";


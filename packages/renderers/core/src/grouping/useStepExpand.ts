'use client';
import { useState } from "react";
import type { ExpandState } from "../../../../core/src/grouping/grouping";
import { useTableLabels } from "../provider";

/** `useStepExpand` 의 입력 — 펼침 상태와 단계 이름. */
export interface UseStepExpandOptions {
  /** 그룹 펼침 상태와 단계별 펼침 API (`useGrouping().expand` · 서버 그룹핑의 것) */
  expand: ExpandState;
  /** 단계 라벨(그룹 컬럼 헤더 이름) — 메뉴 문구 "1단계(채널)까지 펼치기" 용 */
  levelLabels?: string[];
}

/** 단계 메뉴의 항목 하나 — "N단계까지 펼치기". */
export interface StepExpandLevel {
  /** 1 부터 센 단계 */
  level: number;
  /** 문구 — `labels.ui.expandToLevel(level, 이름)` */
  label: string;
  /** 지금 이 단계까지 펼쳐져 있는가 */
  selected: boolean;
  /** 이 단계까지 펼치고 메뉴를 닫는다 */
  select: () => void;
}

/** `useStepExpand` 가 돌려주는 것. */
export interface UseStepExpandReturn {
  /** 그릴 것인가 — 펼칠 그룹이 없으면 `false` (그리지 않는다) */
  visible: boolean;
  /** 지금 펼친 깊이 */
  depth: number;
  /** 펼칠 수 있는 최대 깊이 */
  maxDepth: number;
  /** 한 단계 더 펼칠 수 있는가 */
  canMore: boolean;
  /** 한 단계 접을 수 있는가 */
  canLess: boolean;
  /** 하위를 받아 오는 중인가 (서버 그룹핑) */
  isLoading: boolean;
  /** 한 단계 접는다 */
  collapseOneLevel: () => void;
  /** 한 단계 더 펼친다 */
  expandOneLevel: () => void;
  /** 아이콘 클릭 — 한 단계씩 펼치고 끝에서 모두 접는다 */
  cycle: () => void;
  /** 다음 클릭이 할 일의 문구 — 아이콘의 접근명 */
  nextLabel: string;
  /** 아이콘 안내 — `stepExpandHint(nextLabel)` */
  hint: string;
  /** 아이콘 회전(도) — 접힘 0 → 단계 중 -90 → 다 펼침 -180 */
  rotation: number;
  /** 펼침 정도 — 접힘 · 단계 중 · 다 펼침 (키트가 색을 고른다) */
  tone: "collapsed" | "partial" | "expanded";
  /** 단계 표시 글 — `"1/3"` */
  statusText: string;
  /** 단계 메뉴 항목 (1 … maxDepth) */
  levels: StepExpandLevel[];
  /** 모두 펼치고 메뉴를 닫는다 */
  expandAll: () => void;
  /** 모두 접고 메뉴를 닫는다 */
  collapseAll: () => void;
  /** 단계 메뉴가 붙을 요소 — 닫혀 있으면 `null` */
  menuAnchor: HTMLElement | null;
  /** 단계 메뉴를 연다 (우클릭) */
  openMenu: (anchor: HTMLElement) => void;
  /** 단계 메뉴를 닫는다 */
  closeMenu: () => void;
}

/**
 * 단계 펼치기의 상태 — 한 번에 한 계층씩 여닫는다.
 *
 * 3단 그룹에서 "전부 펼치기"는 말단 행까지 쏟아져 오히려 안 보인다. 계층을 하나씩 여는 쪽이
 * 실제로 쓰는 조작이라 기본 동작(`cycle`)으로 두고, 단계 지정·모두 펼치기·모두 접기는 메뉴에 둔다.
 *
 * @param options - 펼침 상태와 단계 이름.
 */
export function useStepExpand({ expand, levelLabels }: UseStepExpandOptions): UseStepExpandReturn {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const ui = useTableLabels().ui;

  const canMore = expand.depth < expand.maxDepth;
  const canLess = expand.depth > 0;
  const nextLabel = canMore ? ui.expandToLevel(expand.depth + 1) : ui.collapseAll;
  const closeMenu = () => setMenuAnchor(null);
  const labelOf = (level: number) => ui.expandToLevel(level, levelLabels?.[level - 1] || undefined);

  return {
    visible: expand.canExpand,
    depth: expand.depth,
    maxDepth: expand.maxDepth,
    canMore,
    canLess,
    isLoading: !!expand.isLoading,
    collapseOneLevel: () => expand.expandToDepth(expand.depth - 1),
    expandOneLevel: () => expand.expandToDepth(expand.depth + 1),
    cycle: () => expand.expandToDepth(canMore ? expand.depth + 1 : 0),
    nextLabel,
    hint: ui.stepExpandHint(nextLabel),
    rotation: expand.depth === 0 ? 0 : expand.depth < expand.maxDepth ? -90 : -180,
    tone: expand.depth === 0 ? "collapsed" : expand.depth < expand.maxDepth ? "partial" : "expanded",
    statusText: `${expand.depth}/${expand.maxDepth}`,
    levels: expand.canExpand
      ? Array.from({ length: expand.maxDepth }, (_, i) => i + 1).map((level) => ({
          level,
          label: labelOf(level),
          selected: expand.depth === level,
          select: () => { expand.expandToDepth(level); closeMenu(); },
        }))
      : [],
    expandAll: () => { expand.expandAll(); closeMenu(); },
    collapseAll: () => { expand.collapseAll(); closeMenu(); },
    menuAnchor,
    openMenu: setMenuAnchor,
    closeMenu,
  };
}

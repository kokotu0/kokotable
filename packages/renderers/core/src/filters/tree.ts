'use client';
import { useMemo, useState } from "react";
import type { SelectOption } from "../../../../core/src/types/column";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import { optionsLoadingOf } from "../../../../core/src/columns/options";
import { joinCascadePath, splitCascadePath } from "../../../../core/src/filters/kinds/cascade";
import { ALL_FILTER_VALUE, toListFilterValue } from "../../../../core/src/filters/list";
import { useTableLabels } from "../provider";
import { useFilterOptions } from "./select";

/**
 * 나무 선택(`cascade({ levels, tree: true })`)의 상태.
 *
 * 필터 값은 경로 목록(`"경기\u001f포천시"`)이고 요청에는 단계 필드마다 `inArray` 로 나뉘어 실린다(core `splitCascadePaths`).
 * 단계 조건끼리는 AND 라서, 얕은 선택("경기 전체")과 깊은 선택("서울 › 강남구")이 섞이면 얕은 것을 가장 깊은 단계의
 * 자손으로 펴서 저장한다. 읽을 때는 자식이 모두 골라진 마디를 부모 하나로 접어 보여 준다.
 */

/** 나무의 마디 하나. */
export interface TreeNode {
  /** 경로 키(위 단계부터 값을 이은 것) — 필터 값 하나와 같다. */
  key: string;
  /** 이 단계의 값. */
  value: string;
  /** 표시 이름. */
  label: string;
  /** 0 부터 센 단계. */
  depth: number;
  /** 부모 마디의 경로 키 — 맨 위면 undefined. */
  parentKey: string | undefined;
  /** 자식 마디의 경로 키. */
  children: string[];
}

/** 선택지(`parent` 로 이어진 것) → 마디 표. 부모 값은 그 단계에서 유일해야 한다. */
export function buildTree(options: readonly SelectOption[]): { nodes: Map<string, TreeNode>; roots: string[] } {
  const byParent = new Map<string | undefined, SelectOption[]>();
  for (const option of options) {
    const list = byParent.get(option.parent) ?? [];
    list.push(option);
    byParent.set(option.parent, list);
  }
  const nodes = new Map<string, TreeNode>();
  const visit = (option: SelectOption, path: string[], parentKey: string | undefined): string => {
    const segments = [...path, option.value];
    const key = joinCascadePath(segments);
    const node: TreeNode = { key, value: option.value, label: option.label, depth: path.length, parentKey, children: [] };
    nodes.set(key, node);
    // 같은 값이 위에 이미 있으면(자기 자신을 부모로 둔 자료) 더 내려가지 않는다
    if (!path.includes(option.value)) {
      for (const child of byParent.get(option.value) ?? []) node.children.push(visit(child, segments, key));
    }
    return key;
  };
  const roots = (byParent.get(undefined) ?? []).map((option) => visit(option, [], undefined));
  return { nodes, roots };
}

/** 저장된 경로 → 화면에서 고른 마디(자식이 다 골라졌으면 부모로 접는다). */
export function collapsePicks(paths: readonly string[], nodes: ReadonlyMap<string, TreeNode>): Set<string> {
  const picked = new Set(paths.filter((path) => nodes.has(path)));
  let changed = true;
  while (changed) {
    changed = false;
    const parents = new Set([...picked].map((key) => nodes.get(key)?.parentKey).filter((key): key is string => !!key));
    for (const parentKey of parents) {
      const parent = nodes.get(parentKey)!;
      if (!picked.has(parentKey) && parent.children.every((child) => picked.has(child))) {
        parent.children.forEach((child) => picked.delete(child));
        picked.add(parentKey);
        changed = true;
      }
    }
  }
  return picked;
}

/** 고른 마디 → 저장할 경로. 얕은 선택은 가장 깊은 선택의 단계까지 자손으로 편다(단계 AND 를 맞추려고). */
export function expandPicks(picked: ReadonlySet<string>, nodes: ReadonlyMap<string, TreeNode>): string[] {
  const depth = Math.max(-1, ...[...picked].map((key) => nodes.get(key)?.depth ?? -1));
  const result: string[] = [];
  const descend = (key: string) => {
    const node = nodes.get(key)!;
    // 더 내려갈 자식이 없는 마디(자식 없는 시·도)는 그 자리에 둔다
    if (node.depth >= depth || node.children.length === 0) result.push(key);
    else node.children.forEach(descend);
  };
  picked.forEach(descend);
  return result;
}

/** 마디의 선택 상태 — 골랐다 · 일부 자손만 골랐다 · 안 골랐다. */
export type TreeCheckState = "checked" | "partial" | "none";

function ancestorsOf(key: string, nodes: ReadonlyMap<string, TreeNode>): string[] {
  const list: string[] = [];
  for (let current = nodes.get(key)?.parentKey; current; current = nodes.get(current)?.parentKey) list.push(current);
  return list;
}

function checkState(key: string, picked: ReadonlySet<string>, nodes: ReadonlyMap<string, TreeNode>): TreeCheckState {
  if (picked.has(key) || ancestorsOf(key, nodes).some((ancestor) => picked.has(ancestor))) return "checked";
  const prefix = key + "\u001f";
  return [...picked].some((pick) => pick.startsWith(prefix)) ? "partial" : "none";
}

/** 마디 하나를 켜고 끈다 — 결과는 접힌 꼴이다. */
export function togglePick(picked: ReadonlySet<string>, key: string, nodes: ReadonlyMap<string, TreeNode>): Set<string> {
  const next = new Set(picked);
  const prefix = key + "\u001f";
  for (const pick of picked) if (pick.startsWith(prefix)) next.delete(pick);
  if (checkState(key, picked, nodes) === "checked") {
    // 조상이 통째로 골라져 있었으면 그 조상을 풀고, 이 마디로 가는 길의 형제들을 남긴다
    next.delete(key);
    const chain = [key, ...ancestorsOf(key, nodes)];
    const top = chain.findIndex((ancestor) => picked.has(ancestor));
    for (let i = top; i > 0; i -= 1) {
      const ancestor = nodes.get(chain[i]!)!;
      next.delete(ancestor.key);
      ancestor.children.filter((child) => child !== chain[i - 1]).forEach((child) => next.add(child));
    }
    return next;
  }
  next.add(key);
  return collapsePicks([...next], nodes);
}

/** `useTreeFilter` 가 돌려주는 것. */
export interface UseTreeFilterReturn {
  /** 마디 표. */
  nodes: ReadonlyMap<string, TreeNode>;
  /** 지금 보일 마디(펼침 · 찾기 반영, 화면 순서). */
  visible: TreeNode[];
  /** 고른 마디(접힌 꼴) — 배지로 보인다. */
  picked: TreeNode[];
  /** 마디의 선택 상태. */
  stateOf: (key: string) => TreeCheckState;
  /** 마디를 켜고 끈다(바로 조회). */
  toggle: (key: string) => void;
  /** 펼쳐져 있는가. */
  isExpanded: (key: string) => boolean;
  /** 펼치고 접는다. */
  toggleExpanded: (key: string) => void;
  /** 찾는 글자. */
  query: string;
  /** 찾는 글자를 바꾼다 — 맞는 마디와 그 조상만 펼쳐 보인다. */
  setQuery: (query: string) => void;
  /** 모두 지운다. */
  clear: () => void;
  /** 고른 마디의 경로 이름("경기도 › 포천시"). */
  pathLabel: (key: string) => string;
  /** 자리표시. */
  placeholder: string;
  /** 불러오는 중인가. */
  loading: boolean;
}

/** `useTreePicker` 의 입력 — 선택지 · 고른 경로 · 바꾸기. */
export interface UseTreePickerOptions {
  /** `parent` 로 이어진 선택지. */
  options: readonly SelectOption[];
  /** 고른 경로(필터 값). */
  value: readonly string[];
  /** 고른 경로가 바뀌었다 — 비면 undefined. */
  onChange: (value: string[] | undefined) => void;
  /**
   * 얕은 선택을 가장 깊은 선택의 단계까지 자손으로 펴서 넘길지 — 단계 필드 AND 로 거는 열 필터는 `true`,
   * 경로마다 조건 묶음이 되는 관계 조건은 `false`.
   */
  expand: boolean;
  /** 선택지를 불러오는 중인가. */
  loading?: boolean;
}

/**
 * 나무 선택의 상태 — 펼침 · 찾기 · 세 갈래 체크 · 고른 경로 요약.
 * @param options - 선택지 · 값 · 바꾸기.
 */
export function useTreePicker({ options, value, onChange, expand, loading = false }: UseTreePickerOptions): UseTreeFilterReturn {
  const labels = useTableLabels();
  // 코어가 앞에 붙이는 "전체" 항목은 나무에서 뺀다 — 아무것도 안 고른 것이 전체다
  const { nodes, roots } = useMemo(() => buildTree(options.filter((option) => option.value !== ALL_FILTER_VALUE)), [options]);
  const picked = useMemo(() => collapsePicks(value, nodes), [value, nodes]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [query, setQuery] = useState("");

  const { visible, open } = useMemo(() => {
    const list: TreeNode[] = [];
    const opened = new Set<string>();
    const needle = query.trim().toLowerCase();
    // 찾는 중이면 맞는 마디의 조상을 모두 펼친 것으로 본다
    const matches = new Set<string>();
    if (needle) {
      for (const node of nodes.values()) {
        if (node.label.toLowerCase().includes(needle)) [node.key, ...ancestorsOf(node.key, nodes)].forEach((key) => matches.add(key));
      }
    }
    const walk = (key: string) => {
      const node = nodes.get(key)!;
      if (needle && !matches.has(key)) return;
      list.push(node);
      const isOpen = needle ? node.children.some((child) => matches.has(child)) : expanded.has(key);
      if (!isOpen) return;
      opened.add(key);
      node.children.forEach(walk);
    };
    roots.forEach(walk);
    return { visible: list, open: opened };
  }, [nodes, roots, expanded, query]);

  const commit = (next: ReadonlySet<string>) => {
    const paths = expand ? expandPicks(next, nodes) : [...next];
    onChange(paths.length > 0 ? paths : undefined);
  };
  const pathLabel = (key: string) => [...ancestorsOf(key, nodes).reverse(), key].map((k) => nodes.get(k)?.label ?? splitCascadePath(k).at(-1)).join(" › ");

  return {
    nodes,
    visible,
    picked: [...picked].map((key) => nodes.get(key)!).filter(Boolean),
    stateOf: (key) => checkState(key, picked, nodes),
    toggle: (key) => commit(togglePick(picked, key, nodes)),
    // 그린 목록과 같은 판정 — 찾는 중이면 맞는 하위를 보인 마디만 펼친 것이다
    isExpanded: (key) => open.has(key),
    toggleExpanded: (key) => setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    }),
    query,
    setQuery,
    clear: () => onChange(undefined),
    pathLabel,
    placeholder: loading ? labels.ui.optionsLoading : labels.ui.selectPlaceholder,
    loading,
  };
}

/**
 * 나무 선택 필터의 상태 — 선택지는 열의 `cascade({ levels, items, tree: true })` 항목(`parent` 로 이어진 것).
 * @param field - 필터 필드.
 */
export function useTreeFilter(field: FilterField): UseTreeFilterReturn {
  const options = useFilterOptions(field);
  const value = useMemo(() => toListFilterValue(field.value).map(String), [field.value]);
  return useTreePicker({
    options, value, expand: true, loading: !!optionsLoadingOf(field),
    onChange: (next) => {
      field.onChange(next);
      field.apply?.();
    },
  });
}

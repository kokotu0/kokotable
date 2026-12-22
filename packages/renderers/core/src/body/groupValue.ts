import type { ReactNode } from "react";
import { flexRender, type Column, type RowData } from "@tanstack/react-table";
import type {
  AggregateResult, AggregateValues, AggregationDef, AggregationId,
} from "../../../../core/src/grouping/aggregate";
import { aggregations as defaultAggregations, isBuiltinAggregation } from "../../../../core/src/grouping/aggregate";
import type { OptionLabels } from "../../../../core/src/columns/optionLabels";
import { localizeOptions } from "../../../../core/src/columns/optionLabels";
import { aggRenderOf } from "../../../../core/src/columns/presets/composite";
import { aggregationOf, columnDataType, columnValueKind, selectOptionsOf } from "../../../../core/src/columns/read";
import type { Registry } from "../../../../core/src/registry";
import type { GroupTreeNode } from "../../../../core/src/grouping/grouping";
import { groupColumnLabel } from "./columns";

/** depth 1단계당 들여쓰기 (MUI spacing 단위 — 8px). 그룹값 셀과 집계 셀에 같이 적용한다 */
export const GROUP_DEPTH_INDENT = 2;

/** 카테고리형(enum/select/text) — 개수·고유 개수 외의 집계는 뜻이 없다
 * @param column - 대상 열.
 */
export function isCategoricalColumn<T extends RowData>(column: Column<T, unknown>): boolean {
  // 선언되지 않은 dataType 은 "범주형" 으로 단정하지 않는다 — 서버 집계를 잘라내면 안 된다
  if ((column.columnDef.meta as { dataType?: unknown } | undefined)?.dataType === undefined) return false;
  const dataType = columnValueKind(column.columnDef);
  return dataType === "enum" || dataType === "text";
}

function isBooleanColumn<T extends RowData>(column: Column<T, unknown>): boolean {
  return columnDataType(column.columnDef) === "boolean";
}

/**
 * 그룹값 라벨 — `node.label`(코어가 `selectOptions` 로 해석, `optionLabels` 로 코어 문구를 바꿈) → 컬럼 `cell` 렌더러 → 문자열.
 *
 * `cell` 렌더러는 TanStack 셀 컨텍스트를 기대하므로 최소한의 모조 컨텍스트로 부른다 —
 * `row.original` 에는 현재 값과 조상 그룹 값을 넣어 상위 필드를 참조하는 렌더러도 동작한다.
 * 렌더러가 던지면 문자열로 물러선다.
 *
 * @param node - 대상 그룹 노드.
 * @param column - 대상 열.
 * @param optionLabels - 전체·빈 값·참/거짓 선택지의 표시 문구.
 */
export function resolveGroupValue<T extends RowData>(
  node: GroupTreeNode<T>,
  column: Column<T, unknown> | undefined,
  optionLabels?: Partial<OptionLabels> & { emptyOption?: string },
): ReactNode {
  const value = node.groupValue;
  if (node.label !== undefined && node.label !== null && node.label !== "") {
    // 코어가 써넣은 선택지("참"·"거짓")는 정의를 만들 때의 기본 문구라 Provider 문구로 다시 찾는다
    const builtin = optionLabels && column
      ? localizeOptions(selectOptionsOf(column.columnDef), optionLabels)?.find((o) => o.labelKey && o.value === String(value))
      : undefined;
    return builtin?.label ?? node.label;
  }
  if (value === null || value === undefined || value === "") return optionLabels?.emptyOption ?? "(비어 있음)";
  const cellDef = column?.columnDef.cell;
  if (column && typeof cellDef === "function") {
    try {
      const original = Object.fromEntries(node.path.map((step) => [step.key, step.value]));
      original[node.groupKey] = value;
      const ctx = {
        getValue: () => value,
        renderValue: () => value,
        row: { original, index: 0, id: `group:${node.groupKey}` },
        column,
        cell: undefined,
        table: undefined,
      };
      const rendered = flexRender(cellDef, ctx as never);
      if (rendered !== null && rendered !== undefined && rendered !== "") return rendered;
    } catch {
      // 렌더러가 행 인스턴스를 요구하는 경우 — 문자열로 물러선다
    }
  }
  return String(value);
}

/** `aggRender`(`composite`, `aggRenderOf`) 가 받는 값 */
export interface AggRenderProps {
  /** 선택된(또는 첫) 함수의 값 */
  value: unknown;
  /** 대상 열의 ID. */
  columnId: string;
  /** 이 그룹 노드의 집계 전체 (`node.aggregates`) */
  allAggregates: AggregateResult;
}

/**
 * 합성 집계 렌더러 — 코어 `AggRenderFn` 을 렌더러가 실제로 부르는 모양으로 좁힌 것.
 * 코어는 `column` 을 `unknown` 으로 두지만 렌더러는 TanStack `Column` 을 넘긴다. `(values, column)` 규약이고,
 * `allAggregates` 로 그룹 노드의 집계 전체를 볼 수 있다.
 */
export type AggRender<T extends RowData> = (values: AggRenderProps, column: Column<T, unknown>) => ReactNode;

/** `resolveAggregateCell` 의 인자 — 그릴 컬럼·그룹 노드·컬럼별 선택된 집계 함수를 받는다. */
export interface ResolveAggregateCellOptions<T extends RowData> {
  /** 대상 열. */
  column: Column<T, unknown>;
  /** 대상 그룹 노드. */
  node: GroupTreeNode<T>;
  /** 컬럼별 선택된 함수 */
  selection: Record<string, AggregationId>;
  /** 없으면 칩은 읽기 전용 (메서드 시그니처 — `(id, fn: AggFnKey) => void` 처럼 좁은 콜백도 받는다) */
  onSelect?(columnId: string, fn: AggregationId): void;
  /**
   * 집계 레지스트리 — boolean/카테고리형 컬럼에서 뜻 있는 함수를 고를 때 본다.
   * 미지정 시 전역 `aggregations`.
   */
  registry?: Registry<AggregationDef>;
}

/**
 * 그룹 행 집계 칸의 내용 — 칸이 무엇을 그릴지. 그릴 것이 없으면 `resolveAggregateCell` 이 `null` 을 돌려준다.
 * - `custom` — 컬럼의 `aggRender` 가 그린 것(`content`)을 그대로.
 * - `chip` — 집계 칩: 고른 함수 · 값 · 고를 수 있는 함수 목록 · 바꾸기(둘 이상이고 `onSelect` 가 있을 때만).
 */
export type AggregateCellModel =
  | { kind: "custom"; content: ReactNode }
  | {
    kind: "chip";
    /** 지금 보이는 집계 함수. */
    aggFn: AggregationId;
    /** 그 함수의 값 — 숫자·글자가 아니면 글자로 바꾼 것. */
    value: number | string;
    /** 값이 있는 함수 목록 — 칩을 눌러 고르는 후보. */
    options: AggregationId[];
    /** 칩의 접근명에 쓰는 열 이름. */
    columnLabel: string;
    /** 함수 바꾸기 — 고를 것이 없거나 `onSelect` 가 없으면 `undefined`. */
    onChangeAggFn?: (fn: AggregationId) => void;
  };

/**
 * 집계 셀 내용 모델. 그릴 것이 없으면 `null`.
 *
 * 우선순위: `aggRenderOf(column)` → 카테고리형은 `count`·`count_distinct` + 사용자 집계(`applies` 참)만, boolean 은
 * `applies("boolean")` 인 것만 (내장: `count_true`·`count`·`count_distinct`·`ratio`) → 칩
 * (선택된 함수 = `selection[columnId]`, 없으면 첫 값. 함수가 둘 이상이면 칩을 눌러 바꾼다).
 * 대상은 `aggregationOf(column).enabled` / `aggRenderOf(column)` 이 있거나 `node.aggregates[columnId]` 가 있는 컬럼뿐이다.
 *
 * @param options - 컬럼 · 노드 · 선택 · 레지스트리.
 */
export function resolveAggregateCell<T extends RowData>({
  column, node, selection, onSelect, registry: givenRegistry,
}: ResolveAggregateCellOptions<T>): AggregateCellModel | null {
  const registry = givenRegistry ?? defaultAggregations;
  const aggRender = aggRenderOf(column.columnDef);
  const allAggregates = node.aggregates ?? {};
  let perColumn = allAggregates[column.id];
  if (!aggregationOf(column.columnDef).enabled && !aggRender && !perColumn) return null;

  const presentFns = (source: AggregateValues | undefined): AggregationId[] =>
    source ? Object.keys(source).filter((fn) => source[fn] !== null && source[fn] !== undefined) : [];

  if (aggRender) {
    const fns = presentFns(perColumn);
    const value = fns.length > 0 ? perColumn![fns[0]!] : undefined;
    const render = aggRender as unknown as AggRender<T>;
    const rendered = render({ value, columnId: column.id, allAggregates }, column);
    return rendered === null || rendered === undefined ? null : { kind: "custom", content: rendered };
  }

  if (!perColumn) return null;

  const dataType = columnDataType(column.columnDef);
  const keep = (fn: AggregationId): boolean => {
    if (isCategoricalColumn(column)) {
      // 내장은 개수·고유 개수만 (최빈값 등은 그룹 행에 길게 찍히므로 뺀다); 사용자 집계는 `applies` 를 따른다.
      // 설정 팝오버가 내놓는 후보와 같아야 한다 — 고를 수 있는데 렌더러가 버리면 셀이 빈다
      if (fn === "count" || fn === "count_distinct") return true;
      if (isBuiltinAggregation(fn)) return false;
      return !!registry.get(fn)?.applies(dataType);
    }
    if (isBooleanColumn(column)) return !!registry.get(fn)?.applies(dataType);
    return true;
  };
  if (isCategoricalColumn(column) || isBooleanColumn(column)) {
    const kept: AggregateValues = {};
    for (const fn of Object.keys(perColumn)) if (keep(fn) && perColumn[fn] !== undefined) kept[fn] = perColumn[fn];
    perColumn = kept;
  }

  const available = presentFns(perColumn);
  if (available.length === 0) return null;

  const chosen = selection[column.id];
  const selected = chosen && available.includes(chosen) ? chosen : available[0]!;
  const toggleable = available.length > 1 && !!onSelect;
  const value = perColumn[selected];

  return {
    kind: "chip",
    aggFn: selected,
    value: typeof value === "number" || typeof value === "string" ? value : String(value),
    options: available,
    columnLabel: groupColumnLabel(column),
    onChangeAggFn: toggleable ? (fn) => onSelect!(column.id, fn) : undefined,
  };
}

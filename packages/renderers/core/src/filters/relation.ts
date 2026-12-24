'use client';
import { splitCascadePath } from "../../../../core/src/filters/kinds/cascade";
import { useEffect, useReducer, useState } from "react";
import {
  isValuelessConditionOperator,
  newRelationCondition,
  relationColumnsOf,
  relationConditionDefaultValue,
  relationConditionOperators,
  relationOptionsOf,
} from "../../../../core/src/columns/relation";
import { isOptionsLoading, loadedItemsOf, startOptionsLoad, subscribeOptionsLoad } from "../../../../core/src/columns/options";
import { isLoadedOptions, type LoadedOptions } from "../../../../core/src/columns/props";
import type { RelationField } from "../../../../core/src/columns/defineColumns";
import { DEFAULT_DESCRIBE_LABELS, describeScalar } from "../../../../core/src/filters/describe";
import type { FilterField } from "../../../../core/src/columnFilters/filter";
import type { RelationConditionOperator, RelationInnerOption } from "../../../../core/src/columns/relation";
import type { RelationCondition, RelationFilterValue } from "../../../../core/src/filters/relation";
import type { KokoTableLabels, KokoUiLabels } from "../labels";
import { useTableLabels } from "../provider";
import { slotClass } from "../slots";
import { filterFieldName } from "./filterInput";

const emptyValue: RelationFilterValue = { groups: [] };

/** 편집용 복사 — 커밋된 값을 건드리지 않도록 그룹·조건 배열까지 새로 만든다 */
function copyForEditing(value: RelationFilterValue): RelationFilterValue {
  return { groups: value.groups.map((group) => ({ conditions: [...(group.conditions ?? [])] })) };
}

/**
 * 값으로 나갈 그룹만 남긴다 — **조건이 없는 그룹은 뺀다.**
 *
 * 빈 그룹은 편집 중에만 뜻이 있는 중간 상태다. 값에 실리면 `matchRelation` 의 "빈 그룹은 항상 참" 규칙에 걸려,
 * `hasAny`(그룹 간 OR)에서는 자식이 있는 모든 행이 통과해 필터가 조용히 풀린다. 서버로도 같은 모양이 나간다.
 *
 * @param value - 편집 중인 값.
 */
export function committedRelationValue(value: RelationFilterValue): RelationFilterValue | undefined {
  const groups = value.groups.filter((group) => (group.conditions ?? []).length > 0);
  return groups.length > 0 ? { groups } : undefined;
}

/**
 * 관계 조건 연산자의 문구 — 공용 연산자는 `labels.operators` 를 그대로 읽는다.
 * @param labels - 문구 묶음.
 * @param operator - 조건 연산자.
 */
export function relationOperatorLabel(labels: KokoTableLabels, operator: RelationConditionOperator): string {
  switch (operator) {
    // 계약 이름 `…OrEqual` 도 공용 연산자 `…OrEqualTo` 의 문구로 읽는다
    case "greaterThanOrEqual": return labels.operators.greaterThanOrEqualTo ?? operator;
    case "lessThanOrEqual": return labels.operators.lessThanOrEqualTo ?? operator;
    // 공용 연산자 표에 없는 둘 — `labels.ui` 에 따로 있다
    case "isNull": return labels.ui.relationIsNull;
    case "isNotNull": return labels.ui.relationIsNotNull;
    default: return labels.operators[operator] ?? operator;
  }
}

/** 하위 컬럼의 `load(fn)` */
const loaderOf = (column?: RelationField) => (isLoadedOptions(column?.options) ? column.options as LoadedOptions<RelationInnerOption> : undefined);

// `load(fn)` 마다 제 함수 — 나무 칸은 받은 목록을 이 함수로 기억하므로, 같은 fn 으로 새로 만든 `load` 는 다시 부른다
const treeLoads = new WeakMap<LoadedOptions<RelationInnerOption>, NonNullable<RelationValueInput["load"]>>();
function treeLoadOf(loader: LoadedOptions<RelationInnerOption>) {
  let run = treeLoads.get(loader);
  if (!run) treeLoads.set(loader, (run = async () => [...await loader.load()]));
  return run;
}

const isPickable = (column: RelationField, value: unknown) => relationOptionsOf(column).some((option) => String(option.value) === value);

/**
 * 조건 한 줄 요약 — "옵션명 포함 샤워".
 * @param condition - 조건.
 * @param columns - 하위 컬럼.
 * @param operatorLabel - 연산자 문구.
 * @param valueLabels - 값 문구(없음 · 예 · 아니오).
 */
export function describeRelationCondition(
  condition: RelationCondition,
  columns: readonly RelationField[],
  operatorLabel: (operator: RelationConditionOperator) => string,
  valueLabels: Pick<KokoUiLabels, "valueNone" | "valueYes" | "valueNo">,
): string {
  const column = columns.find((c) => c.key === condition.column);
  const head = `${column?.header ?? condition.column} ${operatorLabel(condition.operator)}`;
  if (isValuelessConditionOperator(condition.operator)) return head;
  const labels = { ...DEFAULT_DESCRIBE_LABELS, empty: valueLabels.valueNone, yes: valueLabels.valueYes, no: valueLabels.valueNo };
  if (column?.type === "tree") {
    // 경로 값은 단계 라벨을 이어 보인다("식품 › 사과")
    const labelOf = (segment: string) => relationOptionsOf(column).find((option) => String(option.value) === segment)?.label ?? segment;
    const paths = (Array.isArray(condition.value) ? condition.value : [condition.value]).map((path) => splitCascadePath(String(path)).map(labelOf).join(" › "));
    return `${head} ${paths.length ? paths.join(", ") : labels.empty}`;
  }
  const options = relationOptionsOf(column).map((option) => ({ value: String(option.value), label: option.label }));
  return `${head} ${describeScalar(condition.value, { options, labels })}`;
}

/** 관계 조건 값 칸의 모양 — 하위 컬럼 `type` 이 정한다. 값 없는 연산자면 `none`. */
export interface RelationValueInput {
  /** 칸 모양. */
  type: "none" | "number" | "boolean" | "select" | "text" | "tree";
  /** 칸에 보일 값(글자). 불리언은 `"true"` / `"false"`. */
  value: string;
  /** 선택지 — `boolean` 은 예/아니오, `select` 는 하위 컬럼 선택지, `tree` 는 `parent` 로 이어진 나무 선택지. */
  options: Array<{ value: string; label: string; parent?: string }>;
  /** `tree` 칸의 고른 경로 목록. */
  paths?: string[];
  /** `tree` 칸의 선택지를 불러오는 함수(하위 컬럼의 `load(fn)`) — 있으면 `options` 대신. */
  load?: () => Promise<Array<{ value: string | number; label: string; parent?: string | number }>>;
  /** 칸 글자 → 조건 값. */
  parse: (raw: string) => RelationCondition["value"];
  /** 글자 칸의 자리표시. */
  placeholder: string;
}

/**
 * 조건 값 칸의 모양과 값 변환 — 숫자 · 예/아니오 · 선택 · 글자.
 * @param column - 하위 컬럼.
 * @param condition - 조건.
 * @param ui - UI 문구.
 */
export function relationValueInput(
  column: RelationField | undefined, condition: RelationCondition, ui: KokoUiLabels,
): RelationValueInput {
  const base = { options: [] as Array<{ value: string; label: string }>, placeholder: ui.valuePlaceholder };
  if (isValuelessConditionOperator(condition.operator)) return { ...base, type: "none", value: "", parse: () => condition.value };
  if (column?.type === "number") {
    return {
      ...base, type: "number",
      value: condition.value === "" || condition.value == null ? "" : String(condition.value),
      parse: (raw) => (raw === "" ? "" : Number(raw)),
    };
  }
  if (column?.type === "boolean") {
    return {
      ...base, type: "boolean",
      value: condition.value === false || condition.value === "false" ? "false" : "true",
      options: [{ value: "true", label: ui.valueYes }, { value: "false", label: ui.valueNo }],
      parse: (raw) => raw === "true",
    };
  }
  if (column?.type === "tree") {
    const loader = loaderOf(column);
    return {
      ...base, type: "tree", value: "",
      paths: (Array.isArray(condition.value) ? condition.value : []).map(String),
      ...(loader ? { load: treeLoadOf(loader) } : {}),
      options: relationOptionsOf(column).map((option) => ({
        value: String(option.value), label: option.label,
        ...(option.parent != null ? { parent: String(option.parent) } : {}),
      })),
      parse: (raw) => condition.value ?? raw,
    };
  }
  if (column?.type === "select") {
    const value = String(condition.value ?? "");
    const options = relationOptionsOf(column);
    const loading = isOptionsLoading(loaderOf(column));
    return {
      ...base, type: "select", value,
      options: [
        // 아직 고르지 않았거나 라벨을 못 받은 값의 자리 — 없으면 칸이 비거나 브라우저가 첫 선택지를 고른 것처럼 보인다
        ...((value === "" || loading) && !isPickable(column, value) ? [{ value, label: loading ? ui.optionsLoading : ui.selectPlaceholder }] : []),
        ...options.map((option) => ({ value: String(option.value), label: option.label })),
      ],
      parse: (raw) => options.find((option) => String(option.value) === raw)?.value ?? raw,
    };
  }
  return { ...base, type: "text", value: String(condition.value ?? ""), parse: (raw) => raw };
}

/** `useRelationFilter` 의 결과 — 요약 한 줄 + 팝오버 편집기(그룹 · 조건)의 상태와 동작. */
export interface UseRelationFilterReturn {
  /** 하위 컬럼. */
  innerColumns: readonly RelationField[];
  /** 구조 연산자(`hasChild` · `hasNotChild`)인가 — 그때는 편집기가 없고 요약만 그린다. */
  structural: boolean;
  /** 화면에 그릴 값 — 편집 중이면 편집 상태(빈 그룹 포함), 아니면 커밋된 값. */
  value: RelationFilterValue;
  /** 모든 그룹의 조건을 편 목록. */
  conditions: RelationCondition[];
  /** 걸린 조건이 있는가. */
  hasConditions: boolean;
  /** 요약 한 줄 — 첫 조건 + "외 N개", 구조 연산자면 그 문구. */
  summary: string;
  /** 요약 칸 자리표시 — 구조 연산자면 undefined. */
  placeholder: string | undefined;
  /** 요약 칸 · 편집 단추의 접근성 이름. */
  editLabel: string;
  /** 지우기 단추의 접근성 이름. */
  clearLabel: string;
  /** 편집기 팝오버의 기준 요소 — 닫혀 있으면 null. */
  anchor: HTMLElement | null;
  /** 편집기가 열려 있는가. */
  isOpen: boolean;
  /** 편집기를 연다 — 커밋된 값을 복사해 편집을 시작한다. */
  openEditor: (anchor: HTMLElement | null) => void;
  /** 편집기를 닫는다 — 편집 상태를 버린다(값은 이미 커밋돼 있다). */
  closeEditor: () => void;
  /** 조건을 모두 지우고 바로 조회한다. */
  clear: () => void;
  /** 하위 컬럼 찾기. */
  columnOf: (key: string) => RelationField | undefined;
  /** 조건 연산자 문구. */
  operatorLabel: (operator: RelationConditionOperator) => string;
  /** 하위 컬럼이 허용하는 조건 연산자. */
  operatorsFor: (column?: RelationField) => readonly RelationConditionOperator[];
  /** 조건의 값 칸 모양. */
  valueInputFor: (condition: RelationCondition) => RelationValueInput;
  /** 조건 하나를 고친다. */
  update: (groupIndex: number, conditionIndex: number, patch: Partial<RelationCondition>) => void;
  /** 하위 컬럼을 바꾼다 — 연산자 · 값은 그 타입의 기본으로 되돌린다. */
  changeColumn: (groupIndex: number, conditionIndex: number, key: string) => void;
  /** 연산자를 바꾼다 — 값 있는 ↔ 없는 연산자를 오갈 때만 값을 손본다. */
  changeOperator: (groupIndex: number, conditionIndex: number, condition: RelationCondition, operator: RelationConditionOperator) => void;
  /** 조건 값을 바꾼다. */
  changeValue: (groupIndex: number, conditionIndex: number, value: RelationCondition["value"]) => void;
  /** 조건을 뺀다(그룹은 남는다). */
  removeCondition: (groupIndex: number, conditionIndex: number) => void;
  /** 그룹에 조건을 더한다. */
  addCondition: (groupIndex: number) => void;
  /** 그룹을 뺀다. */
  removeGroup: (groupIndex: number) => void;
  /** 조건 하나를 가진 그룹을 더한다. */
  addGroup: () => void;
  /** 편집기 안 문구 — 하위 컬럼 · 연산자 · 값 칸의 접근성 이름, 조건 · 그룹 더하기 · 빼기, 완료. */
  texts: {
    childColumn: string; operator: string; value: string;
    removeCondition: string; addCondition: string; removeGroup: string; addGroup: string; done: string;
  };
  /** 입력 자리 class (`koko-filter-input`). */
  className: string;
  /** 편집기 팝오버 자리 class (`koko-filter-popover`). */
  popoverClassName: string;
}

/**
 * 관계(1:N) 필터의 상태 — 자식 행 조건을 그룹으로 쌓는다(그룹 안은 AND, 그룹 사이는 `hasAny` OR · `hasAll` AND).
 *
 * 필터 값(서버로 나갈 것)과 편집 상태(그룹 틀만 만들어 둔 것)를 갈라, **조건이 없는 그룹**이라는 중간 상태가
 * 편집 중에 존재할 수 있게 한다 — 값만 쓰면 마지막 조건을 지우는 순간 그룹이 빠져 편집을 이어갈 수 없다.
 *
 * @param field - 필터 필드.
 */
export function useRelationFilter(field: FilterField): UseRelationFilterReturn {
  const labels = useTableLabels();
  const operatorLabel = (operator: RelationConditionOperator) => relationOperatorLabel(labels, operator);
  const declared = relationColumnsOf(field);
  const innerColumns = declared ?? [];
  // 값 없는 연산자(hasChild)로 바꾸면 값 자리에 `true` 가 들어온다 — 그룹 모양일 때만 읽는다
  const raw = field.value as RelationFilterValue | undefined;
  const committed = raw && Array.isArray(raw.groups) ? raw : emptyValue;
  const structural = field.operator === "hasChild" || field.operator === "hasNotChild";
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [editing, setEditing] = useState<RelationFilterValue | null>(null);
  const value = editing ?? committed;

  // 고르기 칸의 `load(fn)` 은 편집기를 열 때 부른다 — 받아 둔 목록이 있으면 다시 부르지 않는다
  const isOpen = !!anchor;
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (!isOpen) return;
    const loaders = (declared ?? []).flatMap((column) => (column.type === "select" ? loaderOf(column) ?? [] : []));
    const stops = loaders.map((loader) => subscribeOptionsLoad(loader, redraw));
    for (const loader of loaders) if (!loadedItemsOf(loader)) startOptionsLoad(loader);
    return () => { for (const stop of stops) stop(); };
  }, [isOpen, declared]);

  const columnOf = (key: string) => innerColumns.find((column) => column.key === key);
  const conditions = value.groups.flatMap((group) => group.conditions ?? []);

  const summary = structural
    ? (field.operator === "hasChild" ? labels.ui.relationHasChild : labels.ui.relationHasNotChild)
    : conditions.length === 0
      ? ""
      : describeRelationCondition(conditions[0]!, innerColumns, operatorLabel, labels.ui)
        + (conditions.length > 1 ? ` ${labels.ui.summaryMore(conditions.length - 1)}` : "");

  // 편집 상태를 갱신하고 유효한 그룹만 값으로 커밋한다 — 화면은 편집 상태를 그리므로 빈 그룹도 남는다
  const change = (next: RelationFilterValue) => {
    setEditing(next);
    // 입력 중인 빈 칸은 편집기에만 남긴다. 선택지에서는 빈 문자열도 식별자일 수 있다.
    const groups = next.groups.map(group => ({
      conditions: group.conditions.filter(condition => {
        if (isValuelessConditionOperator(condition.operator)) return true;
        const column = columnOf(condition.column);
        const type = column?.type;
        if (type === "boolean") return true;
        if (type === "select") return condition.value !== "" || isPickable(column!, "");
        if (Array.isArray(condition.value)) return condition.value.length > 0;
        if (typeof condition.value === "string") return condition.value.trim() !== "";
        return type !== "number" || typeof condition.value !== "number" || Number.isFinite(condition.value);
      }),
    }));
    field.onChange(committedRelationValue({ groups }));
  };

  const update = (groupIndex: number, conditionIndex: number, patch: Partial<RelationCondition>) => {
    const groups = value.groups.map((group, gi) =>
      gi !== groupIndex
        ? group
        : {
            conditions: group.conditions.map((condition, ci) =>
              ci !== conditionIndex ? condition : { ...condition, ...patch },
            ),
          },
    );
    change({ groups });
  };

  return {
    innerColumns,
    structural,
    value,
    conditions,
    hasConditions: conditions.length > 0,
    summary,
    placeholder: structural ? undefined : labels.ui.noCondition,
    editLabel: `${filterFieldName(field)} ${labels.ui.compactFilterEdit}`,
    clearLabel: `${filterFieldName(field)} ${labels.ui.compactFilterClear}`,
    anchor,
    isOpen,
    openEditor: (el) => {
      // 열 때 커밋된 값을 복사한다 — 닫았다 열면 커밋된 것만 보인다
      setEditing(copyForEditing(committed));
      setAnchor(el);
    },
    closeEditor: () => { setAnchor(null); setEditing(null); },
    clear: () => {
      setEditing(null);
      field.onChange(undefined);
      field.apply?.();
    },
    columnOf,
    operatorLabel,
    operatorsFor: relationConditionOperators,
    valueInputFor: (condition) => relationValueInput(columnOf(condition.column), condition, labels.ui),
    update,
    // 하위 컬럼을 바꾸면 연산자·값을 그 타입의 기본으로 되돌린다 — 남겨 두면 타입에 없는 조건이 그대로 실린다
    changeColumn: (groupIndex, conditionIndex, key) => update(groupIndex, conditionIndex, newRelationCondition(columnOf(key))),
    changeOperator: (groupIndex, conditionIndex, condition, operator) => {
      const patch: Partial<RelationCondition> = { operator };
      if (isValuelessConditionOperator(operator) || isValuelessConditionOperator(condition.operator)) {
        patch.value = relationConditionDefaultValue(columnOf(condition.column), operator);
      }
      update(groupIndex, conditionIndex, patch);
    },
    changeValue: (groupIndex, conditionIndex, next) => update(groupIndex, conditionIndex, { value: next }),
    removeCondition: (groupIndex, conditionIndex) =>
      change({
        groups: value.groups.map((g, gi) =>
          gi !== groupIndex ? g : { conditions: g.conditions.filter((_, ci) => ci !== conditionIndex) },
        ),
      }),
    addCondition: (groupIndex) =>
      change({
        groups: value.groups.map((g, gi) =>
          gi !== groupIndex ? g : { conditions: [...g.conditions, newRelationCondition(innerColumns[0])] },
        ),
      }),
    // 빈 그룹을 없앨 길이 없으면 "조건 없는 중간 상태" 가 덫이 된다
    removeGroup: (groupIndex) => change({ groups: value.groups.filter((_, gi) => gi !== groupIndex) }),
    addGroup: () => change({ groups: [...value.groups, { conditions: [newRelationCondition(innerColumns[0])] }] }),
    texts: {
      childColumn: labels.ui.relationChildColumn,
      operator: labels.ui.relationOperator,
      value: labels.ui.relationValue,
      removeCondition: labels.ui.relationRemoveCondition,
      addCondition: labels.ui.relationAddCondition,
      removeGroup: labels.ui.relationRemoveGroup,
      addGroup: labels.ui.relationAddGroup,
      done: labels.ui.compactFilterDone,
    },
    className: slotClass("filterInput"),
    popoverClassName: slotClass("filterPopover"),
  };
}

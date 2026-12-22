'use client';
import {
  useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject,
} from "react";
import type { RowData } from "@tanstack/react-table";
import type { FilterOperator } from "../../../../core/src/filters/operators";
import { useTableLabels } from "../provider";
import type { KokoUiLabels } from "../labels";
import {
  TEMPLATE_FIELD_PATTERN, describeExpression, localizeExpressionValidation, validateExpression,
  type ExpressionValidation, type VirtualColumnField, type VirtualColumnType,
} from "../formulaColumns/expression";
import type {
  UseVirtualColumnsReturn, VirtualColumn, VirtualColumnInput,
} from "../formulaColumns/useVirtualColumns";

// ── 수식 세그먼트 ──

/** 수식 편집기의 한 조각 — 필드 칩 또는 글자(연산자 · 숫자). */
export type ExpressionSegment =
  | { type: "field"; key: string; header: string }
  | { type: "text"; value: string };

/**
 * 수식 문자열 → 조각. `{key}` 는 필드 칩, 필드 목록에 있는 맨 식별자도 칩으로 올린다. 나머지는 글자다.
 * @param expr - 수식.
 * @param fields - 칩으로 올릴 필드.
 */
export function parseExpressionSegments(expr: string, fields: ReadonlyArray<VirtualColumnField>): ExpressionSegment[] {
  if (!expr) return [];
  const byKey = new Map(fields.map((f) => [f.key, f.header] as const));
  const segments: ExpressionSegment[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = segments[segments.length - 1];
    if (last && last.type === "text") last.value += value;
    else segments.push({ type: "text", value });
  };
  const bare = [...byKey.keys()].sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(
    `${TEMPLATE_FIELD_PATTERN.source}${bare.length > 0 ? `|(?<![\\w.])(${bare.join("|")})(?![\\w.])` : ""}`,
    "g",
  );
  let cursor = 0;
  for (const match of expr.matchAll(pattern)) {
    pushText(expr.slice(cursor, match.index));
    const key = match[1] ?? match[2]!;
    segments.push({ type: "field", key, header: byKey.get(key) ?? key });
    cursor = match.index + match[0].length;
  }
  pushText(expr.slice(cursor));
  return segments;
}

/**
 * 조각 → 수식. 필드는 늘 `{key}` 로 적는다 (서버가 정규화한다).
 * @param segments - 조각.
 * @param pending - 아직 조각이 되지 않은 입력 글자.
 */
export function segmentsToExpression(segments: ReadonlyArray<ExpressionSegment>, pending = ""): string {
  const all: ReadonlyArray<ExpressionSegment> = pending ? [...segments, { type: "text", value: pending }] : segments;
  return all.map((s) => (s.type === "field" ? `{${s.key}}` : s.value)).join("");
}

/** 수식 연산자 단추 — 보일 글자 · 넣을 글자 · 툴팁 문구 키. */
export const VIRTUAL_COLUMN_OPERATORS = [
  { label: "+", value: " + ", tooltip: "virtualColumnOpAdd" },
  { label: "-", value: " - ", tooltip: "virtualColumnOpSubtract" },
  { label: "*", value: " * ", tooltip: "virtualColumnOpMultiply" },
  { label: "/", value: " / ", tooltip: "virtualColumnOpDivide" },
  { label: "(", value: "(", tooltip: "virtualColumnOpOpenParen" },
  { label: ")", value: ")", tooltip: "virtualColumnOpCloseParen" },
] as const satisfies ReadonlyArray<{ label: string; value: string; tooltip: keyof KokoUiLabels }>;

const TYPE_OPTIONS: Array<{ value: VirtualColumnType; label: keyof KokoUiLabels & `virtualColumnType${string}` }> = [
  { value: "number", label: "virtualColumnTypeNumber" },
  { value: "string", label: "virtualColumnTypeString" },
  { value: "boolean", label: "virtualColumnTypeBoolean" },
];

const TYPE_LABELS = {
  number: "virtualColumnTypeNumber",
  string: "virtualColumnTypeString",
  boolean: "virtualColumnTypeBoolean",
} as const satisfies Record<VirtualColumnType, keyof KokoUiLabels>;

// ── 추가 · 편집 다이얼로그 ──

/** `useVirtualColumnDialog` 의 입력 — `VirtualColumnDialog` 의 props 와 같다. */
export interface UseVirtualColumnDialogOptions {
  /** 열려 있나 — 열릴 때마다 입력을 처음 값으로 되돌린다. */
  open: boolean;
  /** 닫기를 요청한다 — 저장에 성공해도 부른다. */
  onClose: () => void;
  /** 저장. 실패(`ok: false`)를 돌려주면 닫지 않고 그 문구를 보인다 — `useVirtualColumns().add/update` 를 그대로 넘긴다. */
  onSubmit: (column: VirtualColumnInput) => ExpressionValidation | { ok: true; slotKey: string } | void;
  /** 편집이면 기존 값. */
  initialValues?: VirtualColumn;
  /** 수식에 쓸 수 있는 필드. */
  fields: ReadonlyArray<VirtualColumnField>;
  /** 저장 전 검사. 없으면 `validateExpression` 만 건다. */
  validate?: (column: VirtualColumnInput) => ExpressionValidation;
}

/** 연산자 단추 하나 — 문구까지 풀었다. */
export interface VirtualColumnOperatorItem {
  /** 단추 글자 (`+`). */
  label: string;
  /** 수식에 넣을 글자 (` + `). */
  value: string;
  /** 툴팁 문구. */
  tooltip: string;
  /** 접근명. */
  ariaLabel: string;
}

/** `useVirtualColumnDialog` 가 돌려주는 것 — 수식 빌더 폼의 상태와 동작. */
export interface UseVirtualColumnDialogReturn {
  /** 편집인가. */
  isEdit: boolean;
  /** 다이얼로그 제목 — "식 열 추가" · "식 열 편집". */
  title: string;
  /** 저장 단추 문구 — "만들기" · "저장". */
  submitLabel: string;
  /** 이름. */
  name: string;
  /** 이름을 바꾼다 (오류를 지운다). */
  setName: (name: string) => void;
  /** 수식 조각(칩 · 글자). */
  segments: ExpressionSegment[];
  /** 아직 조각이 되지 않은 입력 글자. */
  textInput: string;
  /** 입력 글자를 바꾼다 (오류를 지운다). */
  setTextInput: (text: string) => void;
  /** 결과 타입. */
  type: VirtualColumnType;
  /** 결과 타입을 바꾼다 (오류를 지운다). */
  setType: (type: VirtualColumnType) => void;
  /** 결과 타입 선택지. */
  typeOptions: Array<{ value: VirtualColumnType; label: string }>;
  /** 연산자 단추. */
  operators: VirtualColumnOperatorItem[];
  /** 보일 오류(저장을 눌렀을 때 검사 결과) — 없으면 null. */
  error: string | null;
  /** 지금 수식을 바로 검사한 결과 문구 — 입력 중 미리 알릴 때. 비었거나 맞으면 null. */
  liveError: string | null;
  /** 지금 수식 (`{key}` 꼴). */
  expr: string;
  /** 미리보기 — 필드를 헤더로 바꾼 수식. 비었으면 "". */
  preview: string;
  /** 수식 입력 아래 안내 문구 — 문자열 타입이면 템플릿 안내. */
  hint: string;
  /** 저장할 수 있나 — 이름과 수식이 있다. */
  canSubmit: boolean;
  /** 필드 칩을 넣는다 (입력 중 글자를 먼저 조각으로). */
  addField: (field: VirtualColumnField) => void;
  /** 연산자를 넣는다. */
  addOperator: (value: string) => void;
  /** 조각 하나를 뺀다. */
  removeSegment: (index: number) => void;
  /** 저장 — 검사에 걸리면 오류를 보이고 닫지 않는다. */
  submit: () => void;
  /** 폼을 처음 값으로 되돌린다. */
  reset: () => void;
  /** 수식 입력 칸 키 처리 — 빈 칸 Backspace 는 마지막 조각을 되돌리고, Enter 는 저장. */
  onInputKeyDown: (event: { key: string; preventDefault: () => void; nativeEvent?: { isComposing?: boolean }; keyCode?: number }) => void;
  /** 수식 입력 칸 ref — 칩 · 연산자를 넣은 뒤 다시 포커스한다. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** 수식 입력 칸에 포커스. */
  focusInput: () => void;
  /** 문구 (이름 · 수식 · 미리보기 · 필드 · 연산자 · 타입 · 취소 · 닫기). */
  labels: {
    name: string; namePlaceholder: string; nameInput: string; formula: string; formulaInput: string;
    formulaPlaceholder: string; preview: string; operators: string; fields: string; resultType: string;
    cancel: string; close: string;
  };
}

/**
 * 식 열 추가 · 편집 다이얼로그의 폼 — 이름 · 칩 기반 수식 · 연산자 · 필드 · 타입과 검사 · 저장.
 *
 * 저장할 때 `validate`(없으면 `validateExpression`)로 검사하고 오류 문구는 Provider 문구(`virtualColumnExpressionError`)로 바꾼다.
 * @param options - 열림 · 처음 값 · 필드 · 저장 콜백.
 */
export function useVirtualColumnDialog(options: UseVirtualColumnDialogOptions): UseVirtualColumnDialogReturn {
  const { open, onClose, onSubmit, initialValues, fields, validate } = options;
  const ui = useTableLabels().ui;
  const [name, setNameState] = useState("");
  const [segments, setSegments] = useState<ExpressionSegment[]>([]);
  const [textInput, setTextState] = useState("");
  const [type, setTypeState] = useState<VirtualColumnType>("number");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setError(null);
    setTextState("");
    if (initialValues) {
      setNameState(initialValues.name);
      setTypeState(initialValues.type);
      setSegments(parseExpressionSegments(initialValues.expr, fields));
    } else {
      setNameState("");
      setTypeState("number");
      setSegments([]);
    }
  }, [initialValues, fields]);

  useEffect(() => {
    if (!open) return;
    reset();
  }, [open, reset]);

  const focusInput = () => inputRef.current?.focus();

  const commitText = () => {
    if (!textInput) return;
    setSegments((prev) => [...prev, { type: "text", value: textInput }]);
    setTextState("");
  };

  const addField = (field: VirtualColumnField) => {
    commitText();
    setSegments((prev) => [...prev, { type: "field", key: field.key, header: field.header }]);
    setError(null);
    focusInput();
  };

  const addOperator = (value: string) => {
    commitText();
    setSegments((prev) => [...prev, { type: "text", value }]);
    setError(null);
    focusInput();
  };

  const removeSegment = (index: number) => {
    setSegments((prev) => prev.filter((_, i) => i !== index));
    focusInput();
  };

  const expr = segmentsToExpression(segments, textInput).trim();
  const canSubmit = name.trim().length > 0 && expr.length > 0;

  const preview = useMemo(() => {
    const all: ExpressionSegment[] = textInput ? [...segments, { type: "text", value: textInput }] : segments;
    return all.map((s) => (s.type === "field" ? s.header : s.value)).join("");
  }, [segments, textInput]);

  const check = (column: VirtualColumnInput) => localizeExpressionValidation(
    validate ? validate(column) : validateExpression(column.expr, { type: column.type, fields }),
    ui.virtualColumnExpressionError,
  );

  const liveError = useMemo(() => {
    if (!expr) return null;
    const result = localizeExpressionValidation(validateExpression(expr, { type, fields }), ui.virtualColumnExpressionError);
    return result.ok ? null : result.message;
  }, [expr, type, fields, ui.virtualColumnExpressionError]);

  const submit = () => {
    if (!canSubmit) return;
    const column: VirtualColumnInput = { name: name.trim(), expr, type };
    const result = check(column);
    if (!result.ok) { setError(result.message); return; }
    const saved = onSubmit(column);
    if (saved && saved.ok === false) { setError(saved.message); return; }
    onClose();
  };

  const onInputKeyDown = (event: { key: string; preventDefault: () => void; nativeEvent?: { isComposing?: boolean }; keyCode?: number }) => {
    if (event.key === "Backspace" && textInput === "" && segments.length > 0) {
      event.preventDefault();
      const last = segments[segments.length - 1]!;
      setSegments((prev) => prev.slice(0, -1));
      if (last.type === "text") setTextState(last.value);
    }
    // 한글 조합을 끝내는 Enter 는 확정일 뿐이다 — 안 거르면 마지막 글자가 빠진 채 제출된다
    if (event.key === "Enter" && !event.nativeEvent?.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      submit();
    }
  };

  const isEdit = !!initialValues;
  return {
    isEdit,
    title: isEdit ? ui.virtualColumnEdit : ui.virtualColumnAdd,
    submitLabel: isEdit ? ui.virtualColumnSave : ui.virtualColumnCreate,
    name,
    setName: (next) => { setNameState(next); setError(null); },
    segments,
    textInput,
    setTextInput: (next) => { setTextState(next); setError(null); },
    type,
    setType: (next) => { setTypeState(next); setError(null); },
    typeOptions: TYPE_OPTIONS.map((option) => ({ value: option.value, label: ui[option.label] })),
    operators: VIRTUAL_COLUMN_OPERATORS.map((op) => ({
      label: op.label, value: op.value, tooltip: ui[op.tooltip], ariaLabel: ui.virtualColumnOperator(op.label),
    })),
    error,
    liveError,
    expr,
    preview,
    hint: type === "string" ? ui.virtualColumnTemplateHint : ui.virtualColumnFormulaHint,
    canSubmit,
    addField,
    addOperator,
    removeSegment,
    submit,
    reset,
    onInputKeyDown,
    inputRef,
    focusInput,
    labels: {
      name: ui.virtualColumnName,
      namePlaceholder: ui.virtualColumnNamePlaceholder,
      nameInput: ui.virtualColumnNameInput,
      formula: ui.virtualColumnFormula,
      formulaInput: ui.virtualColumnFormulaInput,
      formulaPlaceholder: ui.virtualColumnFormulaPlaceholder,
      preview: ui.virtualColumnPreview,
      operators: ui.virtualColumnOperators,
      fields: ui.virtualColumnFields,
      resultType: ui.virtualColumnResultType,
      cancel: ui.cancel,
      close: ui.close,
    },
  };
}

// ── 카드 ──

/** 숫자 식 열 필터 연산자 */
export const VIRTUAL_NUMBER_OPERATORS: ReadonlyArray<{ value: FilterOperator; label: string }> = [
  { value: "greaterThanOrEqualTo", label: ">=" },
  { value: "lessThanOrEqualTo", label: "<=" },
  { value: "equals", label: "=" },
  { value: "greaterThan", label: ">" },
  { value: "lessThan", label: "<" },
];

/** 카드의 필터 입력 — 값 · 연산자와 바꾸는 함수. */
export interface VirtualColumnCardFilter {
  /** 지금 값. */
  value: unknown;
  /** 지금 연산자. */
  operator: FilterOperator;
  /** 값 · 연산자를 바꾼다. */
  onChange: (value: unknown, operator: FilterOperator) => void;
}

/** `useVirtualColumnCard` 의 입력. */
export interface UseVirtualColumnCardOptions {
  /** 카드의 식 열. */
  column: VirtualColumn;
  /** 수식 표시에 쓸 필드 (키 → 헤더). */
  fields?: ReadonlyArray<VirtualColumnField>;
  /** 필터 입력 — 주면 카드 아래에 입력이 붙는다. */
  filter?: VirtualColumnCardFilter;
}

/** `useVirtualColumnCard` 가 돌려주는 것 — 카드에 보일 글과 필터 입력 동작. */
export interface UseVirtualColumnCardReturn {
  /** 수식을 헤더로 풀어 쓴 글. */
  display: string;
  /** 수식 원문 툴팁 — "vc_1: {amount} * 2". */
  exprTooltip: string;
  /** 타입 문구. */
  typeLabel: string;
  /** 필터 입력 꼴 — 숫자면 연산자 + 값, 참/거짓이면 고르기, 아니면 글자. 필터가 없으면 null. */
  filterKind: "number" | "boolean" | "text" | null;
  /** 숫자 연산자 선택지. */
  numberOperators: ReadonlyArray<{ value: FilterOperator; label: string }>;
  /** 참/거짓 고르기의 지금 값 — `"true"` · `"false"` · `""`(전체). */
  booleanValue: "" | "true" | "false";
  /** 글자 · 숫자 입력 칸 값. */
  inputValue: unknown;
  /** 연산자를 바꾼다. */
  setOperator: (operator: FilterOperator) => void;
  /** 숫자 칸 글자를 받는다 — 빈 값 · 숫자 아님은 값 없음. */
  setNumberText: (raw: string) => void;
  /** 참/거짓 고르기를 받는다 — `""` 면 값 없음, 연산자는 늘 equals. */
  setBooleanText: (raw: string) => void;
  /** 글자 칸을 받는다 — 빈 글자는 값 없음. */
  setText: (raw: string) => void;
  /** 문구 — 단추 툴팁 · 접근명 · 자리 표시. */
  labels: {
    edit: string; remove: string; editAria: string; removeAria: string; operatorAria: string; filterAria: string;
    valuePlaceholder: string; textPlaceholder: string; all: string; true: string; false: string;
  };
}

/**
 * 식 열 카드 — 이름 · 수식 요약 · 타입과 (선택) 필터 입력의 값.
 * @param options - 열 · 필드 · 필터.
 */
export function useVirtualColumnCard({ column, fields = [], filter }: UseVirtualColumnCardOptions): UseVirtualColumnCardReturn {
  const ui = useTableLabels().ui;
  const display = fields.length > 0 ? describeExpression(column.expr, fields) : column.expr;
  const raw = filter ? String(filter.value) : "";
  // 쓴 글자를 들고 있는다 — 값(수)만 되돌려 보이면 "0." · "0.0" 이 "0" 으로 지워져 0.05 를 칠 수 없다.
  // 글자가 지금 값과 같은 수일 때만 그 글자를 보인다(밖에서 값을 바꾸면 값을 따른다)
  const [numberText, setNumberTextState] = useState<string | null>(null);
  const typedMatches = numberText !== null && (numberText === ""
    ? filter?.value == null
    : Number.parseFloat(numberText) === filter?.value);
  return {
    display,
    exprTooltip: `${column.slotKey}: ${column.expr}`,
    typeLabel: ui[TYPE_LABELS[column.type]],
    filterKind: !filter ? null : column.type === "number" ? "number" : column.type === "boolean" ? "boolean" : "text",
    numberOperators: VIRTUAL_NUMBER_OPERATORS,
    booleanValue: raw === "true" || raw === "false" ? raw : "",
    inputValue: column.type === "number" && typedMatches ? numberText : filter?.value ?? "",
    setOperator: (operator) => filter?.onChange(filter.value, operator),
    setNumberText: (text) => {
      setNumberTextState(text);
      const parsed = Number.parseFloat(text);
      filter?.onChange(text === "" || Number.isNaN(parsed) ? undefined : parsed, filter.operator);
    },
    // 서버의 참/거짓 필터는 equals 만 받는다 — 글자 칸(contains "true")은 늘 0건이었다
    setBooleanText: (text) => filter?.onChange(text === "" ? undefined : text === "true", "equals"),
    setText: (text) => filter?.onChange(text || undefined, filter.operator),
    labels: {
      edit: ui.virtualColumnEditButton,
      remove: ui.virtualColumnRemoveButton,
      editAria: ui.virtualColumnEditOf(column.name),
      removeAria: ui.virtualColumnRemoveOf(column.name),
      operatorAria: ui.virtualColumnOperatorOf(column.name),
      filterAria: ui.virtualColumnFilterOf(column.name),
      valuePlaceholder: ui.valuePlaceholder,
      textPlaceholder: ui.virtualColumnFilterPlaceholder,
      all: ui.allOption,
      true: ui.booleanTrue,
      false: ui.booleanFalse,
    },
  };
}

// ── 섹션 ──

/** `useVirtualColumnSection` 의 입력. */
export interface UseVirtualColumnSectionOptions<T extends RowData = RowData> {
  /** `useVirtualColumns(search)` 결과. */
  virtualColumns: UseVirtualColumnsReturn<T>;
  /** 수식에 쓸 필드 — 없으면 훅의 `fields`. */
  fields?: ReadonlyArray<VirtualColumnField>;
  /** 카드에 필터 입력을 붙인다 — 값은 검색 초안에 쌓인다. */
  enableFilter?: boolean;
  /** 추가 단추 문구 — 없으면 "식 열 추가". */
  addLabel?: ReactNode;
}

/** 섹션의 카드 하나. */
export interface VirtualColumnSectionCard {
  /** 식 열. */
  column: VirtualColumn;
  /** 편집 다이얼로그를 연다. */
  onEdit: () => void;
  /** 이 열을 뺀다. */
  onRemove: () => void;
  /** 필터 입력 (`enableFilter` 일 때). */
  filter?: VirtualColumnCardFilter;
}

/** `useVirtualColumnSection` 이 돌려주는 것 — 카드 목록 · 추가 단추 · 다이얼로그 상태. */
export interface UseVirtualColumnSectionReturn {
  /** 카드 목록. */
  cards: VirtualColumnSectionCard[];
  /** 수식에 쓸 필드. */
  fields: ReadonlyArray<VirtualColumnField>;
  /** 더 추가할 수 있나 — 슬롯이 남았다. */
  canAdd: boolean;
  /** 추가 단추 문구. */
  addLabel: ReactNode;
  /** 추가 단추 접근명 — 문구가 글자가 아니면 기본 문구. */
  addAriaLabel: string;
  /** 추가 다이얼로그를 연다. */
  openAdd: () => void;
  /** 추가 단추 키 처리 — Enter · Space 로 연다. */
  onAddKeyDown: (event: { key: string; preventDefault: () => void }) => void;
  /** 다이얼로그에 넘길 것 — `useVirtualColumnDialog` · `VirtualColumnDialog` 의 입력 그대로. */
  dialog: UseVirtualColumnDialogOptions;
}

/**
 * 식 열 섹션 — 카드 목록 + 추가 단추 + 추가/편집 다이얼로그의 상태. 식 열 자체는 `useVirtualColumns` 가 검색 상태 위에 든다.
 * @param options - `useVirtualColumns` 결과 · 필드 · 필터 입력 여부.
 */
export function useVirtualColumnSection<T extends RowData>({
  virtualColumns, fields: fieldsOption, enableFilter = false, addLabel: addLabelOption,
}: UseVirtualColumnSectionOptions<T>): UseVirtualColumnSectionReturn {
  const ui = useTableLabels().ui;
  const addLabel = addLabelOption ?? ui.virtualColumnAdd;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<VirtualColumn | undefined>(undefined);
  const fields = fieldsOption ?? virtualColumns.fields;
  const { search } = virtualColumns;

  const filterOf = (column: VirtualColumn): VirtualColumnCardFilter | undefined => {
    if (!enableFilter) return undefined;
    const entry = search.draft.columnFilters.find((f) => f.id === column.slotKey);
    const fallback: FilterOperator = column.type === "number" ? "greaterThanOrEqualTo" : column.type === "boolean" ? "equals" : "contains";
    const stored = search.draft.columnFilterFns[column.slotKey] as FilterOperator | undefined;
    const operator = stored ?? fallback;
    return {
      value: entry?.value,
      operator,
      onChange: (value: unknown, nextOperator: FilterOperator) => {
        // 보이는 기본 연산자도 검색 상태에 쓴다 — 안 쓰면 요청에 연산자가 없어 서버가 글자 흐림 검색(fuzzy)으로 거른다
        if (nextOperator !== stored) search.setOperator(column.slotKey, nextOperator);
        search.setFilter(column.slotKey, value);
      },
    };
  };

  const openAdd = () => { setEditing(undefined); setDialogOpen(true); };
  const openEdit = (column: VirtualColumn) => { setEditing(column); setDialogOpen(true); };
  const close = () => { setDialogOpen(false); setEditing(undefined); };

  return {
    cards: virtualColumns.columns.map((column) => ({
      column,
      onEdit: () => openEdit(column),
      onRemove: () => virtualColumns.remove(column.slotKey),
      filter: filterOf(column),
    })),
    fields,
    canAdd: !virtualColumns.isMaxReached,
    addLabel,
    addAriaLabel: typeof addLabel === "string" ? addLabel : ui.virtualColumnAdd,
    openAdd,
    onAddKeyDown: (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openAdd(); }
    },
    dialog: {
      open: dialogOpen,
      onClose: close,
      initialValues: editing,
      fields,
      validate: virtualColumns.validate,
      onSubmit: (column) => (editing ? virtualColumns.update(editing.slotKey, column) : virtualColumns.add(column)),
    },
  };
}

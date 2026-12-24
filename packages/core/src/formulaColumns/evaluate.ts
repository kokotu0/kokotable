/**
 * 식 열 평가 — 클라이언트 모드 엔진과 스토리의 가짜 서버가 함께 쓴다.
 *
 * 뜻은 서버(`servers/python/src/kokotable_server/query/expression.py` 의 SQL 번역)와 같다:
 * - 산술의 열 값이 NULL 이면 0 으로 본다(`COALESCE(col, 0)`).
 * - 0 으로 나누면 NULL 이고, 그 NULL 은 뒤의 산술까지 이어진다(`NULLIF(divisor, 0)`).
 * - 나눗셈은 늘 실수 나눗셈이다.
 * - EXTRACT · DATE_TRUNC 의 대상이 NULL 이면 결과도 NULL 이다. 날짜 · 시각은 시간대 없는 벽시계 값으로 읽는다.
 * - 글자 식은 `{field}` 를 행 값으로 바꾸고 NULL 은 빈 글자다.
 * - 참 · 거짓 식은 0 이 아니면 참, NULL 은 NULL 이다.
 *
 * 클라이언트 모드 조회(`filterAndSortRows`)는 거르기 · 정렬 · 묶기 앞에 `applyFormulaColumns` 로 행마다 값을 얹는다.
 * 서버가 400 을 낼 식(겹치는 이름 · 선언하지 않은 열 · 타입이 맞지 않는 식)은 행을 보기 전에 `FilterValueError` 로 거절한다.
 */
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef, TableColumnDefs } from "../types/column";
import type { VirtualColumnSpec } from "./types";
import { FilterValueError } from "../columnFilters/applyColumnFilters";
import { columnKey } from "../columnFilters/deriveOperators";
import { flattenColumnDefs } from "../columns/read";
import { isVirtualColumn } from "../filters/registry";
import { parseDateValue } from "../filters/date";
import type { RowValueReader } from "../client/rowValue";
import {
  TEMPLATE_FIELD_PATTERN, compileExpression, isSafeIdentifier, referencedFields, validateExpression,
  type Token, type VirtualColumnType,
} from "./expression";

type RowLike = Record<string, unknown>;

/** 계산 중에 생긴 NULL(0 으로 나눔 · 빈 날짜) — 열 값 NULL(산술에서 0)과 달리 끝까지 NULL 로 남는다 */
const NULL_RESULT = Symbol("null");

/**
 * 행에서 점 경로를 읽는다 — **자기 속성만**, 안전한 경로만.
 * `{__proto__}` · `{constructor.constructor}` 같은 참조가 프로토타입 체인(`Object`·`Function`)에 닿지 않게 한다.
 */
function readPath(row: unknown, path: string): unknown {
  if (!isSafeIdentifier(path)) return undefined;
  let current: unknown = row;
  for (const part of path.split(".")) {
    if (current === null || current === undefined || typeof current !== "object") return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = (current as RowLike)[part];
  }
  return current;
}

/** NULL/NaN 은 0 으로 본다 — 서버 `COALESCE(NULLIF(col, NaN), 0)` 과 같은 규칙 */
function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isNaN(value) ? 0 : value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return value.getTime();
  const parsed = Number(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** 날짜만 적힌 값은 로컬 자정, 시각은 벽시계 값 그대로 — 필터가 날짜를 읽는 규칙(`parseDateValue`)과 같다 */
function toDate(value: unknown): Date | null {
  return parseDateValue(value)?.date ?? null;
}

function truncateDate(date: Date, precision: string): Date {
  const d = new Date(date.getTime());
  switch (precision) {
    case "year": d.setMonth(0, 1); d.setHours(0, 0, 0, 0); break;
    case "quarter": d.setMonth(Math.floor(d.getMonth() / 3) * 3, 1); d.setHours(0, 0, 0, 0); break;
    case "month": d.setDate(1); d.setHours(0, 0, 0, 0); break;
    case "week": {
      // ISO 주 시작(월요일)
      const day = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - day); d.setHours(0, 0, 0, 0); break;
    }
    case "day": d.setHours(0, 0, 0, 0); break;
    case "hour": d.setMinutes(0, 0, 0); break;
    case "minute": d.setSeconds(0, 0); break;
    case "second": d.setMilliseconds(0); break;
    default: break;
  }
  return d;
}

/** 벽시계 값을 UTC 로 본 밀리초 — 시간대 없는 시각의 epoch(PostgreSQL)와 같다 */
function wallClockUtc(date: Date): number {
  return Date.UTC(
    date.getFullYear(), date.getMonth(), date.getDate(),
    date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds(),
  );
}

function extractField(date: Date, field: string): number {
  switch (field) {
    case "year": return date.getFullYear();
    case "quarter": return Math.floor(date.getMonth() / 3) + 1;
    case "month": return date.getMonth() + 1;
    case "week": {
      const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
      const dayNum = target.getUTCDay() || 7;
      target.setUTCDate(target.getUTCDate() + 4 - dayNum);
      const yearStart = Date.UTC(target.getUTCFullYear(), 0, 1);
      return Math.ceil(((target.getTime() - yearStart) / 86_400_000 + 1) / 7);
    }
    case "day": return date.getDate();
    case "hour": return date.getHours();
    case "minute": return date.getMinutes();
    case "second": return date.getSeconds() + date.getMilliseconds() / 1000;
    case "dow": return date.getDay();
    case "doy":
      return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 86_400_000);
    case "epoch": return wallClockUtc(date) / 1000;
    default: return 0;
  }
}

function runPostfix(row: unknown, postfix: Token[], read: RowValueReader): unknown {
  const stack: unknown[] = [];
  for (const token of postfix) {
    switch (token.type) {
      case "number": stack.push(Number(token.value)); break;
      case "identifier": stack.push(read(row, token.value)); break;
      case "string_literal": stack.push(token.value); break;
      case "operator": {
        const right = stack.pop();
        const left = stack.pop();
        if (left === NULL_RESULT || right === NULL_RESULT) { stack.push(NULL_RESULT); break; }
        const x = toNumber(left);
        const y = toNumber(right);
        switch (token.value) {
          case "+": stack.push(x + y); break;
          case "-": stack.push(x - y); break;
          case "*": stack.push(x * y); break;
          case "/": stack.push(y === 0 ? NULL_RESULT : x / y); break;
          default: break;
        }
        break;
      }
      case "function": {
        const column = stack.pop();
        const literal = String(stack.pop() ?? "").toLowerCase();
        const date = column === NULL_RESULT ? null : toDate(column);
        if (!date) { stack.push(NULL_RESULT); break; }
        stack.push(token.value === "DATE_TRUNC" ? truncateDate(date, literal) : extractField(date, literal));
        break;
      }
      default: break;
    }
  }
  const result = stack[0];
  if (result === NULL_RESULT) return null;
  // 결과가 날짜인 식은 검사가 막는다 — 직접 부른 경우만 남아 예전처럼 ISO 글자로 준다
  if (result instanceof Date) return result.toISOString();
  return toNumber(result);
}

function runTemplate(row: unknown, template: string, read: RowValueReader): string {
  return template.replace(TEMPLATE_FIELD_PATTERN, (_, field: string) => {
    const value = read(row, field);
    return value === null || value === undefined ? "" : String(value);
  });
}

function runFormula(row: unknown, spec: VirtualColumnSpec, postfix: Token[] | undefined, read: RowValueReader): unknown {
  const type = spec.type ?? "number";
  if (type === "string") return runTemplate(row, spec.expr, read);
  const value = runPostfix(row, postfix ?? compileExpression(spec.expr), read);
  if (type === "boolean") return value === null ? null : Boolean(value);
  return value;
}

/**
 * 산술 수식을 행 값으로 평가한다. 열 값 NULL 은 0, 0 으로 나누면 `null`(뒤 산술까지 `null`).
 * 검증을 통과한 식만 넣는다 — 문법 오류는 throw 한다.
 *
 * @param row - 대상 행.
 * @param expr - 값을 계산할 식 열 표현식.
 */
export function evaluateExpression(row: unknown, expr: string): unknown {
  return runPostfix(row ?? {}, compileExpression(expr), readPath);
}

/** 문자열 템플릿 평가 — `{field}` 를 행 값으로 치환한다. NULL·안전하지 않은 경로는 빈 문자열
 * @param row - 대상 행.
 * @param template - {필드} 자리를 행 값으로 치환할 문자열 템플릿.
 */
export function evaluateTemplate(row: unknown, template: string): string {
  return runTemplate(row ?? {}, template, readPath);
}

/**
 * 타입에 맞춰 평가한다 — `string` 은 템플릿, 나머지는 산술.
 * `boolean` 은 0 이 아니면 참, NULL 은 NULL 이다 (서버 `expr != 0` 과 같다).
 *
 * @param row - 대상 행.
 * @param spec - 식 열의 계산식과 결과 타입.
 */
export function evaluateVirtualColumn(
  row: unknown,
  spec: { expr: string; type?: VirtualColumnType },
): unknown {
  return runFormula(row ?? {}, spec, undefined, readPath);
}

/** 슬롯 이름 — 식별자 모양만, 프로토타입 키(`__proto__`·`constructor`·`prototype`)는 안 된다 */
const SLOT_NAME = /^[A-Za-z_]\w*$/;
const RESERVED_SLOTS = new Set(["__proto__", "constructor", "prototype"]);

function isSlotName(slot: string): boolean {
  return SLOT_NAME.test(slot) && !RESERVED_SLOTS.has(slot);
}

/** 계산한 행 → 원본 행. 확정 콜백 없는 편집이 원본을 고치게 한다 */
const SOURCE_ROWS = new WeakMap<object, object>();

/** 식 열 값을 얹은 행이면 그 원본 행, 아니면 그대로 */
export function sourceRowOf<T extends object>(row: T): T {
  return (SOURCE_ROWS.get(row) as T | undefined) ?? row;
}

function withValues<T>(
  rows: readonly T[],
  entries: ReadonlyArray<readonly [string, VirtualColumnSpec, Token[] | undefined]>,
  read: RowValueReader,
): T[] {
  return rows.map((row) => {
    const next = { ...(row as RowLike) };
    for (const [slot, spec, postfix] of entries) {
      try {
        next[slot] = runFormula(row, spec, postfix, read);
      } catch {
        next[slot] = null;
      }
    }
    SOURCE_ROWS.set(next, sourceRowOf(row as object));
    return next as T;
  });
}

/** 응답 행마다 식 열 값을 얹는다 — 스토리의 로컬 서버가 쓴다. 슬롯 이름이 식별자 모양이 아니면 건너뛴다
 * @param rows - 처리할 원본 행 목록.
 * @param spec - 식 열 키별 계산식과 결과 타입.
 */
export function applyVirtualColumns<T>(
  rows: T[],
  spec: Record<string, { expr: string; type?: VirtualColumnType }> | undefined,
): T[] {
  if (!spec) return rows;
  const entries = Object.entries(spec).filter(([slot]) => isSlotName(slot)).map(([slot, s]) => [slot, s, undefined] as const);
  if (entries.length === 0) return rows;
  return withValues(rows, entries, readPath);
}

// ── 클라이언트 모드 조회 ──

/** 화면이 식 열 값을 보이려고 더한 열(`virtualColumnDefs`) — 표의 열이 아니라 이름 겹침 · 참조 검사에서 뺀다 */
const FORMULA_DISPLAY = Symbol.for("kokotable.formulaDisplayColumn");

/** 식 열 값을 그리는 열이라고 표시한다 — 펼쳐 복사해도 남도록 열 객체의 심볼 속성에 둔다 */
export function markFormulaDisplayColumn<C extends object>(column: C): C {
  (column as Record<symbol, unknown>)[FORMULA_DISPLAY] = true;
  return column;
}

export function isFormulaDisplayColumn(column: object): boolean {
  return (column as Record<symbol, unknown>)[FORMULA_DISPLAY] === true;
}

/** 수식 칸의 종류 — 서버 `_value_kind` 의 대응: 숫자 · 날짜 · 시각 · 그 밖(글자 · 참거짓 · 관계), 타입을 모르면 unknown */
type ValueKind = "number" | "date" | "datetime" | "other" | "unknown" | "literal";

function kindOf<T extends RowData>(column: TableColumnDef<T>): ValueKind {
  const dataType = column.meta?.dataType;
  if (dataType === "number") return "number";
  if (dataType === "date" || dataType === "datetime") return dataType;
  return dataType ? "other" : "unknown";
}

const INVALID = "수식이 올바르지 않습니다.";

/** 서버 `_check_postfix` 의 타입 규칙 — 사칙연산은 숫자끼리, EXTRACT · DATE_TRUNC 는 날짜 · 시각(날짜에 시 · 분 · 초는 없다) */
function checkKinds(postfix: Token[], kinds: ReadonlyMap<string, ValueKind>): void {
  const stack: Array<[ValueKind, string | undefined]> = [];
  for (const token of postfix) {
    if (token.type === "operator") {
      if (stack.slice(-2).some(([kind]) => kind !== "number" && kind !== "unknown")) throw new Error(INVALID);
      stack.splice(-2, 2, ["number", undefined]);
    } else if (token.type === "function") {
      const [[partKind, part], [target]] = stack.splice(-2, 2) as [[ValueKind, string | undefined], [ValueKind]];
      if (partKind !== "literal" || !["date", "datetime", "unknown"].includes(target)) throw new Error(INVALID);
      if (target === "date" && ["hour", "minute", "second"].includes(part!.toLowerCase())) throw new Error(INVALID);
      stack.push([token.value === "DATE_TRUNC" ? target : "number", undefined]);
    } else if (token.type === "identifier") {
      stack.push([kinds.get(token.value) ?? "unknown", undefined]);
    } else if (token.type === "string_literal") {
      stack.push(["literal", token.value]);
    } else {
      stack.push(["number", undefined]);
    }
  }
  const [kind] = stack[0]!;
  if (kind === "date" || kind === "datetime") {
    throw new Error("날짜 결과는 아직 지원하지 않습니다 — 가상 컬럼 결과는 숫자·글자·참/거짓만 됩니다.");
  }
  if (kind !== "number" && kind !== "unknown") throw new Error(INVALID);
}

/** 서버 400 과 같은 자리 · 같은 문구 — `virtualColumns: '<슬롯>': <사유>` */
function reject(slot: string | undefined, reason: string): FilterValueError {
  return new FilterValueError("virtualColumns", slot === undefined ? `virtualColumns: ${reason}` : `virtualColumns: '${slot.slice(0, 60)}': ${reason}`);
}

/**
 * 클라이언트 모드 조회의 식 열 — 식을 검사하고 행마다 값을 얹는다. 식이 없으면 행과 열을 그대로 돌려준다.
 *
 * 열 정의가 서버의 표 선언 노릇을 한다: 식은 선언한 열만 읽고(계산 열은 그 `accessorFn` 값), 슬롯 이름은 선언한
 * 열 · 관계와 겹칠 수 없다. 화면이 더한 식 열 표시 열이 없으면 거르기 · 정렬이 값 종류를 알도록 열을 더한다.
 *
 * @param rows - 원본 행.
 * @param columns - 표의 열 정의.
 * @param spec - 요청의 `virtualColumns`.
 * @param read - 열 값을 읽는 길(`createQueryReader`).
 */
export function applyFormulaColumns<T extends RowData>(
  rows: T[],
  columns: TableColumnDefs<T>,
  spec: Record<string, VirtualColumnSpec> | undefined,
  read: RowValueReader,
): { rows: T[]; columns: TableColumnDefs<T> } {
  const slots = Object.entries(spec ?? {});
  if (slots.length === 0) return { rows, columns };

  const declared = new Map<string, TableColumnDef<T>>();
  const displayed = new Set<string>();
  for (const column of flattenColumnDefs(columns)) {
    const key = columnKey(column);
    if (!key) continue;
    if (isFormulaDisplayColumn(column)) displayed.add(key);
    else declared.set(key, column);
  }
  // 관계 열(1:N 품목)과 N:1 열의 앞마디(`customer.name` 의 `customer`)도 표의 이름이다
  const toMany = new Set<string>();
  const relations = new Set<string>();
  for (const [key, column] of declared) {
    if (isVirtualColumn(column)) { toMany.add(key); relations.add(key); }
    if (key.includes(".")) relations.add(key.split(".")[0]!);
  }
  const kinds = new Map<string, ValueKind>([...declared].map(([key, column]) => [key, kindOf(column)]));

  const entries: Array<readonly [string, VirtualColumnSpec, Token[] | undefined]> = [];
  for (const [slot, def] of slots) {
    if (!isSlotName(slot)) continue;
    if (declared.has(slot) || relations.has(slot)) throw reject(slot, "표의 열 이름과 겹친다");
    const type = def.type ?? "number";
    for (const field of referencedFields(def.expr, type)) {
      if (declared.has(field) && !toMany.has(field)) continue;
      // 관계 자체나 1:N 을 지나는 경로(주문마다 값이 여럿)는 서버가 경로는 받고 식에서 거절한다
      if (relations.has(field) || toMany.has(field.split(".")[0]!)) {
        throw reject(slot, `${type === "string" ? "허용되지 않는 필드" : "허용되지 않는 식별자"}: '${field}'`);
      }
      throw reject(undefined, `허용되지 않은 컬럼 경로 — '${field}'`);
    }
    try {
      if (type === "string") {
        const check = validateExpression(def.expr, { type });
        if (!check.ok) throw new Error(check.message);
        entries.push([slot, def, undefined]);
      } else {
        const postfix = compileExpression(def.expr);
        checkKinds(postfix, kinds);
        entries.push([slot, def, postfix]);
      }
    } catch (error) {
      throw reject(slot, error instanceof Error ? error.message : String(error));
    }
  }
  if (entries.length === 0) return { rows, columns };

  const missing = entries.filter(([slot]) => !displayed.has(slot));
  const extra = missing.map(([slot, def]): TableColumnDef<T> => markFormulaDisplayColumn({
    id: slot,
    meta: { dataType: def.type === "string" ? "text" : def.type === "boolean" ? "boolean" : "number" },
  }));
  return {
    rows: withValues(rows, entries, read),
    columns: extra.length ? [...columns, ...extra] : columns,
  };
}

import type { Expression } from "kysely";
import { parseExpression, type ParsedExpression } from "./query/expression.js";

/** 열 종류 — 응답 값의 모양과 필터 · 집계가 고르는 규칙을 정한다(tests/conformance/seed/tables.json 의 `type`). */
export type ColumnType = "integer" | "number" | "text" | "enum" | "boolean" | "datetime" | "date";

export interface ColumnOptions {
  type: ColumnType;
  /** NULL 을 허용하는가 — 설명용(응답 모양에는 영향이 없다). */
  nullable?: boolean;
  /**
   * 숨긴 열 — DB 에는 있지만 응답에 싣지 않고, 요청이 이 열을 필터 · 정렬 · 묶기 · 집계 · 가상 열 식 · 피벗 축에 쓰면 400.
   * 관계의 키(`customer_idx`)처럼 서버만 쓰는 열을 여기에 둔다.
   */
  hidden?: boolean;
  /** `enum` 의 값 목록 — 설명용. */
  values?: readonly string[];
}

/** 계산 필드의 식을 직접 짤 때 받는 함수 — 같은 표의 열 이름을 넣으면 그 열의 SQL 참조를 준다. */
export type ColumnRef = (column: string) => Expression<unknown>;

export interface ComputedOptions {
  type: ColumnType;
  /**
   * DB 에 없는 열의 식. 글자면 사칙연산 식(`"unit_price * qty"`, 같은 표의 열 이름 · 숫자 · `+ - * /` · 괄호),
   * 함수면 Kysely 식을 돌려준다(`(col) => sql\`${col("unit_price")} * ${col("qty")}\``).
   */
  expr: string | ((column: ColumnRef) => Expression<unknown>);
}

export interface ManyToOneOptions {
  kind: "manyToOne";
  /** 대상 표 선언. */
  table: KokoTableOptions;
  /** 이 표의 열(외래 키). 숨긴 열이어도 된다. */
  localKey: string;
  /** 대상 표의 열(대개 기본 키). */
  remoteKey: string;
  /** 클라이언트에 여는 대상 표의 열 — 응답의 중첩 객체에 실리고 `customer.name` 같은 경로로 쓸 수 있다. */
  columns: readonly string[];
}

export interface OneToManyOptions {
  kind: "oneToMany";
  /** 관계 조건에만 쓰고 응답에 자식 목록을 붙이지 않는다. */
  filterOnly?: boolean;
  table: KokoTableOptions;
  /** 이 표의 열(대개 기본 키). */
  localKey: string;
  /** 자식 표의 열(외래 키). */
  remoteKey: string;
  /** 자식의 값 칸 또는 자식이 선언한 N:1 관계 이름 — 관계를 적으면 그 관계가 연 칸만 중첩해 싣는다. */
  columns: readonly string[];
  /**
   * 자식의 soft delete 열. 생략하면 대상 표 선언의 `softDelete` 를 따른다. `null` 이면 지운 자식도 센다.
   * 응답의 자식 목록 · `items.*` 경로 필터 · `hasChild` 가 모두 이 열로 지운 자식을 뺀다.
   */
  softDelete?: string | null;
}

export type RelationOptions = ManyToOneOptions | OneToManyOptions;

/** 표가 등록하는 그룹 집계. 입력은 필터를 통과한 해당 그룹 전체의 열 값이다(NULL 포함, 순서는 보장하지 않는다). */
export interface GroupAggregation {
  readonly id: string;
  applies(type: ColumnType): boolean;
  compute(values: readonly unknown[]): number | string | boolean | null;
}

export interface TableOptions {
  /** 내장 이름과 중복 이름은 선언 시 거절한다. */
  aggregations?: readonly GroupAggregation[];
  /** DB 테이블 이름. */
  name: string;
  /** 기본 키 — 기본값 `idx`. 정렬이 없을 때의 순서(내림차순)와 그룹 말단 행의 보조 정렬에 쓴다. */
  primaryKey?: string;
  columns: Record<string, ColumnOptions>;
  computed?: Record<string, ComputedOptions>;
  relations?: Record<string, RelationOptions>;
  /** soft delete 열 — 참인 행은 목록 · 총 건수 · 그룹 · 집계 · 피벗에서 빠진다. */
  softDelete?: string | null;
  /**
   * 전역 검색 칸 — 적은 칸만 찾는다(`customer.name` 같은 관계 경로도). 생략하면 열린 글자(text · enum) 열 전부.
   * 자동으로 다른 칸을 더하면 클라이언트 모드와 답이 갈린다.
   */
  globalSearch?: readonly string[];
}

export interface ComputedDefinition {
  readonly type: ColumnType;
  readonly expr: ParsedExpression | ((column: ColumnRef) => Expression<unknown>);
}

export interface RelationDefinition {
  readonly name: string;
  readonly filterOnly?: boolean;
  readonly kind: "manyToOne" | "oneToMany";
  readonly table: KokoTableOptions;
  readonly localKey: string;
  readonly remoteKey: string;
  readonly columns: readonly string[];
  /** oneToMany 만 — 자식의 soft delete 열(이미 대상 표의 기본값을 푼 것). */
  readonly softDelete: string | null;
}

/** `defineTable` 의 결과 — 서버가 '이 표를 이만큼 연다' 고 적은 선언. 상태가 없어 요청마다 다시 쓴다. */
export interface KokoTableOptions {
  readonly aggregations: Readonly<Record<string, GroupAggregation>>;
  readonly name: string;
  readonly primaryKey: string;
  readonly columns: Readonly<Record<string, Readonly<ColumnOptions>>>;
  readonly computed: Readonly<Record<string, ComputedDefinition>>;
  readonly relations: Readonly<Record<string, RelationDefinition>>;
  readonly softDelete: string | null;
  readonly globalSearch: readonly string[];
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

function fail(table: string, message: string): never {
  throw new Error(`defineTable(${table}): ${message}`);
}

/** 이 표의 값 칸(열 · 계산 필드) 이름인가 — 관계 이름은 아니다. */
export function hasField(table: KokoTableOptions, name: string): boolean {
  return Object.hasOwn(table.columns, name) || Object.hasOwn(table.computed, name);
}

export function fieldType(table: KokoTableOptions, name: string): ColumnType | undefined {
  if (Object.hasOwn(table.columns, name)) return table.columns[name]!.type;
  if (Object.hasOwn(table.computed, name)) return table.computed[name]!.type;
  return undefined;
}

/** 클라이언트가 이름 댈 수 있는 이 표의 값 칸 — 숨긴 열을 뺀 열과 계산 필드. */
export function exposedFields(table: KokoTableOptions): string[] {
  return [
    ...Object.keys(table.columns).filter((name) => !table.columns[name]!.hidden),
    ...Object.keys(table.computed),
  ];
}

/**
 * 클라이언트가 보낸 경로를 이 선언이 여는가 — 경로 정책의 유일한 답(Python `PathPolicy.allows`).
 * 연 열 · 계산 필드 · 관계 이름, 그리고 관계에 적은 경로만. 밑줄로 시작하는 마디는 늘 닫는다.
 */
export function allowsPath(table: KokoTableOptions, path: string): boolean {
  const parts = path.split(".");
  if (parts.some((part) => part === "" || part.startsWith("_"))) return false;
  if (parts.length === 1) {
    const [name] = parts as [string];
    if (Object.hasOwn(table.columns, name)) return !table.columns[name]!.hidden;
    return Object.hasOwn(table.computed, name) || Object.hasOwn(table.relations, name);
  }
  const [relationName, column, nested] = parts;
  if (!Object.hasOwn(table.relations, relationName)) return false;
  const relation = table.relations[relationName]!;
  if (!relation.columns.includes(column)) return false;
  if (parts.length === 2) return hasField(relation.table, column);
  return parts.length === 3 && Object.hasOwn(relation.table.relations, column) && relation.table.relations[column]!.columns.includes(nested);
}

/**
 * 서버 표 선언 — Python `TableQuery(model, response_model, …)` 과 같은 생각이다. 어느 열을 열고(숨긴 열),
 * 관계 · soft delete · 계산 필드 · 전역 검색 칸을 서버 코드에 적는다. 프론트 열 정의를 믿지 않는다:
 * 정의에 열 하나만 더해도 감춰야 할 열이 열리기 때문이다.
 *
 * 선언이 스스로 어긋나면(없는 열을 가리키는 관계 · 전역 검색 칸이 연 경로 밖) **여기서** 던진다 — 요청 때의 500 이 아니라
 * 기동 때 드러나게.
 */
export function defineTable(options: TableOptions): KokoTableOptions {
  const name = options.name;
  if (!IDENTIFIER.test(name)) fail(name, `테이블 이름이 식별자가 아니다: ${JSON.stringify(name)}`);
  const columns: Record<string, ColumnOptions> = {};
  for (const [column, def] of Object.entries(options.columns)) {
    if (!IDENTIFIER.test(column)) fail(name, `열 이름이 식별자가 아니다: ${JSON.stringify(column)}`);
    columns[column] = Object.freeze({ ...def });
  }
  const primaryKey = options.primaryKey ?? "idx";
  if (!Object.hasOwn(columns, primaryKey)) fail(name, `기본 키 '${primaryKey}' 가 columns 에 없다`);

  const computed: Record<string, ComputedDefinition> = {};
  for (const [field, def] of Object.entries(options.computed ?? {})) {
    if (!IDENTIFIER.test(field)) fail(name, `계산 필드 이름이 식별자가 아니다: ${JSON.stringify(field)}`);
    if (Object.hasOwn(columns, field)) fail(name, `계산 필드 '${field}' 가 열 이름과 겹친다`);
    if (typeof def.expr === "string") {
      let parsed: ParsedExpression;
      try {
        parsed = parseExpression(def.expr, "number");
      } catch (error) {
        fail(name, `계산 필드 '${field}' 의 식을 읽을 수 없다 — ${(error as Error).message}`);
      }
      for (const identifier of parsed.identifiers) {
        if (!Object.hasOwn(columns, identifier)) fail(name, `계산 필드 '${field}' 의 식이 없는 열 '${identifier}' 를 가리킨다`);
      }
      computed[field] = Object.freeze({ type: def.type, expr: parsed });
    } else {
      computed[field] = Object.freeze({ type: def.type, expr: def.expr });
    }
  }

  const softDelete = options.softDelete ?? null;
  if (softDelete !== null && !Object.hasOwn(columns, softDelete)) fail(name, `soft delete 열 '${softDelete}' 가 columns 에 없다`);

  const relations: Record<string, RelationDefinition> = {};
  for (const [relationName, def] of Object.entries(options.relations ?? {})) {
    if (!IDENTIFIER.test(relationName)) fail(name, `관계 이름이 식별자가 아니다: ${JSON.stringify(relationName)}`);
    if (Object.hasOwn(columns, relationName) || Object.hasOwn(computed, relationName)) {
      fail(name, `관계 '${relationName}' 가 열 이름과 겹친다`);
    }
    if (!Object.hasOwn(columns, def.localKey)) fail(name, `관계 '${relationName}' 의 localKey '${def.localKey}' 가 columns 에 없다`);
    const target = def.table;
    if (!Object.hasOwn(target.columns, def.remoteKey)) {
      fail(name, `관계 '${relationName}' 의 remoteKey '${def.remoteKey}' 가 ${target.name} 에 없다`);
    }
    for (const column of def.columns) {
      if (def.kind === "oneToMany" && target.relations[column]?.kind === "manyToOne") continue;
      if (!hasField(target, column)) fail(name, `관계 '${relationName}' 의 열 '${column}' 가 ${target.name} 에 없다`);
    }
    let childSoftDelete: string | null = null;
    if (def.kind === "oneToMany") {
      childSoftDelete = def.softDelete === undefined ? target.softDelete : def.softDelete;
      if (childSoftDelete !== null && !Object.hasOwn(target.columns, childSoftDelete)) {
        fail(name, `관계 '${relationName}' 의 softDelete '${childSoftDelete}' 가 ${target.name} 에 없다`);
      }
    } else if (def.kind !== "manyToOne") {
      fail(name, `관계 '${relationName}' 의 kind 는 manyToOne · oneToMany 중 하나다`);
    }
    relations[relationName] = Object.freeze({
      name: relationName,
      ...(def.kind === "oneToMany" && def.filterOnly && { filterOnly: true }),
      kind: def.kind,
      table: target,
      localKey: def.localKey,
      remoteKey: def.remoteKey,
      columns: Object.freeze([...def.columns]),
      softDelete: childSoftDelete,
    });
  }

  const aggregations: Record<string, GroupAggregation> = Object.create(null);
  const reserved = new Set(["sum", "avg", "min", "max", "count", "count_distinct", "count_true"]);
  for (const def of options.aggregations ?? []) {
    if (typeof def.id !== "string" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(def.id) || def.id.includes("__")) fail(name, `집계 이름이 올바르지 않다: ${def.id}`);
    if (reserved.has(def.id) || Object.hasOwn(aggregations, def.id)) fail(name, `집계 이름이 겹친다: ${def.id}`);
    aggregations[def.id] = Object.freeze({ id: def.id, applies: def.applies, compute: def.compute });
  }

  const draft: KokoTableOptions = {
    aggregations: Object.freeze(aggregations),
    name,
    primaryKey,
    columns: Object.freeze(columns),
    computed: Object.freeze(computed),
    relations: Object.freeze(relations),
    softDelete,
    globalSearch: [],
  };
  const globalSearch =
    options.globalSearch ??
    Object.keys(columns).filter((column) => !columns[column]!.hidden && (columns[column]!.type === "text" || columns[column]!.type === "enum"));
  // 연 경로 밖의 칸을 전역 검색이 훑으면 검색어가 숨긴 열의 값을 캐는 통로가 된다 — 선언 오류로 막는다
  const denied = globalSearch.filter((path) => !allowsPath(draft, path) || Object.hasOwn(relations, path));
  if (denied.length > 0) fail(name, `globalSearch 가 연 경로 밖이다: ${JSON.stringify(denied)}`);
  return Object.freeze({ ...draft, globalSearch: Object.freeze([...globalSearch]) });
}

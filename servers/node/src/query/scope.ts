import { sql, type RawBuilder, type SqlBool, type Kysely, type Expression } from "kysely";
import { type Dialect, DIALECTS, detectDialect, type DialectName } from "../dialect.js";
import { PathError, badRequest, TableQueryError } from "../errors.js";
import type { TableLimits } from "../limits.js";
import type { TableRequest } from "../request.js";
import {
  type ColumnType,
  type KokoTableOptions,
  fieldType,
  type RelationDefinition,
  allowsPath,
  hasField,
  type ColumnRef,
} from "../table.js";
import { ExpressionError, buildNumberSql, buildTemplateSql, parseExpression, type Operand } from "./expression.js";

/** `runTableRequest` · `runPivot` 의 선택 — 요청마다 다를 수 있는 서버 쪽 설정. */
export interface RunOptions {
  /** 방언 — 생략하면 Kysely 어댑터로 판정한다(sqlite · postgres). */
  dialect?: DialectName;
  /**
   * 서버 스코프 조건(테넌트 · 권한) — 목록 · 총 건수 · 그룹 · 집계 · 피벗 소스 전부에 그리고로 걸린다.
   * `(col) => sql\`${col("tenant_idx")} = ${user.tenantIdx}\``
   * 적었는데 조건이 없으면(undefined) 모든 행이 아니라 TypeError 다.
   */
  where?: (column: ColumnRef) => Expression<SqlBool>;
  /** 참이면 soft delete 된 행(부모 · 자식)까지 읽는다. */
  loadDeleted?: boolean;
  /** 요청 크기 상한. */
  limits?: TableLimits;
  /** 상대 기간 토큰(`inPeriod`)의 기준 시각 — 로컬 시각의 마디를 벽시계 값으로 쓴다. 기본은 지금. */
  now?: () => Date;
}

/** 경로 하나가 가리키는 것 — 값 칸(열 · 계산 필드 · 가상 열 · 관계의 열)이거나 관계 자체. */
export type Field =
  | {
      kind: "value";
      path: string;
      type: ColumnType;
      sql: RawBuilder<unknown>;
      /** 1:N 관계의 열이면 그 관계 — 조건을 `EXISTS (자식 …)` 로 감싸야 한다(조인하면 부모 행이 자식 수만큼 불어난다). */
      child?: RelationDefinition;
    }
  | { kind: "relation"; path: string; relation: RelationDefinition };

export const ROOT = "t";
const joinAlias = (relation: RelationDefinition) => `j_${relation.name}`;
const childAlias = (relation: RelationDefinition) => `c_${relation.name}`;

export function ref(alias: string, column: string): RawBuilder<unknown> {
  return sql.ref(`${alias}.${column}`);
}

/** 지우지 않은 행 — 참인 행만 빠진다. 빈 값은 지우지 않은 것이다. */
export function isLive(alias: string, column: string): RawBuilder<SqlBool> {
  return sql<SqlBool>`${ref(alias, column)} IS NOT TRUE`;
}

/** 표의 값 칸(열 또는 계산 필드)을 별칭 위에서 SQL 로. */
export function tableFieldSql(table: KokoTableOptions, alias: string, name: string, dialect: Dialect): RawBuilder<unknown> {
  if (Object.hasOwn(table.columns, name)) return ref(alias, name);
  const computed = table.computed[name];
  if (!computed) throw new PathError(`속성 ${name}가 ${table.name}에 존재하지 않습니다.`);
  if (typeof computed.expr === "function") {
    const built = computed.expr((column) => ref(alias, column));
    return sql`(${built})`;
  }
  const resolve = (identifier: string): Operand | null =>
    Object.hasOwn(table.columns, identifier) ? { sql: ref(alias, identifier), type: table.columns[identifier]!.type } : null;
  return sql`(${buildNumberSql(computed.expr, resolve, dialect, { coalesceNulls: false })})`;
}

/**
 * 요청 하나의 조립 상태 — 경로 허용 · 해석 · 필요한 조인 · 가상 열 · 쌓인 조건.
 * Python `QueryBuilder` 의 경로 쪽(`authorize_path` · `PathResolver` · `invalid_paths`)과 같은 일을 한다.
 */
export class Scope {
  readonly dialect: Dialect;
  /** LEFT JOIN 할 N:1 관계 — 투영 · 필터 · 정렬이 행을 지우지 않게 늘 LEFT 다. */
  readonly joins = new Set<RelationDefinition>();
  readonly virtuals = new Map<string, { type: ColumnType; sql: RawBuilder<unknown> }>();
  /** 해석하지 못한 경로 · 값 — 끝에 한 번에 400(Python `invalid_paths`). */
  readonly invalid: string[] = [];
  /** 서버가 거는 조건(스코프 `where` · soft delete) — 사용자가 바꿀 수 없는 '이 표의 행'. */
  readonly serverConditions: RawBuilder<SqlBool>[] = [];
  /** 사용자가 거는 조건(전역 검색 · 열 필터 · 단계 필터). */
  readonly conditions: RawBuilder<SqlBool>[] = [];
  /** 요청에 `globalFilterFields` 가 있을 때 전역 검색이 실제로 본 칸 — 응답 `meta.globalFilterFields`. */
  globalFilterFields?: string[];

  constructor(
    readonly db: Kysely<any>,
    readonly table: KokoTableOptions,
    readonly options: RunOptions,
  ) {
    this.dialect = DIALECTS[options.dialect ?? detectDialect(db)];
    if ("where" in options) {
      const condition = options.where?.((column) => ref(ROOT, column));
      if (!condition) throw new TypeError("where 가 조건을 돌려주지 않았습니다. 조건을 만드는 함수가 return 하는지 확인합니다. 모든 행을 보여 줄 때는 where 를 적지 않습니다");
      this.serverConditions.push(sql<SqlBool>`(${condition})`);
    }
    if (table.softDelete && !options.loadDeleted) {
      this.serverConditions.push(isLive(ROOT, table.softDelete));
    }
  }

  /**
   * 클라이언트가 보낸 경로 하나를 허용 정책에 대어 본다 — 해석보다 먼저. 없는 경로와 숨긴 경로가 같은 문구를 받아야
   * '그 열이 있는가' 가 새지 않는다.
   */
  authorize(path: unknown, origin: string): void {
    if (typeof path !== "string" || path === "") throw badRequest(`${origin}: 컬럼 경로가 비어 있다`);
    // 점 경로는 field() 가 관계로 해석한다. 같은 이름의 가상 열로 관계의 열을 열 수 없다.
    if ((!path.includes(".") && this.virtuals.has(path)) || allowsPath(this.table, path)) return;
    const shown = path.length <= 80 ? path : `${path.slice(0, 77)}...`;
    throw badRequest(`${origin}: 허용되지 않은 컬럼 경로 — '${shown}'`);
  }

  /** 경로 → 값 칸 또는 관계. N:1 관계의 열이면 조인을 등록한다. 해석하지 못하면 `PathError`. */
  field(path: string): Field {
    const parts = path.split(".");
    const table = this.table;
    if (parts.length === 1) {
      const name = parts[0]!;
      if (hasField(table, name)) return { kind: "value", path, type: fieldType(table, name)!, sql: tableFieldSql(table, ROOT, name, this.dialect) };
      const virtual = this.virtuals.get(name);
      if (virtual) return { kind: "value", path, type: virtual.type, sql: virtual.sql };
      const relation = table.relations[name];
      if (relation) return { kind: "relation", path, relation };
      throw new PathError(`속성 ${name}가 ${table.name}에 존재하지 않습니다.`);
    }
    const [relationName, column, nested] = parts;
    const relation = table.relations[relationName];
    if (!relation) throw new PathError(`관계 ${relationName}가 ${table.name}에 존재하지 않습니다.`);
    if (parts.length > 2) {
      if (!allowsPath(table, path)) throw new PathError(`허용되지 않은 관계 경로: ${path}`);
      const target = relation.table.relations[column]!;
      const alias = joinAlias(target);
      const value = tableFieldSql(target.table, alias, nested, this.dialect);
      // 품목 한 줄 안에서 상품과 수량을 함께 검사해야 하므로 바깥 주문이 아니라 EXISTS 의 자식을 참조한다.
      const expr = sql`(SELECT ${value} FROM ${sql.table(target.table.name)} AS ${sql.id(alias)}
        WHERE ${ref(alias, target.remoteKey)} = ${ref(childAlias(relation), target.localKey)})`;
      return { kind: "value", path, type: fieldType(target.table, nested)!, sql: expr, child: relation };
    }
    if (!hasField(relation.table, column)) throw new PathError(`속성 ${column}가 ${relation.table.name}에 존재하지 않습니다.`);
    const type = fieldType(relation.table, column)!;
    if (relation.kind === "manyToOne") {
      this.joins.add(relation);
      return { kind: "value", path, type, sql: tableFieldSql(relation.table, joinAlias(relation), column, this.dialect) };
    }
    return { kind: "value", path, type, sql: tableFieldSql(relation.table, childAlias(relation), column, this.dialect), child: relation };
  }

  /** 1:N 자식의 '살아 있는 행만' 조건 — 응답의 자식 목록 · `items.*` 경로 · `hasChild` 가 같은 기준을 쓴다. */
  private live(relation: RelationDefinition, alias: string): RawBuilder<SqlBool> | null {
    if (this.options.loadDeleted || !relation.softDelete) return null;
    return isLive(alias, relation.softDelete);
  }

  /** 관계 대상에 (조건에 맞는) 행이 있는가 — 1:N 은 지운 자식을 세지 않는다. */
  exists(relation: RelationDefinition, condition?: RawBuilder<SqlBool> | null): RawBuilder<SqlBool> {
    const alias = relation.kind === "oneToMany" ? childAlias(relation) : `e_${relation.name}`;
    const parts: RawBuilder<unknown>[] = [sql`${ref(alias, relation.remoteKey)} = ${ref(ROOT, relation.localKey)}`];
    if (relation.kind === "oneToMany") {
      const live = this.live(relation, alias);
      if (live) parts.push(live);
    }
    if (condition) parts.push(condition);
    return sql<SqlBool>`EXISTS (SELECT 1 FROM ${sql.table(relation.table.name)} AS ${sql.id(alias)} WHERE ${sql.join(parts, sql` AND `)})`;
  }

  /** 값 칸에 건 조건 — 1:N 관계의 열이면 '그런 자식이 하나라도 있는가' 로 감싼다. */
  wrap(field: Extract<Field, { kind: "value" }>, condition: RawBuilder<SqlBool>): RawBuilder<SqlBool> {
    // 자식 별칭(c_관계) 위의 식을 자식 행 조건으로 넣는다
    return field.child ? this.exists(field.child, condition) : condition;
  }

  /** 요청의 가상 열을 등록한다 — 식의 식별자도 클라이언트 경로라 허용 검사를 먼저 지난다. */
  registerVirtuals(virtualColumns: TableRequest["virtualColumns"]): void {
    for (const [alias, def] of Object.entries(virtualColumns)) {
      const shownAlias = alias.slice(0, 60);
      // 빈 이름 · 제어 문자 · 서버가 쓰는 머리('__koko_')는 받지 않는다 — 응답 칸 · 내부 별칭과 섞인다
      // eslint-disable-next-line no-control-regex
      if (!alias.trim() || /[\u0000-\u001f\u007f]/.test(alias) || alias.startsWith("__koko_")) {
        throw badRequest(`virtualColumns: '${shownAlias}': 가상 열 이름이 올바르지 않다`);
      }
      if (hasField(this.table, alias) || Object.hasOwn(this.table.relations, alias)) {
        // 겹치는 이름을 가상 열로 받으면 같은 이름이 두 값을 가리킨다 — 숨긴 열을 가상 열 이름으로 열어 읽는 통로도 된다
        throw badRequest(`virtualColumns: '${shownAlias}': 표의 열 이름과 겹친다`);
      }
      const kind = def.type === "string" ? "string" : "number";
      try {
        const parsed = parseExpression(def.expr, kind);
        for (const identifier of parsed.identifiers) this.authorize(identifier, "virtualColumns");
        const resolve = (identifier: string): Operand | null => {
          if (this.virtuals.has(identifier)) return null;
          try {
            const field = this.field(identifier);
            return field.kind === "value" && !field.child ? { sql: field.sql, type: field.type } : null;
          } catch (error) {
            if (error instanceof PathError) return null;
            throw error;
          }
        };
        if (kind === "string") {
          this.virtuals.set(alias, { type: "text", sql: buildTemplateSql(parsed, resolve, this.dialect) });
          continue;
        }
        const built = buildNumberSql(parsed, resolve, this.dialect, { coalesceNulls: true });
        // 숫자는 0 이 아니면 참 — 클라이언트 모드의 가상 열과 같은 판정
        if (def.type === "boolean") this.virtuals.set(alias, { type: "boolean", sql: sql`(${built} <> 0)` });
        else this.virtuals.set(alias, { type: "number", sql: this.dialect.name === "postgres" ? this.dialect.castFloat(built) : built });
      } catch (error) {
        if (error instanceof ExpressionError) throw badRequest(`virtualColumns: '${shownAlias}': ${error.message}`);
        throw error;
      }
    }
  }

  base(extraConditions: readonly RawBuilder<SqlBool>[] = []) {
    const conditions = [...this.serverConditions, ...this.conditions, ...extraConditions];
    let query = this.db.selectFrom(`${this.table.name} as ${ROOT}`);
    for (const relation of this.joins) {
      const alias = joinAlias(relation);
      query = query.leftJoin(`${relation.table.name} as ${alias}`, `${alias}.${relation.remoteKey}`, `${ROOT}.${relation.localKey}`);
    }
    for (const condition of conditions) query = query.where(condition);
    return query;
  }

  /** 쌓인 해석 실패를 400 으로 — 조용히 버리면 '걸렀다고 믿고 전량을 보는' 사고가 난다. */
  rejectInvalid(): void {
    if (this.invalid.length > 0) {
      throw new TableQueryError(400, `${this.table.name}: 해석할 수 없는 컬럼 경로 — ${this.invalid.join("; ")}`);
    }
  }
}

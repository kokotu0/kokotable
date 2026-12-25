import * as fc from "fast-check";
import { readRepoJson } from "../compare.mjs";
import { OP_SYMBOLS } from "../../../packages/core/src/filters/text";
import { PERIOD_TOKENS } from "../../../packages/core/src/filters/date";
import { OPERATORS_BY_VARIANT } from "../../../packages/core/src/filters/operators";
import type { ColumnInfo, TableInfo } from "./domain";
import type { FilterOptions, FilterPart } from "./types";

// 계약의 연산자 묶음을 이름으로 찾는다. 순서를 바꿔도 같은 종류의 연산자를 고른다.
const schema = readRepoJson("contract/table-request.schema.json") as {
  properties: { columnFilterFns: { additionalProperties: { anyOf: { enum?: string[]; const?: string }[] } } };
};
const groups = schema.properties.columnFilterFns.additionalProperties.anyOf;
function family(marker: string): string[] {
  const ops = groups.find((entry) => entry.enum?.includes(marker))?.enum;
  if (!ops) throw new Error(`계약에서 연산자 묶음을 찾지 못했습니다: ${marker}`);
  return ops;
}

const text = family("contains").filter((op) => OPERATORS_BY_VARIANT.text.includes(op as never));
const list = family("in").filter((op) => op !== "between");
const numeric = family("isEmpty");
const dates = family("inPeriod");
const relation = family("hasAny");
const linear = family("linearExact");
const pick = <T>(choices: T[]) => fc.constantFrom(...choices);
const edge = fc.constantFrom("김 철수", "배추", "주문", "gIfT", "  ", "가\t나", "　", "🍎", "%", "_", "\\", "'");

type Term = { id: string; value: unknown; op: string; tags: string[] };
type Arb = fc.Arbitrary<Term>;

function term(id: string, family: string, op: string, value: unknown, ...tags: string[]): Term {
  tags.push(`op:${family}:${op}`);
  if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) tags.push("empty");
  if (typeof value === "string") {
    if (value.includes(OP_SYMBOLS.and)) tags.push("logic:and");
    if (value.includes(OP_SYMBOLS.or)) tags.push("logic:or");
    if (value.includes(OP_SYMBOLS.not)) tags.push("logic:not");
    if (/[\s]/u.test(value)) tags.push("space");
    if (/[%_\\]/.test(value)) tags.push("wildcard");
    if (/[^\x00-\x7f]/u.test(value)) tags.push("unicode");
  }
  if (Array.isArray(value) && value.length === 2 && (value[0] == null) !== (value[1] == null)) tags.push("bound:one");
  return { id, value, op, tags };
}

function search(values: unknown[]) {
  const actual = pick(values.map(String));
  return fc.oneof(actual, actual.map((s) => s.slice(0, 1)), edge);
}

function phrase(values: unknown[]) {
  const plain = search(values);
  const word = fc.tuple(plain, fc.boolean()).map(([s, no]) => (no ? "¬ " : "") + (s.trim() || "김"));
  const logic = fc.tuple(fc.array(word, { minLength: 2, maxLength: 4 }), fc.constantFrom(" ∨ ", " ∧ "))
    .map(([terms, sep]) => terms.join(sep));
  return fc.oneof(plain, plain, logic, word);
}

function bounds(value: fc.Arbitrary<unknown>) {
  return fc.tuple(value, value, fc.constantFrom("both", "both", "low", "high", "none")).map(([a, b, mode]) => {
    const [lo, hi] = (a as number) <= (b as number) ? [a, b] : [b, a];
    return [mode === "high" || mode === "none" ? null : lo, mode === "low" || mode === "none" ? null : hi];
  });
}

function scalar(col: ColumnInfo): Arb {
  const { id, type, values, origin } = col;
  const tags = [`kind:${type}`];
  if (origin === "manyToOne") tags.push("rel:n1");
  if (origin === "computed") tags.push("computed");
  if (origin === "oneToMany") tags.push("rel:1n:dotted");
  const finish = (op: string, arb: fc.Arbitrary<unknown>, kind: string = type) =>
    arb.map((value) => term(id, kind, op, value, ...tags));
  if (type === "text" || type === "enum") {
    const words = phrase(values);
    const choices = fc.subarray([...values, "EMPTY", "", "_ALL_SELECTED"], { minLength: 1, maxLength: 3 });
    const range = type === "enum" ? ["between"] : [];
    return pick([...text, ...list, ...range]).chain((op) => {
      if (op === "between") return finish(op, fc.tuple(pick(values), pick(values)), "list");
      if (list.includes(op)) return finish(op, choices, "list");
      if (op === "empty" || op === "notEmpty") return finish(op, fc.constantFrom(true, false, null), "text");
      return finish(op, words, "text");
    });
  }
  if (type === "boolean") {
    return finish("equals", fc.oneof(fc.constantFrom(true, false, "EMPTY", 0, 1, " True "), fc.subarray([true, false, "EMPTY"])));
  }
  if (type === "date" || type === "datetime") {
    const days = values.map((v) => String(v).slice(0, 10));
    const moment = pick([...values, ...days, "2026-01-01", "2026-04-01"]);
    return pick(dates).chain((op) => {
      if (op === "inPeriod") return finish(op, pick(PERIOD_TOKENS));
      if (op.toLowerCase().includes("between")) return finish(op, bounds(moment));
      return finish(op, moment);
    });
  }
  const n = fc.oneof(pick(values), pick(values), fc.integer({ min: -10, max: 50 }), fc.constantFrom(-1, 0, 1));
  return pick(numeric).chain((op) => {
    if (op === "isEmpty") return finish(op, fc.constantFrom(true, false, null));
    if (["between", "betweenInclusive", "outsideRange"].includes(op)) return finish(op, bounds(n));
    return finish(op, n);
  });
}

function child(table: TableInfo, id: string): Arb {
  const columns = table.columns.filter((c) => c.id.startsWith(id + "."));
  const condition = pick(columns).chain((col) => {
    const column = col.id.slice(id.length + 1);
    const extra = col.type === "text" ? ["contains", "notContains", "startsWith", "endsWith", "empty", "notEmpty"]
      : ["lessThan", "greaterThan", "lessThanOrEqual", "greaterThanOrEqual"];
    return fc.tuple(pick(["equals", "notEquals", "isNull", ...extra]), pick(col.values), fc.boolean())
      .map(([operator, v, flag]) => ({ column, operator, value: ["isNull", "empty", "notEmpty"].includes(operator) ? flag : v }));
  });
  const group = fc.record({ conditions: fc.array(condition, { minLength: 1, maxLength: 3 }) });
  const nested = fc.record({ relation: fc.constant(id), groups: fc.array(group, { minLength: 1, maxLength: 3 }) });
  const quantity = fc.record({
    target_idx: pick(columns.find((c) => c.id === id + ".idx")!.values),
    quantity: fc.integer({ min: 1, max: 4 }),
    quantity_op: fc.constantFrom("eq", "lt", "lte", "gt", "gte"),
  });
  return pick([...relation, ...linear]).chain((op): Arb => {
    if (linear.includes(op)) {
      return fc.record({
        mode: fc.constant(op.slice("linear".length).toLowerCase()), relation: fc.constant(id),
        quantity_field: fc.constant("qty"), match_all: fc.boolean(),
        terms: fc.uniqueArray(quantity, { minLength: 1, maxLength: 3, selector: (t) => t.target_idx }),
      }).map((value) => term(id, "linear", op, value, "rel:1n"));
    }
    if (op.endsWith("Child")) return fc.constantFrom(true, null).map((value) => term(id, "relation", op, value, "rel:1n"));
    return nested.map((value) => term(id, "relation", op, value, "rel:1n",
      ...value.groups.flatMap((g) => g.conditions.map((c) => `child:${c.operator}`)),
      ...(value.groups.length > 1 && value.groups.some((g) => g.conditions.length > 1) ? ["rel:nested"] : [])));
  });
}

export function filterPartArb(table: TableInfo, options: FilterOptions = {}): fc.Arbitrary<FilterPart> {
  const { oneToMany = true, global = true, maxFilters = 4 } = options;
  const cols = table.columns.filter((col) => oneToMany || col.origin !== "oneToMany");
  const choices = cols.map(scalar);
  if (oneToMany) {
    for (const [id, rel] of Object.entries(table.decl.relations ?? {})) {
      if (rel.kind === "oneToMany") {
        const sub = child(table, id);
        choices.push(sub, sub, sub, sub);
      }
    }
  }
  const texts = cols.filter((c) => c.type === "text" && c.origin !== "oneToMany");
  if (texts.length >= 2) {
    const pipe = fc.shuffledSubarray(texts, { minLength: 2, maxLength: Math.min(3, texts.length) }).chain((cs) =>
      fc.tuple(pick(text), phrase(cs.flatMap((c) => c.values)), fc.boolean()).map(([op, v, b]) =>
        term(cs.map((c) => c.id).join("|"), "text", op, ["empty", "notEmpty"].includes(op) ? b : v, "pipe")));
    choices.push(pipe, pipe);
  }
  const vals = cols.filter((c) => table.decl.globalSearch.includes(c.id)).flatMap((c) => c.values);
  const lookup = global ? fc.oneof({ weight: 4, arbitrary: fc.constant("") }, search(vals)) : fc.constant("");
  const any = fc.oneof(...choices);
  const many = fc.uniqueArray(any, { selector: (t) => t.id, maxLength: maxFilters });
  const terms = maxFilters ? fc.oneof(many, many, any.map((t) => [t])) : many;
  return fc.tuple(terms, lookup).map(([filters, globalFilter]) => {
    const features = filters.flatMap((f) => f.tags);
    if (filters.length > 1) features.push("logic:columns");
    if (globalFilter) features.push("global");
    return {
      columnFilters: filters.map(({ id, value }) => ({ id, value })),
      columnFilterFns: Object.fromEntries(filters.map(({ id, op }) => [id, op])),
      globalFilter, features: [...new Set(features)],
      clientExclusion: features.includes("rel:1n:dotted") ? "server-only:one-to-many" : null,
    };
  });
}

import * as fc from "fast-check";
import { PAGE_SIZE_ALL } from "../../../packages/core/src/defaults";
import { readRepoJson } from "../compare.mjs";
import type { ColumnInfo, Domain, TableInfo } from "./domain";
import { filterPartArb } from "./filterArb";
import type { RejectDraw, TableDraw } from "./types";

const contract = readRepoJson("contract/table-request.schema.json") as {
  $defs: { Pagination: { properties: { pageSize: { minimum: number; default: number }; pageIndex: { minimum: number } } } };
};
const { pageIndex, pageSize } = contract.$defs.Pagination.properties;
const page = fc.record({
  pageIndex: fc.constantFrom(pageIndex.minimum, 0, 0, 0, 1, 2, 20),
  pageSize: fc.constantFrom(pageSize.minimum, 1, 2, 5, pageSize.default, 25, 50, PAGE_SIZE_ALL),
});
const offset = fc.constantFrom(0, 0, 0, 1, 2, 50);
const limit = fc.constantFrom(0, 1, 2, 10, 50, 50);
const pick = <T>(values: T[]) => fc.constantFrom(...values);
const scalar = (col: ColumnInfo) => col.origin !== "oneToMany";
const sortable = (col: ColumnInfo) => scalar(col) && col.collationSafe;

function operations(col: ColumnInfo) {
  const ids = ["count", "count_distinct"];
  if (col.type === "integer" || col.type === "number") ids.push("sum", "min", "max", "avg");
  if (col.type === "boolean") ids.push("count_true");
  return fc.shuffledSubarray(ids, { minLength: 1 });
}

function groupingArb(table: TableInfo, custom: boolean) {
  const keys = table.columns.filter((c) => sortable(c) && (!custom || c.id !== "amount"));
  const metric = pick(table.columns.filter((c) => c.origin === "column" && c.id !== table.primaryKey || c.origin === "computed"))
    .chain((col) => operations(col).map((ops) => [col.id, ops] as const));
  const metrics = fc.uniqueArray(metric, { selector: ([id]) => id, minLength: 1, maxLength: 3 });
  return fc.shuffledSubarray(keys, { minLength: 1, maxLength: Math.min(3, keys.length) }).chain((cols) => {
    const grouping = cols.map((col) => col.id);
    const depth = fc.integer({ min: 0, max: grouping.length - Number(custom) });
    return fc.tuple(depth, metrics, offset, limit, fc.boolean(), fc.nat(100)).map(([level, pairs, start, size, implicit, index]) => {
      const aggregation = Object.fromEntries(pairs);
      if (custom) aggregation.amount = ["p90", "sum"];
      // 같은 표의 실제 한 행에서 경로를 뽑아 깊은 단계도 자료가 있는 그룹에 닿게 한다.
      const row = table.liveRows[index % table.liveRows.length]!;
      const path = cols.slice(0, level).map((col) => ({
        key: col.id, value: col.origin === "column" ? row[col.id] : col.values[index % col.values.length],
      }));
      const groupExpansion = level === 0 && implicit && !custom ? undefined
        : { path, offset: custom ? 0 : start, limit: custom ? Math.max(1, size) : size };
      const tags = [`group:depth${cols.length}`, `group:path${level}`, level === cols.length ? "group:leaf" : "group:nodes"];
      if (!groupExpansion) tags.push("group:implicit");
      for (const [key, ops] of Object.entries(aggregation)) {
        if (level < cols.length && key !== grouping[level]) tags.push(...ops.map((op) => "agg:" + op));
      }
      return { fields: { grouping, aggregation, ...(groupExpansion && { groupExpansion }) }, tags };
    });
  });
}

function query(table: TableInfo, branch: "plain" | "group" | "p90" | "collation"): fc.Arbitrary<TableDraw> {
  const custom = branch === "p90";
  const unsafe = branch === "collation";
  const grouped = custom || branch === "group";
  const groups = grouped ? groupingArb(table, custom) : fc.constant({ fields: {}, tags: [] });
  const single = table.columns.filter(scalar);
  const sort = fc.record({
    id: pick(single.filter((col) => col.collationSafe).map((c) => c.id)), desc: fc.boolean(),
  });
  const sorting = unsafe
    ? fc.record({ id: pick(single.filter((c) => !c.collationSafe).map((c) => c.id)), desc: fc.boolean() }).map((s) => [s])
    : fc.uniqueArray(sort, { selector: (s) => s.id, maxLength: 3 });
  const filters = filterPartArb(table, { oneToMany: !unsafe && !custom, maxFilters: custom ? 1 : 4 });
  return fc.tuple(filters, groups, sorting, page).map(([part, group, order, pg]) => {
    const { clientExclusion, features, ...conditions } = part;
    const pagination = unsafe ? { pageIndex: 0, pageSize: PAGE_SIZE_ALL } : pg;
    const tags = [...features, ...group.tags, order.length > 1 ? "sort:multi" : order.length ? "sort:single" : "sort:none"];
    const expansion = "groupExpansion" in group.fields ? group.fields.groupExpansion : undefined;
    if (expansion) {
      if (expansion.limit === 0) tags.push("expansion:zero");
      if (expansion.offset >= table.liveRows.length) tags.push("expansion:beyond");
    } else if (pagination.pageSize === 0) tags.push("page:zero");
    else if (pagination.pageSize >= PAGE_SIZE_ALL) tags.push("page:all");
    else if (pagination.pageIndex * pagination.pageSize >= table.liveRows.length) tags.push("page:beyond");
    return {
      kind: "table", table: table.name,
      request: { ...conditions, ...group.fields, sorting: order, pagination },
      features: [...new Set(tags)], clientExclusion: unsafe ? "text-collation-order" : clientExclusion,
    };
  });
}

export function tableArb(domain: Domain): fc.Arbitrary<TableDraw> {
  const tables = Object.values(domain.tables);
  const orders = domain.tables.orders!;
  const weighted = [...tables, orders, orders, orders, orders, orders, domain.tables.stage_rows!];
  const plain = fc.oneof(...weighted.map((t) => query(t, "plain")));
  const grouped = fc.oneof(...weighted.map((t) => query(t, "group")));
  const p90 = fc.oneof(query(orders, "p90"), query(domain.tables.percentile_rows!, "p90"));
  const unsafe = tables.filter((t) => t.columns.some((c) => scalar(c) && !c.collationSafe));
  return fc.oneof(
    { weight: 11, arbitrary: plain },
    { weight: 6, arbitrary: grouped },
    { weight: 2, arbitrary: p90 },
    ...unsafe.map((t) => query(t, "collation")),
  );
}

export function rejectArb(domain: Domain): fc.Arbitrary<RejectDraw> {
  const columns = Object.values(domain.tables).flatMap((t) => t.columns
    .filter((c) => c.type === "text" && c.origin === "column")
    .map((c) => ({ table: t.name, id: c.id })));
  const bad = fc.constantFrom(
    ["mixed", " ∧ b ∨ c", "섞을 수 없다"],
    ["empty", " ∨ ", "빈 항"],
    ["not", "¬b", "항 중간"],
    ["length", " ∧ b".repeat(20), "최대 20"],
  );
  return fc.tuple(pick(columns), fc.constantFrom("김", "a", "🍎", "A%"), bad).map(([{ table, id }, first, [kind, suffix, detailContains]]) => ({
    kind: "reject", table, clientExclusion: null, features: [`reject:${kind}`], detailContains,
    request: {
      columnFilters: [{ id, value: first + suffix }],
      columnFilterFns: { [id]: "contains" }, pagination: { pageIndex: 0, pageSize: 10 },
    },
  }));
}

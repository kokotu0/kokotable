import assert from "node:assert/strict";
import type { TableRequest, GroupPathItem } from "../../../packages/core/src/contract";
import { PAGE_SIZE_ALL } from "../../../packages/core/src/defaults";
import { runClientCase } from "../../../packages/core/src/__tests__/conformanceClient";
import { sameValue, type ActualResult, type ConformanceCase } from "../compare.mjs";
import type { Row } from "./domain";
import { ALL_IMPLS, SERVER_IMPLS, type Impl, type Outcomes, type TableDraw } from "./types";

const rowsByTable = new Map<string, Map<unknown, Row>>();
function seedRows(table: string) {
  let rows = rowsByTable.get(table);
  if (!rows) {
    const all = runClientCase({ table, request: {} } as ConformanceCase);
    rows = new Map(all.rows!.map((r) => [r.idx, withoutNestedLists(r)]));
    rowsByTable.set(table, rows);
  }
  return rows;
}

/** 목록 안의 목록은 뺀다 — 응답에 실을지는 서버의 응답 모델이 정한다. 클라이언트의 행에만 있다. */
function withoutNestedLists(row: Row): Row {
  const bare = (child: Row) => Object.fromEntries(Object.entries(child).filter(([, value]) => !Array.isArray(value)));
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Array.isArray(value) ? value.map(bare) : value]));
}

function check(condition: unknown, impl: Impl, reason: string, value: unknown): asserts condition {
  if (!condition) throw new Error(`${impl} ${reason} ${JSON.stringify(value)}`);
}

function normalized(draw: TableDraw, impl: Impl, outcome: Outcomes[Impl]) {
  assert(outcome?.ok, impl + " 응답 없음");
  const { result, raw } = outcome;
  const { pagination, grouping = [], groupExpansion: expansion, aggregation } = draw.request as TableRequest;
  const path = expansion?.path ?? [];
  const key = grouping[path.length];
  const { pageIndex, pageSize } = pagination ?? { pageIndex: 0, pageSize: 10 };
  const offset = expansion?.offset ?? (!grouping.length && pageSize >= PAGE_SIZE_ALL ? 0 : pageIndex * pageSize);
  const limit = expansion?.limit ?? pageSize;
  const { rows, rowCount, groups } = result;
  check(typeof rowCount === "number" && Number.isSafeInteger(rowCount) && rowCount >= 0, impl, "총 건수", rowCount);
  const length = Math.max(0, Math.min(rowCount - offset, limit));
  const body = raw as { success: boolean; data: unknown; groups?: { nodes: Array<{group_key: string; aggregates: unknown}> } };
  if (impl !== "client") {
    check(body.success === true && Array.isArray(body.data), impl, "응답 형식", raw);
    check(key ? Array.isArray(body.groups?.nodes) : body.groups == null, impl, "그룹 형식", raw);
  }
  check(Array.isArray(rows) && rows.length === (key ? 0 : length), impl, "행 수", result);
  if (key) {
    check(Array.isArray(groups) && groups.length === length, impl, "그룹 수", result);
    const values = new Set();
    const nodes = groups.map((node, i) => {
      check(node.value !== undefined && !values.has(node.value) && Number.isSafeInteger(node.count) && node.count > 0, impl, "그룹", node);
      values.add(node.value);
      const wire = impl === "client" ? null : body.groups!.nodes[i]!;
      const fullPath: GroupPathItem[] = [...path, { key, value: node.value }];
      if (wire) check(wire.group_key === key && wire.aggregates != null, impl, "그룹 경로·집계", wire);
      else check(sameValue(node.path, fullPath), impl, "그룹 경로", node);
      for (const [column, fns] of Object.entries(aggregation ?? {})) {
        if ([key, "idx", "deleted"].includes(column)) continue;
        for (const fn of fns) {
          const value = node.aggregates?.[column]?.[fn];
          check(value === null || Number.isFinite(value), impl, `집계 ${column}.${fn}`, node);
          if (fn === "p90" && fns.includes("sum")) {
            check((value === null) === (node.aggregates![column]!.sum === null), impl, "금액과 90분위의 NULL 여부", node);
          }
        }
      }
      return { path: fullPath, count: node.count, aggregates: node.aggregates };
    });
    return { rowCount, nodes };
  }
  const ids = new Set();
  const shown = rows.map(withoutNestedLists);
  for (const row of shown) {
    check(!ids.has(row.idx) && sameValue(row, seedRows(draw.table).get(row.idx)), impl, "행 값·중복", row);
    ids.add(row.idx);
  }
  return { rowCount, rows: shown };
}

function unordered(page: { rows?: Row[]; rowCount: number }) {
  assert(page.rows && page.rowCount === page.rows.length, "문자 정렬 예외는 전체 행에만 적용");
  return [...page.rows].sort((a, b) => Number(a.idx) - Number(b.idx));
}

export function compareTable(draw: TableDraw, outcomes: Outcomes) {
  const impls = draw.clientExclusion === "server-only:one-to-many" ? SERVER_IMPLS : ALL_IMPLS;
  const pages = impls.map((impl) => normalized(draw, impl, outcomes[impl]));
  for (const [i, page] of pages.entries()) {
    for (let j = 0; j < i; j++) {
      const other = pages[j]!;
      const partial = impls[j] === "client" && draw.clientExclusion === "text-collation-order";
      if (!(partial ? sameValue(unordered(page), unordered(other)) : sameValue(page, other))) {
        throw new Error(`${impls[j]} ≠ ${impls[i]} ${JSON.stringify(other)} ≠ ${JSON.stringify(page)}`);
      }
    }
  }
  const first = pages[0]!;
  return !!(first.nodes ?? first.rows)?.length;
}

export function numericP90(result: ActualResult) {
  return result.groups?.some((g) => Object.values(g.aggregates ?? {}).some((v) => Number.isFinite(v.p90))) ?? false;
}

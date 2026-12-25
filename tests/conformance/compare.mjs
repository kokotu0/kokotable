// 공통 시험 묶음의 비교 규칙 — vitest 실행기(packages/core/src/conformance.test.ts)와 HTTP 실행기(tests/conformance/conformance.mjs)가
// 함께 쓴다. pytest 실행기(servers/python/tests/test_conformance.py)는 같은 규칙을 파이썬으로 옮겨 둔다. 규칙은 README '비교'.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CONFORMANCE_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(CONFORMANCE_DIR, "../..");

/** 저장소 루트 기준 경로의 JSON. */
export const readRepoJson = (relative) => JSON.parse(readFileSync(path.join(REPO_ROOT, relative), "utf8"));
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/** 케이스 파일 원문 — `[{ file, doc }]`, 파일 이름 순. */
export function loadCaseFiles() {
  const dir = path.join(CONFORMANCE_DIR, "cases");
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((file) => ({ file, doc: readJson(path.join(dir, file)) }));
}

/** 케이스 전부 — 파일 이름 순. 케이스마다 영역(파일 이름)과 요청 본문(requestRef 를 푼 것)을 붙인다. */
export function loadCases() {
  const out = [];
  for (const { file, doc } of loadCaseFiles()) {
    for (const c of doc.cases) {
      const request = c.requestRef ? readJson(path.join(REPO_ROOT, c.requestRef)).request : c.request;
      out.push({ ...c, area: file.replace(/\.json$/, ""), request: request ?? {} });
    }
  }
  return out;
}

/** `without` 의 기능이 필요한 케이스를 그 기능이 없는 서버의 기대(400)로 바꾼다 — 답하지 못하면 거절해야 한다. */
export function withoutFeatures(cases, without) {
  return cases.map((c) => (without.includes(c.needs) ? { ...c, expect: { error: { status: 400 } } } : c));
}

export function loadTables() {
  return readJson(path.join(CONFORMANCE_DIR, "seed/tables.json")).tables;
}

export function loadRows() {
  const data = readJson(process.env.KOKO_PIVOT_ROWS || path.join(CONFORMANCE_DIR, "seed/rows.json"));
  return Object.fromEntries(Object.entries(data).filter(([key]) => !key.startsWith("$")));
}

/** 정렬이 걸린 요청은 순서까지, 아니면 집합으로 본다 — 케이스가 `expect.ordered` 로 바꿀 수 있다. */
export function isOrdered(c) {
  if (typeof c.expect?.ordered === "boolean") return c.expect.ordered;
  return Array.isArray(c.request?.sorting) && c.request.sorting.length > 0;
}

/** 숫자는 상대 오차 1e-9 까지 같다 — AVG 같은 실수 집계가 DB · 언어마다 마지막 자리에서 갈린다. */
export function sameValue(expected, actual) {
  if (typeof expected === "number" && typeof actual === "number") {
    if (Number.isNaN(expected) || Number.isNaN(actual)) return Number.isNaN(expected) && Number.isNaN(actual);
    return Math.abs(expected - actual) <= 1e-9 * Math.max(1, Math.abs(expected), Math.abs(actual));
  }
  if (expected === null || actual === null || typeof expected !== "object" || typeof actual !== "object") {
    return expected === actual;
  }
  if (Array.isArray(expected) !== Array.isArray(actual)) return false;
  if (Array.isArray(expected)) {
    return expected.length === actual.length && expected.every((value, i) => sameValue(value, actual[i]));
  }
  const keys = Object.keys(expected);
  return keys.length === Object.keys(actual).length && keys.every((key) => key in actual && sameValue(expected[key], actual[key]));
}

const show = (value) => JSON.stringify(value);

function compareIds(expected, actual, ordered) {
  if (!Array.isArray(actual)) return [`ids: 행이 없다 (받은 값 ${show(actual)})`];
  if (ordered) return sameValue(expected, actual) ? [] : [`ids (순서까지): 기대 ${show(expected)} · 받음 ${show(actual)}`];
  const sort = (list) => [...list].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return sameValue(sort(expected), sort(actual)) ? [] : [`ids (집합): 기대 ${show(sort(expected))} · 받음 ${show(sort(actual))}`];
}

function compareRows(expected, actual, primaryKey) {
  const problems = [];
  for (const want of expected) {
    const got = (actual ?? []).find((row) => row?.[primaryKey] === want[primaryKey]);
    if (!got) {
      problems.push(`rows: ${primaryKey}=${show(want[primaryKey])} 행이 없다`);
      continue;
    }
    for (const [key, value] of Object.entries(want)) {
      if (!sameValue(value, got[key])) problems.push(`rows[${primaryKey}=${show(want[primaryKey])}].${key}: 기대 ${show(value)} · 받음 ${show(got[key])}`);
    }
  }
  return problems;
}

function compareGroups(expected, actual) {
  if (!Array.isArray(actual)) return [`groups: 그룹 노드가 없다 (받은 값 ${show(actual)})`];
  const problems = [];
  if (expected.length !== actual.length) {
    problems.push(`groups: 기대 ${expected.length}개 ${show(expected.map((g) => g.value))} · 받음 ${actual.length}개 ${show(actual.map((g) => g.value))}`);
    return problems;
  }
  expected.forEach((want, i) => {
    const got = actual[i];
    if (!sameValue(want.value, got.value)) problems.push(`groups[${i}].value: 기대 ${show(want.value)} · 받음 ${show(got.value)}`);
    if (want.count !== got.count) problems.push(`groups[${i}].count: 기대 ${want.count} · 받음 ${got.count}`);
    // 집계는 열 이름까지 같아야 한다 — 묶은 열을 집계하지 않는다는 규칙이 여기서 걸린다
    if (want.aggregates !== undefined && !sameValue(want.aggregates, got.aggregates ?? {})) {
      problems.push(`groups[${i}].aggregates: 기대 ${show(want.aggregates)} · 받음 ${show(got.aggregates)}`);
    }
  });
  return problems;
}

const dimsKey = (dims) => show(Object.keys(dims).sort().map((key) => [key, dims[key]]));

function comparePivot(expected, actual) {
  if (!Array.isArray(actual)) return [`pivot: 칸이 없다 (받은 값 ${show(actual)})`];
  const problems = [];
  const byDims = new Map(actual.map((fact) => [dimsKey(fact.dims), fact]));
  if (expected.length !== actual.length) {
    problems.push(`pivot: 칸 수 기대 ${expected.length} · 받음 ${actual.length} (받은 칸 ${show(actual.map((f) => f.dims))})`);
  }
  for (const want of expected) {
    const got = byDims.get(dimsKey(want.dims));
    if (!got) {
      problems.push(`pivot: 칸 ${show(want.dims)} 이 없다`);
      continue;
    }
    for (const [key, value] of Object.entries(want.values)) {
      if (!sameValue(value, got.values?.[key])) problems.push(`pivot ${show(want.dims)} ${key}: 기대 ${show(value)} · 받음 ${show(got.values?.[key])}`);
    }
  }
  return problems;
}

/**
 * 기대(`c.expect`)와 실제를 견준다 — 틀린 곳마다 한 줄, 맞으면 빈 배열.
 * `actual` 은 실행기가 맞춘 모양: `{ ids, rowCount, rows, groups: [{value, count, aggregates}], pivot: [{dims, values}], globalFilterFields }`
 * 또는 `{ error: { status, detail } }`.
 */
export function compareCase(c, actual, primaryKey = "idx") {
  const expect = c.expect;
  if (expect.error) {
    if (!actual.error) return [`오류 ${expect.error.status} 를 기대했는데 성공했다 (ids ${show(actual.ids)})`];
    const problems = [];
    if (actual.error.status !== expect.error.status) problems.push(`오류 상태: 기대 ${expect.error.status} · 받음 ${actual.error.status}`);
    const detail = String(actual.error.detail ?? "");
    const { detailPrefix, detailContains } = expect.error;
    if (expect.error.detail !== undefined && detail !== expect.error.detail) problems.push(`오류 문구: 기대 ${show(expect.error.detail)} · 받음 ${show(detail)}`);
    if (detailPrefix !== undefined && !detail.startsWith(detailPrefix)) problems.push(`오류 문구: 기대 앞부분 ${show(detailPrefix)} · 받음 ${show(detail)}`);
    if (detailContains !== undefined && !detail.includes(detailContains)) problems.push(`오류 문구: 기대 포함 ${show(detailContains)} · 받음 ${show(detail)}`);
    return problems;
  }
  if (actual.error) return [`오류가 났다: ${actual.error.status} ${show(actual.error.detail)}`];
  const problems = [];
  if (expect.ids !== undefined) problems.push(...compareIds(expect.ids, actual.ids, isOrdered(c)));
  if (expect.rowCount !== undefined && expect.rowCount !== actual.rowCount) problems.push(`rowCount: 기대 ${expect.rowCount} · 받음 ${actual.rowCount}`);
  if (expect.rows !== undefined) problems.push(...compareRows(expect.rows, actual.rows, primaryKey));
  if (expect.groups !== undefined) problems.push(...compareGroups(expect.groups, actual.groups));
  if (expect.pivot !== undefined) problems.push(...comparePivot(expect.pivot, actual.pivot));
  if (expect.pivot && expect.ordered && actual.pivot) {
    const axes = c.pivot.axes[0].map(axis => axis.alias || ((axis.transform ?? "none") === "none" ? axis.source : `${axis.source}_${axis.transform}`));
    const order = facts => [...new Set(facts.map(fact => show(axes.map(key => fact.dims[key]))))];
    const want = order(expect.pivot), got = order(actual.pivot);
    if (show(want) !== show(got)) problems.push(`피벗 행 순서: 기대 ${show(want)} · 받음 ${show(got)}`);
  }
  if (expect.globalFilterFields !== undefined) {
    // 전역 검색이 실제로 본 열(meta.globalFilterFields) — 차례는 뜻이 없어 집합으로 본다
    const want = [...expect.globalFilterFields].sort();
    const got = Array.isArray(actual.globalFilterFields) ? [...actual.globalFilterFields].sort() : actual.globalFilterFields;
    if (JSON.stringify(want) !== JSON.stringify(got)) problems.push(`globalFilterFields: 기대 ${show(want)} · 받음 ${show(got)}`);
  }
  return problems;
}

/** 서버 응답(TableResponse · PivotLongResult JSON)을 비교 모양으로. */
export function fromTableResponse(body, primaryKey = "idx") {
  const data = Array.isArray(body?.data) ? body.data : [];
  return {
    ids: data.map((row) => row?.[primaryKey]),
    rowCount: body?.meta?.total_count,
    globalFilterFields: body?.meta?.globalFilterFields,
    rows: data,
    groups: body?.groups?.nodes?.map((node) => ({ value: node.group_value, count: node.count, aggregates: node.aggregates ?? {} })),
  };
}

export function fromPivotResponse(body) {
  return { pivot: (body?.facts ?? []).map((fact) => ({ dims: fact.dim_values, values: fact.values })) };
}

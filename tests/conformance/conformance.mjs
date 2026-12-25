#!/usr/bin/env node
// 공통 시험 묶음의 HTTP 실행기 — 씨앗 DB 에 붙여 띄운 백엔드에 서버 케이스를 보내 기대값과 견준다.
//
//   npm run conformance -- http://127.0.0.1:8790             # 서버 케이스 전부
//   npm run conformance -- http://127.0.0.1:8790 --area text  # 영역 하나(케이스 파일 이름)
//   npm run conformance -- http://127.0.0.1:8790 --without lists  # 목록 기능이 없는 백엔드 — needs: "lists" 케이스는 400 이어야 한다
//
// 약속(tests/conformance/README.md 'HTTP'): POST {base}/{table}/query 에 TableRequest → TableResponse,
// POST {base}/{table}/pivot 에 {request, spec} → PivotLongResult, 잘못된 요청은 400 {detail}.
// 하나라도 다르면 무엇이 어떻게 다른지 적고 1 로 끝난다.
import { writeFileSync } from "node:fs";
import { compareCase, fromPivotResponse, fromTableResponse, loadCases, loadTables, withoutFeatures } from "./compare.mjs";

function usage(message) {
  if (message) console.error(message);
  console.error("쓰는 법: npm run conformance -- <백엔드 주소> [--area <영역>] [--case <이름 일부>] [--without lists]");
  process.exit(2);
}

const args = process.argv.slice(2);
const base = args.find((arg) => /^https?:\/\//.test(arg))?.replace(/\/+$/, "");
if (!base) usage("백엔드 주소가 없다 (예: http://127.0.0.1:8790)");
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const area = option("--area");
const only = option("--case");

const output = option("--responses");
const responses = [];
const tables = loadTables();
const without = option("--without")?.split(",") ?? [];
if (without.some((name) => name !== "lists")) usage(`모르는 기능: ${without.join(",")}`);
const cases = withoutFeatures(loadCases(), without).filter((c) => c.modes.includes("server") && (!area || c.area === area) && (!only || c.case.includes(only)));
if (cases.length === 0) usage("고른 케이스가 없다");

async function post(url, body) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    return { transport: `${url} 에 닿지 못했다: ${error.cause?.message ?? error.message}` };
  }
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    // JSON 이 아닌 답(글자 500 등)은 이 사례만 실패 — 서버에 닿지 못한 것과 달리 다음 사례는 계속 돈다
    return { badBody: `${url} → ${response.status}, JSON 이 아니다: ${text.slice(0, 200)}` };
  }
  return { status: response.status, json, text };
}

async function runCase(c) {
  const primaryKey = tables[c.table]?.primaryKey ?? "idx";
  const url = `${base}/${c.table}/${c.pivot ? "pivot" : "query"}`;
  const result = await post(url, c.pivot ? { request: c.request, spec: c.pivot } : c.request);
  if (result.transport) return { problems: [result.transport], fatal: true };
  if (result.badBody) return { problems: [result.badBody] };
  if (output) {
    // 비교 파일을 쓸 때 JS 실수 변환으로 원본의 유효 숫자가 사라지지 않도록 한다.
    const json = JSON.parse(result.text, (key, value, ctx) => typeof value === "number" ? JSON.rawJSON(ctx.source) : value);
    responses.push({ name: c.case, status: result.status, json });
  }
  if (result.status !== 200) {
    const detail = typeof result.json?.detail === "string" ? result.json.detail : JSON.stringify(result.json?.detail ?? result.json);
    return { problems: compareCase(c, { error: { status: result.status, detail } }, primaryKey) };
  }
  const actual = c.pivot ? fromPivotResponse(result.json) : fromTableResponse(result.json, primaryKey);
  return { problems: compareCase(c, actual, primaryKey) };
}

let failed = 0;
const byArea = new Map();
for (const c of cases) {
  const { problems, fatal } = await runCase(c);
  const tally = byArea.get(c.area) ?? { pass: 0, fail: 0 };
  if (problems.length === 0) {
    tally.pass += 1;
  } else {
    tally.fail += 1;
    failed += 1;
    console.log(`✗ [${c.area}] ${c.case}  (${c.table})`);
    for (const problem of problems) console.log(`    ${problem}`);
    console.log(`    요청: ${JSON.stringify(c.pivot ? { request: c.request, spec: c.pivot } : c.request)}`);
  }
  byArea.set(c.area, tally);
  if (fatal) {
    console.log("백엔드에 닿지 못해 멈춘다.");
    process.exit(1);
  }
}

if (output) writeFileSync(output, JSON.stringify(responses));
for (const [name, tally] of byArea) console.log(`${tally.fail ? "✗" : "✓"} ${name}: ${tally.pass} 통과${tally.fail ? ` · ${tally.fail} 실패` : ""}`);
console.log(`공통 시험 묶음 (HTTP ${base}): ${cases.length - failed}/${cases.length} 통과`);
process.exit(failed ? 1 : 0);

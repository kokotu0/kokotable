import assert from "node:assert/strict";
import { parseArgs } from "node:util";
import { createHash } from "node:crypto";
import Ajv2020 from "ajv/dist/2020.js";
import * as fc from "fast-check";
import { runClientCase } from "../../../packages/core/src/__tests__/conformanceClient";
import { fromPivotResponse, fromTableResponse, readRepoJson, type ConformanceCase } from "../compare.mjs";
import { loadDomain } from "./domain";
import { compareTable, numericP90 } from "./compareTable";
import { tableArb, rejectArb } from "./tableArb";
import { pivotArb, comparePivot } from "./pivot";
import { ALL_IMPLS, SERVER_IMPLS, type Draw, type DrawKind, type Outcome, type Outcomes } from "./types";

const { values: options } = parseArgs({ options: {
  kind: { type: "string" }, seed: { type: "string" }, path: { type: "string" },
  runs: { type: "string" }, workers: { type: "string", default: "8" },
} });
const domain = loadDomain();
const ajv = new Ajv2020({ strict: false });
const requestSchema = ajv.compile(readRepoJson("contract/table-request.schema.json") as object);
const fileSchema = ajv.compile(readRepoJson("tests/conformance/schema/case.schema.json") as object);
const urls = SERVER_IMPLS.map((key) => {
  const url = new URL(process.env[key.toUpperCase() + "_URL"] ?? "");
  assert(url.hostname === "127.0.0.1" && url.protocol === "http:");
  return url.origin;
});
assert.equal(new Set(urls).size, SERVER_IMPLS.length);
const db = process.env.DIALECT;
const kinds: DrawKind[] = ["table", "pivot", "reject"];
const selected = kinds.filter((kind) => !options.kind || kind === options.kind);
assert(selected.length && (!options.path || (options.seed && options.kind)), "--kind table|pivot|reject, --path에는 --seed와 --kind 필요");
const defaults = { table: 320, pivot: 64, reject: 8 };
const seeds = options.seed ? [Number(options.seed)] : Array.from({ length: 32 }, (_, i) => 71001 + i);
const workers = Number(options.workers);
assert(seeds.every(Number.isSafeInteger) && Number.isSafeInteger(workers) && workers > 0);
const sources: Record<DrawKind, fc.Arbitrary<Draw>> = {
  table: tableArb(domain), reject: rejectArb(domain), pivot: pivotArb(domain),
};

async function send(draw: Draw, base: string): Promise<Outcome> {
  const start = performance.now();
  const pivot = draw.kind === "pivot";
  const response = await fetch(`${base}/${draw.table}/${pivot ? "pivot" : "query"}`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify(pivot ? { request: draw.request, spec: draw.spec } : draw.request),
  });
  const text = await response.text();
  const ms = performance.now() - start;
  if (response.status !== 200) {
    const detail = response.status === 400 ? JSON.parse(text).detail : text.slice(0, 500);
    return { ok: false, kind: "status", status: response.status, detail, ms };
  }
  const raw = JSON.parse(text);
  return { ok: true, result: pivot ? fromPivotResponse(raw) : fromTableResponse(raw), raw, ms };
}

function client(draw: Draw): Outcome {
  let raw: unknown;
  const start = performance.now();
  const result = runClientCase({
    table: draw.table, request: draw.request ?? {}, pivot: draw.kind === "pivot" ? draw.spec : undefined,
  } as ConformanceCase, (pivot) => { raw = pivot; });
  const ms = performance.now() - start;
  if (result.error) return { ok: false, kind: "status", ...result.error, ms };
  return { ok: true, result, raw, ms };
}

async function evaluate(draw: Draw) {
  const request = draw.request ?? {};
  assert(requestSchema(request), ajv.errorsText(requestSchema.errors));
  if (draw.kind === "pivot") {
    assert(!["grouping", "groupExpansion", "aggregation"].some((key) => key in request));
    const item = { table: draw.table, request, case: "축 검사", modes: ["server"], expect: { pivot: [] }, pivot: draw.spec };
    assert(fileSchema({ description: "", cases: [item] }), ajv.errorsText(fileSchema.errors));
  }
  const outcomes: Outcomes = {};
  await Promise.all(SERVER_IMPLS.map(async (key, i) => {
    outcomes[key] = await send(draw, urls[i]!);
  }));
  if (draw.clientExclusion !== "server-only:one-to-many") outcomes.client = client(draw);
  if (draw.kind === "reject") {
    for (const impl of ALL_IMPLS) {
      const got = outcomes[impl];
      assert(got && !got.ok && got.kind === "status" && got.status === 400 && typeof got.detail === "string"
        && got.detail.includes(draw.detailContains), impl + " 거절 사유 " + JSON.stringify(got));
    }
    return { nonempty: false, p90: false };
  }
  for (const [key, got] of Object.entries(outcomes)) {
    if (!got.ok) throw new Error(key + " 응답 오류 " + JSON.stringify(got));
  }
  const nonempty = draw.kind === "pivot" ? comparePivot(draw, outcomes) : compareTable(draw, outcomes);
  const p90 = outcomes.python?.ok && numericP90(outcomes.python.result);
  return { nonempty, p90 };
}

type Stats = { matched: number; nonempty: number; four: number; partial: number; serverOnly: number; p90: number; unique: Set<string> };
const stats = new Map<string, Stats>();
const coverage = new Map<string, [number, number]>();
const failures: string[] = [];
function record(draw: Draw, { nonempty, p90 }: Awaited<ReturnType<typeof evaluate>>) {
  const grouped = draw.kind === "table" && !!draw.request.grouping;
  const branches: string[] = [draw.kind];
  if (draw.kind === "table") branches.push(grouped ? "group" : "plain");
  if (draw.features.includes("agg:p90")) branches.push("custom");
  const identity = JSON.stringify([draw.table, draw.request, draw.kind === "pivot" && draw.spec]);
  for (const name of branches) {
    const entry: Stats = stats.get(name) ?? { matched: 0, nonempty: 0, four: 0, partial: 0, serverOnly: 0, p90: 0, unique: new Set() };
    entry.matched++;
    entry.unique.add(identity);
    if (nonempty) entry.nonempty++;
    if (p90) entry.p90++;
    if (draw.clientExclusion === "text-collation-order") entry.partial++;
    else if (draw.clientExclusion) entry.serverOnly++;
    else entry.four++;
    stats.set(name, entry);
  }
  for (const feature of new Set(draw.features)) {
    const key = draw.kind + "/" + feature;
    const pair: [number, number] = coverage.get(key) ?? [0, 0];
    pair[0]++;
    if (nonempty) pair[1]++;
    coverage.set(key, pair);
  }
}

async function batch(kind: DrawKind, seed: number) {
  const numRuns = options.path ? 1 : Number(options.runs ?? defaults[kind]);
  assert(Number.isSafeInteger(numRuns) && numRuns > 0);
  let shrinking = false;
  const property = fc.asyncProperty(sources[kind], async (draw) => {
    try {
      const facts = await evaluate(draw);
      if (!shrinking) record(draw, facts);
    } catch (err) {
      shrinking = true;
      throw err;
    }
  });
  if (options.path) {
    // 축소 경로를 fc.check 에 주면 해당 반례 뒤의 다른 축소 후보까지 실행한다.
    const [input] = fc.sample(fc.tuple(sources[kind]), { seed, path: options.path, numRuns: 1 });
    assert(input, "경로에 해당하는 요청 없음");
    const [draw] = input;
    console.log("재현", JSON.stringify(draw));
    record(draw, await evaluate(draw));
    return;
  }
  const result = await fc.check(property, { seed, numRuns });
  if (result.failed) {
    const replay = `--kind ${kind} --seed ${seed} --path ${result.counterexamplePath}`;
    const message = JSON.stringify({ db, replay, shrinks: result.numShrinks, draw: result.counterexample?.[0], error: String(result.errorInstance).slice(0, 900) });
    failures.push(message);
  }
}

// 시드마다 독립된 난수열이다. 일꾼 수나 응답 순서가 입력에 영향을 주지 않는다.
const queue = seeds.flatMap((seed) => selected.map((kind) => ({ kind, seed })));
await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async () => {
  for (let task = queue.shift(); task; task = queue.shift()) await batch(task.kind, task.seed);
}));
console.log(db, "seeds", seeds.join(","), "failed batches", failures.length);
for (const message of failures.sort()) console.error(message);
for (const [key, value] of [...stats].sort()) {
  const unique = [...value.unique].sort();
  console.log(db, key, JSON.stringify({ ...value, unique: unique.length, sha256: createHash("sha256").update(JSON.stringify(unique)).digest("hex") }));
}
if (failures.length) {
  process.exitCode = 1;
  const samples = new Map<string, string>();
  for (const line of failures) {
    const { replay, draw, error } = JSON.parse(line);
    const reason = error.split(" {")[0].slice(0, 68);
    if (!samples.has(reason)) samples.set(reason, [db, replay, draw?.table, error.slice(0, 170)].join(" "));
  }
  for (const sample of samples.values()) console.error("원인", sample);
}
else {
  for (const kind of selected) {
    const entries = [...coverage].filter(([key]) => key.startsWith(kind + "/")).sort();
    console.log(db, kind, "빈도/비지 않음", entries.map(([key, pair]) => key.split("/")[1] + "=" + pair.join("/")).join(" "));
    assert.equal(stats.get(kind)?.matched, seeds.length * (options.path ? 1 : Number(options.runs ?? defaults[kind])));
    if (!options.path && !options.seed && !options.runs && kind !== "reject") {
      assert(stats.get(kind)!.nonempty && stats.get(kind)!.four);
      if (kind === "table") assert(stats.get("plain")?.nonempty && stats.get("group")?.nonempty && stats.get("custom")?.p90);
    }
  }
}

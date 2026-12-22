/**
 * 타입 레벨 검증 — 셀·집계·export 레지스트리 (설계 문서 4절).
 * 런타임 코드가 아니다. 컴파일이 통과하면 성립한다 (`npx tsc -p packages/core/checks`).
 */
import type { AggregationDef, ExportFormatterDef, AggregationId } from "../src";
import type { AggregationSpec, AggFnKey } from "../src/engine";
import type { Registry } from "../src/engine";
import { defineAggregation, defineExportFormatter, toCsv } from "../src";
import { aggregations, exportFormatters } from "../src/engine";
import { createRegistry } from "../src/engine";
import { aggregateValues, formatExportValue } from "../src/engine";

// ─────────────────────────────────────────────────────────────
// 집계 — compute 시그니처 · id 타입
// ─────────────────────────────────────────────────────────────

/** 올바른 정의: (values, ctx) → unknown, applies(dataType) → boolean */
const p90 = defineAggregation({
  id: "p90", label: "90분위", shortLabel: "P90",
  applies: (dataType) => dataType === "number",
  compute: (values, ctx) => {
    // ctx 는 AggregateContext — totalCount · columnId 만 있다
    const _total: number | undefined = ctx.totalCount;
    const _column: string | undefined = ctx.columnId;
    const nums = values.filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    return nums[Math.floor(nums.length * 0.9)] ?? null;
  },
});

defineAggregation({
  id: "bad_compute", label: "x", shortLabel: "x", applies: () => true,
  // @ts-expect-error — compute 는 (values: unknown[], ctx) 다. 숫자 배열을 요구하면 안 된다
  compute: (values: number[]) => values.reduce((a, b) => a + b, 0),
});

// @ts-expect-error — applies 는 dataType 하나만 받고 boolean 을 돌려준다
defineAggregation({ id: "bad_applies", label: "x", shortLabel: "x", applies: () => "yes", compute: () => 0 });

// @ts-expect-error — id 는 문자열이어야 한다
defineAggregation({ id: 90, label: "x", shortLabel: "x", applies: () => true, compute: () => 0 });

// 내장 키는 자동완성되고 사용자 id 도 문자열로 들어온다
const _builtin: AggFnKey = "sum";
const _custom: AggregationId = "p90";
// @ts-expect-error — AggFnKey 는 내장 키만
const _notBuiltin: AggFnKey = "p90";
const _spec: AggregationSpec = { amount: ["sum", "p90"] };
// @ts-expect-error — 명세의 함수는 문자열
const _badSpec: AggregationSpec = { amount: [1] };

// with() 는 같은 타입의 레지스트리를 돌려주고 원본은 그대로다
const derived: Registry<AggregationDef> = aggregations.with({ add: [p90], remove: ["mode"] });
const _value: unknown = aggregateValues([1, 2, 3], "p90", {}, derived);
// @ts-expect-error — 다른 정의 타입의 레지스트리는 넘길 수 없다
aggregateValues([1], "sum", {}, exportFormatters);

// ─────────────────────────────────────────────────────────────
// export 포맷터 — format 시그니처 · when 인자
// ─────────────────────────────────────────────────────────────

const won = defineExportFormatter({
  id: "won",
  when: (column) => column.dataType === "number" && column.id.endsWith("_amount"),
  format: (value, column) => `${String(value)} (${column.header})`,
});

// @ts-expect-error — format 은 문자열을 돌려줘야 한다
defineExportFormatter({ id: "bad_format", format: (value) => Number(value) });

// @ts-expect-error — when 은 ExportColumn 하나를 받는다 (value 는 없다)
defineExportFormatter({ id: "bad_when", when: (column, value) => value !== null, format: () => "" });

const fmt: Registry<ExportFormatterDef> = exportFormatters.with({ add: [won] });
const _s: string = formatExportValue(1, { id: "a_amount", header: "금액", dataType: "number" }, fmt);
const _csv: string = toCsv({ headers: ["a"], columnKeys: ["a"], rows: [{ a: 1 }] }, { formatters: [won] });

// ─────────────────────────────────────────────────────────────
// 레지스트리 — 항목은 { id: string } 이어야 한다
// ─────────────────────────────────────────────────────────────

const _ok = createRegistry<{ id: string; n: number }>([{ id: "a", n: 1 }]);
// @ts-expect-error — id 없는 항목 타입은 레지스트리를 만들 수 없다
createRegistry<{ n: number }>();

export { p90, won, _builtin, _custom, _notBuiltin, _spec, _badSpec, _value, _s, _csv, _ok };

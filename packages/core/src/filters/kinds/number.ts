import type { NumberOperator } from "../operators";
import { NUMBER_OPERATORS } from "../operators";
import { defineFilterKind, operatorTable } from "../kind";
import { matchNumber } from "../number";
import { describeRange, describeScalar } from "../describe";
import { isUnsetFilterValue } from "../../utils/getValue";

/** 숫자 범위의 한쪽 끝 — `null` 이면 그쪽이 열린 범위다. */
export type NumberBound = number | null;
/** 단일 값 · 범위 `[lo, hi]`(빈 쪽 null) · `isEmpty` 방향 boolean. */
export type NumberFilterValue = number | [NumberBound, NumberBound] | boolean;

const RANGE: ReadonlySet<string> = new Set(["between", "betweenInclusive", "outsideRange"]);

/** 내장 숫자 필터 kind — 백엔드 숫자 연산자 전부를 받고, 기본 연산자는 닫힌 범위 `betweenInclusive` 다. */
export const numberKind = defineFilterKind({
  id: "number",
  dataKind: "number",
  variant: "number",
  operators: operatorTable<NumberOperator, NumberFilterValue>(NUMBER_OPERATORS, (op) => ({
    client: (cell, value) => matchNumber(cell, value, op),
    describe: (value, ctx) =>
      RANGE.has(op) ? describeRange(value, ctx) : describeScalar(value, ctx),
    valueless: op === "isEmpty",
  })),
  defaultOperator: "betweenInclusive",
  offered: ["betweenInclusive", "outsideRange", "isEmpty"],
  isEmpty: isUnsetFilterValue,
});

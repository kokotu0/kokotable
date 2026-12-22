import type { LinearOperator } from "../operators";
import { LINEAR_OPERATORS } from "../operators";
import { defineFilterKind, operatorTable } from "../kind";
import { matchLinear, type LinearFilterValue } from "../linear";
import { describeLinear } from "../describe";

export type { LinearFilterValue };

/** 선형결합(수량 조건) — `terms` 가 비면 미입력 */
export const linearKind = defineFilterKind({
  id: "linear",
  variant: "linear",
  operators: operatorTable<LinearOperator, LinearFilterValue>(LINEAR_OPERATORS, (op) => ({
    client: (_cell, value, ctx) => matchLinear(ctx.row, ctx.columnId, value, op),
    describe: (value, ctx) => describeLinear(value, ctx),
  })),
  defaultOperator: "linearContains",
  offered: ["linearContains", "linearExists", "linearExact"],
  isEmpty: (value) => !value?.terms?.length,
});

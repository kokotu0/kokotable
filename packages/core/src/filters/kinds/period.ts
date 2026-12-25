import { defineFilterKind } from "../kind";
import { matchInPeriod, PERIOD_TOKENS } from "../date";
import { describeScalar } from "../describe";

/** 상대 기간 토큰 (`thisMonth` …) — 백엔드 `servers/python/src/kokotable_server/query/filters/date.py` 와 1:1 */
export type PeriodFilterValue = string;

/** 기간 토큰만 고르는 날짜 컬럼 — `date` kind 의 `inPeriod` 하나를 떼어 낸 것 */
export const periodKind = defineFilterKind({
  id: "period",
  dataKind: "date",
  variant: "date",
  operators: {
    inPeriod: {
      client: (cell, value: PeriodFilterValue, ctx) => matchInPeriod(cell, value, ctx.now),
      describe: (value, ctx) => ctx.labels.periods?.[value] ?? describeScalar(value, ctx),
    },
  },
  defaultOperator: "inPeriod",
  isEmpty: (value) => !value || !PERIOD_TOKENS.includes(String(value)),
});

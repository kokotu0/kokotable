import { defineFilterKind } from "../kind";
import { describeScalar } from "../describe";
import { isUnsetFilterValue } from "../../utils/getValue";
import { EMPTY_FILTER_VALUE, filterValueToBoolean, matchBooleanFilter } from "../list";

/** 참거짓 필터 값 — `true`/`false`(또는 문자열 `"true"`·`"false"`)나 비어 있음 센티널 `EMPTY_FILTER_VALUE`. */
export type BooleanFilterValue = boolean | "true" | "false" | typeof EMPTY_FILTER_VALUE;

/** 백엔드는 `equals` 만 — 값은 참거짓으로 읽는다(`"true"`·`"1"`·`1` 은 참). 목록이면 하나라도 맞으면 */
export const booleanKind = defineFilterKind({
  id: "boolean",
  dataKind: "boolean",
  variant: "boolean",
  operators: {
    equals: {
      client: (cell, value: BooleanFilterValue | BooleanFilterValue[]) => matchBooleanFilter(cell, value),
      describe: (value, ctx) => {
        const mapped = ctx.options?.find((o) => o.value === String(value))?.label;
        if (mapped !== undefined) return mapped;
        if (value === EMPTY_FILTER_VALUE) return ctx.labels.empty;
        return filterValueToBoolean(value) === true ? ctx.labels.yes : ctx.labels.no;
      },
    },
  },
  defaultOperator: "equals",
  isEmpty: isUnsetFilterValue,
});

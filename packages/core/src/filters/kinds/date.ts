import type { DateOperator } from "../operators";
import { DATE_OPERATORS } from "../operators";
import { defineFilterKind, operatorTable } from "../kind";
import { matchDate, matchDateEmpty } from "../date";
import { describeRange, describeScalar } from "../describe";
import { isUnsetFilterValue } from "../../utils/getValue";
import { toDateOnly } from "../../utils/dateText";

/** 날짜 범위의 한쪽 끝 — `YYYY-MM-DD` 문자열이나 Date, `null` 이면 그쪽이 열린 범위다. */
export type DateBound = string | Date | null;
/** `YYYY-MM-DD`(또는 Date) 하나 · 범위 `[lo, hi]` · `inPeriod` 토큰 · `isEmpty` 방향 boolean */
export type DateFilterValue = string | Date | [DateBound, DateBound] | boolean;

const RANGE: ReadonlySet<string> = new Set(["between", "betweenInclusive", "dateBetween"]);

/**
 * date · datetime 공용. `inPeriod` 도 백엔드 `DateFilter` 의 연산자라 여기 포함한다
 * (`period` kind 는 기간 토큰만 쓰는 컬럼용 축약본).
 */
export const dateKind = defineFilterKind({
  id: "date",
  dataKind: "date",
  variant: "date",
  // `isEmpty` 는 백엔드가 열 종류와 상관없이 처리하는 연산자라 날짜 연산자 목록 뒤에 따로 붙인다
  operators: operatorTable<DateOperator, DateFilterValue>([...DATE_OPERATORS, "isEmpty"], (op) => ({
    client: (cell, value, ctx) => (op === "isEmpty" ? matchDateEmpty(cell, value) : matchDate(cell, value, op, ctx.now)),
    describe: (value, ctx) => {
      if (op === "inPeriod") return ctx.labels.periods?.[String(value)] ?? describeScalar(value, ctx);
      return RANGE.has(op) ? describeRange(value, ctx) : describeScalar(value, ctx);
    },
    valueless: op === "isEmpty",
  })),
  defaultOperator: "betweenInclusive",
  offered: ["betweenInclusive", "inPeriod", "isEmpty"],
  isEmpty: isUnsetFilterValue,
  // URL·프리셋에는 `YYYY-MM-DD` 만 — 구 SearchConfig 의 ISO 시각 문자열·Date 객체를 정규화한다
  codec: {
    encode: (value) => toDateOnly(value),
    decode: (raw) => (raw === undefined || raw === null ? undefined : (toDateOnly(raw) as DateFilterValue)),
  },
});

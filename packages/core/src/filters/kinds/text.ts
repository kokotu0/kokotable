import type { TextOperator } from "../operators";
import { TEXT_OPERATORS } from "../operators";
import { defineFilterKind, operatorTable } from "../kind";
import { matchText } from "../text";
import { describeScalar } from "../describe";
import { isUnsetFilterValue } from "../../utils/getValue";

/** 문자열 하나(논리식 포함). `empty` 계열은 방향 boolean */
export type TextFilterValue = string | boolean;

/** 내장 텍스트 필터 kind — 백엔드 텍스트 연산자 전부를 받고, 기본 연산자는 `fuzzy` 다. */
export const textKind = defineFilterKind({
  id: "text",
  dataKind: "text",
  variant: "text",
  operators: operatorTable<TextOperator, TextFilterValue>(TEXT_OPERATORS, (op) => ({
    client: (cell, value) => matchText(cell, value, op),
    describe: (value, ctx) => describeScalar(value, ctx),
    valueless: op === "empty" || op === "notEmpty",
  })),
  defaultOperator: "fuzzy",
  offered: ["fuzzy", "equals", "empty"],
  isEmpty: isUnsetFilterValue,
});

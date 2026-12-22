import { defineFilterKind, operatorTable } from "../kind";
import { ENUM_OPERATORS, listOperatorDef, type EnumFilterValue, type EnumOperator } from "./_list";
import { isUnsetFilterValue } from "../../utils/getValue";

export type { EnumFilterValue, EnumOperator };

/** select / multiSelect — 선택지는 `meta.selectOptions`, 구분은 `filter.variant` */
export const enumKind = defineFilterKind({
  id: "enum",
  dataKind: "text",
  variant: "select",
  operators: operatorTable<EnumOperator, EnumFilterValue>(ENUM_OPERATORS, listOperatorDef),
  defaultOperator: "inArray",
  offered: ["inArray", "notInArray"],
  isEmpty: isUnsetFilterValue,
});

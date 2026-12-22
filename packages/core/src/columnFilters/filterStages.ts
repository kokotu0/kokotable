import type { FilterStage } from "../contract";
import {
  BOOLEAN_OPERATORS, DATE_OPERATORS, LINEAR_OPERATORS, LIST_OPERATORS, NUMBER_OPERATORS,
  RELATION_OPERATORS, TEXT_OPERATORS,
} from "../filters/operators";
import { isRecord, own } from "../state/restore";

const operators = new Set<string>([
  ...BOOLEAN_OPERATORS, ...DATE_OPERATORS, ...LINEAR_OPERATORS, ...LIST_OPERATORS,
  ...NUMBER_OPERATORS, ...RELATION_OPERATORS, ...TEXT_OPERATORS, "auto", "custom",
]);

export function isBuiltinOperator(op: unknown): boolean {
  return typeof op === "string" && operators.has(op);
}

/** 단계 하나를 버리면 다음 단계의 기준이 바뀌므로 요청 전체의 모양을 확인한다. */
export function isValidFilterStages(value: unknown): value is FilterStage[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 8) return false;
  for (const stage of value) {
    if (!isRecord(stage) || Object.keys(stage).some((k) => k !== "columnFilters" && k !== "columnFilterFns")) return false;
    const filters = own(stage, "columnFilters");
    if (!Array.isArray(filters) || filters.length === 0) return false;
    const ids = new Set<string>();
    for (const filter of filters) {
      if (!isRecord(filter) || Object.keys(filter).length !== 2 || own(filter, "value") === undefined) return false;
      const id = own(filter, "id");
      if (typeof id !== "string" || !id.trim() || ids.has(id)) return false;
      ids.add(id);
    }
    const fns = own(stage, "columnFilterFns");
    if (fns !== undefined && (!isRecord(fns) || Object.values(fns).some((op) => !isBuiltinOperator(op)))) {
      return false;
    }
  }
  return true;
}

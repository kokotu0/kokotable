import { TRANSFORM_LABELS, type ColumnTransform } from "kokotable/engine";
import type { useTableLabels } from "kokotable/renderers/core";

const transforms = (Object.keys(TRANSFORM_LABELS) as ColumnTransform[]).filter(key => key !== "none");

/** PivotState.levels는 원본 필드 키 없이 머리(변환) 형식으로 온다. 마지막 변환만 떼어 머리 안의 괄호는 보존한다. */
export function pivotLevelLabels(levels: readonly string[], { pivotTransformNames: names, groupTransformNames: short }: Pick<ReturnType<typeof useTableLabels>["ui"], "pivotTransformNames" | "groupTransformNames">) {
  const parts = levels.map(label => {
    const key = transforms.find(key => label.endsWith(`(${TRANSFORM_LABELS[key]})`));
    const field = key ? label.slice(0, -TRANSFORM_LABELS[key].length - 2) : label;
    return { field, key };
  });
  return parts.map(({ field, key }, index) => {
    if (!key) return field;
    if (parts[index - 1]?.field === field) {
      return key === "date" ? short.date : names[key === "year_month" ? "month" : key === "year_quarter" ? "quarter" : key];
    }
    return parts[index + 1]?.field === field ? `${field} ${names[key]}` : `${field}(${names[key]})`;
  });
}

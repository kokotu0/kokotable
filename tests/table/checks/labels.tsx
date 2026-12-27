/**
 * 타입 레벨 검증 — 1.0.0 에서 만든 라벨 묶음 전체가 뒤의 판에서도 그대로 통하는지 본다. 런타임 코드가 아니다.
 * 문구를 더할 때는 `labels.ts` 의 `ADDED_UI_KEYS` 에 넣어 선택으로 두고, 아래 목록에도 적는다.
 */
import { DEFAULT_LABELS, DEFAULT_UI_LABELS, mergeLabels, useTableLabels } from "kokotable/renderers/core";

type Added = "loadedRows" | "loadMoreRows" | "loadMoreFailed" | "allRowsLoaded" | "bucketLabel" | "pivotDrillUp";
type Ui = typeof DEFAULT_UI_LABELS;
/** 뒤에 더한 문구가 없는 1.0.0 의 묶음 */
declare const ui10: Omit<Ui, Added>;

export const ui: Ui = ui10;
export const merged = mergeLabels({ ...DEFAULT_LABELS, ui: ui10 });

/** 읽는 쪽은 늘 채워진 문구를 받는다 */
export function useRead(): string {
  const labels = useTableLabels().ui;
  return labels.loadMoreRows + labels.allRowsLoaded + labels.loadMoreFailed + labels.loadedRows("1") + labels.bucketLabel(1, "month") + labels.pivotDrillUp + merged.ui.loadMoreRows;
}

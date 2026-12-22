import { useCallback } from "react";
import type { TableSearch } from "../state/search";

export function useGlobalFilter(
  setDraft: TableSearch<unknown>["setDraft"],
  globalFilterApplyOnChange: boolean,
  scheduleApply: (ms: number) => void,
  debounceMs: number,
) {
  return useCallback(
    (value: string) => {
      setDraft((prev) => ({ ...prev, globalFilter: value }));
      if (globalFilterApplyOnChange) scheduleApply(debounceMs);
    },
    [setDraft, globalFilterApplyOnChange, scheduleApply, debounceMs],
  );
}

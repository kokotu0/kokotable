'use client';
import { useMemo } from "react";
import {
  exportFormatters as defaultExportFormatters,
  withOptionLabels,
  type ExportFormatterDef,
} from "../../../core/src/addons/exportData";
import type { Registry } from "../../../core/src/registry";
import { useKokoHeadlessConfig } from "./provider";
import { layerRegistry } from "./cells";

/**
 * 현재 Provider 의 export 포맷터 레지스트리 — core 전역 `exportFormatters`(내장 세트) 위에
 * `registries.exportFormatters`(Provider `exportFormatters`) 를 얹은 것. 선택지 문구("참"·"거짓")는 Provider `labels.ui` 를 따라
 * 칸과 같은 글로 내보낸다. core 는 Provider 를 모르므로 소비처가 이것을 넘긴다:
 *
 * ```ts
 * const formatters = useExportFormatters();
 * const exp = useTableExport(table, adapter, { formatters });
 * exp.toCsv();                      // Provider 포맷터 · 문구로 찍힌다
 * toCsv(data, { formatters });      // 훅 없이도 같다
 * ```
 */
export function useExportFormatters(): Registry<ExportFormatterDef> {
  const config = useKokoHeadlessConfig();
  const layered = layerRegistry(defaultExportFormatters, config.registries.exportFormatters);
  const labels = config.labels.ui;
  return useMemo(() => withOptionLabels(layered, labels), [layered, labels]);
}

'use client';
import { useCallback, useState } from "react";
import type { RowData, Table } from "@tanstack/react-table";
import {
  useTableExport, type CsvOptions, type ExportAdapter, type ExtractedTableData, type TableExport,
} from "../../../../core/src/addons/exportData";
import type { DataTable } from "../../../../core/src/types/table";
import { toSelectionSource } from "../../../../core/src/adapters/sources";
import { useExportFormatters } from "../useExportFormatters";

/** `useExport` 의 입력. */
export interface UseExportOptions<T extends RowData> {
  /** 내보낼 표 — TanStack 인스턴스 또는 `useDataTable` 결과. */
  table: Table<T> | DataTable<T>;
  /** XLSX · PDF · 인쇄 어댑터 — 변환은 앱 몫이다. 렌더마다 새로 만들지 않게 메모해 둔다. */
  adapter?: ExportAdapter<T>;
  /** 내려받을 파일 이름(확장자 제외). @default "export" */
  fileName?: string;
  /** CSV 옵션 — 구분자 · BOM 등. 포맷터는 Provider 것이 기본이다. */
  csvOptions?: CsvOptions;
  /** 조건에 맞는 전체 행을 받는 함수 — 표의 `fetchAll`. 있어야 `exportAll` 이 동작한다. */
  fetchAll?: () => Promise<T[]>;
}

/** 내보낼 형식 — CSV 말고는 어댑터에 변환 함수가 있어야 한다. */
export type ExportFormat = "csv" | "xlsx" | "pdf" | "print";

/** `useExport` 가 돌려주는 것 — 코어 `TableExport` 에 내려받기 · 어댑터 호출 · 진행 상태를 더했다. */
export interface UseExportReturn<T extends RowData> extends TableExport<T> {
  /** 전체 행을 받거나 어댑터(XLSX · PDF · 인쇄)가 일하는 중인가 — 단추를 끌 때. */
  busy: boolean;
  /** 마지막 내보내기의 오류. 없으면 null. */
  error: unknown;
  /** 전체 행을 받을 수 있나(`fetchAll`). */
  canExportAll: boolean;
  /** 고른 행 수(다른 쪽에서 고른 행 포함) — "선택 행만" 단추의 수 · 비활성 판단. */
  selectedCount: number;
  /** XLSX 어댑터가 있나. */
  canXlsx: boolean;
  /** PDF 어댑터가 있나. */
  canPdf: boolean;
  /** 인쇄 어댑터가 있나. */
  canPrint: boolean;
  /** CSV 글을 만든다 — 기본은 보이는 열 + 지금 행 모델. Provider 포맷터 · 문구로 찍힌다. */
  csvText: (data?: ExtractedTableData<T>) => string;
  /** CSV 를 파일로 내려받는다. 브라우저 밖이면 아무것도 하지 않는다. */
  downloadCsv: (data?: ExtractedTableData<T>, fileName?: string) => void;
  /** XLSX 어댑터를 부른다 (없으면 무시). */
  exportXlsx: (data?: ExtractedTableData<T>) => Promise<void>;
  /** PDF 어댑터를 부른다 (없으면 무시). */
  exportPdf: (data?: ExtractedTableData<T>) => Promise<void>;
  /** 인쇄 어댑터를 부른다 (없으면 무시). */
  print: (data?: ExtractedTableData<T>) => Promise<void>;
  /** 조건에 맞는 전체 행을 받아 그 형식으로 내보낸다. 받지 못하면 `error` 에 남긴다. */
  exportAll: (format: ExportFormat) => Promise<void>;
}

const EMPTY_ADAPTER: ExportAdapter<never> = {};

/**
 * 내보내기 단추들의 상태 — 코어 `useTableExport` 에 Provider 포맷터(`useExportFormatters`)를 물리고,
 * CSV 내려받기와 어댑터(XLSX · PDF · 인쇄) 호출의 진행 상태를 더한다.
 * @param options - 표 · 어댑터 · 파일 이름 · CSV 옵션.
 */
export function useExport<T extends RowData>(options: UseExportOptions<T>): UseExportReturn<T> {
  const { table, adapter = EMPTY_ADAPTER as ExportAdapter<T>, fileName = "export", csvOptions, fetchAll } = options;
  const formatters = useExportFormatters();
  const exp = useTableExport(table, adapter, { formatters });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const csvText = useCallback(
    (data?: ExtractedTableData<T>) => exp.toCsv(data, csvOptions),
    [exp, csvOptions],
  );

  const downloadCsv = useCallback((data?: ExtractedTableData<T>, name?: string) => {
    downloadCsvText(csvText(data), name ?? fileName);
  }, [csvText, fileName]);

  const runAdapter = useCallback(async (work: (() => unknown) | undefined) => {
    if (!work) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }, []);

  const { getData } = exp;
  const exportXlsx = useCallback(
    (data?: ExtractedTableData<T>) => runAdapter(adapter.toXlsx && (() => adapter.toXlsx!(data ?? getData()))),
    [runAdapter, adapter, getData],
  );
  const exportPdf = useCallback(
    (data?: ExtractedTableData<T>) => runAdapter(adapter.toPdf && (() => adapter.toPdf!(data ?? getData()))),
    [runAdapter, adapter, getData],
  );
  const print = useCallback(
    (data?: ExtractedTableData<T>) => runAdapter(adapter.print && (() => adapter.print!(data ?? getData()))),
    [runAdapter, adapter, getData],
  );

  const exportAll = useCallback((format: ExportFormat) => runAdapter(fetchAll && (async () => {
    const data = getData({ rows: await fetchAll() });
    if (format === "csv") downloadCsv(data);
    else await { xlsx: adapter.toXlsx, pdf: adapter.toPdf, print: adapter.print }[format]?.(data);
  })), [runAdapter, fetchAll, getData, downloadCsv, adapter]);

  return {
    ...exp,
    busy,
    error,
    canExportAll: !!fetchAll,
    // 지금 쪽만 세면 다른 쪽에서 고른 행이 빠진다 — `getSelectedData` 와 같은 기억을 센다
    selectedCount: toSelectionSource(table).getSelectedRows().length,
    canXlsx: !!adapter.toXlsx,
    canPdf: !!adapter.toPdf,
    canPrint: !!adapter.print,
    csvText,
    downloadCsv,
    exportXlsx,
    exportPdf,
    print,
    exportAll,
  };
}

/** 일반 표와 피벗 표의 CSV 내려받기 */
export function downloadCsvText(text: string, name: string) {
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) return;
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = `${name}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

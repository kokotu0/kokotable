'use client';
import { replaceable } from "../replaceable";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, useVariants } from "../ui";
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { useExport, useTableLabels, type UseExportOptions } from "kokotable/renderers/core";
import { Spinner } from "../kit";
import { DownloadIcon } from "../icons";

/** `ExportButtons` 의 props — `useExport` 옵션(표 · 엑셀/PDF 어댑터 · 파일 이름)과 단추 글. */
export interface ExportButtonsProps<T extends RowData> extends UseExportOptions<T> {
  /** 단추 글 @default 내려받기 아이콘만 */
  label?: ReactNode;
  /** 형식 이름 — 언어와 무관한 낱말이라 문구 묶음에 두지 않았다 */
  formatLabels?: { csv?: string; xlsx?: string; pdf?: string; print?: string };
  className?: string;
}

/**
 * 내보내기 메뉴 — CSV 는 늘, 엑셀 · PDF · 인쇄는 어댑터가 있을 때만. 행을 골랐으면 고른 행만 내보내는 줄이 따로 생긴다.
 */
export const ExportButtons = replaceable("ExportButtons", function ExportButtons<T extends RowData>({ label, formatLabels = {}, className, ...options }: ExportButtonsProps<T>) {
  const { buttonVariants } = useVariants();
  const exp = useExport(options);
  const ui = useTableLabels().ui;
  const names = { csv: "CSV", xlsx: "Excel", pdf: "PDF", print: "Print", ...formatLabels };
  const formats = [
    { key: "csv", label: names.csv, run: (selected: boolean) => exp.downloadCsv(selected ? exp.getSelectedData() : undefined), show: true },
    { key: "xlsx", label: names.xlsx, run: (selected: boolean) => void exp.exportXlsx(selected ? exp.getSelectedData() : undefined), show: exp.canXlsx },
    { key: "pdf", label: names.pdf, run: (selected: boolean) => void exp.exportPdf(selected ? exp.getSelectedData() : undefined), show: exp.canPdf },
    { key: "print", label: names.print, run: (selected: boolean) => void exp.print(selected ? exp.getSelectedData() : undefined), show: exp.canPrint },
  ].filter((format) => format.show);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={exp.busy}
        aria-label={typeof label === "string" ? label : names.csv}
        className={buttonVariants({ variant: "outline", size: label ? "sm" : "icon", className: label ? `gap-1.5 ${className ?? ""}` : `size-8 ${className ?? ""}` })}
      >
        {exp.busy ? <Spinner /> : <DownloadIcon />}
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {formats.map((format) => (
          <DropdownMenuItem key={format.key} data-export={format.key} onClick={() => format.run(false)}>
            {format.label}
          </DropdownMenuItem>
        ))}
        {exp.selectedCount > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>{ui.selectedCount(exp.selectedCount)}</DropdownMenuLabel>
              {formats.map((format) => (
                <DropdownMenuItem key={format.key} data-export={`${format.key}-selected`} onClick={() => format.run(true)}>
                  {format.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
});

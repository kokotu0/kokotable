'use client';
import { replaceable } from "../replaceable";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, useVariants } from "../ui";
import { Fragment, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { useExport, useTableLabels, type ExportFormat, type UseExportOptions } from "kokotable/renderers/core";
import { Spinner } from "../kit";
import { DownloadIcon } from "../icons";

/** `ExportButtons` 의 props — `useExport` 옵션(표 · 엑셀/PDF 어댑터 · 파일 이름)과 단추 글. */
export interface ExportButtonsProps<T extends RowData> extends UseExportOptions<T> {
  /** 단추 글 @default 내려받기 아이콘만 */
  label?: ReactNode;
  /**
   * 조건에 맞는 전체 행을 내보내는 줄도 둔다. 누르면 전체 행을 한 번 더 조회하므로(서버 모드) 서버가 그만큼 큰 쪽을 받아 줄 때 켠다.
   * `KokoTable` · `TableRoot` 안이거나 `table` 에 `useKokoTable` 이 준 표를 넘겼을 때 쓴다 — 그 밖에는 `fetchAll` 도 넘긴다.
   * @default false
   */
  all?: boolean;
  /** 형식 이름 — 언어와 무관한 낱말이라 문구 묶음에 두지 않았다 */
  formatLabels?: { csv?: string; xlsx?: string; pdf?: string; print?: string };
  /** 단추에 더할 class. */
  className?: string;
}

/**
 * 내보내기 메뉴 — CSV 는 늘, 엑셀 · PDF · 인쇄는 어댑터가 있을 때만. 기본은 지금 쪽이고, `all` 이면 조건에 맞는 전체,
 * 행을 골랐으면 고른 행만 내보내는 줄이 따로 생긴다. 실패하면 단추 옆에 이유를 적는다.
 */
export const ExportButtons = replaceable("ExportButtons", function ExportButtons<T extends RowData>({ label, all = false, formatLabels = {}, className, ...options }: ExportButtonsProps<T>) {
  const { buttonVariants } = useVariants();
  const exp = useExport(options);
  const ui = useTableLabels().ui;
  const names: Record<ExportFormat, string> = { csv: "CSV", xlsx: "Excel", pdf: "PDF", print: "Print", ...formatLabels };
  const formats = ([["csv", true], ["xlsx", exp.canXlsx], ["pdf", exp.canPdf], ["print", exp.canPrint]] as const)
    .filter(([, show]) => show).map(([format]) => format);
  const writers = { csv: exp.downloadCsv, xlsx: exp.exportXlsx, pdf: exp.exportPdf, print: exp.print };
  const page = (format: ExportFormat, selected: boolean) => void writers[format](selected ? exp.getSelectedData() : undefined);
  const failure = exp.error instanceof Error && exp.error.message ? exp.error.message : exp.error ? ui.exportFailed : undefined;
  const everything = all && exp.canExportAll;
  const groups: Array<{ key: string; suffix: string; heading?: string; run: (format: ExportFormat) => void }> = [
    { key: "page", suffix: "", heading: everything ? ui.exportPage : undefined, run: (format) => page(format, false) },
    ...(everything ? [{ key: "all", suffix: "-all", heading: ui.exportAll, run: (format: ExportFormat) => void exp.exportAll(format) }] : []),
    ...(exp.selectedCount > 0
      ? [{ key: "selected", suffix: "-selected", heading: ui.selectedCount(exp.selectedCount), run: (format: ExportFormat) => page(format, true) }] : []),
  ];

  return (
    <>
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
          {groups.map((group, index) => (
            <Fragment key={group.key}>
              {index > 0 && <DropdownMenuSeparator />}
              <DropdownMenuGroup>
                {group.heading && <DropdownMenuLabel>{group.heading}</DropdownMenuLabel>}
                {formats.map((format) => (
                  <DropdownMenuItem key={format} data-export={format + group.suffix} onClick={() => group.run(format)}>
                    {names[format]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {failure && <span role="alert" className="text-xs text-destructive">{failure}</span>}
    </>
  );
});

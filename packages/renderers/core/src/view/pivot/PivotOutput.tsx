'use client';
import { useEffect, useRef, useState } from "react";
import { orderPivotColumns, type PivotAction, type PivotSpec, type PivotState } from "kokotable";
import { pivotMatrix, pivotToCsv, type PivotCsvOptions } from "kokotable/engine";
import { downloadCsvText, useTableLabels } from "kokotable/renderers/core";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, useVariants } from "../ui";

/** 적용한 명세의 전체 결과를 표 순서로 받은 뒤 파일 또는 미리보기를 만든다. */
export interface PivotDocument {
  rows: ReturnType<typeof pivotMatrix>;
  csv: string;
  signal: AbortSignal;
}

/** 전체 출력 동작. 앱에서 파일 작성기나 미리보기로 대체할 수 있다. */
export interface PivotOutputOptions {
  can?(action: PivotAction): boolean;
  csv?(document: PivotDocument): void | Promise<void>;
  xlsx?(document: PivotDocument): void | Promise<void>;
  print?(document: PivotDocument): void | Promise<void>;
}

function printMatrix(rows: PivotDocument["rows"]) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);
  try {
    const doc = frame.contentDocument!;
    const style = doc.createElement("style");
    style.textContent = "@page{size:landscape}table{border-collapse:collapse;width:100%;font-size:10pt}td{border:1px solid currentColor;padding:4px;text-align:right;overflow-wrap:anywhere}tr{break-inside:avoid}";
    doc.head.append(style);
    const table = doc.createElement("table");
    doc.body.append(table);
    for (const values of rows) {
      const row = table.insertRow();
      for (const value of values) row.insertCell().textContent = String(value ?? "");
    }
    frame.contentWindow!.print();
  } finally {
    setTimeout(() => frame.remove(), 1000);
  }
}

export function PivotOutput({ pivot, spec, settings, output }: {
  pivot: PivotState; spec?: PivotSpec; settings: PivotCsvOptions; output: PivotOutputOptions;
}) {
  const ui = useTableLabels().ui;
  const { buttonVariants } = useVariants();
  const [error, fail] = useState<string>();
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const can = (kind: PivotAction) => output.can?.(kind) !== false && pivot.paging?.can(kind) !== false;
  const rights = JSON.stringify([can("csv"), can("xlsx"), can("print"), !!output.xlsx]);
  const cancel = () => {
    request.current?.abort();
    request.current = null;
    setBusy(false);
  };
  useEffect(() => {
    setBusy(false);
    fail(undefined);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [pivot.result, pivot.status, rights, JSON.stringify(spec)]);
  async function run(kind: "csv" | "xlsx" | "print") {
    if (!can(kind) || request.current || pivot.status !== "ready" || !pivot.result) return;
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setBusy(true);
    fail(undefined);
    try {
      if (pivot.paging && !pivot.paging.fetchAll) throw new Error(ui.pivotExportNoFetch);
      const data = pivot.paging ? await pivot.paging.fetchAll!(signal) : pivot.result;
      if (signal.aborted || !can(kind)) return;
      if (data.droppedColumns) throw new Error(ui.pivotExportDropped);
      const result = spec ? orderPivotColumns(data, spec) : data;
      const options = { ...settings, formatValue: settings.formatValue ?? ((value: unknown, ctx: { valueKey: string }) =>
        result.formatValue?.(ctx.valueKey, value) ?? (typeof value === "number" ? value : String(value))) };
      const writer = output[kind];
      if (writer) await writer({ rows: pivotMatrix(result, options), csv: pivotToCsv(result, options), signal });
      else if (kind === "print") printMatrix(pivotMatrix(result, options));
      else if (kind === "csv") downloadCsvText(pivotToCsv(result, options), "pivot");
    } catch (reason) {
      if (!signal.aborted) fail(reason instanceof Error ? reason.message : ui.pivotExportFailed);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  const kinds = (["csv", "xlsx", "print"] as const).filter(kind => can(kind) && (kind !== "xlsx" || output.xlsx));
  return <>
    {busy ? <Button size="sm" onClick={cancel}>{ui.pivotExportCancel}</Button> : kinds.length > 0 && (
      <DropdownMenu>
        <DropdownMenuTrigger disabled={pivot.status !== "ready"} className={buttonVariants({ variant: "outline", size: "sm" })}>{ui.pivotExport}</DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {kinds.map(kind => <DropdownMenuItem key={kind} onClick={() => void run(kind)}>{ui.pivotExports[kind]}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    )}
    {error && <span role="alert">{error}</span>}
  </>;
}

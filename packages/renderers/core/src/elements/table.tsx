"use client";
import type { ComponentProps } from "react";
import { cn } from "./controls";

// 표의 루트는 앱이 교체할 수 있어 상위 UI 부품의 문맥을 요구하지 않는다.
export function nativeTable(palette: { header: string; footer: string; row: string }) {
  function TableHeader({ className, ...props }: ComponentProps<"thead">) {
    return <thead data-slot="table-header" className={cn(palette.header, className)} {...props} />;
  }

  function TableBody(props: ComponentProps<"tbody">) {
    return <tbody data-slot="table-body" {...props} />;
  }

  function TableFooter({ className, ...props }: ComponentProps<"tfoot">) {
    return <tfoot data-slot="table-footer" className={cn(palette.footer, "font-medium", className)} {...props} />;
  }

  function TableRow({ className, ...props }: ComponentProps<"tr">) {
    return <tr data-slot="table-row" className={cn(palette.row, className)} {...props} />;
  }

  function TableHead({ className, ...props }: ComponentProps<"th">) {
    return <th data-slot="table-head" className={cn("h-10 px-2 text-left align-middle font-semibold whitespace-nowrap", className)} {...props} />;
  }

  function TableCell({ className, ...props }: ComponentProps<"td">) {
    return <td data-slot="table-cell" className={cn("p-2 align-middle whitespace-nowrap", className)} {...props} />;
  }

  return { TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell };
}

'use client';
import { replaceable } from "../replaceable";
import { useVariants } from "../ui";
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { useSelectionBar, type UseSelectionBarOptions } from "kokotable/renderers/core";
import { NativeCheckbox, useSlotClass } from "../kit";
import { XIcon } from "../icons";

/** `SelectionBar` 의 props — 선택 소스(표)와 선택한 행으로 그릴 작업 단추. */
export interface SelectionBarProps<T extends RowData> extends UseSelectionBarOptions<T> {
  /** 선택한 행을 받아 작업 단추를 그린다 */
  renderActions?: (selectedRows: T[]) => ReactNode;
  /** 작업 단추 뒤에 더 놓을 것. */
  children?: ReactNode;
  /** 작업 단추 자리 @default "start" */
  actionsAlign?: "start" | "end";
  /** 선택이 없을 때도 작업 부품의 상태를 유지한다. */
  keepMounted?: boolean;
  /** 막대에 더할 class. */
  className?: string;
}

/** 행을 고르면 표 위에 뜨는 막대 — 전체 선택 상자 · 선택 수 · 작업 · 해제. */
export const SelectionBar = replaceable("SelectionBar", function SelectionBar<T extends RowData>({
  renderActions, children, actionsAlign = "start", className, keepMounted, showDeselect = true, ...options
}: SelectionBarProps<T>) {
  const { buttonVariants } = useVariants();
  const bar = useSelectionBar({ ...options, showDeselect });
  const slot = useSlotClass("selectionBar");
  if (!bar.visible && !keepMounted) return null;
  return (
    <div
      hidden={!bar.visible}
      style={bar.visible ? undefined : { display: "none" }}
      role="toolbar"
      aria-label={bar.toolbarLabel}
      className={slot(
        "koko-selection-bar",
        "flex flex-wrap items-center gap-3 rounded-lg border border-primary/25 bg-primary/5 px-3 py-1.5 animate-in fade-in-0 slide-in-from-top-1",
        className,
      )}
    >
      <NativeCheckbox
        aria-label={bar.checkboxLabel}
        checked={bar.allSelected}
        indeterminate={bar.indeterminate}
        onChange={bar.onCheckboxChange}
      />
      <span className="text-sm font-semibold whitespace-nowrap text-primary">{bar.countText}</span>
      {bar.elsewhereText !== undefined && (
        <span className="text-xs whitespace-nowrap text-muted-foreground">{bar.elsewhereText}</span>
      )}
      <div className={actionsAlign === "end" ? "flex flex-1 items-center justify-end gap-1" : "flex flex-1 items-center gap-1"}>
        {renderActions?.(bar.selectedRows)}
        {children}
      </div>
      {showDeselect && (
        <button
          type="button"
          onClick={bar.clear}
          className={buttonVariants({ variant: "ghost", size: "sm", className: "gap-1 text-xs text-muted-foreground" })}
        >
          <XIcon size={14} />
          {bar.deselectText}
        </button>
      )}
    </div>
  );
});

'use client';
import { replaceable } from "../replaceable";
import { cn } from "../../renderers/core/src/elements/controls";
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { useVirtualColumnSection, type UseVirtualColumnsReturn, type VirtualColumnField } from "kokotable/renderers/core";
import { gridSpanClass } from "../kit";
import { PlusIcon } from "../icons";
import { FormulaColumnCard } from "./FormulaColumnCard";
import { FormulaColumnDialog } from "./FormulaColumnDialog";

// ── 필터 구역의 섹션 ──

/** `FormulaColumnSection` 의 props — 화면의 식 열 상태(`useTableScreen().virtualColumns.state`)와 필터 입력 여부. */
export interface FormulaColumnSectionProps<T extends RowData = RowData> {
  /** 식 열의 상태와 바꾸는 함수. */
  virtualColumns: UseVirtualColumnsReturn<T>;
  /** 식에서 쓸 수 있는 필드. 없으면 표의 열. */
  fields?: ReadonlyArray<VirtualColumnField>;
  /**
   * 카드마다 그 열의 필터 입력칸을 둘지.
   * @default false
   */
  enableFilter?: boolean;
  /** 추가 칸의 글. 없으면 `labels.ui` 의 문구. */
  addLabel?: ReactNode;
  /** 필터 슬롯의 반응형 칸 폭. 지정하면 같은 격자 안에 카드와 추가 단추를 놓는다. */
  gridSize?: Record<string, number>;
  /**
   * 필터 구역이 격자면 카드를 그 격자의 칸으로 바로 낸다(`display: contents`) — 감싸면 카드 여럿이 한 칸에 몰린다.
   * @default gridSize를 지정하면 true
   */
  inGrid?: boolean;
  /** 격자에서 카드 한 칸의 폭 class. 직접 지정하면 gridSize보다 우선한다. */
  itemClassName?: string;
  /** 구역에 더할 class. */
  className?: string;
}

/** 필터 구역 안의 식 열 카드 줄과 "식 열 추가" 칸. */
export const FormulaColumnSection = replaceable("FormulaColumnSection", function FormulaColumnSection<T extends RowData>({
  virtualColumns, fields, enableFilter = false, addLabel, gridSize,
  inGrid = !!gridSize, itemClassName = inGrid ? gridSpanClass(gridSize) : undefined, className,
}: FormulaColumnSectionProps<T>) {
  const section = useVirtualColumnSection({ virtualColumns, fields, enableFilter, addLabel });
  const addButton = section.canAdd && (
    <div
      role="button"
      tabIndex={0}
      aria-label={section.addAriaLabel}
      onClick={section.openAdd}
      onKeyDown={section.onAddKeyDown}
      className="flex min-h-16 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed p-2 text-muted-foreground transition-colors hover:border-sky-500 hover:text-sky-600"
    >
      <PlusIcon size={20} />
      <span className="mt-0.5 text-xs font-medium">{section.addLabel}</span>
    </div>
  );
  return (
    <div
      data-testid="virtual-column-section"
      className={cn(inGrid ? "contents" : "flex flex-wrap items-stretch gap-2 [&>*]:w-56", className)}
    >
      {section.cards.map((card) => (
        <div key={card.column.slotKey} className={cn("min-w-0", itemClassName)}>
          <FormulaColumnCard
            column={card.column} fields={section.fields}
            onEdit={card.onEdit} onRemove={card.onRemove} filter={card.filter}
          />
        </div>
      ))}
      {addButton && <div className={itemClassName}>{addButton}</div>}
      <FormulaColumnDialog {...section.dialog} />
    </div>
  );
});

export * from "./FormulaColumnCard";
export * from "./FormulaColumnDialog";

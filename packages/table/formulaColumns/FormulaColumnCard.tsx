'use client';
import { replaceable } from "../replaceable";
import { Input, useVariants } from "../ui";
import type { FilterOperator } from "kokotable";
import { useVirtualColumnCard, type VirtualColumn, type VirtualColumnField } from "kokotable/renderers/core";
import { SingleSelect } from "../kit";
import { PencilIcon, XIcon } from "../icons";

// ── 카드 ──

/** `FormulaColumnCard` 의 props — 열과 고치기 · 빼기, (선택) 필터 입력. */
export interface FormulaColumnCardProps {
  column: VirtualColumn;
  onEdit: () => void;
  onRemove: () => void;
  fields?: ReadonlyArray<VirtualColumnField>;
  filter?: { value: unknown; operator: FilterOperator; onChange: (value: unknown, operator: FilterOperator) => void };
}

/** 계산 열의 수식, 이름과 필터를 편집한다. */
export const FormulaColumnCard = replaceable("FormulaColumnCard", function FormulaColumnCard({ column, onEdit, onRemove, fields = [], filter }: FormulaColumnCardProps) {
  const { badgeVariants, buttonVariants } = useVariants();
  const card = useVirtualColumnCard({ column, fields, filter });
  const ui = card.labels;
  return (
    <div
      data-testid={`virtual-column-card-${column.slotKey}`}
      className="flex min-w-0 flex-col rounded-md border border-l-4 border-l-sky-500 p-2"
    >
      <div className="mb-1 flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-sky-700 dark:text-sky-300">{column.name}</span>
          <span className={badgeVariants({ variant: "outline", className: "h-[18px] px-1 text-[11px]" })}>{card.typeLabel}</span>
        </div>
        <div className="flex shrink-0">
          <button type="button" title={ui.edit} aria-label={ui.editAria} onClick={onEdit} className={buttonVariants({ variant: "ghost", size: "icon", className: "size-6" })}>
            <PencilIcon size={14} />
          </button>
          <button type="button" title={ui.remove} aria-label={ui.removeAria} onClick={onRemove} className={buttonVariants({ variant: "ghost", size: "icon", className: "size-6" })}>
            <XIcon size={14} />
          </button>
        </div>
      </div>
      <p title={card.exprTooltip} className="truncate font-mono text-xs text-muted-foreground">= {card.display}</p>
      {filter && (
        <div className="mt-2 flex items-center gap-1">
          {card.filterKind === "number" ? (
            <>
              <SingleSelect
                label={ui.operatorAria}
                value={String(filter.operator)}
                onValueChange={value => card.setOperator(value as FilterOperator)}
                className="h-7 w-16 text-xs"
                items={card.numberOperators.map(item => ({ value: String(item.value), label: item.label }))}
              />
              <Input
                type="number" aria-label={ui.filterAria} placeholder={ui.valuePlaceholder}
                value={card.inputValue == null ? "" : String(card.inputValue)}
                onChange={(event) => card.setNumberText(event.target.value)}
                className="h-7 flex-1 text-xs"
              />
            </>
          ) : card.filterKind === "boolean" ? (
            <SingleSelect
              label={ui.filterAria}
              value={String(card.booleanValue)}
              onValueChange={value => card.setBooleanText(value)}
              className="h-7 w-full text-xs"
              items={[{ value: "", label: ui.all }, { value: "true", label: ui.true }, { value: "false", label: ui.false }]}
            />
          ) : (
            <Input
              aria-label={ui.filterAria} placeholder={ui.textPlaceholder}
              value={card.inputValue == null ? "" : String(card.inputValue)}
              onChange={(event) => card.setText(event.target.value)}
              className="h-7 text-xs"
            />
          )}
        </div>
      )}
    </div>
  );
});

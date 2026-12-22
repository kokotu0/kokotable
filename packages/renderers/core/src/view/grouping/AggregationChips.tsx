'use client';
import { replaceable } from "../replaceable";
import { useVariants } from "../ui";
import type { RowData } from "@tanstack/react-table";
import type { AggregationDef, TableColumnDefs } from "kokotable";
import type { AggregationSpec } from "kokotable/engine";
import type { Registry } from "kokotable/renderers/core";
import { useAggregationChips } from "kokotable/renderers/core";
import { useSlotClass } from "../kit";

// ── 집계 칩 ──

/** `AggregationChips` 의 props — 집계 명세(제어형)와 열. */
export interface AggregationChipsProps<T extends RowData> {
  value: AggregationSpec;
  onChange: (value: AggregationSpec) => void;
  columns: TableColumnDefs<T>;
  /** 서버가 못 하는 함수는 점선으로 */
  serverOnly?: boolean;
  columnIds?: string[];
  registry?: Registry<AggregationDef>;
}

/** 열마다 집계 함수 칩 — 눌러 켜고 끈다. */
export const AggregationChips = replaceable("AggregationChips", function AggregationChips<T extends RowData>({
  value, onChange, columns, serverOnly = false, columnIds, registry,
}: AggregationChipsProps<T>) {
  const { badgeVariants } = useVariants();
  const chips = useAggregationChips({ value, onChange, columns, serverOnly, columnIds, registry });
  const chipClass = useSlotClass("aggregationChip");
  if (chips.empty) return <p className="text-sm text-muted-foreground">{chips.emptyText}</p>;
  return (
    <div role="group" aria-label={chips.ariaLabel} className="flex flex-col gap-1.5">
      {chips.rows.map((row) => (
        <div key={row.id} className="flex flex-wrap items-center gap-1">
          <span className="min-w-16 text-sm font-semibold">{row.label}</span>
          {row.chips.map((chip) => (
            <button
              key={chip.fn}
              type="button"
              title={chip.tooltip}
              aria-pressed={chip.active}
              aria-label={chip.ariaLabel}
              onClick={chip.toggle}
              className={chipClass(
                undefined,
                badgeVariants({ variant: chip.active ? "default" : "outline" }),
                "h-6 cursor-pointer",
                chip.serverCannot && "border-dashed",
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
});

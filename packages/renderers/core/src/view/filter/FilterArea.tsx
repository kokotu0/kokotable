'use client';
import { replaceable } from "../replaceable";
import { TableSlotsProvider, type KokoTableSlotProps } from "../kit";
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { AnyFilterSource, FilterField } from "kokotable/engine";
import { filterFieldName, useFilterArea, useTableLabels, type UseFilterAreaOptions } from "kokotable/renderers/core";
import { gridSpanClass, useSlotClass } from "../kit";
import { FilterInput } from "./FilterInput";
import { CompactFilterField } from "./CompactFilterField";

/** 필터 입력은 source 또는 search 중 하나로 연결한다. */
export type FilterAreaProps<T extends RowData> = Omit<UseFilterAreaOptions<T>, "source"> & (
  | { source: AnyFilterSource<T>; search?: never }
  | { search: AnyFilterSource<T>; source?: never }
) & {
  /** 격자의 상세 입력을 한 줄 요약과 팝오버로 접는다. */
  collapseDetail?: boolean;
  /** 목록 끝에 덧붙일 칸(식 열 섹션 등) */
  children?: ReactNode;
  slotProps?: Pick<KokoTableSlotProps, "filterLabel" | "filterInput" | "filterPopover">;
  className?: string;
}

export { gridSpanClass };

/**
 * 필터 구역 — 필드마다 이름표 + 입력. 격자에서는 조건 줄이 쌓이는 입력을 요약 한 줄로 접는다(`isCompact`).
 * 표 없이 검색 상태만으로도 그려지므로 카드 · 차트 화면에서도 쓴다.
 */
export const FilterArea = replaceable("FilterArea", function FilterArea<T extends RowData>(props: FilterAreaProps<T>) {
  return <TableSlotsProvider value={props.slotProps}><FilterAreaBody {...props} /></TableSlotsProvider>;
});

function FilterAreaBody<T extends RowData>({
  source, search, direction = "column", gridCols, density, collapseDetail, children, className,
}: FilterAreaProps<T>) {
  const area = useFilterArea({ source: source ?? search, direction, gridCols, density });
  const filter = useSlotClass("filter");
  const labelSlot = useSlotClass("filterLabel");
  const labels = useTableLabels();
  // 밀도 간격(테마 간격 단위)을 Tailwind 간격(0.25rem)으로 — MUI 한 단위가 8px 라 둘씩
  const gap = { gap: `${area.gap * 0.5}rem` };

  const renderField = (field: FilterField) => (
    <div key={field.id} role="group" aria-label={filterFieldName(field)} className={direction === "grid" ? gridSpanClass(area.gridSizeOf(field)) : undefined} data-filter-field={field.id}>
      <div style={labelSlot.style} className={labelSlot(area.labelClassName, "mb-1 text-sm font-medium text-muted-foreground")}>
        {field.header}
        {/* 연산자를 고를 수 있는 칸만 이름 옆에 지금 연산자를 적는다 — 고객 포함(공백무시).
            입력 종류('문자' · '다중 선택')는 보는 사람에게 뜻이 없어 적지 않는다 */}
        {field.operatorOptions.length > 1 && (
          <span className="ml-1.5 text-xs font-normal opacity-75" data-koko-filter-caption="">
            {labels.operators[field.operator] ?? field.operator}
          </span>
        )}
      </div>
      {collapseDetail !== false && area.isCompact(field) ? <CompactFilterField field={field} /> : <FilterInput field={field} />}
    </div>
  );

  return (
    <div
      className={filter(area.className, direction === "grid" ? "@container/koko-filter grid grid-cols-12" : "flex flex-col", className)}
      style={{ ...gap, ...filter.style }}
    >
      {area.fields.map(renderField)}
      {children}
    </div>
  );
}

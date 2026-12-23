'use client';
import { replaceable } from "../replaceable";
// 긴 목록 — 보이는 줄(과 열)만 그린다. 창 계산은 @tanstack/react-virtual, 창을 줄 · 채움 칸으로 바꾸는 것은
// kokotable/renderers/core(`useTableBody` 의 virtualWindow · columnLayout). 표 본문 · 피벗을 그대로 다시 쓴다.
import { useEffect, useMemo, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { columnSizeKey, virtualItemCount } from "kokotable/renderers/core";
import { TableContentBase, type TableContentProps } from "../content/TableContent";

/** 화면 밖에 미리 그릴 행 수와 예상 높이. */
export interface VirtualizeOptions {
  /** 줄 높이 어림(px) — 그린 뒤 실제 높이로 잰다 */
  estimateRowHeight?: number;
  overscan?: number;
}

/** 화면 밖에 미리 그릴 열 수. */
export interface VirtualizeColumnsOptions { overscan?: number }

/** 가상화한 본문의 높이와 행·열 범위 설정. */
export interface VirtualTableContentProps<T extends RowData> extends TableContentProps<T> {
  /**
   * 보이는 행만 그릴지, 또는 그 세부 설정.
   * @default true
   */
  virtualize?: boolean | VirtualizeOptions;
  /**
   * 보이는 열만 그릴지, 또는 그 세부 설정.
   * @default false
   */
  virtualizeColumns?: boolean | VirtualizeColumnsOptions;
  /** 스크롤 상자 높이 — 가상화는 높이가 정해진 상자 안에서만 뜻이 있다 */
  maxHeight: number | string;
}

/** 보이는 행과 열만 계산하여 긴 목록의 본문을 그린다. */
export const VirtualTableContent = replaceable("VirtualTableContent", function VirtualTableContent<T extends RowData>({
  virtualize = true, virtualizeColumns = false, ...props
}: VirtualTableContentProps<T>) {
  const options = typeof virtualize === "object" ? virtualize : {};
  const enabled = virtualize !== false;
  const columnOptions = typeof virtualizeColumns === "object" ? virtualizeColumns : {};
  const columnsEnabled = virtualizeColumns !== false;
  const containerRef = useRef<HTMLDivElement>(null);
  const count = virtualItemCount(props.table, props.groupItems);

  const virtualizer = useVirtualizer({
    count: enabled ? count : 0,
    getScrollElement: () => containerRef.current,
    estimateSize: () => options.estimateRowHeight ?? 37,
    overscan: options.overscan ?? 8,
    // 표 본문이 줄마다 붙이는 data-index 로 어느 줄을 쟀는지 안다
    indexAttribute: "data-index",
  });

  const centerColumns = props.table.getCenterVisibleLeafColumns();
  const columnSizing = props.table.getState().columnSizing;
  // 열 폭은 재지 않고 정의(폭 조절 상태 포함)를 믿는다 — 폭 배열이 바뀔 때만 다시 잰다
  const sizeKey = useMemo(() => columnSizeKey(centerColumns), [centerColumns, columnSizing]);
  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: columnsEnabled ? centerColumns.length : 0,
    getScrollElement: () => containerRef.current,
    estimateSize: (index) => centerColumns[index]?.getSize() ?? 150,
    overscan: columnOptions.overscan ?? 3,
  });
  useEffect(() => { columnVirtualizer.measure(); }, [sizeKey, columnVirtualizer]);

  if (!enabled && !columnsEnabled) return <TableContentBase {...props} />;
  return (
    <TableContentBase
      {...props}
      containerRef={containerRef}
      virtual={enabled ? {
        items: virtualizer.getVirtualItems(),
        totalSize: virtualizer.getTotalSize(),
        measureElement: virtualizer.measureElement,
      } : undefined}
      virtualColumns={columnsEnabled ? {
        items: columnVirtualizer.getVirtualItems(),
        totalSize: columnVirtualizer.getTotalSize(),
      } : undefined}
    />
  );
});

export * from "./VirtualPivotTable";

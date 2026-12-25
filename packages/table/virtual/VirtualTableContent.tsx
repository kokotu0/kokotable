'use client';
import { replaceable } from "../replaceable";
// 긴 목록 — 보이는 줄(과 열)만 그린다. 창 계산은 @tanstack/react-virtual, 창을 줄 · 채움 칸으로 바꾸는 것은
// kokotable/renderers/core(`useTableBody` 의 virtualWindow · columnLayout). 표 본문 · 피벗을 그대로 다시 쓴다.
import { useEffect, useMemo, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import { measureElement, useVirtualizer } from "@tanstack/react-virtual";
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

/** 가상화한 줄 — 앱이 상세 패널 줄에 단 `data-index` 는 세지 않는다 */
const ITEM = "[data-index]:not(.koko-detail-row)";

/** 행 뒤에 이어진 상세 패널 줄의 높이 */
function panelHeight(row: Element): number {
  let height = 0;
  for (let line = row.nextElementSibling; line && !line.matches(`${ITEM}, [data-testid=virtual-pad-bottom]`); line = line.nextElementSibling) {
    height += (line as HTMLElement).offsetHeight;
  }
  return height;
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
  const hasPanel = enabled && !!props.renderDetailPanel;
  /** 높이를 더해 둔 상세 패널 — 줄 번호마다 그 행과 패널의 높이 */
  const panels = useRef(new Map<number, { rowId: string | null; height: number }>()).current;
  /** 행의 높이 — 패널까지. 패널을 빼면 패널이 아직 보이는데 행이 창 밖으로 나간다 */
  const heightWithPanel = (row: Element): number => {
    const height = panelHeight(row);
    const index = Number(row.getAttribute("data-index"));
    if (height > 0) panels.set(index, { rowId: row.getAttribute("data-row-id"), height });
    else panels.delete(index);
    return (row as HTMLElement).offsetHeight + height;
  };

  const virtualizer = useVirtualizer({
    count: enabled ? count : 0,
    getScrollElement: () => containerRef.current,
    estimateSize: () => options.estimateRowHeight ?? 37,
    overscan: options.overscan ?? 8,
    // 표 본문이 줄마다 붙이는 data-index 로 어느 줄을 쟀는지 안다
    indexAttribute: "data-index",
    measureElement: hasPanel ? heightWithPanel : measureElement,
  });
  // 가상화기는 행만 지켜본다 — 패널을 열고 닫거나 그 내용이 커지면 행의 높이를 여기서 다시 알린다
  useEffect(() => {
    const body = containerRef.current?.querySelector("tbody");
    if (!hasPanel || !body || typeof ResizeObserver === "undefined") return;
    const lines = Array.from(body.children).filter((line) => !line.matches("[data-testid^=virtual-pad]"));
    const observer = new ResizeObserver(() => {
      for (const line of lines) {
        if (line.matches(ITEM) && line.isConnected) virtualizer.resizeItem(Number(line.getAttribute("data-index")), heightWithPanel(line));
      }
    });
    for (const line of lines) observer.observe(line);
    return () => observer.disconnect();
  });
  // 창 밖의 줄은 재지 않는다 — '모두 접기' · 정렬로 패널이 없어진 줄은 더해 둔 높이를 여기서 뺀다
  const { rows } = props.table.getRowModel();
  const { expanded } = props.table.getState();
  useEffect(() => {
    if (panels.size === 0) return;
    const rowAt = (index: number) => {
      if (!props.groupItems?.length) return rows[index];
      const item = props.groupItems[index];
      return item?.type === "leaf" ? rows.find((row) => row.original === item.row) : undefined;
    };
    // 높이가 바뀌면 가상화기가 곧바로 다시 그린다 — effect 안에서는 그럴 수 없어 끝난 뒤에 알린다
    queueMicrotask(() => {
      for (const [index, { rowId, height }] of [...panels]) {
        const row = rowAt(index);
        if (hasPanel && row?.id === rowId && row?.getIsExpanded()) continue;
        panels.delete(index);
        const size = virtualizer.measurementsCache[index]?.size;
        if (size !== undefined) virtualizer.resizeItem(index, size - height);
      }
    });
  }, [panels, virtualizer, hasPanel, rows, expanded, props.groupItems]);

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

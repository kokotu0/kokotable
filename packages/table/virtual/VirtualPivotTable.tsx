'use client';
import { replaceable } from "../replaceable";
import { useCallback, useMemo } from "react";
import type { PivotRowNode } from "kokotable";
import type { TableContentInternalProps } from "../content/TableContent";
import { PivotTable, type PivotTableProps } from "../pivot/PivotTable";
import { VirtualTableContent, type VirtualizeOptions } from "./VirtualTableContent";

/** 피벗의 가상 행 범위와 높이 설정. */
export interface VirtualPivotTableProps extends PivotTableProps {
  /**
   * 보이는 줄만 그릴지, 또는 그 세부 설정.
   * @default true
   */
  virtualize?: boolean | VirtualizeOptions;
  /** 표 상자의 높이 — 정해져 있어야 보이는 줄을 가릴 수 있다. */
  maxHeight: number | string;
  /** 효과가 없다 — 보이는 줄만 그리므로 나눠 그리지 않는다. */
  rowBatchSize?: number;
}

/** 줄이 많은 피벗 — 일반 표와 같은 가상 본문으로 보이는 줄만 그린다. */
export const VirtualPivotTable = replaceable("VirtualPivotTable", function VirtualPivotTable({ virtualize = true, ...props }: VirtualPivotTableProps) {
  const key = JSON.stringify(virtualize);
  // 본문 부품이 렌더마다 바뀌면 표가 새로 만들어져 스크롤 자리를 잃는다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const options = useMemo(() => virtualize, [key]);
  const Body = useCallback(
    (body: TableContentInternalProps<PivotRowNode>) => <VirtualTableContent {...body} maxHeight={body.maxHeight!} virtualize={options} />, [options]);
  return <PivotTable {...props} rowBatchSize={Infinity} Body={Body} />;
});

'use client';
import type { CSSProperties, ReactNode } from "react";
import { usePivot, type UsePivotOptions } from "../grouping/pivot";
import { htmlComponents } from "./components";
import type { VirtualRows } from "../body/virtual";
import { RendererProvider, useRenderer, type RendererComponents, type RendererPivotStyles, type RendererState } from "../renderer";
import { slotClass, type KokoPivotSlot } from "../slots";

/** HTML 피벗 표의 집계 결과와 표시 설정. */
export interface HtmlPivotProps extends UsePivotOptions {
  /** 행 축과 열 축이 만나는 왼쪽 위 칸의 내용. */
  corner?: ReactNode;
  /** 이 피벗에서만 바꿀 표, 행, 칸, 열 머리, 접기 단추. */
  components?: Partial<Pick<RendererComponents, "Table" | "Row" | "Cell" | "HeaderCell" | "Button">>;
  /** 가상 창에 들어온 행의 실제 높이를 측정할 때 사용한다. */
  virtual?: VirtualRows;
  /** 이 표에만 적용하는 피벗 자리별 스타일. */
  pivotStyles?: RendererPivotStyles;
  /** 넘치는 행을 스크롤할 영역의 최대 높이. */
  maxHeight?: CSSProperties["maxHeight"];
}

/** 피벗 집계 결과를 여러 줄의 열 머리와 접을 수 있는 행으로 표시한다. */
export function HtmlPivot({ components, ...props }: HtmlPivotProps) {
  return <RendererProvider components={components}><PivotContent {...props} /></RendererProvider>;
}

function PivotContent({ corner, pivotStyles, maxHeight, ...options }: HtmlPivotProps) {
  const pivot = usePivot(options);
  const { components, pivotSlot } = useRenderer();
  const { Table, Row, HeaderCell, Cell, Button } = { ...htmlComponents, ...components };
  const key = pivot.valueKey;
  if (!key) return <div role="alert">{pivot.noValueText}</div>;

  const slot = (name: KokoPivotSlot, state?: RendererState, defaults?: CSSProperties) => {
    const { className, style } = pivotSlot(name, state, pivotStyles);
    return { className: slotClass(name, undefined, className), style: { ...defaults, ...style } };
  };
  const cellProps = (state: RendererState = {}, style?: CSSProperties) => ({
    state, ...slot("cell", state, style),
  });
  const padding = (height: number) => height > 0 && (
    <Row aria-hidden="true"><Cell state={{}} colSpan={pivot.columnCount} style={{ height, padding: 0, border: 0 }} /></Row>
  );
  const number: CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums" };

  return (
    <div style={{ maxHeight, overflow: "auto" }}>
      {pivot.droppedText && <p role="status">{pivot.droppedText}</p>}
      <Table style={{ width: "100%", borderSpacing: 0 }}>
        <thead ref={pivot.theadRef}>
          {pivot.levels.map((level, depth) => {
            const head: CSSProperties = { position: "sticky", top: pivot.headOffsets[depth] ?? 0, background: "Canvas" };
            return (
              <Row key={depth}>
                {depth === 0 && <HeaderCell rowSpan={pivot.levels.length} {...slot("headerCell", {}, head)}>{corner}</HeaderCell>}
                {level.map((node) => (
                  <HeaderCell key={node.key} scope={node.children?.length ? "colgroup" : "col"} colSpan={pivot.leafSpan(node)}
                    {...slot("headerCell", { columnId: node.key, value: node.value }, head)}>{node.label}</HeaderCell>
                ))}
                {depth === 0 && pivot.showTotal && (
                  <HeaderCell scope="col" rowSpan={pivot.levels.length} {...slot("headerCell", {}, head)}>{pivot.totalLabel}</HeaderCell>
                )}
              </Row>
            );
          })}
        </thead>
        <tbody>
          {pivot.empty && <Row><Cell colSpan={pivot.emptyColSpan} {...cellProps()}>{pivot.emptyText}</Cell></Row>}
          {padding(pivot.paddingTop)}
          {pivot.bodyRows.map(({ row, index, hasChildren, collapsed, toggle, toggleLabel }) => {
            const state = { rowId: row.key, original: row, expanded: hasChildren && !collapsed };
            return (
              <Row key={row.key} ref={options.virtual?.measureElement} data-index={index} {...slot("row", state)}>
                <HeaderCell scope="row" {...slot("cell", { ...state, value: row.value }, { textAlign: "left", paddingInlineStart: 8 + row.depth * 16 })}>
                  {hasChildren && (
                    <Button type="button" aria-expanded={!collapsed} aria-label={`${toggleLabel} ${row.label}`} onClick={toggle}>
                      {collapsed ? "▸" : "▾"}
                    </Button>
                  )}
                  {row.label}
                </HeaderCell>
                {pivot.leafKeys.map((columnId) => (
                  <Cell key={columnId} {...cellProps({ ...state, columnId, value: row.cells[columnId]?.[key] }, number)}>
                    {pivot.cellText(row, columnId)}
                  </Cell>
                ))}
                {pivot.showTotal && <Cell {...cellProps({ ...state, value: row.total[key] }, number)}>{pivot.rowTotalText(row)}</Cell>}
              </Row>
            );
          })}
          {padding(pivot.paddingBottom)}
        </tbody>
        {!pivot.empty && pivot.showTotalRow && (
          <tfoot>
            <Row {...slot("totalRow", {}, { fontWeight: "bold" })}>
              <HeaderCell scope="row" {...slot("cell")}>{pivot.totalLabel}</HeaderCell>
              {pivot.leafKeys.map((columnId) => (
                <Cell key={columnId} {...cellProps({ columnId, value: pivot.columnTotal(columnId) }, number)}>
                  {pivot.columnTotalText(columnId)}
                </Cell>
              ))}
              {pivot.showTotal && <Cell {...cellProps({ value: options.result.grandTotal[key] }, number)}>{pivot.grandTotalText()}</Cell>}
            </Row>
          </tfoot>
        )}
      </Table>
    </div>
  );
}

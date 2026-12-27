'use client';
import { useId, type ReactNode } from "react";
import { flexRender, type Cell, type Header, type Row, type Table } from "@tanstack/react-table";
import type { TableBundle } from "../../../../core/src/definition/types";
import type { KokoTableInstance } from "../../../../core/src/options/types";
import type { TableMore } from "../../../../core/src/pagination/infinite";
import type { PaginationSource } from "../../../../core/src/types/sources";
import { bundleOf } from "../../../../core/src/options/instance";
import type { FilterField } from "../../../../core/src/filters/filter";
import { useTableScreen, usePagination, type TableScreenContentWiring } from "../screen";
import { useLoadedText } from "../screen/pagination";
import { columnHeaderText, useColumnMenu, useHeaderCell, columnPinOffset, headerGroupPinOffset } from "../columns";
import { rendererTextInputProps, useTextFilter, useFilterInput, useGlobalSearch } from "../filters";
import { resolveCellAlign } from "../cellAlign";
import { useTableLabels } from "../provider";
import { operatorLabel } from "../labels";
import {
  useTableBody, useRow, useCell, groupRowState, renderCellContent,
  type UseTableBodyReturn,
} from "../body";
import {
  RendererProvider, useRenderer, resolveRendererFilter, type RendererProviderProps,
  type RendererAppearance, type RendererState,
} from "../renderer";
import { htmlComponents } from "./components";
import { useHtmlCellRenderers } from "./cellRenderers";
import { applyDisplayColumns } from "./displayColumns";
import { ValueInput } from "./ValueInput";
import { ReachEnd } from "../screen/ReachEnd";

/** HTML 표의 입력 — `useKokoTable` 이 준 표와 렌더러 설정. 편집은 표 옵션 `edit` · 열의 `edit` 를 따른다. */
export interface HtmlTableProps<T> extends Omit<RendererProviderProps, "children"> {
  /** 행, 조회, 필터 상태를 공유하는 표(`useKokoTable`). */
  table: KokoTableInstance<T & object>;
  /** 표 이름. */
  caption?: ReactNode;
}

function styled(base: string, props: RendererAppearance, style?: RendererAppearance["style"]) {
  return { className: [base, props.className].filter(Boolean).join(" "), style: { ...style, ...props.style } };
}
const padding = { padding: "7px 10px", borderBottom: "1px solid #8885" };
function pinStyle(pin: ReturnType<typeof headerGroupPinOffset>): RendererAppearance["style"] {
  if (!pin) return undefined;
  return { position: "sticky", [pin.side]: pin.offset, zIndex: 1, backgroundColor: "var(--koko-row-tone, Canvas)" };
}
function useParts() {
  return { ...htmlComponents, ...useRenderer().components };
}

function TextFilter({ field }: { field: FilterField }) {
  const state = useTextFilter(field);
  const { TextInput } = useParts();
  const renderer = useRenderer();
  const hint = useId();
  return <>
    <TextInput {...styled(state.className, renderer.slot("filterInput", { columnId: field.id, value: field.value, error: state.invalid, disabled: field.disabled }))}
      {...rendererTextInputProps(field, state)} aria-describedby={state.helperText ? hint : undefined} />
    {state.helperText && <small id={hint}>{state.helperText}</small>}
  </>;
}

function Field({ field }: { field: FilterField }) {
  const input = useFilterInput(field);
  const renderer = useRenderer();
  const labels = useTableLabels();
  const editor = resolveRendererFilter(field, renderer);
  const state = { columnId: field.id, value: field.value, disabled: field.disabled };
  return <div {...styled("koko-filter", renderer.slot("filter", state), { display: "grid", gap: 4 })}>
    <span {...styled("koko-filter-label", renderer.slot("filterLabel", state))}>{field.header}</span>
    {editor ? editor(field) : <>
      {input.operators.length > 1 && <select aria-label={`${input.name} ${labels.ui.changeFilterMode}`} value={input.operator} disabled={input.disabled}
        onChange={event => input.setOperator(event.target.value as typeof input.operator)}>
        {input.operators.map(op => <option key={op} value={op}>{operatorLabel(op, labels.operators, input.variant)}</option>)}
      </select>}
      {!input.valueless && (input.inputKind === "text" ? <TextFilter field={field} /> : <ValueInput field={field} />)}
    </>}
  </div>;
}

function Head<T>({ header, table, content }: { header: Header<T, unknown>; table: Table<T>; content: TableScreenContentWiring<T> }) {
  const { Button, ColumnMenu, HeaderCell } = useParts();
  const renderer = useRenderer();
  const { sort, enableColumnMenu, onGroupingChange, aggregation, onAggregationChange } = content;
  const cell = useHeaderCell(header, { table, sort, enableColumnMenu });
  const { column } = header;
  const menu = useColumnMenu({ table, column, sort, header, onGroupingChange, aggregation, onAggregationChange });
  const pin = headerGroupPinOffset(header) ?? columnPinOffset(column);
  const label = columnHeaderText({ column });
  const state = { columnId: column.id, sorted: !!cell.sortDirection, pinned: !!pin };
  const direction = cell.sortDirection === "asc" ? "ascending" : cell.sortDirection === "desc" ? "descending" : undefined;
  return <HeaderCell aria-label={typeof cell.content === "string" ? cell.content : undefined} data-column-id={column.id} scope={header.colSpan > 1 ? "colgroup" : "col"} colSpan={header.colSpan} aria-sort={direction}
    {...styled(cell.className, renderer.slot("headerCell", state), { ...padding, textAlign: cell.align, backgroundColor: "#8881", ...pinStyle(pin) })}>
    {!header.isPlaceholder && <>
      {cell.sortable ? <Button style={{ color: "inherit", background: "none", border: 0, font: "inherit", cursor: "pointer" }}
        {...cell.sortHandlers}>{cell.content}{direction && `\u00a0${direction === "ascending" ? "↑" : "↓"}`}</Button> : cell.content}
      {cell.menu.enabled && !!menu.entries.length && <Button aria-label={label + " 메뉴"} aria-haspopup="menu" aria-expanded={menu.open}
        onClick={e => menu.open ? menu.close() : menu.openAt(e.currentTarget)}>⋮</Button>}
      {cell.menu.enabled && menu.open && <ColumnMenu {...styled(menu.className, renderer.slot("columnMenu", state))}
        columnId={column.id} label={label} entries={menu.entries} close={menu.close}
        anchorElement={menu.anchorElement} anchorPosition={menu.anchorPosition} />}
    </>}
  </HeaderCell>;
}

function BodyCell<T>({ cell, body, rowState }: { cell: Cell<T, unknown>; body: UseTableBodyReturn<T>; rowState: RendererState }) {
  const { Cell, EditInput } = useParts();
  const renderer = useRenderer();
  const renderers = useHtmlCellRenderers();
  const e = body.editing;
  const value = useCell(cell, {
    row: cell.row, rowEditing: rowState.editing, editing: e.editing, editingCell: e.editingCell, setEditingCell: e.setEditingCell,
    setInternalEditingRowId: e.setInternalEditingRowId, commit: e.commit, pendingCells: e.pendingCells,
    commitErrors: e.commitErrors, draftCells: e.draftCells, fieldErrors: body.fieldErrors, cellAlign: body.resolved.cellAlign,
    blankCells: body.blankLeafCells, optionLabels: body.labels.ui,
  });
  const state = { ...rowState, columnId: cell.column.id, editing: value.isEditing, error: value.error.hasError,
    value: cell.getValue(), pinned: !!value.pinned, disabled: value.pending };
  return <Cell {...value.attrs} state={state} {...styled(value.className, renderer.slot("cell", state), { ...padding, textAlign: value.align, ...pinStyle(columnPinOffset(cell.column)) })}
    tabIndex={value.openEditor ? 0 : undefined} onClick={value.onClick} onDoubleClick={value.onDoubleClick}
    onKeyDown={event => { if (event.target === event.currentTarget && event.key === "Enter") value.openEditor?.(); }}>
    {value.editor ? <EditInput {...value.editor} {...renderer.slot("editInput", state)} /> :
      value.blank ? null : renderCellContent(cell, renderers, value.valueOverride)}
  </Cell>;
}

function Leaf<T>({ row, body, table, select, renderDetailPanel, depth }: { row: Row<T>; body: UseTableBodyReturn<T>; table: Table<T>; select?: boolean; renderDetailPanel?: (row: Row<T>) => ReactNode; depth: number }) {
  const { Row } = useParts();
  const renderer = useRenderer();
  const result = useRow(row, { table, rowEditing: body.editing.isRowEditing(row.id), editing: body.editing.editing,
    enterRowEdit: body.editing.enterRowEdit, selectOnRowClick: select, renderDetailPanel });
  const state = { rowId: row.id, original: row.original, selected: result.selected, expanded: result.expanded, editing: result.editing };
  return <><Row data-state={state.selected ? "selected" : undefined} {...result.rowProps} {...styled(result.className, renderer.slot("row", state))}>
    {body.getRowCells(row, depth).map(slot => slot.kind === "cell" &&
      <BodyCell key={slot.cell.id} cell={slot.cell} body={body} rowState={state} />)}
  </Row>
    {result.detailPanel.open && <tr className={result.detailPanel.rowClassName}>
      <td colSpan={body.columnCount} {...styled(result.detailPanel.className, renderer.slot("detailPanel", state))}>
        {result.detailPanel.render()}
      </td>
    </tr>}
  </>;
}

/** 무한 스크롤의 아래 줄 — 받은 건수와 이어 받기 단추 · 받는 중 · 실패 · 끝 */
function More({ more, source }: { more: TableMore; source: PaginationSource }) {
  const { Button } = useParts();
  const renderer = useRenderer();
  const { ui } = useTableLabels();
  const text = useLoadedText(more, source);
  // 첫 쪽부터 실패했으면 본문이 알리고 '다시 시도'도 거기 있다
  const failed = more.error && more.loaded > 0;
  return <div {...styled("koko-pagination", renderer.slot("pagination"), { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 })}>
    {text}
    <span role="status">{failed ? ui.loadMoreFailed : more.loading ? ui.loading : !more.hasMore && more.loaded > 0 ? ui.allRowsLoaded : null}</span>
    {(failed || (more.hasMore && !more.loading)) && <Button onClick={more.load}>{failed ? ui.retry : ui.loadMoreRows}</Button>}
  </div>;
}

function Screen<T>({ bundle, caption }: { bundle: TableBundle<T>; caption?: ReactNode }) {
  const { tanstack: table, search } = bundle;
  const { Button, Table } = useParts();
  const renderer = useRenderer();
  const screen = useTableScreen({ bundle, applyDisplayColumns });
  const body = useTableBody({ table, ...screen.content });
  const hidden = table.getAllLeafColumns().some(column => !column.getIsVisible());
  const pinned = body.renderedColumns.some(column => column.getIsPinned());
  const page = usePagination(screen.pagination);
  const global = useGlobalSearch({ search });
  const { ui } = body.labels;
  const view = body.status.view;
  return <div {...styled(screen.classNames.root, renderer.slot("root"), { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 12, minWidth: 0 })}>
    <div {...styled("koko-toolbar", renderer.slot("toolbar"), { display: "flex", flexWrap: "wrap", gap: 10, alignItems: "end" })}>
      {screen.toolbar.globalFilter && <input ref={global.inputRef} {...styled(global.className, renderer.slot("globalSearch"))}
        aria-label={global.label} placeholder={global.placeholder} value={global.value} onChange={e => global.setValue(e.target.value)}
        onCompositionStart={global.onCompositionStart} onCompositionEnd={global.onCompositionEnd}
        onBlur={global.onBlur} onKeyDown={global.onKeyDown} />}
      {screen.filter.fields && search.getFilterFields().map(field => <Field key={field.id} field={field} />)}
      <div {...renderer.slot("searchBar")}>
        {!screen.searchBar.autoApply && <Button onClick={search.apply}>검색</Button>}
        <Button onClick={search.reset}>초기화</Button>
        {hidden && <Button onClick={screen.resetColumns}>{ui.resetColumns}</Button>}
      </div>
    </div>
    <div style={{ overflowX: "auto" }}>
      <Table {...styled(body.classNames.table, renderer.slot("table"), {
        width: pinned ? table.getTotalSize() : "100%", tableLayout: pinned ? "fixed" : undefined, borderCollapse: "collapse", wordBreak: "keep-all",
      })}>
        {caption && <caption>{caption}</caption>}
        {pinned && <colgroup>{body.renderedColumns.map(column => <col key={column.id} style={{ width: column.getSize() }} />)}</colgroup>}
        <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{body.arrangeHeaders(group.headers).map(header =>
          <Head key={header.id} header={header} table={table} content={screen.content} />)}</tr>)}</thead>
        <tbody>{view === "rows" ? Array.from({ length: body.itemCount }, (_, i) => {
          const entry = body.getItem(i);
          if (entry.kind === "leaf") return <Leaf key={entry.key} row={entry.row} body={body} table={table} depth={entry.depth}
            renderDetailPanel={screen.content.renderDetailPanel} select={screen.selection?.onRowClick} />;
          if (entry.kind === "group") {
            const group = groupRowState(entry.item, { table, ...screen.content, labels: body.labels, groupingIds: body.groupingIds,
              renderedColumns: body.renderedColumns, groupCount: body.resolved.groupCount, groupRowLayout: "inline",
              groupLevels: screen.content.groupExpand?.levels });
            return <tr key={entry.key} {...styled(group.className, renderer.slot("groupRow", { expanded: group.expanded }))}>
              <td colSpan={body.columnCount} style={padding}>
                <Button aria-label={group.toggleLabel} aria-expanded={group.expanded} onClick={group.toggle}>{group.expanded ? "−" : "+"}</Button>
                {group.value} {group.showCount && group.countText}
                {group.inlineAggregates.map(a => <span key={a.key}> {a.columnLabel} {a.fnLabel} {a.valueText}</span>)}
              </td>
            </tr>;
          }
          return <tr key={entry.key}><td colSpan={body.columnCount}>
            {entry.kind === "loadMore" ? <Button disabled={entry.item.isPending} onClick={() => screen.content.onLoadMore?.(entry.item.path)}>
              {entry.item.isPending ? ui.loading : ui.loadMore(entry.item.loaded, entry.item.total)}</Button> :
              entry.kind === "failed" ? <Button onClick={() => screen.content.onRetryGroup?.(entry.item.path)}>{ui.retry}</Button> : ui.loading}
          </td></tr>;
        }) : <tr><td colSpan={body.columnCount} role="status"
          {...renderer.slot(view === "empty" ? "emptyState" : view === "error" ? "errorState" : "loadingRow")}>
          {view === "empty" ? body.resolved.emptyMessage : view === "error" ?
            <>{ui.loadFailed} <Button onClick={() => screen.content.content.refetch()}>{ui.retry}</Button></> : ui.loading}
        </td></tr>}</tbody>
        {screen.content.more && view === "rows" && (
          // 표 폭 전체에 걸친 줄 안에 둔다 — 가로로 스크롤해도 끝이 보이는지 알 수 있다
          <tbody aria-hidden="true"><tr><td colSpan={body.columnCount} style={{ position: "relative", height: 0, padding: 0, border: 0 }}>
            <ReachEnd more={screen.content.more} /></td></tr></tbody>
        )}
        {body.hasFooter && <tfoot>{table.getFooterGroups().map(group => <tr key={group.id}>
          {body.arrangeHeaders(group.headers).map(header => <td key={header.id} colSpan={header.colSpan}
            {...styled("koko-footer-cell", renderer.slot("footerCell", { columnId: header.column.id, pinned: !!header.column.getIsPinned() }),
              { ...padding, textAlign: resolveCellAlign(header.column.columnDef, body.resolved.cellAlign), ...pinStyle(headerGroupPinOffset(header) ?? columnPinOffset(header.column)) })}>
            {flexRender(header.column.columnDef.footer, body.footerContext(header))}
          </td>)}
        </tr>)}</tfoot>}
      </Table>
    </div>
    {screen.partialRows && <p role="status">{screen.partialRows.text}</p>}
    {screen.pagination.visible && screen.pagination.more && <More more={screen.pagination.more} source={screen.pagination.source} />}
    {screen.pagination.visible && !screen.pagination.more && <nav aria-label={ui.goToPage} {...styled(page.className, renderer.slot("pagination"), { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 })}>
      {page.totalText}
      <Button aria-label={ui.prevPage} disabled={!page.canPrev} onClick={page.prev}>‹</Button>
      {page.items.filter(item => item.type !== "previous" && item.type !== "next").map((item, i) => item.type === "page" ?
        <Button key={i} aria-current={item.selected ? "page" : undefined} onClick={() => page.setPage(item.page!)}>{item.page}</Button> :
        <span key={i}>…</span>)}
      <Button aria-label={ui.nextPage} disabled={!page.canNext} onClick={page.next}>›</Button>
    </nav>}
  </div>;
}

/** 기본 HTML 표. 같은 표를 유지하면 스타일이나 입력기를 바꿔도 조회 상태가 남는다. */
export function HtmlTable<T>({ renderer, components, styles, filterKinds, filterInputs, table, ...props }: HtmlTableProps<T>) {
  const source = bundleOf(table) as unknown as TableBundle<T>;
  return <RendererProvider renderer={renderer} components={components} styles={styles} filterKinds={filterKinds} filterInputs={filterInputs}>
    <Screen {...props} bundle={source} />
  </RendererProvider>;
}

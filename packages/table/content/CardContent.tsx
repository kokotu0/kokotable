'use client';
import { replaceable } from "../replaceable";
import { Button } from "../ui";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { flexRender, type Row, type RowData, type Table } from "@tanstack/react-table";
import { columnHeaderText, isDisplayColumnId, ReachEnd, useContentState } from "kokotable/renderers/core";
import type { TableMore } from "kokotable";
import { ProgressBar } from "../kit";

/** 카드의 자료 원천, 반응형 열 수와 행 그리기 함수. */
export interface CardContentProps<T extends RowData> {
  /** 행을 읽을 표 또는 조회 상태. */
  source: Parameters<typeof useContentState<T>>[0];
  /**
   * 카드 하나 — 메서드 꼴이라 `TableRoot` 안에서 `source` 없이 써도 행 타입을 적은 함수(`(row: Order) => …`)를 받는다.
   * 없으면 `source` 가 표일 때 열 선언으로 만든 기본 카드(첫 열은 제목, 나머지는 이름표 · 값, 칸 그리기는 표와 같다).
   */
  renderCard?(row: T, index: number): ReactNode;
  /** 12칸 격자에서 카드 하나가 차지하는 폭. 생략한 구간에는 바로 앞 구간의 폭을 쓴다. */
  columns?: { xs?: number; sm?: number; md?: number; lg?: number };
  /** 조건에 맞는 행이 없을 때의 문구. */
  emptyMessage?: ReactNode;
  /** 무한 스크롤 — `table.more`. 카드 끝이 보이면 다음 행을 받는다 */
  more?: TableMore;
}

/** 표 인스턴스 없이 조회 결과를 카드 격자로 표시한다. */
export const CardContent = replaceable("CardContent", function CardContent<T extends RowData>({
  source, renderCard, columns = { xs: 12, sm: 6, md: 4, lg: 3 }, emptyMessage, more,
}: CardContentProps<T>) {
  const state = useContentState(source, emptyMessage);
  if (state.view === "error") {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/40 p-3 text-destructive">
        {state.errorText}
        <Button variant="outline" size="sm" onClick={state.retry}>{state.retryText}</Button>
      </div>
    );
  }
  if (state.view !== "rows") {
    return (
      <div role="status" className="py-12 text-center text-sm text-muted-foreground">
        {state.view === "loading" ? state.loadingText : state.emptyMessage}
      </div>
    );
  }
  const table = typeof (source as Partial<Table<T>>).getRowModel === "function" ? source as Table<T> : undefined;
  const modelRows = table && !renderCard ? table.getRowModel().rows : undefined;
  const { xs = 12, sm = xs, md = sm, lg = md } = columns;
  const widths: CSSProperties & Record<`--card-${keyof typeof columns}`, number> = {
    "--card-xs": xs, "--card-sm": sm, "--card-md": md, "--card-lg": lg,
  };
  return (
    <div className="relative grid grid-cols-12 gap-4" style={widths} aria-busy={state.status.isLoading}>
      {state.status.isLoading && <ProgressBar />}
      {state.rows.map((row, index) => (
        <div key={state.rowKeys[index]} className="col-span-(--card-xs) min-w-0 rounded-lg border bg-card p-4 text-card-foreground sm:col-span-(--card-sm) md:col-span-(--card-md) lg:col-span-(--card-lg)">
          {renderCard ? renderCard(row, index) : modelRows?.[index] ? <ColumnCard row={modelRows[index]!} /> : null}
        </div>
      ))}
      {more && <ReachEnd more={more} />}
    </div>
  );
});

/** 기본 카드 — 보이는 열을 차례로: 첫 열은 제목, 나머지는 이름표 · 값. 칸은 표와 같은 셀 그리기로 */
function ColumnCard<T extends RowData>({ row }: { row: Row<T> }) {
  const [first, ...rest] = row.getVisibleCells().filter((cell) => !isDisplayColumnId(cell.column.id));
  if (!first) return null;
  return (
    <div className="flex min-w-0 flex-col gap-2" data-koko-card="">
      <div className="min-w-0 text-base font-semibold">{flexRender(first.column.columnDef.cell, first.getContext())}</div>
      {rest.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 text-sm">
          {rest.map((cell) => (
            <Fragment key={cell.id}>
              <dt className="text-muted-foreground">{columnHeaderText({ column: cell.column })}</dt>
              <dd className="min-w-0 text-right">{flexRender(cell.column.columnDef.cell, cell.getContext())}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </div>
  );
}

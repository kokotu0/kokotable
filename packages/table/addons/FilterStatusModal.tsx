'use client';
import { replaceable } from "../replaceable";
import { Badge, Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Separator, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { TableColumnDefs } from "kokotable";
import {
  filterStatusLabel,
  useFilterStatus,
  useFilterStatusSummary,
  useTableLabels,
  type ConditionStatus,
  type ConditionSummary,
  type FilterStatusSearch,
} from "kokotable/renderers/core";
import { ChevronRightIcon, EyeIcon } from "../icons";

// ── 적용 조건 보기 ──

function PendingBadge({ status }: { status: ConditionStatus }) {
  const ui = useTableLabels().ui;
  if (status === "applied") return null;
  return <Badge variant="outline" className="border-amber-500/60 text-amber-700 dark:text-amber-400">{filterStatusLabel(ui, status)}</Badge>;
}

/** 적용된 값 → 아직 검색하지 않은 초안 값. 바뀐 것만 화살표로 잇는다 */
function ValueCell({ row }: { row: ConditionSummary }) {
  if (row.status === "applied") return <span className="break-all">{row.value}</span>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className="break-all text-muted-foreground">{row.value}</span>
      <ChevronRightIcon size={14} className="text-amber-600" />
      <span className="font-semibold break-all">{row.draftValue}</span>
    </span>
  );
}

function OperatorCell({ row }: { row: ConditionSummary }) {
  const changed = row.status !== "applied" && row.draftOperator && row.draftOperator !== row.operator;
  return (
    <span className="flex items-center gap-1">
      <Badge variant="secondary">{row.operatorLabel}</Badge>
      {changed && (
        <>
          <ChevronRightIcon size={14} className="text-amber-600" />
          <Badge variant="outline" className="border-amber-500/60">{row.draftOperatorLabel}</Badge>
        </>
      )}
    </span>
  );
}

function SectionTitle({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-1 flex items-center gap-2">
      <span className="text-sm font-medium text-primary">{children}</span>
      {extra}
    </div>
  );
}

/** 적용한 조건과 편집 중인 조건의 비교 기준. */
export interface FilterStatusContentProps<T extends RowData> {
  /** 조건을 읽을 검색 상태. */
  search: FilterStatusSearch<T>;
  /** 조건에 이름을 붙일 열 정의. 없으면 검색 상태의 열. */
  columns?: TableColumnDefs<T>;
  /** 초안(아직 검색하지 않은 값)과 견줄지 */
  compareDraft?: boolean;
  /** 정렬 · 그룹 · 쪽 — 단추 없이 바로 걸리는 조건 */
  showImmediate?: boolean;
}

/** 지금 걸린 조건 — 전역 검색, 열 조건(초안과의 차이), 바로 걸리는 조건 */
export const FilterStatusContent = replaceable("FilterStatusContent", function FilterStatusContent<T extends RowData>({
  search, columns, compareDraft = true, showImmediate = true,
}: FilterStatusContentProps<T>) {
  const summary = useFilterStatusSummary(search, columns, compareDraft);
  const ui = useTableLabels().ui;
  const { conditions, globalFilter, sorting, grouping, pagination } = summary;
  // 걸리지 않은 것("(없음)")과 늘 비어 있을 '상태' 열은 적지 않는다
  const showState = compareDraft && conditions.some((row) => row.status !== "applied");
  return (
    <div className="flex flex-col gap-4 text-sm">
      {(globalFilter.value || globalFilter.pending) && (
        <>
          <section>
            <SectionTitle>{ui.globalFilterLabel}</SectionTitle>
            <div className="flex items-center gap-2">
              <span className={globalFilter.value ? undefined : "text-muted-foreground"}>{globalFilter.value || ui.valueNone}</span>
              {globalFilter.pending && (
                <>
                  <ChevronRightIcon size={14} className="text-amber-600" />
                  <span className="font-semibold">{globalFilter.draftValue || ui.valueNone}</span>
                  <PendingBadge status="changed" />
                </>
              )}
            </div>
          </section>
          <Separator />
        </>
      )}
      <section>
        <SectionTitle extra={summary.appliedCount > 0 && <Badge>{ui.filterStatusAppliedCount(summary.appliedCount)}</Badge>}>
          {ui.filterStatusColumns}
        </SectionTitle>
        {conditions.length === 0 ? (
          <p className="text-muted-foreground">{ui.filterStatusNoColumns}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label={ui.filterStatusTitle}>
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-1.5 font-medium whitespace-nowrap">{ui.filterStatusColumn}</th>
                  <th className="px-2 py-1.5 font-medium whitespace-nowrap">{ui.filterStatusOperator}</th>
                  <th className="px-2 py-1.5 font-medium">{ui.filterStatusValue}</th>
                  {showState && <th className="px-2 py-1.5 font-medium whitespace-nowrap">{ui.filterStatusState}</th>}
                </tr>
              </thead>
              <tbody>
                {conditions.map((row) => (
                  <tr key={row.id} data-status={row.status} className={cn("border-b last:border-0", row.status !== "applied" && "bg-amber-500/10")}>
                    <td className="px-2 py-1.5 font-medium whitespace-nowrap">{row.header}</td>
                    <td className="px-2 py-1.5"><OperatorCell row={row} /></td>
                    <td className="px-2 py-1.5"><ValueCell row={row} /></td>
                    {showState && <td className="px-2 py-1.5"><PendingBadge status={row.status} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {showImmediate && (
        <>
          <Separator />
          <section>
            <SectionTitle>{ui.filterStatusImmediate}</SectionTitle>
            <div className="flex flex-wrap gap-2">
              {sorting.length > 0 && <Badge variant="outline">{ui.filterStatusSorting(sorting.map((s) => s.label).join(", "))}</Badge>}
              {grouping.length > 0 && <Badge variant="outline">{ui.filterStatusGrouping(grouping.join(" > "))}</Badge>}
              <Badge variant="outline">{ui.filterStatusPage(pagination.pageIndex + 1, pagination.pageSize)}</Badge>
            </div>
          </section>
        </>
      )}
    </div>
  );
});

/** 현재 조건 요약 단추와 초안 적용 동작. */
export interface AppliedFiltersButtonProps<T extends RowData> extends FilterStatusContentProps<T> {
  /** 있으면 초안이 남았을 때 '초안으로 검색' 단추가 생긴다 (`search.apply`) */
  onApply?: () => void;
  /** 조건 창의 제목. */
  title?: ReactNode;
  /** 단추의 도움말이자 접근성 이름. */
  tooltip?: string;
  /**
   * 아직 검색하지 않은 조건이 남으면 배지를 경고 색으로 칠할지.
   * @default true
   */
  highlightDirty?: boolean;
  /** 단추에 더할 class. */
  className?: string;
}

/** 적용 조건 단추 — 걸린 조건 수 배지, 누르면 조건 창. 초안이 남았으면 배지가 경고 색이 된다 */
export const AppliedFiltersButton = replaceable("AppliedFiltersButton", function AppliedFiltersButton<T extends RowData>({
  search, columns, compareDraft = true, showImmediate, onApply, title, tooltip, highlightDirty = true, className,
}: AppliedFiltersButtonProps<T>) {
  const { buttonVariants } = useVariants();
  const status = useFilterStatus({ search, columns, compareDraft, highlightDirty, tooltip, onApply });
  const ui = useTableLabels().ui;
  return (
    <>
      {/* 옆의 컬럼 단추와 같은 꼴 — 테두리 · 아이콘 · 이름 */}
      <button
        type="button" onClick={status.openStatus} aria-label={status.tooltip} title={status.tooltipText}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), "relative gap-1.5", className)}
      >
        <EyeIcon />
        {ui.filterStatusTitle}
        {status.appliedCount > 0 && (
          <span
            className={cn(
              "absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-medium",
              status.dirty ? "bg-amber-500 text-white" : "bg-primary text-primary-foreground",
            )}
          >
            {status.appliedCount > 99 ? "99+" : status.appliedCount}
          </span>
        )}
      </button>
      <FilterStatusModal open={status.open} onClose={status.closeStatus} title={title} search={search} columns={columns}
        compareDraft={compareDraft} showImmediate={showImmediate} onApply={status.canApplyDraft ? status.applyDraft : undefined} />
    </>
  );
});

export * from "./FilterModal";

const width = { xs: "sm:max-w-sm", sm: "sm:max-w-xl", md: "sm:max-w-3xl" };

/** 현재 조건을 표시하는 제어형 창의 열림 상태와 적용 동작. */
export interface FilterStatusModalProps<T extends RowData> extends FilterStatusContentProps<T> {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  onApply?: () => void;
  maxWidth?: keyof typeof width;
}

/** 적용한 검색 조건을 확인하고 남은 초안을 적용하는 창. */
export const FilterStatusModal = replaceable("FilterStatusModal", function FilterStatusModal<T extends RowData>({
  open, onClose, title, search, columns, compareDraft, showImmediate, onApply, maxWidth = "sm",
}: FilterStatusModalProps<T>) {
  const ui = useTableLabels().ui;
  return (
      <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
        <DialogContent className={cn("max-h-[85vh] overflow-y-auto", width[maxWidth])}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <EyeIcon />
              {title ?? ui.filterStatusTitle}
              {search.isDirty && <Badge variant="outline" className="border-amber-500/60">{ui.filterStatusDirty}</Badge>}
            </DialogTitle>
          </DialogHeader>
          <FilterStatusContent search={search} columns={columns} compareDraft={compareDraft} showImmediate={showImmediate} />
          <DialogFooter>
            {search.isDirty && onApply && <Button variant="outline" onClick={onApply}>{ui.filterStatusApplyDraft}</Button>}
            <Button onClick={onClose}>{ui.close}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
  );
});

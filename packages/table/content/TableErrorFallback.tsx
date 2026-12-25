'use client';
import { replaceable } from "../replaceable";
import { Button, Skeleton } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
// 표 본문이 행 대신 그리는 상태 — 0건 · 오류(다시 시도 · 조건 초기화) · 첫 조회 스켈레톤.
// 줄 전체 칸(`<td colSpan>`)은 표 본문이 두르고, 여기서는 그 안의 내용만 그린다.
import type { ReactNode } from "react";
import { useErrorState } from "kokotable/renderers/core";
import { AlertCircleIcon, RotateCcwIcon } from "../icons";

// 표가 화면보다 넓으면 한가운데가 화면 밖이다 — 가로 스크롤 안에서 보이는 자리에 붙인다
const IN_VIEW = "sticky inset-x-4 inline-block max-w-[80vw]";

/** 조회 결과가 비었을 때 문구를 표시한다. */
export const TableEmptyState = replaceable("TableEmptyState", function TableEmptyState({ message, className }: { message: ReactNode; className?: string }) {
  return <div className={cn("py-10 text-center text-sm text-muted-foreground", className)}><div className={IN_VIEW}>{message}</div></div>;
});

/** 실패 이유, 다시 조회, 필터 초기화와 제목. */
export interface TableErrorStateProps {
  error?: Error | null;
  onRetry?: () => void;
  onResetFilters?: () => void;
  title?: ReactNode;
  compact?: boolean;
  className?: string;
}

/** 조회 실패 — 400(잘못된 조건)이면 조건 초기화를 앞세운다 */
export const TableErrorState = replaceable("TableErrorState", function TableErrorState({ error, onRetry, onResetFilters, title, compact = false, className }: TableErrorStateProps) {
  const state = useErrorState(error, title);
  return (
    <div role="alert" className={cn("text-center", compact ? "py-3" : "py-8", className)}>
      <div className={cn(IN_VIEW, "inline-flex flex-col items-center gap-3")}>
        <div className="flex max-w-xl items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-left">
          <AlertCircleIcon className="mt-0.5 text-destructive" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-destructive">{state.title}</p>
            {state.message && <p className="mt-0.5 text-xs break-words text-muted-foreground">{state.message}</p>}
          </div>
        </div>
        <div className="flex gap-2">
          {onRetry && (
            <Button size="sm" onClick={onRetry}>
              <RotateCcwIcon />
              {state.retryText}
            </Button>
          )}
          {onResetFilters && (
            <Button size="sm" variant={state.badRequest ? "default" : "outline"} onClick={onResetFilters}>
              {state.resetFiltersText}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
});

/** 스켈레톤 한 칸 */
export const SkeletonCell = replaceable("SkeletonCell", function SkeletonCell({ wide = false }: { wide?: boolean }) {
  return <Skeleton className={cn("h-4", wide ? "w-3/5" : "w-4/5")} />;
});

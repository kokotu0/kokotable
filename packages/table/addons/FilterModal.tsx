'use client';
import { replaceable } from "../replaceable";
import { Badge, Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { AnyFilterSource } from "kokotable/engine";
import {
  useFilterModal,
  useFilterModalTrigger,
  type FilterModalSearch,
  type GridColCount,
  type GridColsConfig,
} from "kokotable/renderers/core";
import { FilterIcon } from "../icons";
import { FilterArea } from "../filter/FilterArea";

// ── 필터 창 ──

/** 검색 상태와 조건 창 열기, 닫기 및 적용 처리기. */
export interface FilterModalProps<T extends RowData> {
  search: FilterModalSearch<T>;
  /** 필드를 읽을 곳 — 없으면 `search` */
  source?: AnyFilterSource<T>;
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  direction?: "column" | "grid";
  gridCols?: Partial<GridColsConfig> | GridColCount;
  children?: ReactNode;
  labels?: Partial<{ search: string; cancel: string; reset: string }>;
  closeOnReset?: boolean;
  className?: string;
}

/** 필터를 창으로 — 좁은 화면이나 카드 화면에서. 취소하면 창에서 고친 초안을 버린다 */
export const FilterModal = replaceable("FilterModal", function FilterModal<T extends RowData>({
  search, source, open, onClose, title, direction = "column", gridCols, children, labels, closeOnReset = false, className,
}: FilterModalProps<T>) {
  const modal = useFilterModal({ search, onClose, labels, closeOnReset, title });
  const { text } = modal;
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : modal.cancel())}>
      <DialogContent className={cn("max-h-[85vh] overflow-y-auto sm:max-w-md", className)}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FilterIcon />
            {modal.title}
            {modal.activeCount > 0 && <Badge>{modal.activeCountText}</Badge>}
          </DialogTitle>
        </DialogHeader>
        <FilterArea search={(source ?? search) as AnyFilterSource<T>} direction={direction} gridCols={gridCols}>
          {children}
        </FilterArea>
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" size="sm" onClick={modal.reset}>{text.reset}</Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={modal.cancel}>{text.cancel}</Button>
            <Button size="sm" onClick={modal.apply}>{text.search}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
});

/** 조건 창을 여는 단추의 문구와 검색 상태. */
export interface FilterModalButtonProps<T extends RowData> extends Omit<FilterModalProps<T>, "open" | "onClose"> {
  /** 단추 글자 — 없으면 아이콘 단추 */
  label?: ReactNode;
  /** 단추의 도움말이자 접근성 이름. */
  tooltip?: string;
}

/** 검색 조건 편집 창을 여는 단추. */
export const FilterModalButton = replaceable("FilterModalButton", function FilterModalButton<T extends RowData>({ label, tooltip, ...modalProps }: FilterModalButtonProps<T>) {
  const opener = useFilterModalTrigger({ search: modalProps.search, tooltip });
  const count = opener.count > 0 && (
    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground">
      {opener.count}
    </span>
  );
  return (
    <>
      {label !== undefined ? (
        <Button variant="outline" size="sm" onClick={opener.openModal} aria-label={opener.tooltip} title={opener.tooltip}>
          <FilterIcon size={14} />{label}{count}
        </Button>
      ) : (
        <Button variant="ghost" size="icon" onClick={opener.openModal} aria-label={opener.tooltip} title={opener.tooltip} className="relative">
          <FilterIcon />
          {count && <span className="absolute -top-0.5 -right-0.5">{count}</span>}
        </Button>
      )}
      <FilterModal {...modalProps} open={opener.open} onClose={opener.close} />
    </>
  );
});

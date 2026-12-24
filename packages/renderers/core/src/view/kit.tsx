'use client';
import { replaceable } from "./replaceable";
import { cn } from "../elements/controls";
// CLI와 npm의 shadcn 화면은 같은 Radix 선택 목록을 사용한다.
import { createContext, useImperativeHandle, useMemo, useContext, useEffect, useRef, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { KOKO_TABLE_SLOTS, RendererProvider, useRenderer, useStableProps, type KokoSlot, type RendererState } from "kokotable/renderers/core";
import { useTableSlots as useSlotOverrides } from "./slots";
import { useTableDefaults } from "kokotable/renderers/core";
import { Select } from "radix-ui";
import { CheckIcon, ChevronDownIcon, LoaderIcon } from "./icons";

/** 자리마다 앱이 덧붙일 Tailwind class — `<KokoTable classNames={{ headerCell: "bg-muted" }} />` */
export type KokoClassNames = Partial<Record<KokoSlot | KokoExtraSlot, string>>;

/** 화면 키트에서 훅의 기본 자리 외에 따로 꾸밀 수 있는 자리 */
export type KokoExtraSlot = "selectionBar" | "detailPanelCell" | "groupingChip" | "aggregationChip" | "presetBar" | "pivot";

const KokoClassNamesContext = createContext<KokoClassNames>({});

/** 자리 class 를 아래 부품에 내린다 — 위 Provider 값 위에 얹는다 */
export function KokoClassNamesProvider({ value, children }: { value?: KokoClassNames; children?: ReactNode }) {
  const parent = useContext(KokoClassNamesContext);
  const stable = useStableProps(value);
  const merged = useMemo(() => (stable ? mergeClassNames(parent, stable) : parent), [parent, stable]);
  return <KokoClassNamesContext.Provider value={merged}>{children}</KokoClassNamesContext.Provider>;
}

function mergeClassNames(a: KokoClassNames, b: KokoClassNames): KokoClassNames {
  const out: KokoClassNames = { ...a };
  for (const key of Object.keys(b) as Array<keyof KokoClassNames>) out[key] = cn(a[key], b[key]);
  return out;
}

/**
 * 한 자리의 class — 훅이 준 `koko-<자리>` · 상태 class, 부품의 기본 Tailwind, 앱이 준 class 순.
 * 앱 class 가 뒤라 `cn`(tailwind-merge) 이 같은 속성을 앱 쪽으로 정리한다.
 */
export function useSlotClass(slot: KokoSlot | KokoExtraSlot, state?: RendererState, pivot = false) {
  const defaults = useTableDefaults().filterInput;
  const overrides = useSlotOverrides()?.filterInput;
  const variant = slot === "filterInput" ? overrides?.variant ?? defaults?.variant ?? "outlined" : undefined;
  const size = slot === "filterInput" ? overrides?.size ?? defaults?.size ?? "small" : undefined;
  const extra = useContext(KokoClassNamesContext)[slot];
  const renderer = useRenderer();
  const name = KOKO_TABLE_SLOTS.find((key) => key === slot);
  const common = name && !pivot ? renderer.slot(name, state) : {};
  // 스크롤마다 이 함수가 바뀌면 화면에 남은 행과 칸까지 모두 다시 그리게 된다.
  return useMemo(() => Object.assign(
    (hookClassName: string | undefined, ...base: Array<string | false | null | undefined>) =>
      cn(hookClassName, ...base,
        // 모양은 글자 칸(input)과 입력칸처럼 보이는 선택 단추(.koko-field)에 함께 건다 — 한 필터 줄에 밑줄 칸과 상자 칸이 섞이지 않게.
        // MUI 선택 상자는 테두리를 안쪽 fieldset 이 그리므로 그것도 같이 깎는다
        variant === "outlined" && "koko-outlined [&_:is(input,.koko-field)]:border [&_:is(input,.koko-field)]:rounded-md",
        variant === "filled" && "koko-filled [&_:is(input,.koko-field)]:bg-muted",
        variant === "standard" && "koko-standard [&_:is(input,.koko-field,.koko-field>fieldset)]:border-x-0 [&_:is(input,.koko-field,.koko-field>fieldset)]:border-t-0 [&_:is(input,.koko-field,.koko-field>fieldset)]:rounded-none",
        size === "medium" && "koko-medium [&_input]:h-10",
        size === "small" && "koko-small [&_input]:h-8",
        common.className, extra),
    { style: common.style },
  ), [extra, common.className, common.style, variant, size]);
}

export interface SingleSelectProps {
  value: string;
  items: readonly { value: string; label: string; disabled?: boolean }[];
  onValueChange: (value: string) => void;
  label: string;
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
  searchable?: boolean;
  menuClassName?: string;
  menuStyle?: CSSProperties;
  triggerProps?: Record<string, unknown>;
}

export const SingleSelect = replaceable("SingleSelect", function SingleSelect({ value, items, onValueChange, label, className, style, disabled, menuClassName, menuStyle, triggerProps }: SingleSelectProps) {
  // Radix는 빈 문자열을 선택 해제로 예약한다. 전체 항목의 빈 값도 선택할 수 있게 한다.
  return (
    <Select.Root value={":" + value} onValueChange={key => onValueChange(key.slice(1))} disabled={disabled}>
      <Select.Trigger
        aria-label={label} style={style} {...triggerProps}
        className={cn("inline-flex h-8 min-w-0 items-center justify-between gap-2 rounded-md border border-dashed border-input bg-background px-2 text-sm text-foreground shadow-xs focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", className)}
      >
        <span className="truncate"><Select.Value /></span>
        <Select.Icon><ChevronDownIcon /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <div className="koko-portal" data-koko-portal="">
          <Select.Content
            position="popper" sideOffset={4} collisionPadding={8}
            style={menuStyle} className={cn("z-[1600] max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) max-w-(--radix-select-content-available-width) overflow-hidden rounded-md border border-border bg-popover text-sm text-popover-foreground shadow-md", menuClassName)}
          >
            <Select.Viewport className="p-1">
              {items.map(item => (
                <Select.Item
                  key={item.value} value={":" + item.value} disabled={item.disabled} textValue={item.label}
                  className="flex cursor-default items-center justify-between gap-3 rounded-sm px-2 py-1.5 outline-none select-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  <Select.ItemText>{item.label}</Select.ItemText>
                  <Select.ItemIndicator><CheckIcon /></Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </div>
      </Select.Portal>
    </Select.Root>
  );
});

/** shadcn Select 대신 쓰는 기본 select — 모양은 shadcn native-select 를 따랐다 */
export const NativeSelect = replaceable("NativeSelect", function NativeSelect({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative inline-flex w-full min-w-0">
      <select
        className={cn(
          "h-8 w-full min-w-0 appearance-none rounded-md border border-input bg-transparent py-1 pr-7 pl-2 text-sm shadow-xs outline-none",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
          "[&>option]:bg-popover [&>option]:text-popover-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <svg
        aria-hidden="true" viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2}
        className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 opacity-50"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
});

/** shadcn Checkbox 대신 쓰는 기본 checkbox — 반쯤 선택(indeterminate)은 DOM 속성이라 ref 로 건다 */
export const NativeCheckbox = replaceable("NativeCheckbox", function NativeCheckbox({
  indeterminate, className, ref: forwarded, ...props
}: Omit<ComponentProps<"input">, "type"> & { indeterminate?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useImperativeHandle(forwarded, () => ref.current!);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className={cn("size-4 shrink-0 cursor-pointer rounded-sm accent-primary disabled:cursor-not-allowed disabled:opacity-50", className)}
      {...props}
    />
  );
});

/** 도는 표시 */
export const Spinner = replaceable("Spinner", function Spinner({ className, size = 14 }: { className?: string; size?: number }) {
  return <LoaderIcon size={size} className={cn("animate-spin text-muted-foreground", className)} />;
});

/** 진행 막대 — 재조회 중 표 위에 얇게 */
export const ProgressBar = replaceable("ProgressBar", function ProgressBar({ className }: { className?: string }) {
  return (
    <div role="progressbar" aria-busy="true" className={cn("absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-primary/20", className)}>
      <div className="h-full w-1/3 animate-[koko-progress_1.1s_ease-in-out_infinite] bg-primary" />
      <style>{"@keyframes koko-progress{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}"}</style>
    </div>
  );
});

/**
 * 문맥 메뉴처럼 화면의 한 점에 여는 메뉴의 닻 — 트리거(`DropdownMenuTrigger`)를 크기 0 으로 그 점에 세운다.
 * 두 판(radix · base) 모두 트리거 자리에 메뉴를 붙이므로 가상 닻 API 없이 같은 코드로 된다.
 */
export function pointAnchorStyle(x: number, y: number): CSSProperties {
  return { position: "fixed", left: x, top: y, width: 0, height: 0, padding: 0, border: 0, opacity: 0, pointerEvents: "none" };
}

/** 메뉴가 화면에서 사라지고 초점을 제자리로 돌려놓은 뒤에 부른다 — 먼저 부르면 닫히는 메뉴가 초점을 도로 가져간다 */
export function afterMenu(run: () => void, frames = 60) {
  if (frames && document.querySelector('[role="menu"]')) requestAnimationFrame(() => afterMenu(run, frames - 1));
  else setTimeout(run);
}

/** 잘린 글만 title 로 다 읽게 한다. 잘리지 않았으면 걷는다 — 빈 title 은 바깥 안내를 가린다 */
export function titleWhenCut(el: HTMLElement) {
  if (el.scrollWidth > el.clientWidth) el.title = el.textContent ?? "";
  else el.removeAttribute("title");
}

// 12칸 격자의 폭(useFilterArea 의 gridSize)을 Tailwind 열 수로 — 클래스 이름이 소스에 그대로 있어야 Tailwind 가 만든다.
// 창이 아니라 격자 자신(`@container/koko-filter`)의 너비로 고른다 — 옆 패널 · 좁은 본문에서 입력칸이 겹치지 않게
const SPAN: Record<number, string> = { 12: "col-span-12", 8: "col-span-8", 6: "col-span-6", 4: "col-span-4", 3: "col-span-3", 2: "col-span-2", 1: "col-span-1" };
const SM: Record<number, string> = { 12: "@min-[40rem]/koko-filter:col-span-12", 8: "@min-[40rem]/koko-filter:col-span-8", 6: "@min-[40rem]/koko-filter:col-span-6", 4: "@min-[40rem]/koko-filter:col-span-4", 3: "@min-[40rem]/koko-filter:col-span-3", 2: "@min-[40rem]/koko-filter:col-span-2", 1: "@min-[40rem]/koko-filter:col-span-1" };
const MD: Record<number, string> = { 12: "@min-[48rem]/koko-filter:col-span-12", 8: "@min-[48rem]/koko-filter:col-span-8", 6: "@min-[48rem]/koko-filter:col-span-6", 4: "@min-[48rem]/koko-filter:col-span-4", 3: "@min-[48rem]/koko-filter:col-span-3", 2: "@min-[48rem]/koko-filter:col-span-2", 1: "@min-[48rem]/koko-filter:col-span-1" };
const LG: Record<number, string> = { 12: "@min-[64rem]/koko-filter:col-span-12", 8: "@min-[64rem]/koko-filter:col-span-8", 6: "@min-[64rem]/koko-filter:col-span-6", 4: "@min-[64rem]/koko-filter:col-span-4", 3: "@min-[64rem]/koko-filter:col-span-3", 2: "@min-[64rem]/koko-filter:col-span-2", 1: "@min-[64rem]/koko-filter:col-span-1" };
const XL: Record<number, string> = { 12: "@min-[80rem]/koko-filter:col-span-12", 8: "@min-[80rem]/koko-filter:col-span-8", 6: "@min-[80rem]/koko-filter:col-span-6", 4: "@min-[80rem]/koko-filter:col-span-4", 3: "@min-[80rem]/koko-filter:col-span-3", 2: "@min-[80rem]/koko-filter:col-span-2", 1: "@min-[80rem]/koko-filter:col-span-1" };

/** 12칸 격자의 칸 폭 → Tailwind class. 식 열 섹션처럼 같은 격자에 끼는 칸도 쓴다 */
export function gridSpanClass(size: Record<string, number> | undefined): string | undefined {
  if (!size) return undefined;
  return [SPAN[size.xs ?? 0], SM[size.sm ?? 0], MD[size.md ?? 0], LG[size.lg ?? 0], XL[size.xl ?? 0]].filter(Boolean).join(" ");
}

export { TableSlotsProvider, useTableSlots, resolveSlotValue, mergeSlotProps, type KokoTableSlotProps, type KokoPivotSlotProps } from "./slots";

import type { ComponentType } from "react";
import type { Table, Column, Row, RowData } from "@tanstack/react-table";
import type { AggregationId, AggregationDef } from "kokotable";
import type { AggregateResult, ColumnMetaSource, GroupTreeNode } from "kokotable/engine";
import type { Registry } from "kokotable/renderers/core";
import type { RendererComponents } from "kokotable/renderers/core";

/** 조회 결과가 없을 때 표와 안내 문구를 받는다. */
export interface EmptyStateProps<T extends RowData = unknown> {
  /** 보일 문구. */
  message: ReactNode;
  /** 지금 표. */
  table: Table<T>;
  /** 그려진 열 수 — 셀 하나로 줄을 채울 때 `colSpan` 에 쓴다. */
  columnCount: number;
}

/** 첫 조회에서 그릴 행 수와 현재 열 배치 — 받는 동안 본문 자리에 그린다(`ErrorFallback` 과 짝). */
export interface LoadingFallbackProps<T extends RowData = unknown> {
  /** 그릴 빈 줄 수(`skeletonRows`). */
  rows: number;
  /** 그려질 열. */
  columns: Array<Column<T, unknown>>;
  /** 그려질 열 수. */
  columnCount: number;
  /** 셀 크기 — 밀도에서 온다. */
  size: "small" | "medium";
}

/** 그룹 행 한 줄을 바꿀 때 필요한 값과 키보드, 가상화 속성. */
export interface GroupRowRenderContext<T extends RowData = unknown> {
  /** 이 그룹 — 값 · 건수 · 하위 그룹. */
  node: GroupTreeNode<T>;
  /** 묶은 단계(0부터). */
  depth: number;
  /** 지금 표. */
  table: Table<T>;
  /** 그려지는 순서의 열. */
  columns: Array<Column<T, unknown>>;
  /** 열마다의 집계 결과. */
  aggregates: AggregateResult;
  /** 펼치거나 접는다. */
  toggle: () => void;
  /** 펼쳐져 있는가. */
  expanded: boolean;
  /** 그려진 열 수 — 셀 하나로 줄을 채울 때 `colSpan` 에 쓴다. */
  columnCount: number;
  /** 묶은 열. 표에 없는 열이면 `undefined`. */
  groupColumn?: Column<T, unknown>;
  /** 그룹 이름 자리의 기본 그림(값과 건수). */
  groupValue: ReactNode;
  /** `<tr>` 에 펼칠 속성 — 키보드 · 가상화 · class 가 들어 있다. */
  rowProps: ComponentProps<"tr">;
}

/** 펼친 행과 상세 패널의 내용. */
export interface DetailPanelRowContext<T extends RowData = unknown> {
  /** 펼친 행. */
  row: Row<T>;
  /** 지금 표. */
  table: Table<T>;
  /** 그려진 열 수 — 셀 하나로 줄을 채울 때 `colSpan` 에 쓴다. */
  columnCount: number;
  /** 상세 패널의 내용. */
  content: ReactNode;
}

/** 그룹 줄의 집계값 하나 — `components.AggregateChip` 이 받는다. `useAggregateChip(props)` 가 표시할 글과 메뉴를 돌려준다. */
export interface AggregateChipProps {
  /** 지금 보이는 집계 함수. */
  aggFn: AggregationId;
  /** 그 함수의 값. 단위를 붙이기 전의 숫자나 글자다. */
  value: ReactNode;
  /** 다른 함수로 바꾼다. 고를 함수가 하나뿐이면 없다. */
  onChangeAggFn?(fn: AggregationId): void;
  /** 바꿀 수 있는 함수. */
  options?: AggregationId[];
  /** 함수의 이름과 계산을 찾을 목록. 없으면 Provider 의 것. */
  registry?: Registry<AggregationDef>;
  /** 집계한 열의 이름 — 접근성 이름 "금액 합계: ₩1,234" 의 앞부분. */
  columnLabel?: string;
  /** 집계한 열의 정의. 합계 · 최대처럼 열과 단위가 같은 값은 이 열의 표기(통화 · 단위 · 날짜)로 적는다. */
  column?: ColumnMetaSource;
  /** 덧붙일 class. */
  className?: string;
}

/** 기본 HTML과 공유하는 부품 및 표 내부의 행·상태 부품. */
export interface KokoTableComponents extends RendererComponents {
  /** 행이 없을 때의 자리. */
  EmptyState: <T extends RowData>(props: EmptyStateProps<T>) => ReactNode;
  /** 첫 조회를 기다리는 동안의 본문. */
  LoadingFallback: <T extends RowData>(props: LoadingFallbackProps<T>) => ReactNode;
  /** 그룹 행 한 줄. */
  GroupRow: <T extends RowData>(props: GroupRowRenderContext<T>) => ReactNode;
  /** 펼친 행 아래의 상세 패널 줄. */
  DetailPanelRow: <T extends RowData>(props: DetailPanelRowContext<T>) => ReactNode;
  /** 조회가 실패했을 때의 자리. */
  ErrorFallback: ComponentType<{
    error?: Error | null; onRetry?: () => void; onResetFilters?: () => void; compact?: boolean;
  }>;
  /** 셀 편집기. */
  EditCell: RendererComponents["EditInput"];
  /** 그룹 행의 집계 칩. */
  AggregateChip: ComponentType<AggregateChipProps>;
}

/** 렌더러와 Provider 가 준 부품 — 없는 이름은 각 자리의 공통 구현을 쓴다. */
export function useParts(): Partial<KokoTableComponents> {
  return useRenderer().components as Partial<KokoTableComponents>;
}

/** 아래 표의 부품을 바꾼다 — `RendererProvider` 의 `components` 와 같다. */
export function PartsProvider({ value, children }: { value?: Partial<KokoTableComponents>; children?: ReactNode }) {
  return value ? <RendererProvider components={value}>{children}</RendererProvider> : <>{children}</>;
}

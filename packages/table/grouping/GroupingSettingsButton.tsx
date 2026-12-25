'use client';
import { replaceable } from "../replaceable";
import { Popover, PopoverContent, PopoverTrigger, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import type { RowData } from "@tanstack/react-table";
import { type TableColumnDefs } from "kokotable";
import { groupingTransformName, type CascadeGrouping, type GroupingTransform } from "kokotable/engine";
import { useGroupingSettings, useTableLabels, type GroupedColumnMode } from "kokotable/renderers/core";
import { SingleSelect } from "../kit";
import { SlidersIcon } from "../icons";
import { AggregationChips, type AggregationChipsProps } from "./AggregationChips";

// ── 그룹 설정 ──

/** `GroupingSettingsButton` 의 props — 그룹 열 배치 · 묶음 배치 크기 · 집계. 다룰 것이 없으면 단추가 나오지 않는다. */
export interface GroupingSettingsButtonProps<T extends RowData> extends Partial<Omit<AggregationChipsProps<T>, "columns">> {
  /** 집계 함수를 고를 열 정의. */
  columns: TableColumnDefs<T>;
  /** 묶은 열을 어디에 둘지. */
  groupedColumnMode?: GroupedColumnMode;
  /** 묶은 열의 자리를 바꿨을 때. 없으면 그 칸이 나오지 않는다. */
  onGroupedColumnModeChange?: (mode: GroupedColumnMode) => void;
  /** 그룹 안에서 한 번에 보일 행 수. */
  batchSize?: number;
  /** 한 번에 보일 행 수를 바꿨을 때. 없으면 그 칸이 나오지 않는다. */
  onBatchSizeChange?: (size: number) => void;
  /** 단추의 도움말이자 접근성 이름. */
  tooltip?: string;
  /** 열마다 지금 쓰는 묶는 단위 */
  transforms?: Readonly<Record<string, GroupingTransform>>;
  /** 묶는 단위 변경(`null` = 그대로) — 없으면 묶는 단위 칸이 안 보인다 */
  onTransformChange?: (columnId: string, transform: GroupingTransform | null) => void;
  /** 통합 열마다 지금 쓰는 묶는 방식 */
  cascade?: Readonly<Record<string, CascadeGrouping>>;
  /** 묶는 방식 변경 — 없으면 묶는 방식 칸이 안 보인다 */
  onCascadeChange?: (columnId: string, mode: CascadeGrouping) => void;
}

/** 그룹 열의 위치, 묶음 크기와 집계 함수를 설정한다. */
export const GroupingSettingsButton = replaceable("GroupingSettingsButton", function GroupingSettingsButton<T extends RowData>({
  columns, value, onChange, serverOnly, registry, columnIds, groupedColumnMode, onGroupedColumnModeChange,
  batchSize, onBatchSizeChange, tooltip, transforms, onTransformChange, cascade, onCascadeChange,
}: GroupingSettingsButtonProps<T>) {
  const { buttonVariants } = useVariants();
  const ui = useTableLabels().ui;
  const s = useGroupingSettings({
    columns, value, onChange, serverOnly, registry, groupedColumnMode, onGroupedColumnModeChange, batchSize, onBatchSizeChange, tooltip,
    transforms, onTransformChange, cascade, onCascadeChange,
  });
  if (!s.visible) return null;
  return (
    <Popover open={!!s.anchor} onOpenChange={(open) => (open ? s.open(document.body) : s.close())}>
      <PopoverTrigger
        aria-label={s.title}
        title={s.title}
        className={buttonVariants({ variant: "ghost", size: "icon", className: "size-8 text-muted-foreground" })}
      >
        <SlidersIcon />
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-auto max-w-[min(520px,var(--radix-popover-content-available-width,100vw))] flex-col gap-3 p-3">
        {s.showMode && (
          <div>
            <p className="mb-1 text-xs text-muted-foreground">{ui.groupedColumnMode}</p>
            <div role="radiogroup" aria-label={ui.groupedColumnMode} className="inline-flex rounded-md border p-0.5">
              {s.modeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={s.modeValue === option.value}
                  aria-label={option.label}
                  onClick={() => s.setMode(option.value)}
                  className={cn(
                    "rounded-sm px-2.5 py-1 text-sm",
                    s.modeValue === option.value ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {s.showBatch && (
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">{ui.groupBatchSize}</span>
            <SingleSelect
              label={ui.groupBatchSize}
              value={String(s.batchValue)}
              onValueChange={value => s.setBatchSize(Number(value))}
              className="w-28"
              items={s.batchOptions.map(n => ({ value: String(n), label: String(n) }))}
            />
          </label>
        )}
        {s.transformRows.length > 0 && (
          <div>
            <p className="mb-1 text-xs text-muted-foreground">{ui.groupTransform}</p>
            {/* 날짜 · 숫자 열마다 한 줄 — 초 · 분 · 시 · 일 · 월 · 분기 · 연, 또는 금액 단위. 기본 단위가 있는 열은 "그대로"가 없다 */}
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5">
              {s.transformRows.map((row) => (
                <div key={row.id} className="contents">
                  <span className="text-sm font-medium">{row.label}</span>
                  <div role="radiogroup" aria-label={`${row.label} ${ui.groupTransform}`} className="flex flex-wrap gap-1">
                    {(row.allowRaw ? [null, ...row.options] : row.options).map((option) => {
                      const checked = row.value === option;
                      return (
                        <button
                          key={option ?? "none"} type="button" role="radio" aria-checked={checked}
                          onClick={() => s.setTransform(row.id, option)}
                          className={cn(
                            buttonVariants({ variant: checked ? "default" : "outline", size: "sm" }),
                            "h-7 px-2.5 text-xs",
                          )}
                        >
                          {option ? groupingTransformName(option, ui.groupTransformNames, { range: ui.groupRangeName }) : ui.groupTransformNone}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {s.cascadeRows.length > 0 && (
          <div>
            <p className="mb-1 text-xs text-muted-foreground">{ui.groupCascade}</p>
            {/* 통합 열마다 한 줄 — 단계별("경상북도" 아래 "안동시") · 하나로("경상북도 / 안동시") */}
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5">
              {s.cascadeRows.map((row) => (
                <div key={row.id} className="contents">
                  <span className="text-sm font-medium">{row.label}</span>
                  <div role="radiogroup" aria-label={`${row.label} ${ui.groupCascade}`} className="flex flex-wrap gap-1">
                    {row.options.map((option) => {
                      const checked = row.value === option;
                      return (
                        <button
                          key={option} type="button" role="radio" aria-checked={checked}
                          onClick={() => s.setCascade(row.id, option)}
                          className={cn(
                            buttonVariants({ variant: checked ? "default" : "outline", size: "sm" }),
                            "h-7 px-2.5 text-xs",
                          )}
                        >
                          {ui.groupCascadeNames[option]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {s.showDivider && <hr className="border-border" />}
        {s.showAggregation && onChange && (
          <div>
            <p className="mb-1 text-xs text-muted-foreground">{ui.aggregationSettings}</p>
            <AggregationChips
              value={value ?? {}} onChange={onChange} columns={columns}
              serverOnly={serverOnly} columnIds={columnIds} registry={registry}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
});

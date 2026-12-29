'use client';
import { pivotColumnRefs, sanitizePivotAnalysis, type PivotColumnRef, type PivotResult } from "kokotable";
import { PivotResultConditions, positionedConditions } from "./PivotResultConditions";
import { CompareField, ConditionSection, SortSection } from "./PivotCriteria";
import { AddMenu, control, Field, IconButton, NumberInput, Row, Section } from "./panelParts";
import { replaceable } from "../replaceable";
import { Button, Input } from "../ui";
// 피벗 설정 패널 — 필드마다 한 줄이고, 누르면 그 자리에서 설정이 펼쳐진다. 고를 거리와 규칙은 kokotable/renderers/core `usePivotConfig`.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { KokoTableInstance, PivotSpec, PivotState } from "kokotable";
import { bundleOf, expandPivotSpec, resolvePivotLeaf, toFilterSource, valueKeyOf } from "kokotable/engine";
import {
  GROUP_DRAG_INDEX_TYPE, pivotSpecKey, usePivotConfig, useTableLabels,
  type PivotAxisItem, type PivotAxisName, type PivotField, type UsePivotConfigReturn,
} from "kokotable/renderers/core";
import { cn } from "../../renderers/core/src/elements/controls";
import { SingleSelect, Spinner } from "../kit";
import { FilterArea } from "../filter/FilterArea";
import { ArrowUpDownIcon, ChevronDownIcon, ChevronsLeftIcon, PlayIcon, RotateCcwIcon, SlidersIcon } from "../icons";

/** `PivotConfigPanel` 의 props */
export interface PivotConfigPanelProps<T extends RowData = unknown> {
  /** 피벗을 세는 표 — 고를 거리(열)와 데이터 필터(표의 검색 조건)를 읽는다 */
  table?: KokoTableInstance<T>;
  /** 지금 적용된 명세 — 밖에서 바뀌면(프리셋) 패널도 따라간다 */
  spec: PivotSpec;
  /** 적용할 명세 — 자동이면 잠시 기다렸다가, 수동이면 「실행」에서 부른다 */
  onSpecChange: (spec: PivotSpec) => void;
  /** 고를 거리를 직접 — 없으면 표의 열에서 만든다 */
  fields?: readonly PivotField[];
  /**
   * `"auto"` 바꾸면 잠시 기다렸다 반영 · `"manual"` 「실행」 단추로 반영(필터 입력도 함께 적용한다).
   * @default "auto"
   */
  mode?: "auto" | "manual";
  /** 자동 반영까지 기다릴 시간(ms).
   * @default 350
   */
  delay?: number;
  /** `usePivot` 의 결과 — 다시 세는 동안 「실행」 단추에 도는 표시 */
  pivot?: PivotState;
  /**
   * 데이터 필터 구역 — 표의 필터 입력을 패널 안에서 접고 편다. 표에 필터 열이 없으면 나오지 않는다.
   * @default true
   */
  filters?: boolean;
  /** 데이터 필터 구역을 펴고 시작 */
  defaultFiltersOpen?: boolean;
  /** 집계 조건(having) 구역.
   * @default true
   */
  having?: boolean;
  /** 특정 열·합계 조건, 우선순위 정렬과 기간 비교를 편집한다. */
  criteria?: boolean;
  /** 기본은 기존의 개별 입력. panel은 결과 조건을 한곳에 모으고, result는 PivotView 등의 결과 화면에서 고친다. */
  conditions?: "classic" | "panel" | "result";
  /** 적용된 결과의 열 선택지. 없으면 pivot.result를 쓴다. */
  result?: PivotResult;
  /** 「초기화」의 목적지 — 없으면 처음 받은 `spec` */
  initialSpec?: PivotSpec;
  /** 머리 제목 — 기본 "피벗 설정" */
  title?: ReactNode;
  /** 접기 단추.
   * @default true
   */
  collapsible?: boolean;
  /** 접힘 — 주면 앱이 정한다. */
  collapsed?: boolean;
  /**
   * 접은 채 시작할지.
   * @default false
   */
  defaultCollapsed?: boolean;
  /** 접거나 폈을 때. */
  onCollapsedChange?: (collapsed: boolean) => void;
  /**
   * 접혔을 때의 띠 — `"vertical"` 세로 띠(옆에 둔 패널) · `"horizontal"` 가로 띠(위에 둔 패널) · `"auto"` 넓은 화면은 세로, 좁은 화면은 가로.
   * @default "auto"
   */
  collapsedDirection?: "auto" | "vertical" | "horizontal";
  /** 패널에 더할 class. */
  className?: string;
}

// 표시 형식과 조건은 바뀌어도 축의 경로는 그대로다.
function sameAxis(a: PivotSpec["axes"][number], b: PivotSpec["axes"][number]) {
  return a.length === b.length && a.every((step, index) => {
    const other = b[index]!;
    return step.source === other.source && step.alias === other.alias && step.transform === other.transform && step.hierarchy === other.hierarchy;
  });
}

// 자동 날짜 단계에 조건을 걸면 그 단계가 초안에만 명시되므로 실제 집계 축끼리 비교한다.
function compareAxes(applied: PivotSpec, draft: PivotSpec) {
  if (applied.axes === draft.axes) return { sameRows: true, sameColumns: true };
  const a = expandPivotSpec(applied).axes;
  const b = expandPivotSpec(draft).axes;
  return { sameRows: sameAxis(a[0], b[0]), sameColumns: sameAxis(a[1], b[1]) };
}

// 머리에서 새 기준을 추가한 경우 이미 편집하던 조건 뒤에 합친다. 같은 조건을 직접 고치거나 지웠으면 실행한 쪽이 우선한다.
function mergeCriteria<T>(before: T[] = [], applied: T[] = [], draft: T[] = []) {
  if (applied.length > before.length && JSON.stringify(applied.slice(0, before.length)) === JSON.stringify(before)) {
    const existing = new Set(draft.map(item => JSON.stringify(item)));
    return [...draft, ...applied.slice(before.length).filter(item => !existing.has(JSON.stringify(item)))];
  }
  return applied;
}

// 머리에서 바꾼 항목만 초안에 옮긴다. 다른 명세로 바뀌면 초안도 교체한다.
function mergeHeaderChanges(before: PivotSpec, applied: PivotSpec, draft: PivotSpec): PivotSpec {
  const withoutHeader = ({ rowSort: _sort, prioritySort: _order, valueFilters: _filters, compare: _compare, columnOrder: _columns, values, ...rest }: PivotSpec) =>
    pivotSpecKey({ ...rest, values: values.map(({ showAs: _mode, ...v }) => v) });
  if (withoutHeader(before) !== withoutHeader(applied)) return applied;

  const modes = new Map(applied.values.flatMap((item, index) =>
    item.showAs === before.values[index]?.showAs ? [] : [[valueKeyOf(item), item.showAs] as const]));
  const values = draft.values.map(item => {
    const key = valueKeyOf(item);
    return modes.has(key) ? { ...item, showAs: modes.get(key) } : item;
  });
  const next = { ...draft, values };
  const { sameColumns } = compareAxes(applied, draft);
  const sort = applied.rowSort;
  if (JSON.stringify(before.rowSort) !== JSON.stringify(sort)) {
    if (!sort) delete next.rowSort;
    else if ((sort.valueKey === undefined || values.some(v => valueKeyOf(v) === sort.valueKey))
      && ((!sort.column && sort.leafKey === undefined) || sameColumns)) {
      next.rowSort = sort;
    }
  }
  // 결과에서 고친 항목만 덮고 다른 초안은 유지한다. 다른 열 축에 옛 경로를 재사용하지 않는다.
  if (sameColumns && JSON.stringify(before.columnOrder) !== JSON.stringify(applied.columnOrder)) next.columnOrder = applied.columnOrder;
  if (JSON.stringify(before.prioritySort) !== JSON.stringify(applied.prioritySort)) {
    next.prioritySort = mergeCriteria(before.prioritySort, applied.prioritySort, draft.prioritySort).filter(s => sameColumns || !s.column);
  }
  if (JSON.stringify(before.valueFilters) !== JSON.stringify(applied.valueFilters)) {
    next.valueFilters = mergeCriteria(before.valueFilters, applied.valueFilters, draft.valueFilters).filter(f => sameColumns || !f.column);
  }
  if (JSON.stringify(before.compare) !== JSON.stringify(applied.compare)) next.compare = applied.compare;
  return sanitizePivotAnalysis(next);
}

/** 피벗 축 · 값 · 집계 조건과 데이터 필터를 고치는 패널. 네 키트에서 같은 모양이고 부품만 키트 것이다. */
export const PivotConfigPanel = replaceable("PivotConfigPanel", function PivotConfigPanel<T extends RowData>({
  table, spec, onSpecChange, fields, mode = "auto", delay = 350, pivot, filters = true, defaultFiltersOpen = false, having = true,
  initialSpec, title, collapsible = true, collapsed: collapsedProp, defaultCollapsed = false, onCollapsedChange,
  collapsedDirection = "auto", className, criteria, result, conditions = "classic",
}: PivotConfigPanelProps<T>) {
  const ui = useTableLabels().ui;
  const simple = conditions !== "classic";
  const bodyId = useId();
  const body = useRef<HTMLDivElement>(null);
  const dragging = useRef<{ area: FieldArea; index: number } | null>(null);
  const [drop, setDrop] = useState<Drop>();
  // 한 번에 한 줄만 펼친다
  const [open, setOpen] = useState<string>();

  // 고치는 중인 명세 — 밖의 명세가 바뀌면(프리셋 · 다른 화면) 그것으로 갈아 끼운다
  const specKey = pivotSpecKey(spec);
  const [draft, setDraft] = useState(spec);
  const [seen, setSeen] = useState({ key: specKey, spec });
  const draftKey = pivotSpecKey(draft);
  if (seen.key !== specKey) {
    setSeen({ key: specKey, spec });
    setDraft((mode === "manual" || criteria || simple) && draftKey !== seen.key && draftKey !== specKey
      ? mergeHeaderChanges(seen.spec, spec, draft) : spec);
  }
  const first = useRef(initialSpec ?? spec);
  const config = usePivotConfig({ spec: draft, onChange: setDraft, table, fields, initialSpec: initialSpec ?? first.current });

  // 자동 반영 — 마지막 변경 뒤 delay 만큼 조용하면
  const emit = useRef(onSpecChange);
  emit.current = onSpecChange;
  const latest = useRef(draft);
  latest.current = draft;
  useEffect(() => {
    if (mode !== "auto" || draftKey === specKey) return;
    const timer = setTimeout(() => emit.current(latest.current), delay);
    return () => clearTimeout(timer);
  }, [mode, draftKey, specKey, delay]);

  const search = table ? bundleOf(table).search : undefined;
  const filterCount = search ? toFilterSource(search).getFilterFields().length : 0;
  const showFilters = filters && !!search && filterCount > 0;
  const applied = search ? search.params.columnFilters.filter((f) => !isEmptyFilter(f.value)).length : 0;
  const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen);

  const [ownCollapsed, setOwnCollapsed] = useState(defaultCollapsed);
  const collapsed = collapsedProp ?? ownCollapsed;
  const setCollapsed = (next: boolean) => {
    if (collapsedProp === undefined) setOwnCollapsed(next);
    onCollapsedChange?.(next);
  };

  const specDirty = draftKey !== specKey;
  const dirty = specDirty || (mode === "manual" && !!search?.isDirty);
  const busy = pivot?.status === "refreshing" || pivot?.status === "loading";
  const run = () => {
    if (search?.isDirty) search.apply();
    if (specDirty) onSpecChange(draft);
  };

  const { sameRows, sameColumns } = compareAxes(spec, draft);
  const options = (!pivot || pivot.status === "ready") && sameColumns ? result ?? pivot?.result : undefined;
  const rankColumns = options && !draft.compare && draft.topN ? pivotColumnRefs(options, draft) : undefined;
  const rankKey = options && draft.topN ? resolvePivotLeaf(options, draft, draft.topN) : undefined;
  // 축을 바꾼 초안은 실행할 때 시작 위치로 돌아가므로 이전 결과의 갈래를 가져오지 않는다.
  const position = sameColumns && sameRows
    && JSON.stringify([spec.path, spec.depth]) === JSON.stringify([draft.path, draft.depth]) ? pivot : undefined;
  const heading = title ?? ui.pivotConfigTitle;
  const vertical = collapsedDirection === "vertical" ? "flex-col" : collapsedDirection === "horizontal" ? "flex-row" : "flex-row md:flex-col";
  if (collapsed) {
    return (
      <section aria-label={typeof heading === "string" ? heading : ui.pivotConfigTitle} data-koko-pivot-panel="collapsed"
        className={cn(
          "koko-pivot-panel flex shrink-0 rounded-lg border bg-background text-foreground shadow-xs",
          collapsedDirection === "vertical" ? "w-10 self-stretch" : collapsedDirection === "auto" ? "w-full md:w-10 md:self-stretch" : "w-full",
          className,
        )}>
        <button
          type="button" aria-expanded={false} aria-label={ui.pivotConfigExpand} title={ui.pivotConfigExpand}
          onClick={() => setCollapsed(false)}
          className={cn("flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:py-4", vertical)}
        >
          <SlidersIcon />
          <span className={cn(collapsedDirection === "vertical" && "[writing-mode:vertical-rl]", collapsedDirection === "auto" && "md:[writing-mode:vertical-rl]")}>{heading}</span>
          <span className="ml-auto truncate text-xs font-normal md:hidden">{summary(config, ui.pivotAll)}</span>
        </button>
      </section>
    );
  }

  const place = (event: React.DragEvent): Drop | undefined => {
    const source = dragging.current;
    const area = (event.target as HTMLElement).closest<HTMLElement>("[data-pivot-area]")?.dataset.pivotArea as FieldArea | undefined;
    if (!source || !area || !config.canMoveField(source.area, source.index, area)) return undefined;
    const item = (event.target as HTMLElement).closest<HTMLElement>("[data-koko-pivot-item]");
    const count = config[area].length;
    if (!item) return { area, index: count ? count - 1 : 0, side: count ? "after" : undefined };
    const index = Number(item.dataset.kokoPivotItem);
    if (source.area === area) return source.index === index ? undefined : { area, index, side: source.index < index ? "after" : "before" };
    const box = item.getBoundingClientRect();
    return { area, index, side: event.clientY > box.top + box.height / 2 ? "after" : "before" };
  };
  const list = (area: FieldArea): RowState => {
    const total = config[area].length;
    return {
      dropping: drop?.area === area && !drop.side,
      row: index => ({
        index, total, draggable: true, drop: drop?.area === area && drop.index === index ? drop.side : undefined,
        open: open === `${area}:${index}`, onToggle: () => setOpen(open === `${area}:${index}` ? undefined : `${area}:${index}`),
        onMove: (from, to) => {
          if (to < 0 || to >= total) return;
          const pressed = document.activeElement?.getAttribute("data-koko-pivot-toggle-item") === null ? document.activeElement : undefined;
          const before = pressed && Array.from(pressed.closest("li")?.querySelectorAll("button") ?? []).indexOf(pressed as HTMLButtonElement);
          if (area === "values") config.moveValue(from, to);
          else config.move(area, from, to);
          if (open === `${area}:${from}`) setOpen(`${area}:${to}`);
          else if (open?.startsWith(`${area}:`)) setOpen(undefined);
          // 옮긴 줄을 따라 초점도 옮긴다
          requestAnimationFrame(() => {
            const row = body.current?.querySelector(`[data-pivot-area="${area}"] [data-koko-pivot-item="${to}"]`);
            const same = before === undefined ? undefined : row?.querySelectorAll("button")[before];
            (same && !same.disabled ? same : row?.querySelector<HTMLElement>("[data-koko-pivot-toggle-item]"))?.focus();
          });
        },
        onRemove: () => {
          setOpen(undefined);
          if (area === "values") config.removeValue(index);
          else config.remove(area, index);
        },
      }),
    };
  };
  const valueLabels = Object.fromEntries(config.values.map(v => [v.key, v.label]));

  return (
    <section
      aria-label={typeof heading === "string" ? heading : ui.pivotConfigTitle} data-koko-pivot-panel=""
      className={cn("koko-pivot-panel flex w-full min-w-0 shrink-0 flex-col rounded-lg border bg-background text-foreground shadow-xs md:w-80", className)}
    >
      <header className="flex items-center gap-1 pt-2.5 pr-2 pb-1.5 pl-4">
        <h3 className="m-0! flex flex-1 items-center gap-2 text-[15px]! font-semibold">{heading}{busy && mode === "auto" && <Spinner />}</h3>
        <IconButton className="size-8" label={ui.pivotReset} disabled={config.pristine} onClick={() => { setOpen(undefined); config.reset(); }}><RotateCcwIcon size={15} /></IconButton>
        {collapsible && (
          <IconButton className="size-8" label={ui.pivotConfigCollapse} aria-expanded aria-controls={bodyId} onClick={() => setCollapsed(true)}>
            <ChevronsLeftIcon className="hidden md:block" />
            <ChevronDownIcon className="rotate-180 md:hidden" />
          </IconButton>
        )}
      </header>
      <div ref={body} id={bodyId} className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 pt-0.5 pb-4"
        onDragStart={(event) => {
          const item = (event.target as HTMLElement).closest<HTMLElement>("[data-koko-pivot-item]");
          const area = item?.closest<HTMLElement>("[data-pivot-area]")?.dataset.pivotArea as FieldArea | undefined;
          if (!item || !area) return;
          const index = Number(item.dataset.kokoPivotItem);
          dragging.current = { area, index };
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData(GROUP_DRAG_INDEX_TYPE, String(index));
        }}
        onDragOver={(event) => {
          if (!dragging.current) return;
          const next = place(event);
          if (JSON.stringify(next) !== JSON.stringify(drop)) setDrop(next);
          if (!next) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
        }}
        onDrop={(event) => {
          const source = dragging.current;
          const next = place(event);
          dragging.current = null;
          setDrop(undefined);
          if (!source || !next) return;
          event.preventDefault();
          setOpen(undefined);
          config.moveField(source.area, source.index, next.area, source.area === next.area || next.side !== "after" ? next.index : next.index + 1);
        }}
        onDragEnd={() => { dragging.current = null; setDrop(undefined); }}
      >
        {showFilters && search && (
          <div className="flex flex-col border-b pb-3" data-koko-pivot-filters="">
            <button
              type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}
              className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-md text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {ui.pivotFilters}
              {applied > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] leading-none text-primary-foreground">{ui.pivotFilterCount(applied)}</span>}
              <ChevronDownIcon size={16} className={cn("mr-1.5 ml-auto text-muted-foreground transition-transform duration-150", filtersOpen && "rotate-180")} />
            </button>
            {filtersOpen && (
              <div className="flex flex-col gap-3 pt-2">
                <FilterArea source={search} direction="grid" gridCols={{ xs: 1, sm: 1, md: 1, lg: 1, xl: 1 }} />
                {mode === "auto" && search.searchMode === "button" && (
                  <Button size="sm" variant="outline" className="self-end" disabled={!search.isDirty} onClick={() => search.apply()}>
                    {ui.pivotFilterApply}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        <AxisSection simple={simple} config={config} axis="rows" label={ui.pivotRowDepth} state={list("rows")} />
        <AxisSection simple={simple} config={config} axis="columns" label={ui.pivotColumnDepth} state={list("columns")}
          actions={<IconButton label={ui.pivotSwap} onClick={() => { setOpen(undefined); config.swap(); }}><ArrowUpDownIcon size={15} /></IconButton>} />
        <ValuesSection simple={simple} config={config} state={list("values")} />
        <div className="flex flex-col gap-3 border-t pt-3">
          {conditions === "panel" && <PivotResultConditions {...positionedConditions(draft, setDraft, position)} result={options} fields={config.fields} valueLabels={valueLabels} />}
          {simple ? <details>
            <summary className="cursor-pointer text-[13px] font-semibold">{ui.pivotRowSort}{criteria && ` · ${ui.pivotCompare}`}</summary>
            <div className="flex flex-col gap-3 pt-2">
              <SortSection multi={criteria} spec={draft} onSpecChange={setDraft} result={options} valueLabels={valueLabels} fieldLabel={config.fieldLabel} />
              {criteria && <CompareField spec={draft} onSpecChange={setDraft} />}
            </div>
          </details> : <>
          <SortSection multi={criteria} spec={draft} onSpecChange={setDraft} result={options} valueLabels={valueLabels} fieldLabel={config.fieldLabel} />
          {having && <ConditionSection columnFilters={criteria} config={config} spec={draft} onSpecChange={setDraft} result={options} valueLabels={valueLabels} />}
          <TopN strong name="" values={config.values.map(({ key, label }) => ({ value: key, label }))} limit={draft.topN} onChange={config.setTopN}
            resolved={rankKey}
            refOf={key => rankColumns?.get(key)}
            columns={options?.leafKeys.filter(key => key && (key === rankKey || rankColumns?.has(key))).map(key => ({
              value: key, label: options.leafLabels[key]?.join(" › ") || key, disabled: !rankColumns?.has(key),
            }))} />
          {criteria && <CompareField spec={draft} onSpecChange={setDraft} />}
          </>}
        </div>
      </div>
      {mode === "manual" && (
        <footer className="border-t px-4 py-3">
          <Button size="sm" className="w-full" disabled={!dirty || busy} onClick={run} data-koko-pivot-run="">
            <span className="inline-flex items-center gap-1.5">{busy ? <Spinner className="text-current" /> : <PlayIcon size={14} />}{busy ? ui.pivotRunning : ui.pivotRun}</span>
          </Button>
          <span role="status" className="sr-only">{dirty ? ui.pivotDirty : ""}</span>
        </footer>
      )}
    </section>
  );
});

function isEmptyFilter(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0 || value.every(isEmptyFilter);
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).every(isEmptyFilter);
  return false;
}

function summary(config: UsePivotConfigReturn, all: string): string {
  const names = (items: PivotAxisItem[]) => items.map((item) => item.label).join(" › ") || all;
  return `${names(config.rows)} × ${names(config.columns)} · ${config.values.map((v) => v.label).join(", ")}`;
}

// ── 구역 ──

type FieldArea = PivotAxisName | "values";
/** 끌고 있는 항목이 놓일 자리. 빈 구역이면 `side` 가 없다 */
interface Drop { area: FieldArea; index: number; side?: "before" | "after" }
interface RowState {
  dropping: boolean;
  row(index: number): Pick<Parameters<typeof Row>[0], "index" | "total" | "open" | "onToggle" | "onMove" | "onRemove" | "draggable" | "drop">;
}

function AxisDisplay({ item, config, axis, index }: { item: PivotAxisItem; config: UsePivotConfigReturn; axis: PivotAxisName; index: number }) {
  const ui = useTableLabels().ui;
  const display = item.field!.display!;
  const selected = item.spec.display;
  const options = display.options.filter(o => o.id && o.id !== "custom" && (!o.transforms || o.transforms.includes(item.spec.transform ?? "none")));
  if (!options.length && !display.customizable) return null;
  const choice = selected?.id ?? display.default;
  const custom = display.customizable && choice === "custom";
  const id = custom ? "custom" : options.find(o => o.id === choice)?.id ?? "\0default";
  const items = options.map(o => ({ value: o.id, label: o.label }));
  if (!options.some(o => o.id === display.default) || id === "\0default") items.unshift({ value: "\0default", label: ui.pivotDisplayDefault });
  if (display.customizable) items.push({ value: "custom", label: ui.pivotDisplayCustom });
  const select = (value: string) => config.setAxisDisplay(axis, index,
    value === "custom" ? { id: value, template: options.find(o => o.id === id)?.template ?? "{label}" }
      : value === "\0default" || value === display.default ? undefined : { id: value });
  return <>
    <Field label={ui.pivotDisplay}>
      <SingleSelect className={control} label={`${item.label} ${ui.pivotDisplay}`} items={items} value={id} onValueChange={select} />
    </Field>
    {custom && <Field label={ui.pivotDisplayCustom}>
      <Input className={cn(control, "h-8")} aria-label={`${item.label} ${ui.pivotDisplayCustom}`} maxLength={256} value={selected?.template ?? ""}
        onChange={e => config.setAxisDisplay(axis, index, { id: "custom", template: e.target.value })} />
      <span className="break-words text-xs text-muted-foreground">{[...new Set(options.flatMap(o => o.template.match(/\{[^{}]+\}/g) ?? []))].join(" · ")}</span>
    </Field>}
  </>;
}

function AxisSection({ config, axis, label, state, actions, simple }: {
  simple: boolean;
  config: UsePivotConfigReturn; axis: PivotAxisName; label: string; state: RowState; actions?: ReactNode;
}) {
  const ui = useTableLabels().ui;
  const values = config.values.map((v) => ({ value: v.key, label: v.label }));
  return (
    <Section area={axis} dropping={state.dropping} label={label}
      actions={<>{actions}<AddMenu label={ui.pivotAddTo(label)} options={config.addOptions} onAdd={(source) => config.add(axis, source)} /></>}>
      {config[axis].length === 0 && <li className="flex h-9 items-center rounded-md border border-dashed px-3 text-sm text-muted-foreground">{ui.pivotAxisEmpty}</li>}
      {config[axis].map((item, index) => {
        const { filter, transform = "none" } = item.spec;
        const top = filter?.topN;
        const update = (patch: typeof filter) => config.setAxisFilter(axis, index, { ...filter, ...patch });
        return (
          <Row key={index} {...state.row(index)} name={item.label} label={config.fieldLabel(item.spec.source)}
            detail={[
              transform !== "none" && ui.pivotTransformNames[transform],
              item.spec.display?.id === "custom" ? ui.pivotDisplayCustom : item.field?.display?.options.find(o => o.id === (item.spec.display?.id ?? item.field?.display?.default) && (!o.transforms || o.transforms.includes(transform)))?.label,
              filter?.text && `“${filter.text}”`,
              top && `${top.bottom ? ui.pivotBottom : ui.pivotTop} ${top.count}`,
            ].filter(Boolean).join(" · ")}>
            <Field label={ui.pivotField}>
              <SingleSelect label={`${item.label} ${ui.pivotField}`} value={item.spec.source} className={control}
                items={item.fieldOptions} onValueChange={(source) => config.setField(axis, index, source)} />
            </Field>
            {item.transformOptions.length > 1 && (
              <Field label={ui.pivotTransform}>
                <SingleSelect label={`${item.label} ${ui.pivotTransform}`} value={transform} className={control}
                  items={item.transformOptions} onValueChange={(next) => config.setTransform(axis, index, next as never)} />
              </Field>
            )}
            {item.field?.display && <AxisDisplay config={config} axis={axis} index={index} item={item} />}
            {!simple && <><Field label={ui.pivotLabelFilter}>
              <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-1.5">
                <SingleSelect label={`${item.label} ${ui.pivotLabelFilter} ${ui.pivotOperator}`} className={control} value={filter?.operator ?? "contains"}
                  items={[{ value: "contains", label: ui.pivotContains }, { value: "startsWith", label: ui.pivotStartsWith }]}
                  onValueChange={(next) => update({ operator: next === "startsWith" ? "startsWith" : "contains" })} />
                <Input aria-label={`${item.label} ${ui.pivotLabelFilter}`} className={cn(control, "h-8")} value={filter?.text ?? ""}
                  onChange={(event) => update({ text: event.target.value })} />
              </div>
            </Field>
            <TopN name={`${item.label} `} values={values} limit={top} onChange={(topN) => update({ topN })} /></>}
          </Row>
        );
      })}
    </Section>
  );
}

/** 값이 큰(작은) 것부터 몇 개만 — 전체 행과 축의 한 단계가 같은 입력을 쓴다 */
function TopN<L extends NonNullable<PivotSpec["topN"]>>({ name, strong, values, columns, limit, resolved, refOf, onChange }: {
  name: string; strong?: boolean; values: { value: string; label: string }[]; columns?: { value: string; label: string; disabled?: boolean }[];
  resolved?: string | null; refOf?: (key: string) => PivotColumnRef | undefined;
  limit: L | undefined; onChange: (limit: L | undefined) => void;
}) {
  const ui = useTableLabels().ui;
  const missing = "missing:" + (limit?.leafKey ?? "");
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Field strong={strong} label={ui.pivotTopN}>
        <div className={cn("grid gap-1.5", limit && "grid-cols-[minmax(0,1fr)_4.5rem]")}>
          <SingleSelect label={`${name}${ui.pivotTopN}`} className={control} value={limit ? limit.bottom ? "bottom" : "top" : "all"} disabled={!values.length}
            items={[{ value: "all", label: ui.pivotAll }, { value: "top", label: ui.pivotTop }, { value: "bottom", label: ui.pivotBottom }]}
            onValueChange={(next) => onChange(next === "all" ? undefined : { valueKey: values[0]!.value, count: 10, ...limit, bottom: next === "bottom" } as L)} />
          {limit && <NumberInput label={`${name}${ui.pivotLimitCount}`} value={limit.count} valid={(n) => Number.isSafeInteger(n) && n > 0}
            onChange={(count) => count !== undefined && onChange({ ...limit, count })} />}
        </div>
      </Field>
      {limit && values.length > 1 && (
        <Field label={ui.pivotLimitValue}>
          <SingleSelect label={`${name}${ui.pivotLimitValue}`} className={control} value={limit.valueKey} items={values}
            onValueChange={(valueKey) => onChange({ ...limit, valueKey })} />
        </Field>
      )}
      {limit && !!columns?.length && (
        <Field label={ui.pivotByColumn}>
          <SingleSelect label={`${name}${ui.pivotTopN} ${ui.pivotByColumn}`} className={control} value={resolved === null ? missing : resolved ?? limit.leafKey ?? ""}
            items={[...(resolved === null ? [{ value: missing, label: ui.pivotColumnMissing, disabled: true }] : []),
              { value: "", label: ui.pivotRowTotal }, ...columns]}
            onValueChange={leafKey => {
              const column = leafKey ? refOf?.(leafKey) : undefined;
              if (!leafKey || column) onChange({ ...limit, leafKey: leafKey || undefined, column });
            }} />
        </Field>
      )}
    </div>
  );
}

function ValuesSection({ config, state, simple }: { simple: boolean; config: UsePivotConfigReturn; state: RowState }) {
  const ui = useTableLabels().ui;
  const base = config.values.filter((v) => !v.spec.ratio).map((v) => ({ value: v.key, label: v.label }));
  return (
    <Section area="values" dropping={state.dropping} label={ui.pivotValues}
      actions={<AddMenu label={ui.pivotAddTo(ui.pivotValues)} options={config.addValueOptions} extra={{ value: RATIO, label: ui.pivotAddRatio, disabled: !base.length }}
        onAdd={(source) => source === RATIO ? config.addRatio() : config.addValue(source)} />}>
      {config.values.map((item, index) => {
        const { ratio, format, showAs = "value" } = item.spec;
        const percent = config.spec.compare?.mode === "pct" || ["row", "column", "parent", "grand"].includes(showAs);
        const pick = (label: string, value: string, items: { value: string; label: string; disabled?: boolean }[], change: (next: string) => void, disabled?: boolean) => (
          <Field label={label}>
            <SingleSelect label={`${item.label} ${label}`} value={value} items={items} className={control} disabled={disabled} onValueChange={change} />
          </Field>
        );
        return (
          <Row key={index} {...state.row(index)} name={item.label} canRemove={!!ratio || base.length > 1}
            label={ratio ? item.label : config.fieldLabel(item.spec.source)}
            detail={[!ratio && item.aggOptions.find((option) => option.value === item.spec.agg.toLowerCase())?.label, showAs !== "value" && ui.pivotShowAsModes[showAs], simple && !percent && showAs !== "rank" && format?.unit].filter(Boolean).join(" · ")}>
            {ratio ? <>
              {pick(ui.pivotNumerator, ratio.numerator, base, (numerator) => config.setRatio(index, { numerator }))}
              {pick(ui.pivotDenominator, ratio.denominator, base, (denominator) => config.setRatio(index, { denominator }))}
              {pick(ui.pivotRatioScope, ratio.scope, Object.entries(ui.pivotRatioScopes).map(([value, label]) => ({ value, label })),
                (scope) => config.setRatio(index, { scope: scope as keyof typeof ui.pivotRatioScopes }))}
            </> : simple ? <Field label={ui.pivotAgg}>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,40%)] gap-1.5">
                <SingleSelect className={control} label={`${item.label} ${ui.pivotField}`} value={item.spec.source} items={item.fieldOptions} onValueChange={v => config.setValueField(index, v)} />
                <SingleSelect className={control} label={`${item.label} ${ui.pivotAgg}`} value={item.spec.agg.toLowerCase()} items={item.aggOptions} onValueChange={v => config.setValueAgg(index, v as typeof item.spec.agg)} />
              </div>
            </Field> : <>
              {pick(ui.pivotField, item.spec.source, item.fieldOptions, (source) => config.setValueField(index, source))}
              {pick(ui.pivotAgg, item.spec.agg.toLowerCase(), item.aggOptions, (agg) => config.setValueAgg(index, agg as never))}
            </>}
            {pick(simple ? ui.pivotCalculation : ui.pivotShowAs, showAs, Object.entries(ui.pivotShowAsModes).map(([value, label]) => ({ value, label })),
              (next) => config.setShowAs(index, next as keyof typeof ui.pivotShowAsModes), !!config.spec.compare)}
            {simple ? <details>
              <summary className="cursor-pointer text-xs">{ui.pivotNumberFormat} {percent ? "%" : format?.unit}</summary>
              <div className="flex flex-col gap-1.5 pt-2"><NumberFields config={config} index={index} /></div>
            </details> : <NumberFields config={config} index={index} />}
          </Row>
        );
      })}
    </Section>
  );
}

function NumberFields({ config, index }: { config: UsePivotConfigReturn; index: number }) {
  const ui = useTableLabels().ui;
  const item = config.values[index]!;
  const { format, ratio, showAs = "value" } = item.spec;
  const options = !ratio && !item.spec.agg.toLowerCase().startsWith("count") && item.field?.numberFormats;
  const percent = config.spec.compare?.mode === "pct" || ["row", "column", "parent", "grand"].includes(showAs);
  const preset = options && format ? options.findIndex(({ format: candidate }) =>
    candidate.scale === format.scale && candidate.unit === format.unit && candidate.percent === format.percent
    && candidate.decimals === format.decimals && candidate.currency === format.currency) : -1;
  const selected = !format ? "default" : preset < 0 ? "custom" : String(preset);
  return <>
    {options && options.length > 0 && !percent && showAs !== "rank" && <Field label={ui.pivotDisplay}>
      <SingleSelect label={`${item.label} ${ui.pivotDisplay}`} className={control} value={selected}
        items={[
          { value: "default", label: ui.pivotDisplayDefault },
          ...options.map((o, i) => ({ value: String(i), label: o.label })),
          ...(selected === "custom" ? [{ value: "custom", label: ui.pivotDisplayCustom, disabled: true }] : []),
        ]}
        onValueChange={choice => config.setFormat(index, choice === "default" ? undefined : options[Number(choice)]?.format)} />
    </Field>}
    {!percent && showAs !== "rank" && !!format?.scale && format.scale !== 1 && <Field label={ui.pivotScale}>
      <span className="text-xs tabular-nums">÷ {format.scale.toLocaleString()}</span>
    </Field>}
    {!percent && showAs !== "rank" && <Field label={ui.pivotUnit}>
      <div className="flex items-center gap-3">
        <Input className={cn(control, "h-8")} aria-label={`${item.label} ${ui.pivotUnit}`} value={format?.unit ?? ""}
          onChange={(event) => config.setFormat(index, { ...format, unit: event.target.value || undefined })} />
        <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-sm">
          <input type="checkbox" aria-label={`${item.label} %`} checked={format?.percent ?? false}
            onChange={(event) => config.setFormat(index, { ...format, percent: event.target.checked || undefined })} />%
        </label>
      </div>
    </Field>}
    <Field label={ui.pivotDecimals}>
      <NumberInput optional label={`${item.label} ${ui.pivotDecimals}`} value={format?.decimals} valid={(n) => Number.isInteger(n) && n >= 0 && n <= 20}
        onChange={(decimals) => config.setFormat(index, { ...format, decimals })} />
    </Field>
  </>;
}

// 필드 이름과 겹치지 않을 메뉴 값
const RATIO = "\u0000ratio";

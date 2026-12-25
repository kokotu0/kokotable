'use client';
import { replaceable } from "../../replaceable";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui";
import { cn } from "../../../renderers/core/src/elements/controls";
// 생김새는 koko-ui `NestedCategoryDropdown`(펼침 나무 + 고른 경로 칩)을 따르고, 상태는 kokotable/renderers/core `useTreeFilter`.
import type { FilterField } from "kokotable/engine";
import { useTableLabels, useTreeFilter, type TreeCheckState, type UseTreeFilterReturn } from "kokotable/renderers/core";
import { Spinner, useSlotClass } from "../../kit";
import { useFilterInputClass } from "../filterInputClass";
import { CheckIcon, ChevronRightIcon, ChevronsUpDownIcon, SearchIcon, XIcon } from "../../icons";
import { OperatorMenu } from "./OperatorMenu";
import { selectedBadges as SelectedBadges, useFieldTrigger } from "./SelectFilterInput";


/** 세 갈래 체크 상자 — 일부만 고른 마디는 가로줄 */
function TriBox({ state }: { state: TreeCheckState }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary",
        state === "none" ? "opacity-50" : "bg-primary text-primary-foreground",
      )}
    >
      {state === "checked" && <CheckIcon size={12} />}
      {state === "partial" && <span className="h-0.5 w-2 rounded-full bg-current" />}
    </span>
  );
}

/** 한 칸에서 위 단계 ▸ 아래 단계를 펼쳐 고르는 필터 — `cascade({ levels, items, tree: true })` 열 */
export const TreeFilterInput = replaceable("TreeFilterInput", function TreeFilterInput({ field }: { field: FilterField }) {
  const tree = useTreeFilter(field);
  const slot = useFilterInputClass({ columnId: field.id });
  const popoverSlot = useSlotClass("filterPopover", { columnId: field.id });
  const name = typeof field.header === "string" ? field.header : field.id;
  return (
    <div style={slot.style} className={slot("koko-filter-input", "flex items-center gap-1")}>
      {/* 다른 필터 칸과 입력 시작점을 맞춘다 — 연산자가 하나뿐이면 아이콘 자리만 남는다 */}
      <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />
      <TreePicker tree={tree} name={name} popoverStyle={popoverSlot.style} popoverClassName={popoverSlot("koko-filter-popover", "")} />
    </div>
  );
});

/** 나무 선택 칸 — 트리거(고른 경로 칩) + 펼침 나무 팝오버. 열 필터와 관계 조건 값 칸이 함께 쓴다. */
export const TreePicker = replaceable("TreePicker", function TreePicker({ tree, name, popoverStyle, popoverClassName }: {
  tree: UseTreeFilterReturn;
  name: string;
  popoverStyle?: React.CSSProperties;
  popoverClassName?: string;
}) {
  const fieldTrigger = useFieldTrigger();
  const labels = useTableLabels();
  const count = tree.picked.length;

  return (
      <Popover>
        <PopoverTrigger aria-label={name} className={fieldTrigger}>
          {count === 0
            ? <span className="flex min-w-0 flex-1 items-center overflow-hidden"><span className="truncate text-muted-foreground">{tree.placeholder}</span></span>
            : <SelectedBadges badgeClassName="max-w-40" items={tree.picked.map((node) => ({ key: node.key, label: tree.pathLabel(node.key) }))} />}
          {tree.loading ? <Spinner /> : <ChevronsUpDownIcon size={14} className="opacity-50" />}
        </PopoverTrigger>
        <PopoverContent
          align="start" style={popoverStyle}
          className={cn(popoverClassName, "w-[var(--radix-popover-trigger-width,var(--anchor-width,16rem))] min-w-60 p-0")}
        >
          <div className="flex flex-col overflow-hidden rounded-xl bg-popover p-1 text-popover-foreground">
            <div className="m-1 mb-0 flex h-8 shrink-0 items-center gap-2 rounded-lg border border-input/30 bg-input/30 px-2 focus-within:border-ring">
              <SearchIcon className="size-4 shrink-0 opacity-50" />
              <input
                aria-label={name} autoComplete="off" spellCheck={false} placeholder={name}
                className="w-full bg-transparent text-sm outline-hidden"
                value={tree.query} onChange={(event) => tree.setQuery(event.target.value)}
              />
            </div>
            <div role="tree" aria-label={name} aria-multiselectable="true" className="max-h-72 overflow-y-auto p-1">
              {tree.visible.map((node) => {
                const state = tree.stateOf(node.key);
                const open = tree.isExpanded(node.key);
                return (
                  <div
                    key={node.key} role="treeitem" aria-level={node.depth + 1}
                    aria-selected={state === "checked"} aria-expanded={node.children.length ? open : undefined}
                    className="flex items-center gap-1 rounded-sm py-1 pr-2 text-sm hover:bg-muted"
                    style={{ paddingLeft: 4 + node.depth * 16 }}
                  >
                    {node.children.length > 0 ? (
                      <button
                        type="button" aria-label={open ? labels.ui.collapse : labels.ui.expand}
                        className="flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent"
                        onClick={() => tree.toggleExpanded(node.key)}
                      >
                        <ChevronRightIcon size={14} className={cn("transition-transform", open && "rotate-90")} />
                      </button>
                    ) : <span className="size-5 shrink-0" />}
                    <button
                      type="button" className="flex min-w-0 flex-1 cursor-default items-center gap-2 text-left"
                      onClick={() => tree.toggle(node.key)}
                    >
                      <TriBox state={state} />
                      <span className="truncate">{node.label}</span>
                      {node.children.length > 0 && <span className="ml-auto text-xs text-muted-foreground">{node.children.length}</span>}
                    </button>
                  </div>
                );
              })}
              {tree.visible.length === 0 && (
                <div role="status" className="py-6 text-center text-sm">{tree.loading ? tree.placeholder : labels.ui.empty}</div>
              )}
            </div>
            {count > 0 && (
              <button
                type="button" onClick={tree.clear}
                className="mt-1 flex items-center justify-center gap-2 border-t px-2 py-1.5 text-sm hover:bg-muted"
              >
                <XIcon size={14} />{labels.ui.compactFilterClear}
              </button>
            )}
          </div>
        </PopoverContent>
      </Popover>
  );
});

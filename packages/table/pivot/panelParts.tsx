'use client';
// 피벗 설정 패널의 공통 조각 — 구역 머리와 더하기 메뉴, 펼쳐서 고치는 한 줄, 이름 붙은 입력 줄, 숫자 칸.
import { useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { useTableLabels } from "kokotable/renderers/core";
import { cn } from "../../renderers/core/src/elements/controls";
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, GripVerticalIcon, PlusIcon, XIcon } from "../icons";
import { afterMenu } from "../kit";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Input, useVariants } from "../ui";

export interface Option { value: string; label: string; disabled?: boolean }

/** 줄 안의 선택 상자와 입력칸 */
export const control = "w-full min-w-0 border-solid";

/** 작은 아이콘 단추 — 키트마다 크기가 달라지지 않게 공통 단추 모양(`buttonVariants`)으로 그린다 */
export function IconButton({ label, className, children, ...props }: Omit<ComponentProps<"button">, "aria-label"> & { label: string }) {
  const { buttonVariants } = useVariants();
  return (
    <button
      type="button" aria-label={label} title={label} {...props}
      className={buttonVariants({ variant: "ghost", size: "icon", className: cn("size-7 shrink-0 rounded-md text-muted-foreground disabled:opacity-30", className) })}
    >
      {children}
    </button>
  );
}

/** 더하기 단추 — 무엇을 더할지 메뉴에서 고른다. 고를 것이 하나뿐인 `direct` 목록은 바로 더한다. */
export function AddMenu({ label, options, extra, onAdd, direct, focusAfter }: {
  label: string; options: readonly Option[];
  /** 목록 끝에 구분선을 두고 놓을 항목 */
  extra?: Option; onAdd: (value: string) => void; direct?: boolean;
  /** 고르고 메뉴가 닫힌 뒤 초점을 둘 곳. 없으면 이 단추로 돌아온다 */
  focusAfter?: () => HTMLElement | null | undefined;
}) {
  const { buttonVariants } = useVariants();
  if (direct && options.length === 1) return <IconButton label={label} onClick={() => onAdd(options[0]!.value)}><PlusIcon size={16} /></IconButton>;
  const item = (option: Option) => (
    <DropdownMenuItem key={option.value} disabled={option.disabled} onClick={() => {
      onAdd(option.value);
      if (focusAfter) afterMenu(() => focusAfter()?.focus());
    }}>{option.label}</DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label} title={label} disabled={!options.length && !extra}
        className={buttonVariants({ variant: "ghost", size: "icon", className: "size-7 shrink-0 rounded-md text-muted-foreground disabled:opacity-30" })}
      >
        <PlusIcon size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map(item)}
        {extra && options.length > 0 && <DropdownMenuSeparator />}
        {extra && item(extra)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 구역 하나 — 이름과 오른쪽 단추, 아래 목록 */
export function Section({ label, actions, area, dropping, children, ref }: {
  ref?: Ref<HTMLDivElement>;
  label: string; actions?: ReactNode; area?: string;
  /** 비어 있는 구역 위로 끌고 왔다 */
  dropping?: boolean; children?: ReactNode;
}) {
  return (
    <div ref={ref} role="group" aria-label={label} data-pivot-area={area} data-koko-pivot-section={label} className="flex min-w-0 flex-col gap-1">
      <div className="flex h-7 items-center">
        <h4 className="m-0! flex-1 text-[13px]! font-semibold">{label}</h4>
        {actions}
      </div>
      {children && <ol className={cn("m-0 flex list-none flex-col gap-1 rounded-md p-0", dropping && "ring-2 ring-primary")}>{children}</ol>}
    </div>
  );
}

/** 목록 한 줄 — 이름을 누르면 그 자리에서 설정이 펼쳐진다. 끌거나 Alt + ↑↓, 펼친 뒤 순서 단추로 옮긴다. */
export function Row({ index, total, name, label, detail, open, onToggle, onMove, onRemove, canRemove = true, draggable = false, drop, children }: {
  index: number; total: number;
  /** 단추 이름에 쓸 이 줄의 이름 */
  name: string; label: ReactNode;
  /** 이름 옆에 흐리게 덧붙일 지금 설정 */
  detail?: string;
  open: boolean; onToggle: () => void; onMove?: (from: number, to: number) => void; onRemove: () => void; canRemove?: boolean;
  /** 다른 구역으로도 끌어 옮길 수 있는 줄 */
  draggable?: boolean;
  /** 끌고 있는 항목이 놓일 자리 */
  drop?: "before" | "after"; children: ReactNode;
}) {
  const ui = useTableLabels().ui;
  return (
    <li
      data-koko-pivot-item={index}
      className={cn("relative rounded-md bg-muted/50",
        drop && "before:pointer-events-none before:absolute before:inset-x-0 before:h-0.5 before:rounded-full before:bg-primary",
        drop === "before" && "before:-top-[3px]", drop === "after" && "before:-bottom-[3px]")}
      onKeyDown={(event) => {
        if (!onMove || !event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
        // 선택 상자 · 입력칸 위의 Alt + ↑↓ 는 그 부품의 것(목록 열기)이다 — 단추 · 줄에서만 옮긴다
        if ((event.target as HTMLElement).closest("[role=combobox], select, input, [aria-haspopup]")) return;
        event.preventDefault();
        onMove(index, index + (event.key === "ArrowUp" ? -1 : 1));
      }}
    >
      <div draggable={draggable} className={cn("group flex h-9 items-center gap-0.5 rounded-md pr-1 transition-colors hover:bg-muted", !draggable && "pl-1", draggable && "cursor-grab active:cursor-grabbing")}>
        {draggable && <GripVerticalIcon size={14} aria-hidden className="mx-1 shrink-0 text-muted-foreground/60 group-hover:text-muted-foreground" />}
        <button
          type="button" aria-expanded={open} onClick={onToggle} data-koko-pivot-toggle-item="" title={[typeof label === "string" ? label : name, detail].filter(Boolean).join(" · ")}
          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 truncate">{label}</span>
          {detail && <span className="min-w-0 flex-1 truncate text-muted-foreground">{detail}</span>}
          <ChevronDownIcon size={14} className={cn("ml-auto shrink-0 text-muted-foreground transition-transform duration-150", open && "rotate-180")} />
        </button>
        <IconButton className="hover:text-destructive" disabled={!canRemove} label={ui.pivotRemove(name)} onClick={(event) => {
          const section = event.currentTarget.closest("[data-koko-pivot-section]");
          onRemove();
          // 단추가 줄과 함께 사라지면 같은 구역에 초점을 남긴다
          requestAnimationFrame(() => {
            if (document.activeElement === document.body) (section?.querySelector<HTMLElement>("[data-koko-pivot-toggle-item]") ?? section?.querySelector("button"))?.focus();
          });
        }}><XIcon size={14} /></IconButton>
      </div>
      {open && (
        <div className="flex flex-col gap-1.5 px-2 pt-1 pb-2">
          {children}
          {onMove && total > 1 && (
            <Field label={ui.pivotOrder}>
              <div className="-ml-1.5 flex">
                <IconButton disabled={index === 0} label={ui.pivotMoveUp(name)} onClick={() => onMove(index, index - 1)}><ArrowUpIcon size={14} /></IconButton>
                <IconButton disabled={index === total - 1} label={ui.pivotMoveDown(name)} onClick={() => onMove(index, index + 1)}><ArrowDownIcon size={14} /></IconButton>
              </div>
            </Field>
          )}
        </div>
      )}
    </li>
  );
}

/** 이름이 왼쪽에 붙은 입력 줄. 입력칸은 제 이름(`aria-label`)을 따로 갖는다. */
export function Field({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2">
      <span aria-hidden className={strong ? "text-[13px] font-semibold" : "text-xs text-muted-foreground"}>{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

/** 숫자 칸 — 쓰는 중(빈칸 · 부호만 · 범위 밖)은 그대로 두고, 쓸 수 있는 수가 될 때만 알린다. */
export function NumberInput({ label, value, onChange, valid, error, optional, autoFocus }: {
  label: string; value: number | undefined; onChange: (value: number | undefined) => void;
  valid?: (value: number) => boolean; error?: string;
  /** 비우면 `undefined` 를 알린다 */
  optional?: boolean; autoFocus?: boolean;
}) {
  const ui = useTableLabels().ui;
  const [text, setText] = useState<string>();
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    if (text !== undefined && Number(text) !== value) setText(undefined);
  }
  const accepts = (next: string) => next.trim() ? NUMBER.test(next.trim()) && (!valid || valid(Number(next))) : !!optional;
  const shown = text ?? (value === undefined ? "" : String(value));
  const invalid = !accepts(shown);
  return (
    <div className="flex min-w-0 flex-col">
      <Input
        aria-label={label} inputMode="decimal" value={shown} aria-invalid={invalid || undefined}
        autoFocus={autoFocus} onFocus={autoFocus ? (event) => event.currentTarget.select() : undefined}
        className={cn("h-8 tabular-nums", invalid && "border-destructive")}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (!accepts(next)) return;
          const number = next.trim() ? Number(next) : undefined;
          if (number !== value) onChange(number);
        }}
        onBlur={() => { if (!invalid) setText(undefined); }}
      />
      {invalid && <small role="alert" className="mt-0.5 text-[11px] text-destructive">{error ?? ui.pivotNumberRequired}</small>}
    </div>
  );
}

'use client';
import { replaceable } from "../../replaceable";
import { Input, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuShortcut, DropdownMenuTrigger, useVariants } from "../../ui";
import { cn } from "../../../renderers/core/src/elements/controls";
import { useRef } from "react";
import type { FilterField } from "kokotable/engine";
import { useRenderer, rendererTextInputProps, useTextFilter } from "kokotable/renderers/core";
import { afterMenu } from "../../kit";
import { useFilterInputClass } from "../filterInputClass";
import { PlusIcon } from "../../icons";
import { OperatorMenu } from "./OperatorMenu";

/**
 * 텍스트 필터 — 값은 논리식 글자 하나(`배추 ∨ ¬김치`)로 나간다. 서버가 같은 문법으로 읽으므로 글리프 그대로 싣는다.
 * 결합(또는 · 그리고 · 제외)은 칸 끝 단추의 메뉴로 — 아래에 칩 줄을 붙이면 이 칸만 두 줄이 되어 격자가 어긋난다.
 */
export const TextFilterInput = replaceable("TextFilterInput", function TextFilterInput({ field }: { field: FilterField }) {
  const { buttonVariants } = useVariants();
  const text = useTextFilter(field);
  const { TextInput } = useRenderer().components;
  const slot = useFilterInputClass({ columnId: field.id, value: field.value, error: text.invalid, disabled: field.disabled });
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  if (text.valueless) {
    return (
      <div style={slot.style} className={slot(text.className, "flex items-center gap-1")}>
        <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />
        <span className="text-xs text-muted-foreground">{text.valuelessHint}</span>
      </div>
    );
  }

  return (
    <div style={TextInput ? undefined : slot.style} className={TextInput ? "flex flex-col gap-1" : slot(text.className, "flex flex-col gap-1")}>
      <div className="flex items-center gap-1">
        <OperatorMenu operator={field.operator} options={field.operatorOptions} onChange={field.onOperatorChange} />
        <div className="relative min-w-0 flex-1">
          {TextInput ? (
            <TextInput
              {...rendererTextInputProps(field, text)}
              className={slot(text.className)} style={slot.style}
            />
          ) : (
            <Input
              ref={inputRef} disabled={field.disabled}
              onCompositionStart={text.onCompositionStart} onCompositionEnd={text.onCompositionEnd}
              className="h-8 pr-8"
              value={text.draft}
              placeholder={text.placeholder}
              aria-label={typeof field.header === "string" ? field.header : field.id}
              aria-invalid={text.invalid || text.mixedChain}
              onChange={(event) => text.onInputChange(event.target.value)}
              onBlur={text.onBlur}
              onKeyDown={text.onKeyDown}
            />
          )}
          <DropdownMenu open={text.menuOpen} onOpenChange={(open) => (open && menuTriggerRef.current ? text.openMenu(menuTriggerRef.current) : text.closeMenu())}>
            <DropdownMenuTrigger
              ref={menuTriggerRef} disabled={field.disabled} aria-label={text.addAriaLabel} title={text.addLabel}
              className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "absolute top-0.5 right-0.5 size-7 text-muted-foreground")}
            >
              <PlusIcon size={14} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              {text.logicItems.map((item) => (
                <DropdownMenuItem key={item.op} onClick={() => {
                  text.insert(item.op);
                  // 바로 다음 검색어를 치게 입력칸으로 — 고르지 않고 닫으면 단추로 돌아간다
                  afterMenu(() => inputRef.current?.focus());
                }}>
                  {item.label}
                  {item.hint && <DropdownMenuShortcut>{item.hint}</DropdownMenuShortcut>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {text.helperText && <p className="pl-9 text-xs text-destructive">{text.helperText}</p>}
    </div>
  );
});

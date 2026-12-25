'use client';
import { replaceable } from "../../replaceable";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, useVariants } from "../../ui";
import { cn } from "../../../renderers/core/src/elements/controls";
import { useRef } from "react";
import type { FilterOperator, FilterVariant } from "kokotable";
import { useOperatorMenu } from "kokotable/renderers/core";
import { CheckIcon, FilterIcon } from "../../icons";

/** 현재 연산자와 선택 가능한 연산자 및 변경 동작. */
export interface OperatorMenuProps {
  /** 지금 연산자. */
  operator: FilterOperator;
  /** 고를 수 있는 연산자. 하나뿐이면 누를 수 없는 아이콘만 둔다. */
  options: readonly FilterOperator[];
  /** 고른 연산자를 받는다. */
  onChange: (operator: FilterOperator) => void;
  /** 필드의 입력 종류 — 종류에 따라 뜻이 다른 연산자의 이름을 고른다. */
  variant?: FilterVariant;
  /** 단추에 더할 class. */
  className?: string;
}

/**
 * 연산자 바꾸기 단추. 고를 것이 하나뿐이어도 같은 크기의 자리를 남긴다 —
 * 필터 한 줄에서 이 칸이 빠지면 그 필드만 입력 시작점이 어긋난다.
 */
export const OperatorMenu = replaceable("OperatorMenu", function OperatorMenu({ operator, options, onChange, variant, className }: OperatorMenuProps) {
  const { buttonVariants } = useVariants();
  const menu = useOperatorMenu({ operator, options, onChange, variant });
  // 열고 닫기는 메뉴의 onOpenChange 하나로만 — 트리거 onClick 까지 받으면 radix(누르는 순간 엶)와 두 번 뒤집힌다
  const triggerRef = useRef<HTMLButtonElement>(null);

  if (!menu.canChange) {
    return (
      <span
        title={menu.tooltip} data-koko-operator-placeholder=""
        className={cn("inline-flex size-8 shrink-0 items-center justify-center text-muted-foreground/50", className)}
      >
        <FilterIcon size={14} />
      </span>
    );
  }

  return (
    <DropdownMenu open={menu.isOpen} onOpenChange={(open) => (open && triggerRef.current ? menu.open(triggerRef.current) : menu.close())}>
      <DropdownMenuTrigger
        ref={triggerRef} aria-label={menu.ariaLabel} title={menu.tooltip}
        className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-8 shrink-0 text-muted-foreground", className)}
      >
        <FilterIcon size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-40">
        {menu.operators.map((item) => (
          <DropdownMenuItem key={item.value} onClick={() => menu.select(item.value)} aria-checked={item.selected}>
            <CheckIcon size={14} className={cn(item.selected ? "opacity-100" : "opacity-0")} />
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
});

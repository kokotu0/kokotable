import type { ComponentProps } from "react";
import type { Div, OpenProps, Placement, TriggerProps } from "./_common";

// 항목은 onClick 으로만 받는다 — radix 의 onSelect 는 base 판에 없다.
// base 판의 DropdownMenuLabel 은 DropdownMenuGroup 안에서만 돈다(밖이면 던진다) — 대역도 Group 아래 자식으로만 쓰게 따로 막지는 못하니 코드에서 지킨다
type ItemProps = Omit<Div, "onSelect"> & { disabled?: boolean; inset?: boolean; variant?: "default" | "destructive"; onSelect?: never };

export function DropdownMenu(_props: OpenProps & { modal?: boolean }) { return null; }
export function DropdownMenuTrigger(_props: TriggerProps) { return null; }
export function DropdownMenuContent(_props: Div & Placement) { return null; }
export function DropdownMenuGroup(_props: Div) { return null; }
export function DropdownMenuLabel(_props: Div & { inset?: boolean }) { return null; }
export function DropdownMenuItem(_props: ItemProps) { return null; }
export function DropdownMenuCheckboxItem(_props: ItemProps & { checked?: boolean; onCheckedChange?: (checked: boolean) => void }) { return null; }
export function DropdownMenuRadioGroup(_props: Div & { value?: string; onValueChange?: (value: string) => void }) { return null; }
export function DropdownMenuRadioItem(_props: ItemProps & { value: string }) { return null; }
export function DropdownMenuSeparator(_props: Omit<Div, "children">) { return null; }
export function DropdownMenuShortcut(_props: ComponentProps<"span">) { return null; }
export function DropdownMenuSub(_props: OpenProps) { return null; }
export function DropdownMenuSubTrigger(_props: Omit<ItemProps, "variant">) { return null; }
export function DropdownMenuSubContent(_props: Div & Placement) { return null; }

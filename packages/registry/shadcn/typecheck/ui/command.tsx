import type { Div } from "./_common";
import type { ComponentProps, ReactNode } from "react";

// 두 판 모두 cmdk 를 감싼다 — 그래서 CommandItem 의 onSelect(값) 는 둘 다 같다
export function Command(_props: Div & { label?: string; shouldFilter?: boolean; filter?: (value: string, search: string, keywords?: string[]) => number; value?: string; onValueChange?: (value: string) => void; loop?: boolean }) { return null; }
export function CommandInput(_props: Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & { value?: string; onValueChange?: (search: string) => void }) { return null; }
export function CommandList(_props: Div) { return null; }
export function CommandEmpty(_props: Div) { return null; }
export function CommandGroup(_props: Omit<Div, "heading"> & { heading?: ReactNode; forceMount?: boolean }) { return null; }
export function CommandItem(_props: Omit<Div, "onSelect" | "value"> & { value?: string; keywords?: string[]; disabled?: boolean; onSelect?: (value: string) => void; forceMount?: boolean }) { return null; }
export function CommandSeparator(_props: Omit<Div, "children">) { return null; }
export function CommandShortcut(_props: ComponentProps<"span">) { return null; }

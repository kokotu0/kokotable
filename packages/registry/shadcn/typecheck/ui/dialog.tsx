import type { ComponentProps } from "react";
import type { Div, OpenProps, TriggerProps } from "./_common";

export function Dialog(_props: OpenProps & { modal?: boolean }) { return null; }
export function DialogTrigger(_props: TriggerProps) { return null; }
export function DialogContent(_props: Div & { showCloseButton?: boolean }) { return null; }
export function DialogHeader(_props: Div) { return null; }
export function DialogFooter(_props: Div) { return null; }
export function DialogTitle(_props: ComponentProps<"h2">) { return null; }
export function DialogDescription(_props: ComponentProps<"p">) { return null; }

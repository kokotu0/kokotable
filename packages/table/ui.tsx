'use client';
import type { ComponentProps } from "react";
import * as controls from "../renderers/core/src/elements/controls";
import { useRenderer, type RendererBadgeProps, type RendererButtonProps } from "kokotable/renderers/core";
import { replaceable } from "./replaceable";

const { cn, buttonVariants, badgeVariants } = controls;

// 렌더러가 주지 않으면 쓰는 기본 HTML 부품 — 공통 단추 · 배지 모양을 쓰는 HTML 요소다.
function HtmlButton({ variant, size, className, ...props }: RendererButtonProps) {
  return <button type="button" className={buttonVariants({ variant, size, className })} {...props} />;
}
function HtmlBadge({ variant, className, ...props }: RendererBadgeProps) {
  return <span className={badgeVariants({ variant, className })} {...props} />;
}
function HtmlInput({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("h-8 w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50", className)} {...props} />;
}
function HtmlSkeleton({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />;
}
function HtmlSeparator() {
  return <hr className="h-px w-full shrink-0 border-0 bg-border" />;
}

// 기본 부품 Button 은 렌더러에서만 온다 — 앱 `components.Button` 은 정렬 · 메뉴 단추 자리다(renderer.tsx)
export function Button(props: RendererButtonProps) {
  const Part = useRenderer().partButton ?? HtmlButton;
  return <Part {...props} />;
}
export const Badge = replaceable("Badge", HtmlBadge);
export const Input = replaceable("Input", HtmlInput);
export const Label = replaceable("Label", (props: ComponentProps<"label">) => <label {...props} />);
export const Skeleton = replaceable("Skeleton", HtmlSkeleton);
export const Separator = replaceable("Separator", HtmlSeparator);
export const TableHeader = replaceable("TableHeader", (props: ComponentProps<"thead">) => <thead {...props} />);
export const TableBody = replaceable("TableBody", (props: ComponentProps<"tbody">) => <tbody {...props} />);
export const TableFooter = replaceable("TableFooter", ({ className, ...props }: ComponentProps<"tfoot">) => <tfoot className={cn("font-medium", className)} {...props} />);
export const TableRow = replaceable("TableRow", ({ className, ...props }: ComponentProps<"tr">) => <tr className={cn("border-b border-border", className)} {...props} />);
export const TableHead = replaceable("TableHead", ({ className, ...props }: ComponentProps<"th">) => <th className={cn("h-10 px-2 text-left align-middle font-medium whitespace-nowrap", className)} {...props} />);
export const TableCell = replaceable("TableCell", ({ className, ...props }: ComponentProps<"td">) => <td className={cn("p-2 align-middle whitespace-nowrap", className)} {...props} />);

export const Popover = replaceable("Popover", controls.Popover);
export const PopoverTrigger = replaceable("PopoverTrigger", controls.PopoverTrigger);
export const PopoverContent = replaceable("PopoverContent", controls.PopoverContent);
export const DropdownMenu = replaceable("DropdownMenu", controls.DropdownMenu);
export const DropdownMenuTrigger = replaceable("DropdownMenuTrigger", controls.DropdownMenuTrigger);
export const DropdownMenuGroup = replaceable("DropdownMenuGroup", controls.DropdownMenuGroup);
export const DropdownMenuContent = replaceable("DropdownMenuContent", controls.DropdownMenuContent);
export const DropdownMenuItem = replaceable("DropdownMenuItem", controls.DropdownMenuItem);
export const DropdownMenuShortcut = replaceable("DropdownMenuShortcut", controls.DropdownMenuShortcut);
export const DropdownMenuLabel = replaceable("DropdownMenuLabel", controls.DropdownMenuLabel);
export const DropdownMenuSeparator = replaceable("DropdownMenuSeparator", controls.DropdownMenuSeparator);
export const Dialog = replaceable("Dialog", controls.Dialog);
export const DialogDescription = replaceable("DialogDescription", controls.DialogDescription);
export const DialogContent = replaceable("DialogContent", controls.DialogContent);
export const DialogTitle = replaceable("DialogTitle", controls.DialogTitle);
export const DialogHeader = replaceable("DialogHeader", controls.DialogHeader);
export const DialogFooter = replaceable("DialogFooter", controls.DialogFooter);
export const Command = replaceable("Command", controls.Command);
export const CommandGroup = replaceable("CommandGroup", controls.CommandGroup);
export const CommandInput = replaceable("CommandInput", controls.CommandInput);
export const CommandEmpty = replaceable("CommandEmpty", controls.CommandEmpty);
export const CommandList = replaceable("CommandList", controls.CommandList);
export const CommandItem = replaceable("CommandItem", controls.CommandItem);
export const CommandSeparator = replaceable("CommandSeparator", controls.CommandSeparator);

/** 단추 · 배지 모양을 class 로 얻는다 — 단추가 아닌 요소(팝오버 트리거 등)를 단추처럼 보이게 할 때. 렌더러가 바꿀 수 있다. */
export function useVariants() {
  const parts = useRenderer().components;
  return { buttonVariants: parts.buttonVariants ?? buttonVariants, badgeVariants: parts.badgeVariants ?? badgeVariants };
}

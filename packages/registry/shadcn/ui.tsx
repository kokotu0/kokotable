'use client';
// shadcn 레지스트리판 화면 부품 — 패키지판(packages/table/ui.tsx)과 이름이 같고, 기본 구현이 앱의 @/components/ui/* 다.
// 렌더러(KokoProvider renderer)가 같은 이름의 부품을 주면 그것이 이긴다.
import { useRenderer, type RendererButtonProps } from "kokotable/renderers/core";
import { replaceable } from "./replaceable";
import { Button as UiButton, buttonVariants } from "@/components/ui/button";
import { Badge as UiBadge, badgeVariants } from "@/components/ui/badge";
import { Input as UiInput } from "@/components/ui/input";
import { Label as UiLabel } from "@/components/ui/label";
import { Skeleton as UiSkeleton } from "@/components/ui/skeleton";
import { Separator as UiSeparator } from "@/components/ui/separator";
import { TableHeader as UiTableHeader, TableBody as UiTableBody, TableFooter as UiTableFooter, TableRow as UiTableRow, TableHead as UiTableHead, TableCell as UiTableCell } from "@/components/ui/table";
import { Popover as UiPopover, PopoverTrigger as UiPopoverTrigger, PopoverContent as UiPopoverContent } from "@/components/ui/popover";
import { DropdownMenu as UiDropdownMenu, DropdownMenuTrigger as UiDropdownMenuTrigger, DropdownMenuGroup as UiDropdownMenuGroup, DropdownMenuContent as UiDropdownMenuContent, DropdownMenuItem as UiDropdownMenuItem, DropdownMenuShortcut as UiDropdownMenuShortcut, DropdownMenuLabel as UiDropdownMenuLabel, DropdownMenuSeparator as UiDropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Dialog as UiDialog, DialogDescription as UiDialogDescription, DialogContent as UiDialogContent, DialogTitle as UiDialogTitle, DialogHeader as UiDialogHeader, DialogFooter as UiDialogFooter } from "@/components/ui/dialog";
import { Command as UiCommand, CommandGroup as UiCommandGroup, CommandInput as UiCommandInput, CommandEmpty as UiCommandEmpty, CommandList as UiCommandList, CommandItem as UiCommandItem, CommandSeparator as UiCommandSeparator } from "@/components/ui/command";

// 기본 부품 Button 은 렌더러에서만 온다 — 앱 `components.Button` 은 정렬 · 메뉴 단추 자리다
export function Button(props: RendererButtonProps) {
  const Part = useRenderer().partButton ?? UiButton;
  return <Part {...props} />;
}
export const Badge = replaceable("Badge", UiBadge);
export const Input = replaceable("Input", UiInput);
export const Label = replaceable("Label", UiLabel);
export const Skeleton = replaceable("Skeleton", UiSkeleton);
export const Separator = replaceable("Separator", UiSeparator);
export const TableHeader = replaceable("TableHeader", UiTableHeader);
export const TableBody = replaceable("TableBody", UiTableBody);
export const TableFooter = replaceable("TableFooter", UiTableFooter);
export const TableRow = replaceable("TableRow", UiTableRow);
export const TableHead = replaceable("TableHead", UiTableHead);
export const TableCell = replaceable("TableCell", UiTableCell);
export const Popover = replaceable("Popover", UiPopover);
export const PopoverTrigger = replaceable("PopoverTrigger", UiPopoverTrigger);
export const PopoverContent = replaceable("PopoverContent", UiPopoverContent);
export const DropdownMenu = replaceable("DropdownMenu", UiDropdownMenu);
export const DropdownMenuTrigger = replaceable("DropdownMenuTrigger", UiDropdownMenuTrigger);
export const DropdownMenuGroup = replaceable("DropdownMenuGroup", UiDropdownMenuGroup);
export const DropdownMenuContent = replaceable("DropdownMenuContent", UiDropdownMenuContent);
export const DropdownMenuItem = replaceable("DropdownMenuItem", UiDropdownMenuItem);
export const DropdownMenuShortcut = replaceable("DropdownMenuShortcut", UiDropdownMenuShortcut);
export const DropdownMenuLabel = replaceable("DropdownMenuLabel", UiDropdownMenuLabel);
export const DropdownMenuSeparator = replaceable("DropdownMenuSeparator", UiDropdownMenuSeparator);
export const Dialog = replaceable("Dialog", UiDialog);
export const DialogDescription = replaceable("DialogDescription", UiDialogDescription);
export const DialogContent = replaceable("DialogContent", UiDialogContent);
export const DialogTitle = replaceable("DialogTitle", UiDialogTitle);
export const DialogHeader = replaceable("DialogHeader", UiDialogHeader);
export const DialogFooter = replaceable("DialogFooter", UiDialogFooter);
export const Command = replaceable("Command", UiCommand);
export const CommandGroup = replaceable("CommandGroup", UiCommandGroup);
export const CommandInput = replaceable("CommandInput", UiCommandInput);
export const CommandEmpty = replaceable("CommandEmpty", UiCommandEmpty);
export const CommandList = replaceable("CommandList", UiCommandList);
export const CommandItem = replaceable("CommandItem", UiCommandItem);
export const CommandSeparator = replaceable("CommandSeparator", UiCommandSeparator);

/** 단추 · 배지 모양을 class 로 얻는다 — 렌더러가 바꿀 수 있다. */
export function useVariants() {
  const parts = useRenderer().components;
  return { buttonVariants: parts.buttonVariants ?? buttonVariants, badgeVariants: parts.badgeVariants ?? badgeVariants };
}

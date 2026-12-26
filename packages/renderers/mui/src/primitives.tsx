'use client';
import type { ComponentProps } from "react";
import { Button as MaterialButton, Divider, MenuItem, Select, Skeleton as MaterialSkeleton, styled } from "@mui/material";
import { cn, badgeVariants, type ButtonProps, type BadgeProps } from "../../core/src/elements/controls";
import { nativeTable } from "../../core/src/elements/table";
import type { SingleSelectProps } from "../../../table/kit";
import { palette, roleColors, themeTokens } from "./palette";

export const KitBoundary = styled("div")(({ theme }) => ({ display: "contents", ...roleColors(theme) }));

export function SingleSelect({ triggerProps, menuStyle, menuClassName, value, items, onValueChange, label, className, style, disabled }: SingleSelectProps) {
  return (
    <Select
      {...triggerProps}
      // 편집 창(Radix)은 창 밖의 누르기를 막는다. 목록은 창 밖(body)에 그려지므로 스스로 받는다
      MenuProps={{ style: { pointerEvents: "auto" }, slotProps: { paper: { style: menuStyle, className: menuClassName } } }}
      size="small" displayEmpty inputProps={{ "aria-label": label, ...triggerProps }} value={value} disabled={disabled}
      className={className} style={style} onChange={event => onValueChange(event.target.value)}
      sx={{ minWidth: 0, width: "100%", fontSize: "inherit", "& .MuiSelect-select": { py: 0.75, pl: 1 } }}
    >
      {items.map(item => (
        <MenuItem key={item.value} value={item.value} disabled={item.disabled}>{item.label}</MenuItem>
      ))}
    </Select>
  );
}


export function Button({ size, variant, color: nativeColor, ...props }: ButtonProps) {
  return <MaterialButton
    {...props}
    variant={variant === "outline" ? "outlined" : variant === "ghost" ? "text" : "contained"}
    color={variant === "destructive" ? "error" : "primary"}
    size={size === "default" ? "medium" : "small"}
    sx={{
      ...(size === "icon" ? { minWidth: 32, padding: 0.5 } : {}),
      textTransform: "none", gap: 0.75, color: nativeColor,
    }}
  />;
}

export function Badge({ variant, className, ...props }: BadgeProps) {
  return <span className={badgeVariants({ variant, className })} {...props} />;
}

// 모양은 class 로 적고 Emotion 은 테마 변수만 깐다. Emotion 의 스타일은 층(@layer) 밖이라, 모양까지 맡기면 부르는 쪽이 준 유틸리티(`pl-8`)를 늘 이긴다.
// 대화상자처럼 표 밖(body)에 그려지는 입력칸도 앱 테마를 따르도록 변수를 직접 깐다
const InputRoot = styled("input")(({ theme }) => themeTokens(theme));
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <InputRoot className={cn(palette.field, className)} {...props} />;
}
export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium", className)} {...props} />;
}
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <MaterialSkeleton component="div" variant="rounded" className={cn("w-full", className)} {...props} />;
}
export function Separator() { return <Divider />; }

const table = nativeTable(palette);
export const { TableHeader, TableBody, TableRow, TableCell } = table;

export function TableFooter({ className, ...props }: ComponentProps<"tfoot">) {
  return <table.TableFooter className={cn("font-semibold", className)} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <table.TableHead className={cn("bg-background px-(--koko-header-px) py-(--koko-field-py) text-(--primary)", className)} {...props} />;
}

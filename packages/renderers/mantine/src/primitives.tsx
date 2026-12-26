'use client';
import { useContext, type ComponentProps, type ReactNode } from "react";
import {
  Badge as MantineBadge, Button as MantineButton, Divider, Input as MantineInput,
  MantineContext, MantineProvider, Select, Skeleton as MantineSkeleton,
} from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";
import { cn, type ButtonProps, type BadgeProps } from "../../core/src/elements/controls";
import { nativeTable } from "../../core/src/elements/table";
import type { SingleSelectProps } from "../../../table/kit";
import { palette, roleColors, tableScheme } from "./palette";

// 표 없이 필터나 메뉴만 가져온 앱에서도 상위 테마를 유지한다.
function EnsureProvider({ children }: { children: ReactNode }) {
  return useContext(MantineContext) ? <>{children}</> : <MantineProvider>{children}</MantineProvider>;
}

export const KitBoundary = Object.assign(function KitBoundary({ children }: { children: ReactNode }) {
  return <EnsureProvider><div className={tableScheme} style={{ display: "contents", ...roleColors }}>{children}</div></EnsureProvider>;
}, { kokoPortal: true });

export function SingleSelect({ triggerProps, menuStyle, menuClassName, value, items, onValueChange, label, className, style, disabled, searchable }: SingleSelectProps) {
  return (
    <EnsureProvider>
      <Select
        aria-label={label} value={value} data={[...items]} disabled={disabled} allowDeselect={false} {...triggerProps}
        size={searchable ? "sm" : "xs"} radius="md" variant="filled" searchable={searchable}
        // 편집 창(Radix)은 창 밖의 누르기를 막는다. 목록은 창 밖(body)에 그려지므로 스스로 받는다
        classNames={{ dropdown: menuClassName }} styles={{ dropdown: { ...menuStyle, pointerEvents: "auto" } }}
        comboboxProps={{ position: "bottom-start", shadow: "md" }}
        className={cn("min-w-0 w-full", className)} style={style}
        onChange={next => { if (next !== null) onValueChange(next); }}
      />
    </EnsureProvider>
  );
}


export function Button({ variant, size, className, ...props }: ButtonProps) {
  // Mantine 단추는 넘친 것을 자른다 — 아이콘 단추에는 자를 글이 없으니 풀어 손가락이 닿는 자리(touch.css)를 살린다
  const appearance = variant === "ghost" ? "subtle" : variant === "outline" ? "outline" : "filled";
  return (
    <EnsureProvider>
      <MantineButton radius="md" type="button" variant={appearance} color={variant === "destructive" ? "red" : undefined}
        size={size === "sm" ? "xs" : "sm"} className={cn("shrink-0", size === "icon" && "w-9 overflow-visible! px-0!", className)} classNames={{ label: "gap-1.5" }}
        {...props} />
    </EnsureProvider>
  );
}

export function Badge({ variant, ...props }: BadgeProps) {
  const appearance = variant === "secondary" ? "light" : variant === "outline" ? "outline" : "filled";
  return <EnsureProvider><MantineBadge component="span" variant={appearance} tt="none" {...props} /></EnsureProvider>;
}

export function Input({ className, size, style, ...props }: ComponentProps<"input">) {
  return (
    <EnsureProvider>
      <MantineInput variant="filled" radius="md" size="sm" inputSize={size?.toString()} classNames={{ wrapper: "min-w-0 w-full", input: cn("placeholder:text-muted-foreground", className) }}
        styles={{ input: style }} attributes={{ input: { "aria-invalid": props["aria-invalid"], "aria-describedby": props["aria-describedby"] } }} {...props} />
    </EnsureProvider>
  );
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium", palette.label, className)} {...props} />;
}

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  const reducedMotion = useReducedMotion();
  return <EnsureProvider><MantineSkeleton aria-hidden="true" animate={!reducedMotion} className={className} {...props} /></EnsureProvider>;
}

export function Separator() {
  return <EnsureProvider><Divider /></EnsureProvider>;
}

const table = nativeTable(palette);
export const { TableHeader, TableBody, TableFooter, TableRow } = table;

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <table.TableHead className={cn("h-9 bg-(--mantine-color-body) font-bold", className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <table.TableCell className={cn("first:rounded-s-(--mantine-radius-md) last:rounded-e-(--mantine-radius-md)", className)} {...props} />;
}

import type { ComponentProps } from "react";

// 옛 new-york 판에도 있는 크기만 — xs · icon-sm 은 최근 판에만 있다
export type ButtonVariant = "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
export type ButtonSize = "default" | "sm" | "lg" | "icon";

export function buttonVariants(_options?: { variant?: ButtonVariant | null; size?: ButtonSize | null; className?: string }): string {
  return "";
}

export function Button(_props: Omit<ComponentProps<"button">, "asChild"> & { variant?: ButtonVariant; size?: ButtonSize; asChild?: never; render?: never }) {
  return null;
}

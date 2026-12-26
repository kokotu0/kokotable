'use client';
import type { ComponentProps, ReactNode } from "react";
import { Label as LabelPrimitive, Separator as SeparatorPrimitive } from "radix-ui";
import { cn, badgeVariants, type ButtonProps, type BadgeProps } from "../../core/src/elements/controls";
import { colors, button } from "./palette";
export function buttonVariants({ size, variant, className }: Pick<ButtonProps, "size" | "variant" | "className"> = {}) {
  return cn(button({ size, variant }), className);
}


export const KitBoundary = Object.assign(function KitBoundary({ children }: { children: ReactNode }) {
  return <div style={{ display: "contents", ...colors }}>{children}</div>;
}, { kokoPortal: true });

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return <button type="button" data-slot="button" className={buttonVariants({ variant, size, className })} {...props} />;
}
export function Badge({ variant, className, ...props }: BadgeProps) {
  return <span data-slot="badge" className={badgeVariants({ variant, className })} {...props} />;
}
export const Label = LabelPrimitive.Root;
export function Separator() {
  return <SeparatorPrimitive.Root className="h-px w-full shrink-0 bg-border" />;
}

export function Input({ className, type, ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type} data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />;
}

export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("[&_tr]:border-b", className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableFooter({ className, ...props }: ComponentProps<"tfoot">) {
  return <tfoot data-slot="table-footer" className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn("border-b border-border transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted", className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn("h-10 bg-[var(--muted,light-dark(#fafafa,#212121))] px-2 text-left align-middle font-medium whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0", className)}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn("p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0", className)}
      {...props}
    />
  );
}

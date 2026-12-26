'use client';
import { useId, type ComponentProps, type ReactNode } from "react";
import { RendererBoundary } from "kokotable/renderers/core";
import type { SingleSelectProps } from "../../../table/kit";
import { CheckIcon, ChevronDownIcon } from "../../../table/icons";
import { DropdownMenu as Menu } from "radix-ui";
import { cn, buttonVariants as baseButton, badgeVariants, type ButtonProps, type BadgeProps } from "../../core/src/elements/controls";
import { nativeTable } from "../../core/src/elements/table";
import { colors, palette } from "./palette";

export function SingleSelect({ triggerProps, menuStyle, menuClassName, value, items, onValueChange, label, className, style, disabled }: SingleSelectProps) {
  const selectionId = useId();
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label} aria-describedby={selectionId} disabled={disabled} style={style} {...triggerProps}
        className={cn("inline-flex h-8 min-w-0 items-center justify-between gap-2 rounded-sm border border-input bg-background px-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", className)}
      >
        <span id={selectionId} className="truncate">{items.find(item => item.value === value)?.label}</span>
        <ChevronDownIcon />
      </Menu.Trigger>
      <Menu.Portal>
        <div className="koko-portal" data-koko-portal="">
          <RendererBoundary portal>
            <Menu.Content
              align="start" sideOffset={4} collisionPadding={8}
              style={menuStyle} className={cn("z-[1600] max-h-(--radix-dropdown-menu-content-available-height) min-w-[max(8rem,var(--radix-dropdown-menu-trigger-width))] overflow-auto rounded-sm border border-[color-mix(in_oklab,var(--koko-primary,var(--primary,#4338ca))_45%,transparent)] bg-popover p-1 text-sm text-popover-foreground shadow-lg", menuClassName)}
            >
              <Menu.RadioGroup value={value} onValueChange={onValueChange}>
                {items.map(item => (
                  <Menu.RadioItem
                    key={item.value} value={item.value} disabled={item.disabled} textValue={item.label}
                    className="flex cursor-default items-center justify-between gap-3 px-2 py-1.5 outline-none select-none data-[state=checked]:font-semibold data-disabled:opacity-50 data-highlighted:bg-[color-mix(in_oklab,var(--koko-primary,var(--primary,#4338ca))_15%,transparent)]"
                  >
                    {item.label}<Menu.ItemIndicator><CheckIcon /></Menu.ItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </RendererBoundary>
        </div>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function buttonVariants({ size, variant, className }: Pick<ButtonProps, "size" | "variant" | "className"> = {}) {
  return cn(
    baseButton({ size, variant }),
    "rounded-sm",
    size !== "icon" && "h-8 px-2.5",
    (!variant || variant === "default") && palette.action,
    variant === "outline" && palette.outline,
    variant === "ghost" && "hover:bg-[color-mix(in_oklab,var(--koko-primary,var(--primary,#4338ca))_15%,transparent)] hover:text-inherit",
    className,
  );
}


export function KitBoundary({ children }: { children: ReactNode }) {
  return <div style={{ display: "contents", ...colors }}>{children}</div>;
}

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return <button type="button" className={buttonVariants({ variant, size, className })} {...props} />;
}

export function Badge({ variant, className, ...props }: BadgeProps) {
  return <span className={badgeVariants({ variant, className })} {...props} />;
}

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn("h-8 w-full min-w-0 rounded-sm border px-2 text-sm outline-none disabled:opacity-50", palette.field, className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium", className)} {...props} />;
}

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div aria-hidden="true" className={cn("rounded bg-muted motion-safe:animate-pulse", className)} {...props} />;
}

export function Separator() {
  return <div role="separator" className="h-px shrink-0 bg-border" />;
}

const native = nativeTable(palette);
export const { TableHeader, TableBody, TableFooter, TableRow } = native;
export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <native.TableHead className={cn(palette.heading, palette.grid, className)} {...props} />;
}
export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <native.TableCell className={cn(palette.grid, "first:font-mono first:text-xs", className)} {...props} />;
}

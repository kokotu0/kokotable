'use client';
import type { ComponentProps } from "react";
import { Button as MaterialButton, Divider, MenuItem, Select, Skeleton as MaterialSkeleton, styled } from "@mui/material";
import { cn, badgeVariants, type ButtonProps, type BadgeProps } from "../../core/src/elements/controls";
import type { SingleSelectProps } from "../../core/src/view/kit";
import { palette, roleColors } from "./palette";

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

export const Input = styled("input")(({ theme }) => ({
  border: "1px solid", borderRadius: theme.shape.borderRadius, padding: theme.spacing(0.75, 1),
  font: "inherit", backgroundColor: "transparent", width: "100%", minWidth: 0, ...palette(theme),
  "&:focus-visible": { outline: "2px solid var(--primary)", outlineOffset: -2 },
}));
export const Label = styled("label")({ fontWeight: 500 });
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <MaterialSkeleton component="div" variant="rounded" className={cn("w-full", className)} {...props} />;
}
export function Separator() { return <Divider />; }
export const TableHeader = styled("thead")(({ theme }) => ({ backgroundColor: (theme.vars ?? theme).palette.background.paper }));
export const TableBody = styled("tbody")(({ theme }) => {
  const colors = (theme.vars ?? theme).palette;
  return { "--koko-panel-default": colors.background.default, "--koko-panel-paper": colors.background.paper };
});
export const TableFooter = styled("tfoot")({ fontWeight: 600 });
export const TableRow = styled("tr")(({ theme }) => ({ borderBottom: "1px solid", ...palette(theme) }));
export const TableHead = styled("th")(({ theme }) => {
  const colors = (theme.vars ?? theme).palette;
  return {
    height: 40, padding: theme.spacing(0.75, 1.25), whiteSpace: "nowrap", textAlign: "left",
    backgroundColor: colors.background.paper, color: colors.primary.main, fontWeight: 600,
  };
});
export const TableCell = styled("td")({ padding: 8, whiteSpace: "nowrap" });

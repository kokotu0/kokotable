'use client';
import type { ComponentProps } from "react";
import { Button as MaterialButton, Divider, GlobalStyles, MenuItem, Select, Skeleton as MaterialSkeleton, styled } from "@mui/material";
import { cn, badgeVariants, type ButtonProps, type BadgeProps } from "../../core/src/elements/controls";
import type { SingleSelectProps } from "../../../table/kit";
import { pageScheme, palette, roleColors, tableScheme } from "./palette";

const Surface = styled("div")(({ theme }) => ({ display: "contents", ...roleColors(theme), ...tableScheme(theme) }));
export const KitBoundary = Object.assign(function KitBoundary(props: ComponentProps<"div">) { return <><GlobalStyles styles={pageScheme} /><Surface {...props} /></>; }, { kokoPortal: true });

export function SingleSelect({ triggerProps, menuStyle, menuClassName, value, items, onValueChange, label, className, style, disabled }: SingleSelectProps) {
  return (
    <Select
      {...triggerProps}
      // 편집 창(Radix)은 창 밖의 누르기를 막는다. 목록은 창 밖(body)에 그려지므로 스스로 받는다
      MenuProps={{ style: { pointerEvents: "auto" }, slotProps: { paper: { style: menuStyle, className: menuClassName } } }}
      size="small" displayEmpty inputProps={{ "aria-label": label, ...triggerProps }} value={value} disabled={disabled}
      className={className} style={style} onChange={event => onValueChange(event.target.value)}
      sx={{
        minWidth: 0, width: "100%", fontSize: "inherit", "& .MuiSelect-select": { py: 0.75, pl: 1 },
        // 테두리는 안쪽 fieldset 이 그린다 — 필터 모양(variant)이 바깥에 거는 선과 겹치지 않게 하고, 밑줄 모양은 fieldset 에 옮긴다
        border: 0, ".koko-standard &": { borderRadius: 0, "& > fieldset": { borderWidth: "0 0 1px", borderRadius: 0 } },
      }}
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
  // Emotion 의 스타일은 층(@layer) 밖이라 표가 준 유틸리티를 이긴다 — 아이콘과 단추가 놓인 자리와 필터 모양(variant)은 여기서 다시 받는다
  "&.pl-8": { paddingLeft: "2rem" }, "&.pr-8": { paddingRight: "2rem" }, "&.pr-14": { paddingRight: "3.5rem" },
  ".koko-standard &": { borderWidth: "0 0 1px", borderRadius: 0 },
  ".koko-filled &": { backgroundColor: "var(--muted)" },
}));
export const Label = styled("label")({ fontWeight: 500 });
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <MaterialSkeleton component="div" variant="rounded" className={cn("w-full", className)} {...props} />;
}
export function Separator() { return <Divider />; }
const Head = styled("thead")(({ theme }) => ({ backgroundColor: (theme.vars ?? theme).palette.background.paper }));
// 경계(KitBoundary) 없이 `TableRoot` 로 짠 화면에도 밝기를 알린다
export function TableHeader(props: ComponentProps<"thead">) { return <><GlobalStyles styles={pageScheme} /><Head {...props} /></>; }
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

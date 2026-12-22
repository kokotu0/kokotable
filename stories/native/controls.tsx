import {
  Children, cloneElement, createContext, createElement, isValidElement, useContext, useEffect, useRef,
  type ChangeEventHandler, type ComponentProps, type CSSProperties, type MouseEvent,
  type PropsWithChildren, type ReactNode,
} from "react";
import "./controls.css";

type Sx = Record<string, unknown>;
type Surface = PropsWithChildren<{ sx?: Sx; variant?: string; color?: string; size?: string }>;
const palette: Record<string, string> = {
  default: "inherit", primary: "light-dark(#1d4ed8,#93c5fd)", secondary: "light-dark(#6d28d9,#c4b5fd)",
  info: "light-dark(#075985,#7dd3fc)", error: "light-dark(#991b1b,#fca5a5)",
  warning: "light-dark(#854d0e,#fde68a)", success: "light-dark(#166534,#86efac)",
  "text.primary": "CanvasText", "text.secondary": "light-dark(#526072,#cbd5e1)",
  "text.disabled": "GrayText", "background.paper": "Canvas", "background.default": "Canvas",
  "action.hover": "light-dark(#f1f5f9,#293241)", "action.selected": "light-dark(#dbeafe,#1e3a8a)",
  "warning.50": "light-dark(#fff7ed,#442b10)", divider: "light-dark(#d1d5db,#475569)",
};
function color(value = "inherit") {
  return palette[value.replace(/\.main$/, "")] ?? value;
}

const spacing: Record<string, string> = {
  p: "padding", px: "paddingInline", py: "paddingBlock", pl: "paddingLeft", pr: "paddingRight",
  pt: "paddingTop", pb: "paddingBottom", m: "margin", mx: "marginInline", my: "marginBlock",
  mt: "marginTop", mb: "marginBottom", ml: "marginLeft", mr: "marginRight", gap: "gap",
};
function style(sx: Sx = {}): CSSProperties {
  const css: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(sx)) {
    if (key === "width" && typeof value === "object" && value && "lg" in value) {
      css.width = "var(--story-width, 100%)";
      css["--story-large"] = value.lg + "px";
    }
    if (typeof value !== "string" && typeof value !== "number") continue;
    if (typeof value === "number" && spacing[key]) css[spacing[key]] = value * 8;
    else if (key === "borderRadius" && typeof value === "number") css[key] = value * 4;
    else if (/^border(Top|Right|Bottom|Left)?$/.test(key) && typeof value === "number") css[key] = value + "px solid " + palette.divider;
    else css[spacing[key] ?? (key === "bgcolor" ? "backgroundColor" : key)] = typeof value === "string" ? color(value) : value;
  }
  return css;
}
type BoxProps = ComponentProps<"div"> & { sx?: Sx; component?: string; type?: string; disabled?: boolean };
export function Box({ component = "div", sx, ...props }: BoxProps) {
  return createElement(component, { ...props, className: "story-box", style: style(sx) });
}
export function Stack({ children, spacing = 0, sx, direction = "column", alignItems, justifyContent, flexWrap, onClick }: Surface & {
  onClick?: () => void;
  spacing?: number; direction?: "column" | "row" | Record<string, string>;
  alignItems?: string; justifyContent?: string; flexWrap?: CSSProperties["flexWrap"];
}) {
  const breakpoint = typeof direction === "object" ? Object.keys(direction).find(k => k !== "xs") : undefined;
  const action = onClick ? {
    role: "button", tabIndex: 0, onClick,
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClick();
      }
    },
  } : {};
  return <div {...action} className="story-stack" data-breakpoint={breakpoint} style={{
    display: "flex", minWidth: 0, flexDirection: typeof direction === "string" ? direction : undefined,
    gap: 8 * spacing, alignItems, justifyContent, flexWrap, ...style(sx),
  }}>{children}</div>;
}
export function Typography({ component = "div", children, color: tone, variant = "body1", gutterBottom, sx, align }: Surface & {
  component?: string; gutterBottom?: boolean; align?: CSSProperties["textAlign"];
}) {
  return createElement(component, { style: {
    color: color(tone), fontSize: variant === "caption" ? 12 : variant.startsWith("h") ? 20 : 14,
    fontWeight: /^(subtitle|h)/.test(variant) ? 600 : undefined, textAlign: align,
    marginBottom: gutterBottom ? 6 : undefined, ...style(sx),
  } }, children);
}
export function Paper({ children, sx, elevation = 1, variant }: Surface & { elevation?: number }) {
  return <div style={{ borderRadius: 6, background: "Canvas", color: "CanvasText",
    border: variant === "outlined" ? "1px solid " + palette.divider : undefined,
    boxShadow: elevation && !variant ? "0 1px " + 2 * elevation + "px #0003" : undefined, ...style(sx) }}>{children}</div>;
}
export const Card = Paper;
export const CardContent = Box;
export function Divider({ sx, orientation, flexItem }: Surface & { orientation?: string; flexItem?: boolean }) {
  const vertical = orientation === "vertical";
  return <hr style={{ background: palette.divider, border: 0, margin: 0, width: vertical ? 1 : "100%",
    height: vertical ? "auto" : 1, alignSelf: flexItem ? "stretch" : undefined, ...style(sx) }} />;
}
export function Alert({ severity, sx, children, action, variant }: Surface & { severity?: string; action?: ReactNode }) {
  return <div role="alert" style={{ padding: 12, borderRadius: 6, color: color(severity),
    border: variant === "outlined" ? "1px solid" : undefined, background: "color-mix(in srgb,currentColor 7%,Canvas)",
    ...style(sx) }}>{children}{action}</div>;
}
export const AlertTitle = ({ children, sx }: Surface) => <strong style={style(sx)}>{children}</strong>;
export function Button({ startIcon, color: tone, size, variant, sx, children, ...props }: Surface & ComponentProps<"button"> & { startIcon?: ReactNode }) {
  return <button type="button" {...props} className="story-button" style={{
    color: variant === "contained" ? "white" : color(tone ?? "primary"),
    background: variant === "contained" ? "#1d4ed8" : undefined,
    borderColor: variant === "outlined" ? "currentColor" : "transparent",
    padding: size === "small" ? "4px 8px" : "6px 12px", ...style(sx),
  }}>{startIcon}{children}</button>;
}
export const IconButton = Button;
export function Chip({ label, icon, color: tone, variant, size, sx, onClick }: Surface & {
  label: ReactNode; icon?: ReactNode; onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "span";
  return <Tag onClick={onClick} className="story-chip" style={{ color: color(tone),
    background: variant === "outlined" ? undefined : "color-mix(in srgb,currentColor 9%,transparent)",
    fontSize: size === "small" ? 12 : 14, ...style(sx) }}>{icon}{label}</Tag>;
}
export function Checkbox({ size, ...props }: Omit<ComponentProps<"input">, "size"> & { size?: string }) {
  return <input type="checkbox" style={{ width: size === "small" ? 16 : 18 }} {...props} />;
}
export const Switch = (props: ComponentProps<typeof Checkbox>) => <Checkbox role="switch" {...props} />;
export function FormControlLabel({ control, label, sx }: Surface & { control: ReactNode; label: ReactNode }) {
  return <label style={{ display: "inline-flex", alignItems: "center", gap: 6, ...style(sx) }}>{control}{label}</label>;
}

export function TextField({ children, value, label, type, placeholder, select, slotProps, fullWidth, disabled, onChange, sx, color: tone }: Surface & {
  value: unknown; label?: string; type?: string; placeholder?: string; select?: boolean; fullWidth?: boolean;
  disabled?: boolean; onChange?: ChangeEventHandler<HTMLInputElement | HTMLSelectElement>;
  slotProps?: { select?: { inputProps: ComponentProps<"select"> }; input?: { readOnly?: boolean; startAdornment?: ReactNode; sx?: Sx } };
}) {
  const input = slotProps?.input;
  const props = { disabled, onChange, value: String(value ?? ""), style: { ...style(sx?.["& input"] as Sx), ...style(input?.sx) } };
  return <label className="story-field" style={{ width: fullWidth ? "100%" : undefined, color: color(tone), ...style(sx) }}>
    {label}<span>{input?.startAdornment}{select
      ? <select {...props} {...slotProps?.select?.inputProps}>{children}</select>
      : <input {...props} type={type} placeholder={placeholder} readOnly={input?.readOnly} />}</span>
  </label>;
}
export const MenuItem = "option";
type ToggleProps<T> = PropsWithChildren<{ value: T; selected?: boolean; onClick?: (event: MouseEvent<HTMLButtonElement>) => void }>;
export function ToggleButton<T>({ children, selected, onClick }: ToggleProps<T>) {
  return <button type="button" className="story-button" aria-pressed={selected} onClick={onClick}>{children}</button>;
}
export function ToggleButtonGroup<T>({ children, value, onChange, sx }: Surface & {
  exclusive: true; value: T; onChange: (event: MouseEvent<HTMLButtonElement>, value: T | null) => void;
}) {
  return <div role="group" style={style(sx)}>{Children.map(children, child => {
    if (!isValidElement<ToggleProps<T>>(child)) return child;
    const selected = child.props.value === value;
    return cloneElement(child, { selected, onClick: event => onChange(event, selected ? null : child.props.value) });
  })}</div>;
}

export function Dialog({ children, open, onClose, maxWidth, fullWidth }: PropsWithChildren<{
  open: boolean; onClose: () => void; maxWidth: string; fullWidth?: boolean;
}>) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    el.showModal();
    return () => el.close();
  }, [open]);
  return <dialog ref={ref} className="story-dialog" onCancel={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    style={{ width: fullWidth ? "calc(100% - 32px)" : undefined, maxWidth: maxWidth === "xs" ? 440 : 900 }}>
    <div>{children}</div>
  </dialog>;
}
export const DialogTitle = "h2";
export const DialogActions = ({ children }: PropsWithChildren) =>
  <Stack direction="row" justifyContent="flex-end" spacing={1}>{children}</Stack>;
export const DialogContent = ({ children, dividers }: PropsWithChildren<{ dividers?: boolean }>) =>
  <div style={{ paddingBlock: 12, borderBlock: dividers ? "1px solid " + palette.divider : undefined }}>{children}</div>;
export function Snackbar({ open, autoHideDuration, message, onClose }: {
  open: boolean; autoHideDuration: number; message: ReactNode; onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(onClose, autoHideDuration);
    return () => clearTimeout(id);
  }, [open, autoHideDuration, message, onClose]);
  return open ? <div role="status" className="story-toast">{message}</div> : null;
}
export const Tooltip = ({ children, title }: PropsWithChildren<{ title: string }>) => <span title={title}>{children}</span>;
export const Skeleton = ({ height }: Surface & { height: number }) => <div className="story-skeleton" style={{ height }} />;
export const LinearProgress = ({ value, sx }: Surface & { value: number }) =>
  <progress max={100} value={value} style={style(sx)} />;
export const CircularProgress = ({ size, color: tone }: { size: number; color?: string }) =>
  <span role="progressbar" className="story-spinner" style={{ width: size, height: size, color: color(tone) }} />;
const InHeader = createContext(false);
export const Table = ({ children, stickyHeader }: Surface & { stickyHeader?: boolean }) =>
  <table className="story-data" data-sticky={stickyHeader}>{children}</table>;
export const TableHead = ({ children }: PropsWithChildren) =>
  <thead><InHeader.Provider value={true}>{children}</InHeader.Provider></thead>;
export const TableBody = "tbody";
export const TableRow = "tr";
export const TableCell = ({ sx, ...props }: ComponentProps<"td"> & { sx?: Sx }) => {
  const Cell = useContext(InHeader) ? "th" : "td";
  return <Cell style={style(sx)} {...props} />;
};
export const TableContainer = ({ children, sx }: Surface) => <div style={{ overflowX: "auto", ...style(sx) }}>{children}</div>;

export const darkExample = '<div className="dark" style={{ colorScheme: "dark" }}>';
export function DarkPanel({ children }: PropsWithChildren) {
  return <div className="dark story-dark" data-mantine-color-scheme="dark" style={{ colorScheme: "dark" }}>{children}</div>;
}

function glyph(symbol: string) {
  return function Icon({ fontSize, sx }: { fontSize?: string; sx?: Sx }) {
    return <span aria-hidden="true" style={{ fontSize: fontSize === "small" ? 16 : 18, ...style(sx) }}>{symbol}</span>;
  };
}
export const AccountTreeIcon = glyph("⑃");
export const AddIcon = glyph("+");
export const AutoAwesomeIcon = glyph("✦");
export const CloseIcon = glyph("×");
export const ContentCopyIcon = glyph("⧉");
export const DeleteIcon = glyph("⌫");
export const DownloadIcon = glyph("⤓");
export const EditIcon = glyph("✎");
export const FunctionsIcon = glyph("Σ");
export const InboxIcon = glyph("📥");
export const InfoOutlinedIcon = glyph("ⓘ");
export const LockIcon = glyph("🔒");
export const NorthIcon = glyph("↑");
export const NotificationsIcon = glyph("🔔");
export const RedoIcon = glyph("↷");
export const SaveIcon = glyph("💾");
export const SouthIcon = glyph("↓");
export const SwapHorizIcon = glyph("⇄");
export const TuneIcon = glyph("⚙");
export const UndoIcon = glyph("↶");

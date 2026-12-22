import { cva } from "class-variance-authority";

export const button = cva(
  "inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        outline: "border-border bg-background hover:bg-muted aria-expanded:bg-muted",
        ghost: "hover:bg-muted aria-expanded:bg-muted",
        destructive: "bg-destructive/10 text-destructive hover:bg-destructive/20",
      },
      size: { default: "h-8 gap-1.5 px-2.5", sm: "h-7 gap-1 px-2 text-xs", icon: "size-8" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export const colors = {
  "--koko-primary": "var(--primary, var(--foreground, light-dark(#171717, #fafafa)))",
  "--koko-warning": "var(--warning, light-dark(#92400e, #fcd34d))",
  "--koko-info": "var(--info, light-dark(#075985, #7dd3fc))",
  "--koko-success": "var(--success, light-dark(#065f46, #6ee7b7))",
  "--koko-error": "var(--error, var(--destructive, light-dark(#b91c1c, #fca5a5)))",
};

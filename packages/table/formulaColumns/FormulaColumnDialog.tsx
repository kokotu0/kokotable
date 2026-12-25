'use client';
import { replaceable } from "../replaceable";
import { Button, Input, Label, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, useVariants } from "../ui";
import { cn } from "../../renderers/core/src/elements/controls";
import {
  useVirtualColumnDialog,
  type ExpressionValidation,
  type VirtualColumn,
  type VirtualColumnField,
  type VirtualColumnInput,
  type VirtualColumnType,
} from "kokotable/renderers/core";
import { XIcon } from "../icons";

// ── 만들기 · 고치기 창 ──

/** `FormulaColumnDialog` 의 props — 열고 닫기, 저장(검사 실패를 돌려주면 창을 닫지 않는다), 고칠 열, 수식에 쓸 필드. */
export interface FormulaColumnDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (column: VirtualColumnInput) => ExpressionValidation | { ok: true; slotKey: string } | void;
  initialValues?: VirtualColumn;
  fields: ReadonlyArray<VirtualColumnField>;
  validate?: (column: VirtualColumnInput) => ExpressionValidation;
}

/** 식 칩 · 연산자 · 필드로 식 열을 만든다 — 식 검사와 미리보기는 훅이 한다. */
export const FormulaColumnDialog = replaceable("FormulaColumnDialog", function FormulaColumnDialog({ open, onClose, onSubmit, initialValues, fields, validate }: FormulaColumnDialogProps) {
  const { badgeVariants, buttonVariants } = useVariants();
  const d = useVirtualColumnDialog({ open, onClose, onSubmit, initialValues, fields, validate });
  const ui = d.labels;
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{d.title}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="koko-virtual-column-name">{ui.name}</Label>
            <Input
              id="koko-virtual-column-name"
              autoFocus
              aria-label={ui.nameInput}
              placeholder={ui.namePlaceholder}
              value={d.name}
              onChange={(event) => d.setName(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-muted-foreground">{ui.formula}</span>
            <div
              onClick={d.focusInput}
              className={cn(
                "flex min-h-10 cursor-text flex-wrap items-center gap-1 rounded-md border px-2 py-1.5",
                d.error ? "border-destructive" : "focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
              )}
            >
              {d.segments.map((segment, index) => (segment.type === "field" ? (
                <span key={index} className={badgeVariants({ variant: "outline", className: "gap-1 border-primary/50 text-primary" })}>
                  {segment.header}
                  <button
                    type="button" aria-label={`${ui.close} ${segment.header}`}
                    onClick={(event) => { event.stopPropagation(); d.removeSegment(index); }}
                    className="-mr-1 inline-flex size-6 items-center justify-center rounded-sm hover:bg-muted"
                  >
                    <XIcon size={12} />
                  </button>
                </span>
              ) : (
                <span key={index} className="font-mono text-sm font-semibold whitespace-pre text-muted-foreground">{segment.value}</span>
              )))}
              <input
                ref={d.inputRef}
                aria-label={ui.formulaInput}
                value={d.textInput}
                onChange={(event) => d.setTextInput(event.target.value)}
                onKeyDown={d.onInputKeyDown}
                placeholder={d.segments.length === 0 ? ui.formulaPlaceholder : ""}
                className="min-w-20 flex-1 border-0 bg-transparent p-0 font-mono text-sm outline-none"
              />
            </div>
            <p className="text-xs text-muted-foreground">{d.hint}</p>
            {d.preview && (
              <div className="rounded-md border bg-muted/50 px-3 py-1.5">
                <p className="text-xs text-muted-foreground">{ui.preview}</p>
                <p className="text-sm font-medium" data-testid="virtual-column-preview">= {d.preview}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-muted-foreground">{ui.operators}</span>
            <div className="flex gap-1">
              {d.operators.map((op) => (
                <button
                  key={op.label} type="button" title={op.tooltip} aria-label={op.ariaLabel}
                  onClick={() => d.addOperator(op.value)}
                  className={buttonVariants({ variant: "outline", size: "sm", className: "min-w-9 font-mono text-base font-bold" })}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>

          {fields.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-muted-foreground">{ui.fields}</span>
              <div className="flex flex-wrap gap-1">
                {fields.map((field) => (
                  <button
                    key={field.key} type="button" data-testid={`virtual-field-${field.key}`}
                    onClick={() => d.addField(field)}
                    className={badgeVariants({ variant: "outline", className: "cursor-pointer hover:border-primary" })}
                  >
                    {field.header}
                  </button>
                ))}
              </div>
            </div>
          )}

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{ui.resultType}</legend>
            <div className="flex flex-wrap gap-4">
              {d.typeOptions.map((option) => (
                <label key={option.value} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="radio" name="koko-virtual-column-type" value={option.value}
                    checked={d.type === option.value}
                    onChange={() => d.setType(option.value as VirtualColumnType)}
                    className="accent-primary"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          {d.error && (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {d.error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{ui.cancel}</Button>
          <Button onClick={d.submit} disabled={!d.canSubmit}>{d.submitLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
});

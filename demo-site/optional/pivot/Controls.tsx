import { useState, type ReactNode } from "react";
import { Button, IconButton, Menu, MenuItem, Select, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import Add from "@mui/icons-material/Add";
import Close from "@mui/icons-material/Close";
import DragIndicator from "@mui/icons-material/DragIndicator";
import SwapHoriz from "@mui/icons-material/SwapHoriz";
import { reorderList } from "kokotable/renderers/core";

function Pick<T extends string>({ name, value, options, label, change }: {
  name: string; value: T; options: T[]; label?: (value: T) => string; change: (value: T) => void;
}) {
  return (
    <Select native size="small" inputProps={{ "aria-label": name }} value={value}
      sx={{ minWidth: 0, flex: 1, fontSize: 14, "& select": { py: 0.75, pl: 1, textOverflow: "ellipsis" } }}
      onChange={event => change(event.target.value as T)}>
      {options.map(option => <option key={option} value={option}>{label ? label(option) : option}</option>)}
    </Select>
  );
}

function Section({ label, add, children }: { label: string; add?: () => void; children: ReactNode }) {
  return (
    <Stack spacing={0.75} role="group" aria-label={label} sx={{ minWidth: 0 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography variant="subtitle2" fontWeight={700}>{label}</Typography>
        <Button size="small" startIcon={<Add />} aria-label={label + " 추가"} onClick={add} disabled={!add}>추가</Button>
      </Stack>
      {children}
    </Stack>
  );
}

function List<T>({ name, items, id, render, update, required, sortable = true }: {
  name: string; items: T[]; id: (item: T) => string; render: (item: T, index: number, label: string) => ReactNode;
  update: (next: T[]) => void; required?: boolean; sortable?: boolean;
}) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; index: number }>();
  const [drag, setDrag] = useState<{ from: number; over?: number }>();
  function move(from: number, to: number) {
    setMenu(undefined);
    if (from === to || to < 0 || to >= items.length) return;
    const keys = items.map(id);
    update(reorderList(keys, from, to).map(key => items[keys.indexOf(key)]));
  }
  return <>
    {items.map((item, index) => {
      const label = name + " " + (index + 1);
      return (
        <Stack key={id(item)} direction="row" alignItems="center" gap={0.5}
          sx={{ bgcolor: drag?.over === index ? "action.selected" : undefined, borderRadius: 1 }}
          onDragOver={event => {
            if (!drag) return;
            event.preventDefault();
            if (drag.over !== index) setDrag({ from: drag.from, over: index });
          }}
          onDrop={event => {
            if (!drag) return;
            event.preventDefault();
            move(drag.from, index);
            setDrag(undefined);
          }}>
          {sortable && items.length > 1 && (
            <IconButton size="small" draggable aria-label={label + " 이동"} title="끌어서 이동 · Alt + ↑ 또는 ↓"
              sx={{ cursor: "grab" }}
              onDragStart={event => {
                event.dataTransfer.setData("text/koko-pivot-index", String(index));
                event.dataTransfer.effectAllowed = "move";
                setDrag({ from: index });
              }}
              onDragEnd={() => setDrag(undefined)}
              onClick={event => setMenu({ anchor: event.currentTarget, index })}
              onKeyDown={event => {
                if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
                event.preventDefault();
                move(index, index + (event.key === "ArrowUp" ? -1 : 1));
              }}>
              <DragIndicator fontSize="small" />
            </IconButton>
          )}
          {render(item, index, label)}
          <IconButton size="small" aria-label={label + " 제거"} disabled={required && items.length === 1}
            onClick={() => update(items.filter((_, i) => i !== index))}>
            <Close fontSize="small" />
          </IconButton>
        </Stack>
      );
    })}
    {menu && <Menu open anchorEl={menu.anchor} onClose={() => setMenu(undefined)}>
      <MenuItem disabled={!menu.index} onClick={() => move(menu.index, menu.index - 1)}>위로 이동</MenuItem>
      <MenuItem disabled={menu.index === items.length - 1} onClick={() => move(menu.index, menu.index + 1)}>아래로 이동</MenuItem>
    </Menu>}
  </>;
}

function Swap({ swap }: { swap: () => void }) {
  return <Button size="small" startIcon={<SwapHoriz />} onClick={swap}>행·열 교환</Button>;
}

export function MetricGroup({ options, value, onChange }: {
  options: { key: string; label: string }[]; value: string; onChange: (key: string) => void;
}) {
  return <ToggleButtonGroup aria-label="피벗 값" exclusive value={value} size="small" color="primary"
    onChange={(_, key: string | null) => { if (key !== null) onChange(key); }}
    sx={{ flexWrap: "wrap", maxWidth: "100%", gap: 0.5,
      "& .MuiToggleButtonGroup-grouped": { m: 0, border: 1, borderColor: "divider", borderRadius: 1,
        minHeight: 38, px: 1.5, fontWeight: 600, wordBreak: "keep-all", textTransform: "none",
        "&.Mui-selected, &.Mui-selected:hover": { bgcolor: "primary.main", color: "primary.contrastText" } },
    }}>
    {options.map(item => <ToggleButton key={item.key} value={item.key}>{item.label}</ToggleButton>)}
  </ToggleButtonGroup>;
}

export const pivotControls = { Pick, Section, List, Swap, MetricGroup };

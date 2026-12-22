'use client';
import { createRegistry } from "../../../../core/src/registry";
import { safeLinkHref } from "../../../../core/src/columns/presets/link";
import { isModifiedClick, layerRegistry, type CellRendererDef } from "../cells";
import { useKokoHeadlessConfig } from "../provider";

const defaults = createRegistry<CellRendererDef>([
  { id: "placeholder", render: ctx => <span style={{ opacity: 0.7 }}>{ctx.renderedValue}</span> },
  { id: "chip", render: ctx =>
    <span style={{ borderRadius: "1em", padding: "0.1em 0.5em", border: "1px solid" }}>{ctx.renderedValue}</span> },
  {
    id: "link",
    render: ({ href, renderedValue, onNavigate, row }) => {
      const target = safeLinkHref(href, { allowExternal: true });
      if (target === undefined) return renderedValue;
      return <a href={target} onClick={event => {
        event.stopPropagation();
        if (onNavigate && !isModifiedClick(event)) {
          event.preventDefault();
          onNavigate(target, row, event);
        }
      }}>{renderedValue}</a>;
    },
  },
]);

export function useHtmlCellRenderers() {
  const config = useKokoHeadlessConfig();
  return { registry: layerRegistry(defaults, config.registries.cells), optionLabels: config.labels.ui };
}

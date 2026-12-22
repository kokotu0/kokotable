/// <reference types="vite/client" />
import { createElement, type ComponentType } from "react";
import { availableKits } from "../../scripts/renderers.mjs";
import * as publicTable from "../../packages/table";
import { KokoTableScreen } from "../../packages/renderers/core/src/view/KokoTable";
import { ColumnMenu } from "../../packages/renderers/core/src/view/content/ColumnMenu";
import {
  DEFAULT_KOKO_TABLE_CONFIG, mergeKokoTableConfig, useKokoTableConfig,
} from "../../packages/renderers/core/src/view/config";
import { useRenderer, type Renderer } from "kokotable/renderers/core";

// 공개 표 화면 + 시험이 안쪽에서 보는 부품(번들로 그리는 화면 · 열 메뉴 · 설정 합치기)
const table = { ...publicTable, KokoTableScreen, ColumnMenu, DEFAULT_KOKO_TABLE_CONFIG, mergeKokoTableConfig, useKokoTableConfig };
type View = typeof table;

// 표 화면은 한 벌이다. 키트마다 그 렌더러로 감싼 화면을 돌려준다 — 시험이 Provider 없이 부품을 그려도 키트 모양이 난다.
const kits = import.meta.glob<Record<string, Renderer>>(["../../packages/renderers/*/src/index.ts", "!../../packages/renderers/core/src/index.ts"]);

function withRenderer(renderer: Renderer): View {
  const wrapped: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(table)) {
    if (name === "KokoProvider") {
      const Provider = value as ComponentType<{ renderer?: Renderer }>;
      wrapped[name] = (props: { renderer?: Renderer }) => createElement(Provider, { renderer, ...props });
    } else if (typeof value === "function" && /^[A-Z]/.test(name)) {
      const Part = value as ComponentType<object>;
      // 이미 렌더러 안이면 그대로 그린다(시험이 직접 Provider 를 둔 경우)
      wrapped[name] = (props: object) => useRenderer().renderer
        ? createElement(Part, props)
        : createElement(table.KokoProvider, { renderer }, createElement(Part, props));
    } else wrapped[name] = value;
  }
  return wrapped as View;
}

export const renderers = await Promise.all(availableKits.map(async kit => {
  const load = kits[`../../packages/renderers/${kit}/src/index.ts`];
  if (!load) throw new Error(`${kit} 렌더러가 없습니다.`);
  const renderer = (await load())[kit + "Renderer"];
  if (!renderer) throw new Error(`${kit}Renderer 를 내보내지 않습니다.`);
  return { kit, renderer, view: withRenderer(renderer) };
}));

'use client';
import type { Column, RowData, Table } from "@tanstack/react-table";
import { type KokoTableComponents, TableSlotsProvider, type KokoTableSlotProps, type KokoPivotSlotProps } from "../kit";
import { useMemo, type ReactNode } from "react";
import {
  type CellRendererDef, type Registry, type ColumnMenuPatch, type RowMenuPatch, type HeaderDef,
  RendererProvider, useRenderer, type RendererProviderProps, DEFAULT_LABELS, EN_LABELS, KokoHeadlessProvider, mergeLabels, type KokoHeadlessProviderProps, type KokoTableLabelsInput,
} from "kokotable/renderers/core";
import { KokoClassNamesProvider, type KokoClassNames } from "../kit";

/** `KokoProvider` 의 props — 화면 계약 설정(문구 · 기본값 · 레지스트리 · 메뉴)에 언어와 자리 class 를 더한다. */
export interface KokoProviderProps<T extends RowData = unknown> extends Omit<KokoHeadlessProviderProps,
  "children" | "menus" | "headers" | "cellRenderers" | "onOpenFilter">, RendererProviderProps {
  /** 열·행 메뉴의 문맥에는 이 표의 행 타입이 유지된다. */
  menus?: { column?: ColumnMenuPatch<T>; row?: RowMenuPatch<T> };
  /** 열 머리 규칙과 표시 부품. */
  headers?: HeaderDef<T>[];
  /** 셀 렌더러를 추가하거나 레지스트리를 교체한다. */
  cellRenderers?: CellRendererDef<T>[] | Registry<CellRendererDef<T>>;
  /** 열 메뉴에서 필터를 열 때 해당 열과 표를 받는다. */
  onOpenFilter?: (column: Column<T, unknown>, table: Table<T>) => void;
  components?: Partial<KokoTableComponents>;
  /** 모든 표의 자리마다 더할 속성. */
  slotProps?: KokoTableSlotProps<T>;
  /** 모든 피벗의 자리마다 더할 속성. */
  pivotSlotProps?: KokoPivotSlotProps;
  /** 영어를 고르면 영문 문구 위에 앱의 문구를 얹는다. */
  locale?: "ko" | "en";
  /** 자리마다 덧붙일 Tailwind class. */
  classNames?: KokoClassNames;
  children?: ReactNode;
}

/**
 * 앱 하나에 한 번 — 아래의 모든 표가 같은 문구 · 기본값 · 자리 class 를 본다.
 * 표마다 다르게 줄 것은 `<KokoTable labels classNames>` 로 그 표에만 얹는다.
 */
export function KokoProvider<T extends RowData = unknown>({ locale, labels, classNames, slotProps, pivotSlotProps, children, renderer, components, styles, pivotStyles, filterInputs, filterKinds, defaults, ...config }: KokoProviderProps<T>) {
  const resolvedLabels = useLocaleLabels(locale, labels);
  // 렌더러의 기본값(밀도 · 입력칸 모양)은 앱의 defaults 아래에 깐다. 안쪽에서 렌더러를 바꾸면 바깥 렌더러의 기본값은 지운다
  const outer = useRenderer().renderer;
  const merged = useMemo(() => {
    if (!renderer || renderer === outer) return defaults;
    const reset = Object.fromEntries(Object.keys(outer?.defaults ?? {}).map(key => [key, undefined]));
    return { ...reset, ...renderer.defaults, ...defaults };
  }, [renderer, outer, defaults]);
  return (
    <KokoHeadlessProvider {...config} defaults={merged} labels={resolvedLabels}>
      <RendererProvider {...{ renderer, components: components?.EditCell ? { EditInput: components.EditCell, ...components } : components, styles, pivotStyles, filterInputs, filterKinds }}>
        <TableSlotsProvider value={slotProps}>
          <RendererProvider pivotStyles={pivotSlotProps}>
            <KokoClassNamesProvider value={classNames}>{children}</KokoClassNamesProvider>
          </RendererProvider>
        </TableSlotsProvider>
      </RendererProvider>
    </KokoHeadlessProvider>
  );
}

/** 언어 기본 문구 위에 앱 문구 — 영어를 고르고 몇 낱말만 바꾸는 앱이 EN_LABELS 를 직접 합치지 않게 */
export function useLocaleLabels(
  locale: "ko" | "en" | undefined, labels: KokoTableLabelsInput | undefined,
): KokoTableLabelsInput | undefined {
  return useMemo(() => {
    if (locale !== "en") return labels;
    return labels ? mergeLabels(mergeLabels(DEFAULT_LABELS, EN_LABELS), labels) : EN_LABELS;
  }, [locale, labels]);
}

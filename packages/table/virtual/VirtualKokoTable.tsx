'use client';
import { replaceable } from "../replaceable";
import { createElement, useMemo, type ComponentType } from "react";
import type { RowData } from "@tanstack/react-table";
import { useRenderer, useTableDefaults } from "kokotable/renderers/core";
import { KokoTable, type KokoTableProps } from "../KokoTable";
import type { TableContentProps } from "../content/TableContent";
import { ContentRegionContext } from "../contentRegion";
import { VirtualTableContent } from "./VirtualTableContent";

const DEFAULT_MAX_HEIGHT = 520;

/** `VirtualKokoTable` 의 가상 스크롤 props */
export interface VirtualKokoTableOptions {
  /** 스크롤 상자 높이 — 가상 스크롤에 필요하다. 없으면 `contentProps.maxHeight` → 높이 채우기 → Provider `maxHeight` → 520 */
  maxHeight?: number | string;
  /** 가상 스크롤 계산에 쓰는 예상 행 높이(px). 기본 37 */
  estimateRowHeight?: number;
  /** 화면 밖 앞뒤에 미리 그릴 행 수. 기본 8 */
  overscan?: number;
  /** 열도 보이는 것만 그린다 — 열이 아주 많을 때. 기본 false */
  virtualizeColumns?: boolean | { overscan?: number };
}

/** `VirtualKokoTable` 의 props — `KokoTable` 과 같고 가상 스크롤 props 를 더한다. */
export type VirtualKokoTableProps<T extends RowData> = KokoTableProps<T> & VirtualKokoTableOptions;

/**
 * 긴 목록용 표 — 보이는 줄(과 열)만 그린다(@tanstack/react-virtual).
 * `KokoTable` 과 따로 둔 것은 가상 스크롤을 쓰지 않는 앱에 react-virtual 을 들이지 않으려는 것이다.
 *
 * ```tsx
 * <VirtualKokoTable table={table} maxHeight={600} />
 * ```
 */
export const VirtualKokoTable = replaceable("VirtualKokoTable", function VirtualKokoTable<T extends RowData = Record<string, unknown>>(
  { maxHeight, estimateRowHeight, overscan, virtualizeColumns, ...props }: VirtualKokoTableProps<T>,
) {
  const appMaxHeight = useTableDefaults().maxHeight;
  // 높이를 채우는 화면은 스크롤 상자를 본문 자리에 맞춘다
  const fillHeight = !!props.layoutProps?.fillHeight;
  const columnsKey = JSON.stringify(virtualizeColumns ?? false);
  const Content = useMemo(() => {
    function VirtualBody(contentProps: TableContentProps<RowData>) {
      return (
        <VirtualTableContent
          {...contentProps}
          virtualize={estimateRowHeight !== undefined || overscan !== undefined
            ? { ...(estimateRowHeight !== undefined ? { estimateRowHeight } : {}), ...(overscan !== undefined ? { overscan } : {}) }
            : true}
          virtualizeColumns={virtualizeColumns ?? false}
          maxHeight={maxHeight ?? contentProps.maxHeight ?? (fillHeight ? "100%" : undefined) ?? appMaxHeight ?? DEFAULT_MAX_HEIGHT}
        />
      );
    }
    // 앱이 `components.TableContent` 로 본문을 바꿨으면 그 부품을 그리고, 가상 본문을 `Default` 로 넘긴다
    function VirtualContent(contentProps: TableContentProps<RowData>) {
      const renderer = useRenderer();
      const part = (renderer.components as Record<string, ComponentType<object> | undefined>).TableContent;
      const kit = (renderer.renderer?.parts as Record<string, ComponentType<object> | undefined> | undefined)?.TableContent;
      if (part && part !== kit) return createElement(part, { ...contentProps, Default: VirtualBody } as object);
      return <VirtualBody {...contentProps} />;
    }
    return VirtualContent;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxHeight, estimateRowHeight, overscan, columnsKey, fillHeight, appMaxHeight]);
  return (
    <ContentRegionContext.Provider value={Content}>
      <KokoTable<T> {...(props as KokoTableProps<T>)} />
    </ContentRegionContext.Provider>
  );
});

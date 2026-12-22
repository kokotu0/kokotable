'use client';
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { GridColCount, GridColsConfig } from "../filters/area";
import { RendererProvider, type RendererProviderProps, type RendererStyles } from "../renderer";
import type { GroupedColumnMode } from "../config";
import type { UseCollapsibleFilterOptions, UseFilterPanelWidthOptions, ToolbarLayoutInput } from "./layout";
import type { TableScreenContentWiring } from "./tableScreen";
import type { ColumnMenuItemsFn, RowMenuItemsFn } from "../columns/menuItems";
import type { UseRowOptions } from "../body/useRow";
import type { Density } from "../density";
import type { UsePaginationOptions } from "./pagination";
import type { UseSelectionBarOptions } from "../body/selection";

/** 표 묶음을 그리는 화면끼리 공유하는 옵션. 키트별 설정을 섞지 않고 전달할 수 있다. */
export interface RendererScreenOptions<T extends RowData> extends Omit<RendererProviderProps, "children" | "pivotStyles" | "styles"> {
  /** 이 표의 자리별 모양 — `styles.row` 의 `original` 이 이 표의 행(`T`)이다. Provider 의 `styles` 위에 얹힌다 */
  styles?: RendererStyles<T>;
  /** 화면 밀도 — 본문 · 필터 구역 · 툴바 · 쪽 막대의 간격이 함께 따른다. 없으면 Provider 기본값 */
  density?: Density;
  /** 위쪽 검색창 자리 — 검색 막대 왼쪽(기본) 또는 표 위 툴바. 끄기는 표 옵션 `features: { search: false }` */
  searchPlacement?: "searchBar" | "toolbar";
  /** 묶은 열의 처음 배치 — 앞으로 당김(`"reorder"`) · 뺌(`"remove"`) · 그대로(`false`). 없으면 Provider 기본값 */
  groupedColumnMode?: GroupedColumnMode;
  /** 묶기 기능을 켠 표에서 첫 기준을 고르기 전에도 그룹 표시줄을 보인다. 기본값은 false. */
  showEmptyGroupingBar?: boolean;
  /** 필터 위치. 기본값은 위쪽이다. */
  layout?: "top" | "side";
  /** 툴바 제목. */
  title?: ReactNode;
  /** 툴바 왼쪽에 넣을 내용. */
  toolbarLeft?: ReactNode;
  /** 툴바 오른쪽에 넣을 내용. */
  toolbarRight?: ReactNode;
  /** 필터의 방향과 한 줄의 칸 수. collapseDetail로 격자의 상세 입력 요약을 끌 수 있다. */
  filterProps?: { direction?: "column" | "grid"; gridCols?: GridColCount | Partial<GridColsConfig>; collapseDetail?: boolean };
  /** 접기·너비·툴바와 높이 배치. */
  layoutProps?: Omit<UseCollapsibleFilterOptions, "isNarrow"> & UseFilterPanelWidthOptions & {
    spacing?: number;
    toolbarPlacement?: ToolbarLayoutInput["placement"];
    toolbarGutter?: number;
    header?: ReactNode;
    fillHeight?: boolean;
    filterPosition?: "left" | "right";
    collapsedWidth?: number;
  };
  /** 정의에서 파생한 본문 동작과 메뉴·표시를 개별 화면에서 바꾼다. */
  contentProps?: Partial<Omit<TableScreenContentWiring<T>, "renderDetailPanel" | "density">> & {
    renderDetailPanel?: UseRowOptions<T>["renderDetailPanel"];
    detailPanelBackground?: string;
    emptyMessage?: ReactNode;
    stickyHeader?: boolean;
    maxHeight?: number | string;
    colgroup?: boolean;
    cellOverflow?: "visible" | "hidden";
    resizeHandleVisibility?: "hover" | "always";
    groupBoundary?: boolean | string;
    dimWhileLoading?: boolean | "request";
    skeletonRows?: number;
    columnMenuItems?: ColumnMenuItemsFn<T>;
    rowMenuItems?: RowMenuItemsFn<T>;
  };
  /** 쪽 이동 단추와 전체 건수 표시. */
  paginationProps?: Omit<UsePaginationOptions<T>, "source"> & {
    showTotal?: boolean;
    showEdges?: boolean;
    pageSizeWidth?: number;
  };
  /** 선택 막대의 해제 동작과 작업 배치. */
  selectionBarProps?: Omit<UseSelectionBarOptions<T>, "source"> & {
    actionsAlign?: "start" | "end";
    keepMounted?: boolean;
  };
}

/** 바깥 Provider, 표, 개별 자리 순서로 같은 문맥에 설정을 쌓는다. */
export function RendererScreenProvider<T extends RowData>({ options, children }: {
  options: RendererScreenOptions<T>;
  children: ReactNode;
}) {
  return (
    // 이 표의 자리는 이 표의 행(T)만 넘기므로 넓혀 넘겨도 안전하다
    <RendererProvider styles={options.styles as RendererStyles | undefined} components={options.components}
      filterInputs={options.filterInputs} filterKinds={options.filterKinds}>
      {children}
    </RendererProvider>
  );
}

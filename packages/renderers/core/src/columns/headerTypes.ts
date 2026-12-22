import type { ReactNode } from "react";
import type { Column, Header, RowData, Table } from "@tanstack/react-table";
import type { ColumnSortState, SortSource } from "../../../../core/src/types/sources";
import type { KokoTableLabels } from "../labels";

/** 헤더 내용의 가로 정렬 값 — `meta.headerAlign` 이 없으면 셀 정렬을 따른다. */
export type HeaderAlign = "left" | "center" | "right";

/** 화면 위 좌표(px) — 우클릭 자리에 메뉴를 열 때 쓴다. MUI `PopoverPosition` 과 같은 꼴이다. */
export interface MenuPosition {
  /** 화면 위쪽에서의 거리(px). */
  top: number;
  /** 화면 왼쪽에서의 거리(px). */
  left: number;
}

/** 메뉴를 열 자리 — 요소(버튼)면 그 아래, 좌표면 그 자리. */
export type MenuAnchor = HTMLElement | MenuPosition;

/**
 * 헤더 정의·규칙·메뉴 항목이 받는 컨텍스트 (설계 문서 2절).
 * 설계의 다섯 필드(`header · column · table · sort · labels`)에 정렬 상태 둘을 더했다 —
 * 슬롯·메뉴 항목이 `sort.getColumnSort()` 를 각자 다시 부르지 않게.
 */
export interface HeaderContext<T extends RowData = any> {
  /** 현재 TanStack 헤더. */
  header: Header<T, unknown>;
  /** 헤더에 해당하는 TanStack 열. */
  column: Column<T, unknown>;
  /** 표 상태와 행·열 API를 제공하는 TanStack Table 인스턴스. */
  table: Table<T>;
  /** 정렬 소스. 없으면 정렬 조작을 제공하지 않는다. */
  sort: SortSource | undefined;
  /** 헤더와 메뉴에 사용할 문구. */
  labels: KokoTableLabels;
  /** 이 컬럼의 정렬 상태. 정렬 중이 아니거나 `sort` 가 없으면 null */
  sortState: ColumnSortState | null;
  /** 다중 정렬일 때 1부터 시작하는 순번. 단일 정렬이면 null */
  multiSortIndex: number | null;
}

/** `rules` 와 TanStack 옵션을 합친 결과 — 슬롯·메뉴 항목 `when` 이 본다 */
export interface HeaderCapabilities {
  /** 이 열에서 정렬을 사용할 수 있는지 여부. */
  canSort: boolean;
  /** 이 열에서 고정을 사용할 수 있는지 여부. */
  canPin: boolean;
  /** 이 열에서 숨김을 사용할 수 있는지 여부. */
  canHide: boolean;
  /** 이 열에서 그룹핑을 사용할 수 있는지 여부. */
  canGroup: boolean;
  /** 이 열에서 폭 조절을 사용할 수 있는지 여부. */
  canResize: boolean;
  /** 이 열에서 필터을 사용할 수 있는지 여부. */
  canFilter: boolean;
}

/** 슬롯·`render` 가 받는 컨텍스트 — 규칙 해석 결과와 기본 내용·메뉴 열기가 더해진다 */
export interface HeaderRenderContext<T extends RowData = any> extends HeaderContext<T> {
  /** 이 헤더에서 사용할 수 있는 기능. */
  can: HeaderCapabilities;
  /** `columnDef.header` 렌더 결과 (`TableContent renderHeader` prop 적용 후). placeholder 헤더면 null */
  defaultContent: ReactNode;
  /** 헤더 정렬 (`meta.headerAlign` → 셀 정렬 → 표시 전용은 center) */
  align: HeaderAlign | undefined;
  /** 컬럼 메뉴를 쓸 수 있는가 (테이블 있음 · `enableColumnMenu` · 표시 전용/placeholder 아님) */
  menuEnabled: boolean;
  /** 컬럼 메뉴 열기 — 앵커 요소(버튼) 또는 커서 좌표. `menuEnabled` 가 아니면 아무 일도 없다 */
  openMenu: (anchor: MenuAnchor) => void;
  /** 입력이나 버튼의 크기. */
  size?: "small" | "medium";
  /**
   * 폭 조절 손잡이를 위로 늘릴 px (기본 0) — 다단 헤더에서 그룹 칸의 오른쪽 끝과 그 아래 맨 오른쪽 잎의
   * 오른쪽 끝은 같은 자리다. 잎의 손잡이를 위 줄 높이만큼 늘려 두 줄에 걸친 막대 하나로 만든다.
   */
  handleLiftTop?: number;
}

/** 헤더 셀 한 자리(내용·정렬 표시·폭 조절 손잡이·메뉴 트리거·고정 표시)를 그리는 함수 — `HeaderRenderContext` 를 받는다. */
export type HeaderSlot<T extends RowData = any> = (ctx: HeaderRenderContext<T>) => ReactNode;

/** 헤더 셀을 이루는 다섯 자리 — 각각 `(ctx) => ReactNode` */
export interface HeaderSlots<T extends RowData = any> {
  /** 머리글 내용 — 기본은 `ctx.defaultContent`(열의 `header`), `headerTooltip` 이 있으면 점선 밑줄과 툴팁 */
  content: HeaderSlot<T>;
  /** 정렬 화살표 — 기본은 정렬할 수 있고 정렬 중일 때만 */
  sortIndicator: HeaderSlot<T>;
  /** 오른쪽 가장자리 폭 조절 손잡이 — 기본은 폭을 바꿀 수 있을 때만, 두 번 누르면 폭을 되돌린다 */
  resizeHandle: HeaderSlot<T>;
  /** 열 메뉴(⋮) 버튼 — 기본은 메뉴가 켜졌을 때만 */
  menuTrigger: HeaderSlot<T>;
  /** 고정(pin) 표시 — 기본은 고정된 열에만 */
  pinIndicator: HeaderSlot<T>;
}

/**
 * 소비자가 정하는 규칙. 정의한 규칙이 TanStack 옵션(`enableSorting` 등)보다 우선하고,
 * 그 결과가 컬럼 정의(`column.columnDef.enable*`)에도 써져 `column.getCanSort()` 류가 같은 답을 낸다.
 * 정의하지 않은 규칙은 TanStack 옵션을 따른다.
 */
export interface HeaderRules<T extends RowData = any> {
  /** 헤더 문맥으로 정렬 허용 여부를 결정한다. */
  canSort?: (ctx: HeaderContext<T>) => boolean;
  /** 헤더 문맥으로 고정 허용 여부를 결정한다. */
  canPin?: (ctx: HeaderContext<T>) => boolean;
  /** 헤더 문맥으로 숨김 허용 여부를 결정한다. */
  canHide?: (ctx: HeaderContext<T>) => boolean;
  /** 헤더 문맥으로 그룹핑 허용 여부를 결정한다. */
  canGroup?: (ctx: HeaderContext<T>) => boolean;
  /** 헤더 문맥으로 폭 조절 허용 여부를 결정한다. */
  canResize?: (ctx: HeaderContext<T>) => boolean;
  /** 헤더 문맥으로 필터 허용 여부를 결정한다. */
  canFilter?: (ctx: HeaderContext<T>) => boolean;
}

/**
 * 헤더 정의 하나 — 헤더 셀 내용 전체(`render`)나 일부 자리(`slots`)를 바꾸고 정렬·고정 같은 규칙(`rules`)을 정한다.
 * Provider `headers[]` 에 넣거나 컬럼 `setHeader({ label, def })` 로 건다. `when` 이 참인 첫 정의가 이긴다.
 */
export interface HeaderDef<T extends RowData = any> {
  /** 헤더 정의를 구분하는 ID. */
  id: string;
  /**
   * 헤더 셀 내용 전체 교체. 미지정 시 기본 배치(`renderDefaultHeader`)가 `slots` 를 조합한다.
   * 바깥 `<th>`(colSpan · 고정 sticky · 폭 · 우클릭 메뉴)는 유지된다 — `<th>` 까지 바꾸려면 `components.HeaderCell`.
   */
  render?: (ctx: HeaderRenderContext<T>, slots: HeaderSlots<T>) => ReactNode;
  /** 일부 자리만 교체 — 나머지는 기본 슬롯 */
  slots?: Partial<HeaderSlots<T>>;
  /** 이 헤더의 정렬·고정·숨김 등 허용 규칙. */
  rules?: HeaderRules<T>;
  /** 이 정의를 어느 컬럼에 적용할지 (Provider `headers[]` 에서 첫 참 정의가 이긴다). 미지정 = 모든 컬럼 */
  when?: (ctx: HeaderContext<T>) => boolean;
}

/** 코어 헤더 슬라이스의 `header`(`setHeader({ label, def })`) 를 정의 타입으로 좁힌 것 — `headerDefOf` 로 읽는다 */
export interface HeaderDefMeta<T extends RowData = any> {
  /** 헤더 정의 id(Provider `headers[]` 또는 내장 `default`·`compact`) 또는 정의 객체 */
  header?: string | HeaderDef<T>;
}

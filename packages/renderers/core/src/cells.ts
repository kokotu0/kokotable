import type { MouseEvent, ReactNode } from "react";
import type { Cell, Column, RowData, Table } from "@tanstack/react-table";
import type { CellRenderProps } from "../../../core/src/columns/ColumnBuilder";
import type { Registry } from "../../../core/src/registry";
import type { ColumnDataType, ColumnMeta } from "../../../core/src/types/column";
import type { AggregationDef } from "../../../core/src/grouping/aggregate";
import type { ExportFormatterDef } from "../../../core/src/addons/exportData";

/**
 * 셀 렌더러 레지스트리 — 설계 문서 4절.
 *
 * 해석 순서(`renderCellValue`):
 * 1. 컬럼 `cell`(코어 포맷터·`setCell`) 결과가 `ctx.renderedValue` 로 들어온다 — 항상 먼저.
 * 2. 값이 비었고 `meta.placeholder` 가 있으면 `placeholder` 정의 → 끝.
 * 3. `when(ctx)` 가 참인 정의 중 `order` 오름차순(같으면 등록 순) 첫 것 → 없으면 `id === meta.dataType` 이고 `when` 이 없는 정의
 *    → 없으면 `renderedValue` 그대로.
 * 4. `meta.chip` 이면 `chip` 정의가, `meta.link` 면 `link` 정의가 3 의 결과를 `renderedValue` 로 받아 감싼다.
 *
 * `link`·`chip`·`placeholder` 는 **장식 슬롯**이다 — 컬럼 meta 플래그가 있을 때 id 로 찾으므로 `when` 없이 등록한다.
 * 내장 세트도 같은 API 로 정의돼 있다(dogfooding).
 */
export type CellRendererId = ColumnDataType | "link" | "chip" | "placeholder" | (string & {});

/** 렌더러가 받는 것 — 코어 `CellRenderProps` 에 인스턴스·메타를 더한 것 */
export interface CellContext<T extends RowData = any> extends CellRenderProps<T> {
  /** 셀 값을 읽는 TanStack 셀. */
  cell: Cell<T, unknown>;
  /** 셀에 해당하는 TanStack 열. */
  column: Column<T, unknown>;
  /** 셀에 해당하는 TanStack 표. */
  table: Table<T>;
  /** 열의 필터·표시·편집 메타데이터. */
  meta?: ColumnMeta;
  /**
   * `link` 슬롯에만 — `meta.link.to()` 결과를 `safeLinkHref` 로 거른 값. 안전하지 않은 주소면 `undefined` 다
   * (커스텀 `link` 슬롯은 이때 `<a>` 없이 글자만 그린다).
   */
  href?: string;
  /** `link` 슬롯에만 — `TableContent onNavigate` (SPA 라우터 연결). 없으면 일반 `<a href>` */
  onNavigate?: (href: string, row: T, event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * 셀 렌더러 정의 하나 — `id`(dataType 이나 장식 슬롯 이름)와 `render`, 선택 조건 `when`·우선순위 `order` 를 담는다.
 * `cellRenderers.register(def)` 나 Provider `cellRenderers` 로 등록한다.
 */
export interface CellRendererDef<T extends RowData = any> {
  /** 렌더러를 찾을 데이터 타입 또는 사용자 ID. */
  id: CellRendererId;
  /** 이 정의를 어느 셀에 쓸지 — 있으면 dataType 일치보다 먼저 본다 */
  when?: (ctx: CellContext<T>) => boolean;
  /** 셀 문맥을 받아 표시 내용을 만든다. */
  render: (ctx: CellContext<T>) => ReactNode;
  /** `when` 정의끼리의 우선순위 — 작을수록 먼저 (미지정 = 등록 순서) */
  order?: number;
}

/** 정의 헬퍼 — `T` 를 고정해 `ctx.row` 가 좁혀진다 */
export function defineCellRenderer<T extends RowData = any>(def: CellRendererDef<T>): CellRendererDef<T> {
  return def;
}

/** 셀 값이 비었는지 본다 — `null`·`undefined`·빈 문자열이면 참이고, 이때 `meta.placeholder` 가 쓰인다.
 * @param value - 화면에서 빈 칸으로 취급할지 검사할 값.
 */
export function isEmptyCellValue(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

/**
 * 브라우저에 맡겨야 하는 클릭인가 — 수정키(Ctrl/Cmd/Shift/Alt)나 왼쪽 버튼이 아닌 클릭.
 *
 * 새 탭·새 창·다운로드는 **SPA 라우터가 흉내 낼 수 없다.** 링크 셀이 이런 클릭까지
 * `preventDefault()` 하면 사용자는 Ctrl+클릭으로 새 탭을 열 길을 잃는다.
 * 커스텀 링크 렌더러를 등록할 때도 같은 규칙을 쓰라고 내보낸다.
 *
 * @param event - 기본 링크 동작을 유지할 보조 키·마우스 버튼 이벤트.
 */
export function isModifiedClick(event: Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/** Provider 가 내려주는 레지스트리 묶음 (헤더 에이전트의 `KokoTableConfig.registries` 와 같은 모양) */
export interface KokoRegistries {
  /** 데이터 타입별 셀 렌더러 레지스트리. */
  cells?: Registry<CellRendererDef>;
  /** 집계 함수 레지스트리. */
  aggregations?: Registry<AggregationDef>;
  /** 내보내기 값 포맷터 레지스트리. */
  exportFormatters?: Registry<ExportFormatterDef>;
}

/** `useKokoTableConfig().registries` — Provider 가 아직 자리를 안 만들었으면 빈 객체
 * @param config - registries 속성을 읽을 Provider 설정.
 */
export function registriesOf(config: unknown): KokoRegistries {
  const registries = (config as { registries?: KokoRegistries } | undefined)?.registries;
  return registries ?? {};
}

const layered = new WeakMap<object, WeakMap<object, Registry<any>>>();

/**
 * Provider 레지스트리(덮어쓴 항목만 들어 있다)를 내장 기본 세트 위에 얹는다 — 같은 id 는 Provider 가 이긴다.
 * Provider 가 비어 있으면 기본 세트 그대로. 같은 (기본, Provider) 조합은 같은 객체를 돌려줘 `useMemo` 의존성으로 쓸 수 있다.
 * 내장 항목을 **빼려면** 전역 레지스트리에서 `with({ remove })` 한 것을 컴포넌트 `registry` prop / `useGrouping({ aggregations })` 에 직접 넘긴다.
 */
export function layerRegistry<Def extends { id: string }>(
  defaults: Registry<Def>, overlay: Registry<Def> | undefined,
): Registry<Def> {
  if (!overlay) return defaults;
  const entries = overlay.list();
  if (entries.length === 0) return defaults;
  let byDefaults = layered.get(overlay);
  if (!byDefaults) layered.set(overlay, (byDefaults = new WeakMap()));
  let result = byDefaults.get(defaults) as Registry<Def> | undefined;
  if (!result) {
    result = defaults.with({ add: entries });
    byDefaults.set(defaults, result);
  }
  return result;
}


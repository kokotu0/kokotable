/**
 * 컬럼 정의 읽기 — 정의 시점에 확정된 값을 그대로 돌려주는 접근자.
 *
 * 읽는 쪽(훅·계약·렌더러)이 `meta?.x` 를 각자 해석하지 않게 한 곳에 둔다. 해석은 `defineColumns` 가
 * 정의할 때 이미 끝냈다 — 여기서는 기본값만 채운다.
 */
import type { RowData } from "@tanstack/react-table";
import type {
  ColumnDataType, ColumnMeta, ColumnVisibility, SelectOption, TableColumnDef, TableColumnDefs,
} from "../types/column";
// 타입만 — `grouping/aggregate` 가 이 모듈의 `aggregationOf` 를 쓰므로 런타임 import 는 순환이다
import type { AggregationId } from "../grouping/aggregate";
import { groupingTransformsFor, isGroupingTransform, NUMBER_GROUPING_TRANSFORMS, type GroupingTransform } from "../grouping/transforms";
import type { CascadeGrouping } from "../grouping/cascade";
import { loadedSelectOptions } from "./options";

/**
 * 코어 슬라이스 — 이 모듈이 소유하는 키. `dataType`(열의 `type`) · `visibility`(`hidden`) ·
 * `selectOptions`(`options`) · `enableAgg`/`aggregations`(`agg` · `total`). 읽기는 아래 접근자.
 */
export interface CoreMeta {
  /** 열 값의 데이터 타입. */
  dataType?: ColumnDataType;
  /** 컬럼 표시. 미지정 = `"visible"`. `"never"` 는 영구 숨김(통합 cascade 에 흡수된 레벨 등). 필터 축은 `filter.hidden` 이 따로 */
  visibility?: ColumnVisibility;
  /** select/multiSelect 선택지 */
  selectOptions?: SelectOption[];
  /** 집계 활성 여부 */
  enableAgg?: boolean;
  /** 집계 함수 id — 내장 키는 자동완성, 레지스트리에 등록한 사용자 집계는 문자열 */
  aggregations?: AggregationId[];
  /** 그룹 기본 묶는 단위 — `group: { transform }`. 사용자가 그룹 설정에서 바꿀 수 있다 */
  groupTransform?: GroupingTransform | null;
  /** 그룹 설정에서 고를 단위 목록 — `group: { transforms }`. 없으면 열 타입의 기본 목록 */
  groupTransforms?: readonly GroupingTransform[];
  /** 통합 열의 기본 묶는 방식 — `group: { cascade }` */
  groupCascade?: CascadeGrouping;
  /** 처음 고정할 쪽 — `defineColumns` 의 `pin`. 표의 처음 열 고정(`columnPinning`)이 이것을 모은다 */
  pin?: "left" | "right";
}

/**
 * `meta` 를 가진 것이면 된다 — 정의(`TableColumnDef`)든 TanStack 인스턴스의 `column.columnDef` 든.
 * TanStack 쪽 `meta` 는 모듈 보강 없이 빈 타입이라 여기서 `ColumnMeta` 로 본다(`columnMetaOf` 와 같은 처리).
 */
export type ColumnMetaSource = { meta?: unknown } | undefined;

function metaOf(column: ColumnMetaSource): ColumnMeta | undefined {
  return column?.meta as ColumnMeta | undefined;
}

/** 처음 고정할 쪽 — 없으면 `undefined` */
export function columnPin(column: ColumnMetaSource): "left" | "right" | undefined {
  return metaOf(column)?.pin;
}

/** 컬럼 표시 — 미지정이면 `"visible"` */
export function columnVisibility<T extends RowData>(column: TableColumnDef<T, any>): ColumnVisibility {
  return column.meta?.visibility ?? "visible";
}

/**
 * 영구 숨김(`"never"`) — 표시·토글·집계·정렬 후보·내보내기에서 뺀다.
 * 필터 축은 여기 없다 — `isFilterHidden` 이 `filter.hidden` 을 먼저 본다.
 */
export function isNeverVisible<T extends RowData>(column: TableColumnDef<T, any>): boolean {
  return columnVisibility(column) === "never";
}

/**
 * 필터 구역에서 빠지는가 — `filter.hidden` 이 **명시돼 있으면 그 값**, 없으면 `never` 여부.
 * `defineColumns` 는 `hidden: "always"` 열에 `filter.hidden: false` 를 적으므로 그 열은 표에는 없어도 필터에는 남는다.
 * 손으로 쓴 `meta.visibility: "never"` 정의(filter 미지정)는 지금처럼 필터도 없다.
 */
export function isFilterHidden<T extends RowData>(column: TableColumnDef<T, any>): boolean {
  // TanStack 쪽으로 필터를 끈 열은 필터 패널에도 안 나온다 — 걸 수 없는 조건을 띄울 이유가 없다.
  // `toFilterSource(table)` 은 `column.getCanFilter()` 로 이미 같은 판정을 한다. 둘을 맞춘 것이다.
  if ((column as { enableColumnFilter?: boolean }).enableColumnFilter === false) return true;
  return column.filter?.hidden ?? isNeverVisible(column);
}

/**
 * 데이터 타입 — 미지정이면 `"text"`. `defineColumns` 는 항상 채우므로 손으로 쓴 정의만 기본값을 탄다.
 * "선언됐는가" 자체가 판정 기준인 곳(`resolveDataKind` 의 variant 폴백, `isDataColumnDef`)은 이걸 쓰지 않는다.
 */
export function columnDataType(column: ColumnMetaSource): ColumnDataType {
  return metaOf(column)?.dataType ?? "text";
}

/**
 * 열의 선택지(저장 모양, 값은 글자) — `options` 의 고정 목록, 또는 `load(fn)` 으로 불러온 것. 없거나 아직 못 불렀으면 `undefined`.
 * '전체' 항목이 앞에 붙어 있을 수 있다(`filter.allOption`).
 */
export function selectOptionsOf(column: ColumnMetaSource): SelectOption[] | undefined {
  const meta = metaOf(column);
  return meta?.selectOptions ?? loadedSelectOptions(meta);
}

/**
 * 선택지가 선언돼 있는가 — 빈 배열도, 아직 불러오는 중인 `load(fn)` 도 "선언됨"이다
 * (값→라벨 해석기가 빈 표를 갖고, 편집 입력은 처음부터 고르기다).
 */
export function hasSelectOptions(column: ColumnMetaSource): boolean {
  const meta = metaOf(column);
  return meta?.selectOptions !== undefined || meta?.optionsLoad !== undefined;
}

/**
 * 선택지까지 본 데이터 종류 — `enum` 이거나 **선택지가 있는 글자 열**이면 `"enum"`, 그 밖은 선언 그대로.
 * `defineColumns` 는 `enum` 열을 만들지 않고 글자 열에 선택지를 얹으므로, enum 을 보던 곳(즉석 집계 후보 · 내보내기 포맷 id ·
 * Provider 셀 렌더러 id · 그룹 행)은 이것으로 읽는다. 숫자 · 날짜 · 참거짓 열은 선택지가 있어도 그 종류다.
 */
export function columnValueKind(column: ColumnMetaSource): ColumnDataType {
  const dataType = columnDataType(column);
  return dataType === "text" && hasSelectOptions(column) ? "enum" : dataType;
}

/** 집계 함수를 정하지 않은 열에 쓸 기본 — 숫자는 합계, 그 외는 고유 개수. 열 정의에는 저절로 들어가지 않는다 */
export function defaultAggregationsFor(dataType: ColumnDataType): AggregationId[] {
  return dataType === "number" ? ["sum"] : ["count_distinct"];
}

/** `aggregationOf` 결과 — `meta.enableAgg` / `meta.aggregations` 를 한 번에 읽은 것 */
export interface ColumnAggregation {
  /** `enableAgg: true` — 서버 요청·클라이언트 집계 명세(`deriveAggregation`)에 싣는다 */
  enabled: boolean;
  /**
   * `enableAgg: false` — "집계 대상 아님" 명시. 주문번호처럼 숫자지만 합계가 뜻이 없는 컬럼이 여기 든다.
   * 미지정(`undefined`)과 다르다 — 칩 UI 는 미지정 숫자/enum/boolean 을 즉석 집계 후보로 올리지만 명시 false 는 뺀다.
   */
  disabled: boolean;
  /**
   * 켜져 있을 때의 함수 목록(빈 문자열·비문자열 제거). 꺼져 있으면 `[]`.
   * 선언값 그대로다 — `{ enableAgg: true }` 만 손으로 넣은 컬럼은 켜져 있어도 함수가 없다(명세에 실리지 않는다).
   */
  functions: AggregationId[];
}

/** 집계 선언 읽기 — `enableAgg` 의 세 상태(true / false / 미지정)와 함수 목록 */
export function aggregationOf(column: ColumnMetaSource): ColumnAggregation {
  const meta = metaOf(column);
  const enabled = meta?.enableAgg === true;
  const functions = enabled
    ? (meta?.aggregations ?? []).filter((fn): fn is AggregationId => typeof fn === "string" && fn !== "")
    : [];
  return { enabled, disabled: meta?.enableAgg === false, functions };
}

/**
 * 열의 그룹 기본 묶는 단위 — 열이 정한 것, 날짜 · 시각 열은 정하지 않아도 `date`(시각을 원래 값으로 묶으면 밀리초마다 그룹이다).
 * 기본 단위가 있는 열은 "그대로"(원래 값)로 묶지 않는다. 없으면 원래 값으로 묶는다.
 */
export function groupTransformOf(column: ColumnMetaSource): GroupingTransform | undefined {
  const declared = metaOf(column)?.groupTransform;
  // `null` = 열이 "그대로" 를 골랐다 — 날짜 열의 기본 `date` 도 쓰지 않는다
  if (declared !== undefined) return declared ?? undefined;
  const kind = columnDataType(column);
  return kind === "date" || kind === "datetime" ? "date" : undefined;
}

/**
 * 그룹 설정에서 고를 단위 목록 — 열이 정한 목록, 없으면 날짜 · 시각 열만 기본 목록이 있다(숫자 · 글자 열은 빈 목록).
 * 기본 단위가 목록에 없으면 앞에 붙인다 — 그래야 설정에서 기본으로 돌아올 수 있고 저장 상태 정리가 기본을 버리지 않는다.
 */
export function groupTransformOptionsOf(column: ColumnMetaSource): readonly GroupingTransform[] {
  const options = metaOf(column)?.groupTransforms?.filter(isGroupingTransform) ?? groupingTransformsFor(columnDataType(column));
  const fallback = groupTransformOf(column);
  return isGroupingTransform(fallback) && !options.includes(fallback) ? [fallback, ...options] : options;
}

/**
 * 저장한 보기 · 주소에서 받을 단위. 숫자 열은 선택지에 없어도 `range_10k` ~ `range_100m` 을 받는다 —
 * 1.8 전에는 기본 선택지였으므로, 그때 저장한 보기가 단위를 새로 적은 뒤에 원래 값 묶기로 바뀌지 않게 한다.
 */
export function acceptedGroupTransformsOf(column: ColumnMetaSource): readonly GroupingTransform[] {
  const options = groupTransformOptionsOf(column);
  return columnDataType(column) === "number" ? [...options, ...NUMBER_GROUPING_TRANSFORMS] : options;
}

/** 통합 열의 기본 묶는 방식 — 정하지 않았으면 `undefined`(= `levels`) */
export function groupCascadeOf(column: ColumnMetaSource): CascadeGrouping | undefined {
  return metaOf(column)?.groupCascade;
}

/**
 * 그룹 기준이 될 수 있는가 — **`enableGrouping: true`로 결정된 열만.** 기본은 false.
 *
 * 열 머리 메뉴 "그룹 기준에 추가" · 그룹 바 "+" 목록 · 머리 끌어 놓기가 **모두 이것 하나**로 판정한다.
 * dataType·집계 선언으로 추측하지 않는다 — 숫자여도 참조 번호는 범주고, 날짜로 묶는 것도 자연스럽다.
 * 추측을 고칠 때마다 누군가의 열이 틀리게 갈려서, 열 선언과 앱·표의 기본값을 따른다.
 *
 * 정의(`TableColumnDef`)든 TanStack `column.columnDef` 든 받는다.
 *
 * @param column - 대상 열.
 */
export function isGroupableColumn(column: { enableGrouping?: boolean } | undefined): boolean {
  return column?.enableGrouping === true;
}

/**
 * 앱이 열에 싣는 자기 칸(`custom`)의 타입 — 라이브러리는 비워 두고 앱이 한 곳에서 모듈 보강으로 채운다:
 *
 * ```ts
 * import "kokotable"; // 이 줄이 있어야 보강이 된다 — 없으면 선언 파일이 모듈을 통째로 대신해 export 가 사라진다
 * declare module "kokotable" { interface ColumnCustom { exportWidth?: number } }
 * ```
 *
 * 그러면 쓰는 쪽(`custom` 칸)과 읽는 쪽(`customOf`)이 같은 선언 하나로 검사된다. 비어 있는 동안은 아무 객체나 받는다.
 */
export interface ColumnCustom {}

/**
 * 소비 앱 확장 슬롯(`meta.custom`) 읽기 — 열의 `custom` 에 적은 것. 라이브러리는 읽지 않는다.
 * 타입은 앱이 선언한 `ColumnCustom` 이다. 제네릭으로 반환 타입을 지정할 수도 있다.
 */
export function customOf<Ext = ColumnCustom>(column: ColumnMetaSource): Ext | undefined {
  return metaOf(column)?.custom as Ext | undefined;
}

// ── 컬럼 선언 트리 (다단 헤더) ──

/** 중첩 `columns`(TanStack `GroupColumnDef`) — 있으면 그 배열, 없으면 undefined */
function childColumnDefs<T extends RowData>(column: unknown): TableColumnDefs<T> | undefined {
  const nested = (column as { columns?: unknown } | undefined)?.columns;
  return Array.isArray(nested) && nested.length > 0 ? (nested as TableColumnDefs<T>) : undefined;
}

/** 이 선언이 컬럼 그룹(다단 헤더의 묶음 노드)인가
 * @param column - 대상 열.
 */
export function isColumnGroupDef(column: unknown): boolean {
  return childColumnDefs(column) !== undefined;
}

/**
 * 컬럼 **선언 배열**을 leaf 까지 평탄화한다 — 중첩 `columns`(다단 헤더)를 타고 내려간다.
 *
 * 선언 배열을 직접 읽는 쪽(연산자 파생 · 필터 값 해석 · AI 메타)은 전부 이걸 거친다.
 * 한 겹만 돌면 그룹 안 컬럼이 **타입 오류 없이 조용히 빠진다** — TanStack `ColumnDef` 유니온에
 * `GroupColumnDef` 가 있어 중첩 선언이 타입을 그냥 통과하고, 렌더는 `getAllFlatColumns()` 를 쓰니
 * 멀쩡해서 더 늦게 드러난다.
 *
 * 그룹 노드 자체는 돌려주지 않는다 — 필터·메타의 대상이 아니고 `id` 가 없을 수도 있다
 * (TanStack 이 `header` 문자열로 만든다).
 *
 * 중첩이 없으면 **입력 배열을 그대로** 돌려준다(참조 동일) — 그룹 없는 표에서 메모가 깨지지 않는다.
 */
export function flattenColumnDefs<T extends RowData>(columns: TableColumnDefs<T>): TableColumnDefs<T> {
  if (!columns.some((column) => isColumnGroupDef(column))) return columns;
  return leafColumnDefs(columns).map((leaf) => leaf.column);
}

/** 선언의 leaf 와 그 위 묶음들(바깥 → 안쪽) — 묶음 이름까지 읽는 쪽이 쓴다. 묶음이 없으면 `parents` 는 빈 배열 */
export function leafColumnDefs<T extends RowData>(
  columns: TableColumnDefs<T>,
): Array<{ column: TableColumnDef<T, any>; parents: TableColumnDefs<T> }> {
  const out: Array<{ column: TableColumnDef<T, any>; parents: TableColumnDefs<T> }> = [];
  const walk = (list: TableColumnDefs<T>, parents: TableColumnDefs<T>): void => {
    for (const column of list) {
      const children = childColumnDefs<T>(column);
      if (children) walk(children, [...parents, column]);
      else out.push({ column, parents });
    }
  };
  walk(columns, []);
  return out;
}

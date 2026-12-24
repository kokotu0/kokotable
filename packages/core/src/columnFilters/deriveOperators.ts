import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef, TableColumnDefs, ColumnMeta } from "../types/column";
import type { FilterOperator, FilterVariant } from "../filters/operators";
import { OPERATORS_BY_VARIANT } from "../filters/operators";
import { filterKindVariant, resolveFilterKind } from "../filters/kind";
import { cascadeLevelsOf } from "../columns/presets/cascade";
import { flattenColumnDefs } from "../columns/read";

/** 컬럼 id — `id` 우선, 없으면 `accessorKey` */
export function columnKey<T extends RowData>(column: TableColumnDef<T>): string | undefined {
  const withKey = column as { id?: string; accessorKey?: unknown };
  if (withKey.id) return withKey.id;
  if (withKey.accessorKey != null) return String(withKey.accessorKey);
  return undefined;
}

/** `filter.variant` 미지정 시 데이터 타입에서 유추 */
export function inferVariant(meta?: ColumnMeta): FilterVariant {
  switch (meta?.dataType) {
    case "number": return "number";
    case "date": return "date";
    case "datetime": return "datetime";
    case "boolean": return "boolean";
    case "enum":
    case "select": return "select";
    // 선택지가 있는 글자 열 — `defineColumns` 는 enum 열을 만들지 않고 글자 열에 선택지를 얹는다
    default: return meta?.selectOptions !== undefined || meta?.optionsLoad !== undefined ? "select" : "text";
  }
}

/** `filter.variant` > kind 의 힌트(`variant`/`dataKind`) > `meta.dataType` 유추 */
export function resolveVariant<T extends RowData>(column: TableColumnDef<T>): FilterVariant {
  if (column.filter?.variant) return column.filter.variant;
  const kind = resolveFilterKind(column);
  if (kind) return filterKindVariant(kind);
  return inferVariant(column.meta);
}

/** `filter.operators` > kind 의 `offered`(없으면 전체) > `OPERATORS_BY_VARIANT[variant]` */
export function resolveOperatorOptions<T extends RowData>(
  column: TableColumnDef<T>,
): readonly FilterOperator[] {
  const declared = column.filter?.operators as readonly FilterOperator[] | undefined;
  if (declared) return declared;
  const kind = resolveFilterKind(column);
  if (kind) return (kind.offered ?? kind.operatorNames) as readonly FilterOperator[];
  return OPERATORS_BY_VARIANT[resolveVariant(column)];
}

/**
 * 컬럼 정의에서 기본 연산자 맵을 만든다.
 *
 * 결과는 열 정의의 파생값이다. `useMemo(() => deriveOperators(columns), [columns])` 로 재사용할 수 있다.
 */
export function deriveOperators<T extends RowData>(
  columns: TableColumnDefs<T>,
): Record<string, FilterOperator> {
  const result: Record<string, FilterOperator> = {};

  // 중첩 `columns`(다단 헤더) 안의 leaf 까지 — 한 겹만 돌면 그룹 안 컬럼이 필터 패널에서 사라진다
  for (const column of flattenColumnDefs(columns)) {
    const key = columnKey(column);
    if (!key) continue;
    /**
     * 필터를 끈 열은 연산자를 만들지 않는다.
     *
     * 걸 수 없는 필터의 연산자는 요청에도 필터 패널에도 쓸모가 없다. 일정표처럼
     * 응답의 날짜 칸을 접어 그리는 **표시 전용 잎**이 수십 개인 화면에서는 그 연산자만 수십 개가 매 요청에 붙는다.
     * cascade 레벨 키는 컬럼이 없어도 서버가 쓰므로 이 아래에서 따로 넣는다 — 여기서 끊지 않는다.
     */
    if ((column as { enableColumnFilter?: boolean }).enableColumnFilter === false) {
      for (const level of cascadeLevelsOf(column) ?? []) {
        result[level.key] = (level.operator
          || level.operatorOptions?.[0]
          || "inArray") as FilterOperator;
      }
      continue;
    }

    const spec = column.filter;
    const options = resolveOperatorOptions(column);
    // 명시 기본값 > 명시 목록의 첫 항목(기존 규칙) > kind 의 기본 연산자 > 후보 첫 항목
    const kindDefault = resolveFilterKind(column)?.defaultOperator as FilterOperator | undefined;
    result[key] = (spec?.defaultOperator as FilterOperator | undefined)
      ?? (spec?.operators ? options[0] : undefined)
      ?? kindDefault
      ?? options[0]
      ?? "contains";

    // 통합 cascade: 레벨 키는 컬럼이 없어도 서버 필터 연산자가 필요하다
    for (const level of cascadeLevelsOf(column) ?? []) {
      result[level.key] = (level.operator ||
        level.operatorOptions?.[0] ||
        "inArray") as FilterOperator;
    }
  }

  return result;
}

/**
 * 파생 → 초기 오버라이드 → 사용자 변경분 순으로 겹친다.
 * 사용자 변경분을 비우면 파생·초기 연산자로 돌아간다.
 *
 * @param derived - 열 정의에서 도출한 연산자 맵.
 * @param initial - 초기 검색 상태의 연산자 맵.
 * @param overrides - 가장 높은 우선순위로 덮어쓸 연산자 맵.
 */
export function mergeOperators(
  derived: Record<string, FilterOperator>,
  initial?: Record<string, FilterOperator>,
  overrides?: Record<string, FilterOperator>,
): Record<string, FilterOperator> {
  return { ...derived, ...initial, ...overrides };
}

/**
 * 테이블 인스턴스에서 우리 `ColumnMeta` **전체**를 꺼낸다 — meta 를 통째로 넘겨야 하는 자리
 * (셀 렌더러 `ctx.meta`, export `ExportColumn.meta`) 전용이다. 특정 키를 읽을 때는 그 키의 모듈 접근자
 * (`headerMetaOf` · `cellDecorOf` · `linkOf` · `editOf` …) 를 쓴다.
 *
 * `ColumnDef.meta` 의 타입은 TanStack 의 `ColumnMeta` 인터페이스다. 우리는 전역
 * module augmentation 대신 `TableColumnDef` 교차 타입으로 meta 를 얹었기 때문에
 * (augmentation 은 이 패키지를 안 쓰는 소비자에게까지 새어 나간다), 인스턴스
 * 경유로 읽을 때는 이 헬퍼로 한 번만 좁힌다.
 *
 * @param columnDef - 메타를 읽을 열 정의.
 */
export function columnMetaOf<Ext = {}>(
  columnDef: { meta?: unknown } | undefined,
): ColumnMeta<Ext> | undefined {
  return columnDef?.meta as ColumnMeta<Ext> | undefined;
}

export function columnMap<T extends RowData>(
  columns: TableColumnDefs<T>,
): Map<string, TableColumnDef<T>> {
  const map = new Map<string, TableColumnDef<T>>();
  for (const column of flattenColumnDefs(columns)) {
    const key = columnKey(column);
    if (key) map.set(key, column);
  }
  return map;
}

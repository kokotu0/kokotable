import type { RowData } from "@tanstack/react-table";
import type { TableColumnDef, TableColumnDefs } from "../../../../core/src/types/column";
import type { VirtualColumnSpec } from "../../../../core/src/contract";
import { formatByDataType } from "../../../../core/src/columns/cellDecor";
import { cellOptionLabelsOf } from "../../../../core/src/columns/cellDecor";
import { tableLocaleOf } from "../../../../core/src/tableLocale";
import { DEFAULT_OPTION_LABELS } from "../../../../core/src/columns/optionLabels";
import { isReducedId } from "../../../../core/src/columns/reduce";
import { describeColumns } from "../../../../core/src/addons/describeColumns";
import { markFormulaDisplayColumn } from "../../../../core/src/formulaColumns/evaluate";
import type { VirtualColumnField, VirtualColumnType } from "./expression";
import type { VirtualColumn } from "./useFormulaColumns";

/** `virtualColumnDefs` 의 옵션 — 슬롯별 헤더 이름·열 폭·필터 UI 노출 여부를 정한다. */
export interface VirtualColumnDefsOptions {
  /** 슬롯 → 헤더 이름. 없으면 슬롯 키가 헤더가 된다 (`useVirtualColumns().names`) */
  names?: Record<string, string>;
  /** 열 폭 */
  size?: number;
  /** 필터 UI 에 노출할지. 기본 false — 카드 섹션이 필터를 맡는다 */
  filterable?: boolean;
}

function dataTypeOf(type: VirtualColumnType | undefined) {
  return type === "boolean" ? "boolean" : type === "string" ? "text" : "number";
}

/**
 * 식 열을 **표시 컬럼**으로 만든다.
 *
 * 값은 서버 모드면 서버가, 클라이언트 모드면 엔진(`filterAndSortRows`)이 식을 평가해 행에 `{ vc_1: 123 }` 처럼
 * 실어 준다. 이 헬퍼는 그 필드를 읽는 `accessorFn` 컬럼을 만들어 실린 값이 표에 보이게 한다. `useDataTable({ columns })` 에 기본 컬럼과 함께 넘긴다.
 *
 * `spec` 은 `search.request.virtualColumns` 든 `useVirtualColumns().columns` 든 받는다.
 *
 * @param spec - 요청의 식 열 명세 또는 UI 식 열 목록.
 */
export function virtualColumnDefs<T extends RowData>(
  spec: Record<string, VirtualColumnSpec> | ReadonlyArray<VirtualColumn> | undefined,
  options: VirtualColumnDefsOptions = {},
): TableColumnDefs<T> {
  if (!spec) return [];
  const entries: Array<{ slotKey: string; name: string; type: VirtualColumnType }> = Array.isArray(spec)
    ? (spec as ReadonlyArray<VirtualColumn>).map((c) => ({ slotKey: c.slotKey, name: c.name, type: c.type }))
    : Object.entries(spec as Record<string, VirtualColumnSpec>).map(([slotKey, value]) => ({
        slotKey,
        name: options.names?.[slotKey] ?? slotKey,
        type: value.type ?? "number",
      }));

  // 표시 열이라고 표시해 둔다 — 클라이언트 엔진이 표의 열(이름 겹침 · 참조 검사)로 보지 않게
  return entries.map(({ slotKey, name, type }): TableColumnDef<T, unknown> => markFormulaDisplayColumn({
    id: slotKey,
    header: options.names?.[slotKey] ?? name,
    accessorFn: (row) => (row as Record<string, unknown>)[slotKey],
    // 숫자는 콤마 포맷(`type: "number"` 열과 같은 규칙), 참/거짓은 글자로
    // 참/거짓 문구는 표가 셀에 실어 주는 Provider 문구(`labels.ui.booleanTrue` · `booleanFalse`)를 따른다
    cell: (ctx) => {
      const value = ctx.getValue();
      if (type === "boolean") {
        if (value === null || value === undefined) return "";
        const labels = { ...DEFAULT_OPTION_LABELS, ...cellOptionLabelsOf(ctx) };
        return value ? labels.booleanTrue : labels.booleanFalse;
      }
      return formatByDataType(value, dataTypeOf(type), tableLocaleOf(ctx.table));
    },
    ...(options.size !== undefined ? { size: options.size } : {}),
    enableSorting: true,
    enableGrouping: false,
    meta: { dataType: dataTypeOf(type) },
    filter: options.filterable ? { variant: type === "number" ? "number" : type === "boolean" ? "boolean" : "text" } : { hidden: true },
  }));
}

/**
 * 수식에 참조할 수 있는 필드 목록 — `describeColumns(columns)` 로 컬럼 id·헤더를 뽑는다.
 * 표시 전용 컬럼(`koko-`)과 값 보관 전용(`visibility: "never"`) 컬럼, 식 열 자신(`vc_`), 목록을 줄인 열(`reduce`)은 제외한다.
 *
 * @param options - 식 열 자체를 제외할 슬롯 접두사. 기본 vc_.
 */
export function virtualColumnFields<T extends RowData>(
  columns: TableColumnDefs<T>,
  options: { slotPrefix?: string } = {},
): VirtualColumnField[] {
  const prefix = options.slotPrefix ?? "vc_";
  return describeColumns(columns)
    .filter((c) => c.visibility !== "never" && !c.id.startsWith(prefix) && !isReducedId(c.id))
    .map((c) => ({ key: c.id, header: c.header }));
}

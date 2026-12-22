/**
 * 편집 슬라이스 — `edit`.
 *
 * 쓰는 곳: `ColumnBuilder.setEdit` · props 의 `edit`.
 * 읽는 곳: mui `content/TableContent.tsx`(편집 진입·커밋) · `content/BodyCell.tsx` · `content/EditCell.tsx`(입력 컴포넌트).
 */
import type { EditKind, EditSpec, SelectOption } from "../types/column";
import type { ColumnMetaSource } from "./read";
import { columnDataType, hasSelectOptions } from "./read";
import { valueOptionsOf } from "./cellDecor";
import type { OptionLabels } from "./optionLabels";

/** 열 meta 의 편집 슬라이스 — `edit`(편집 선언)을 담는다. 읽기는 `editOf` · `editKindOf` · `editOptionsOf`. */
export interface EditMeta {
  /**
   * 편집 선언. 실제 입력 컴포넌트는 렌더러 패키지가 그린다 —
   * 코어가 MUI 를 모르는 채로 편집 가능 여부·방식을 표현하기 위한 자리다.
   */
  edit?: EditSpec<any>;
}

/** 편집 선언 읽기 — 없으면 `undefined` */
export function editOf<T = any>(column: ColumnMetaSource): EditSpec<T> | undefined {
  return (column?.meta as EditMeta | undefined)?.edit as EditSpec<T> | undefined;
}

/**
 * 편집 입력의 종류 — 준 `kind`, 없으면 데이터 종류와 선택지에서:
 * 참거짓 → `boolean`, 선택지가 있으면 `select`, 숫자 → `number`, 날짜 → `date` · `datetime`, 그 밖 → `text`.
 * 편집이 꺼졌거나 없으면 `undefined`.
 */
export function editKindOf(column: ColumnMetaSource): EditKind | undefined {
  const spec = editOf(column);
  if (!spec?.enabled) return undefined;
  if (spec.kind) return spec.kind;
  const dataType = columnDataType(column);
  if (dataType === "boolean") return "boolean";
  if (hasSelectOptions(column) || Array.isArray(spec.options)) return "select";
  if (dataType === "number") return "number";
  if (dataType === "date" || dataType === "datetime") return dataType;
  return "text";
}

/**
 * 고르기 편집의 목록 — 열의 선택지("전체" 항목은 뺌, 문구는 `labels` 로 바꿈).
 * `edit.options` 가 함수면 그 목록을 행마다 좁힌다. 배열을 주면 열의 선택지 대신 그 목록을 쓴다.
 *
 * 쓰지 않는 선택지(`inactive`)는 빼되, 그 칸이 이미 가진 값(`current`)이면 남긴다 — 옛 행을 열었을 때 값이 비어 보이지 않게.
 *
 * @param row - 대상 행.
 * @param labels - 표시 문구를 재정의하는 라벨 묶음.
 * @param current - 그 칸의 지금 값.
 */
export function editOptionsOf<T = any>(
  column: ColumnMetaSource, row: T, labels?: Partial<OptionLabels>, current?: unknown,
): SelectOption[] {
  const given = editOf<T>(column)?.options;
  const options = valueOptionsOf(column, labels) ?? [];
  const list = Array.isArray(given) ? given : typeof given === "function" ? given(row, options) : options;
  const keep = current === null || current === undefined ? undefined : String(current);
  return list.some((option) => option.inactive) ? list.filter((option) => !option.inactive || option.value === keep) : list;
}

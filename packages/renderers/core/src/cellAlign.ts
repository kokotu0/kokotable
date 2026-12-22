import { headerMetaOf, type HeaderMeta } from "../../../core/src/columns/headerMeta";

/** 셀 가로 정렬 값 — 헤더·본문 셀·그룹 행 집계 셀이 같이 쓴다. 표 기본은 `"center"` 다. */
export type CellAlign = "left" | "center" | "right";

/** 코어 헤더 슬라이스(`columns/headerMeta.ts`)의 규칙 부분. */
export type HeaderRuleMeta = Pick<HeaderMeta, "headerTooltip" | "headerAlign" | "align">;

/**
 * 컬럼 정의에서 헤더 규칙 meta(헤더 툴팁·헤더 정렬·셀 정렬)를 읽는다.
 * @deprecated 코어 `headerMetaOf` 의 얇은 별칭 — 새 코드는 코어 접근자를 직접 쓴다
 *
 * @param columnDef - 메타를 읽을 열 정의.
 */
export function headerRuleMetaOf(columnDef: { meta?: unknown } | undefined): HeaderRuleMeta {
  return headerMetaOf(columnDef);
}

/** 표 전체 기본 정렬 — 타입별로 갈라 놓지 않고 하나로 맞춘다 */
export const DEFAULT_CELL_ALIGN: CellAlign = "center";

/**
 * 컬럼 정렬 — **헤더·본문 셀·그룹 행 집계 셀이 같은 값**을 쓴다.
 * 우선순위: 컬럼 `setAlign`(`headerMetaOf(column).align`) > 표 옵션(`TableContent cellAlign` /
 * `features.cellAlign` / Provider `defaults.cellAlign`) > `DEFAULT_CELL_ALIGN`(center).
 * dataType 으로 자동 판정하지 않는다 — 숫자만 오른쪽, 나머지 왼쪽 식으로 갈라 놓으면 그룹 집계와
 * 어긋나 보였고, 화면마다 기준이 달라졌다. 타입별 정렬이 필요하면 컬럼 정의에서 명시한다.
 *
 * @param columnDef - 메타를 읽을 열 정의.
 */
export function resolveCellAlign(columnDef: { meta?: unknown } | undefined, fallback: CellAlign = DEFAULT_CELL_ALIGN): CellAlign {
  return headerMetaOf(columnDef).align ?? fallback;
}

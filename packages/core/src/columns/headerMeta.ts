/**
 * 헤더·정렬 슬라이스 — `align · headerAlign · headerTooltip · header`(헤더 정의).
 *
 * `setHeader({ label, tooltip, def })`와 `setAlign({ cell, header })`의 값을
 * 렌더러가 `headerMetaOf`로 읽어 헤더 정의와 정렬을 결정한다.
 */
import type { CellAlign } from "../types/column";
import type { ColumnMetaSource } from "./read";

/**
 * 헤더 정의 참조 — 렌더러 헤더 정의의 id 또는 정의 객체. 코어는 `id` 만 안다
 * (mui 의 `defineHeader` 결과가 그대로 들어온다).
 */
export type HeaderDefRef = string | { id: string };

/** 열 meta 의 헤더 슬라이스 — 칸·머리글 정렬, 머리글 툴팁, 헤더 정의를 담는다. 읽기는 `headerMetaOf`. */
export interface HeaderMeta {
  /** 셀 내용 정렬 — 렌더러가 읽는다. 미지정 시 표 기본(`cellAlign`) */
  align?: CellAlign;
  /** 헤더 정렬 — 미지정 시 `align` 을 따른다 */
  headerAlign?: CellAlign;
  /** 헤더에 마우스를 올리면 보이는 설명 */
  headerTooltip?: string;
  /** 헤더 정의 — Provider `headers[]` 또는 내장(`default` · `compact`) id, 혹은 정의 객체 */
  header?: HeaderDefRef;
  /** 머리를 함수로 그리는 열의 이름 글자 — 열 메뉴 · 폭 손잡이의 접근명과 '헤더 복사' 가 쓴다 */
  headerText?: string;
  /** 자리를 옮기지 않는 열 — 끌기와 메뉴의 이동에서 빠지고, 다른 열도 이 열을 넘어가지 않는다 */
  orderFixed?: boolean;
}

/** 헤더 슬라이스 읽기 — 없으면 빈 객체 */
export function headerMetaOf(column: ColumnMetaSource): HeaderMeta {
  const meta = column?.meta as HeaderMeta | undefined;
  return {
    ...(meta?.align !== undefined ? { align: meta.align } : {}),
    ...(meta?.headerAlign !== undefined ? { headerAlign: meta.headerAlign } : {}),
    ...(meta?.headerTooltip !== undefined ? { headerTooltip: meta.headerTooltip } : {}),
    ...(meta?.header !== undefined ? { header: meta.header } : {}),
    ...(meta?.headerText !== undefined ? { headerText: meta.headerText } : {}),
    ...(meta?.orderFixed !== undefined ? { orderFixed: meta.orderFixed } : {}),
  };
}

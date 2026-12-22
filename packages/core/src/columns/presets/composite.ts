/**
 * 합성 집계 열 — `h.composite`. 슬라이스 `AggRenderMeta { aggRender }`.
 * 읽는 곳: mui `grouping/groupRow.tsx`(그룹 행 집계 셀 — 있으면 칩 대신 이 렌더러를 부른다).
 */
import type { RowData } from "@tanstack/react-table";
import type { AggRenderFn, ValueOfKey } from "../../types/column";
import { ColumnBuilderImpl } from "../ColumnBuilder";
import type { ColumnBuilder, CompositeProps } from "../props";
import type { ColumnKey } from "../../types/column";
import type { ColumnMetaSource } from "../read";
import { assignMeta } from "../internal";
import { applyColumnProps, createBuilder, keepFilterHidden } from "../applyProps";

/** 합성 열(`h.composite`)의 부품 하나 — 서버가 집계할 열 `key` 와 집계 함수 `agg`. 부품마다 숨김 집계 열이 딸려 나온다 */
export interface CompositeComponent {
  /** 복합 열을 구성하는 원본 필드 경로. */
  key: string;
  /** 서버 집계 함수 — `sum` / `avg` / `min` / `max` / `count_distinct` */
  agg: string;
}

/** 열 meta 의 합성 집계 슬라이스 — 그룹 행 집계 셀을 그리는 `aggRender` 를 담는다. 읽기는 `aggRenderOf`. */
export interface AggRenderMeta {
  /** 합성 집계 행 렌더러 — `({ value, columnId, allAggregates }, column)` 로 불린다 */
  aggRender?: AggRenderFn;
}

/** 합성 집계 렌더러 읽기 — 없으면 `undefined` */
export function aggRenderOf(column: ColumnMetaSource): AggRenderFn | undefined {
  return (column?.meta as AggRenderMeta | undefined)?.aggRender;
}

/**
 * 합성 집계 렌더러 쓰기 — `aggRenderOf` 의 짝.
 *
 * 프리셋을 소비 앱에서 다시 정의할 때 쓰는 공개 통로다 — 렌더러가 그룹 행 집계 셀에서 읽는다.
 * 이 슬라이스를 쓰는 유일한 공식 방법이라, 임의 meta 키를 쓸 길은 여전히 열지 않는다.
 *
 * @param builder - 설정을 적용할 열 빌더.
 */
export function setAggRender<B extends ColumnBuilder<any, any, any>>(builder: B, aggRender: AggRenderFn): B {
  return assignMeta(builder, { aggRender });
}

/**
 * `h.composite` — 여러 부품 열을 서버가 집계해 한 칸으로. 정렬·그룹 끔, 필터 숨김, 칸은 앱이 그린다(`cell` 꼭).
 * 부품마다 숨김(`never`) 집계 열이 이 빌더에 딸려 보이는 열 **앞**에 펼쳐진다(요청의 `aggregation` 순서가 지금과 같게).
 */
export function compositeColumn<T extends RowData>() {
  return <K extends ColumnKey<T>>(p: CompositeProps<T, K>): ColumnBuilder<T, ValueOfKey<T, K>, "composite"> => {
    const display = createBuilder<T, "composite">(p.key, p.header, "text");
    display.leading.push(...p.components.map(({ key, agg }) =>
      new ColumnBuilderImpl<T>(key, key, "number").setVisibility({ column: "never" }).setAgg({ aggregations: [agg] })));
    display.setSort(false).setGroup(false);
    if (p.aggRender) assignMeta(display, { aggRender: p.aggRender });
    const { components: _components, aggRender: _aggRender, key: _key, ...props } = p;
    applyColumnProps(display, props);
    return keepFilterHidden(display, props);
  };
}

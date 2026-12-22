/**
 * 구조 값 열 모듈 전용 — 패키지 index 에서 내보내지 않는다.
 *
 * 빌더의 공개 타입(`ColumnBuilder`)에는 meta 를 통째로 쓰는 메서드도, 정의 객체(`column`)도 없다. 구조 값 열
 * (`columns/presets/*`)이 자기 슬라이스를 저장할 때만 이 함수를 거친다 — 물리적 저장은 TanStack 이
 * 유일하게 열어 둔 `columnDef.meta` 지만, 어느 키를 누가 쓰는지는 각 모듈이 정한다.
 */
import type { RowData } from "@tanstack/react-table";
import type { ColumnMeta } from "../types/column";
import { isColumnBuilder, type ColumnBuilderImpl } from "./ColumnBuilder";
import type { ColumnBuilder } from "./props";

/** 공개 타입의 빌더 → 패키지의 빌더. 패키지가 만들지 않은 빌더면 던진다 */
export function builderImpl<T extends RowData, V>(builder: ColumnBuilder<T, V, any>): ColumnBuilderImpl<T, V, any> {
  if (!isColumnBuilder(builder)) throw new Error("[koko-table] createColumnHelper 가 만든 빌더가 아닙니다");
  return builder as ColumnBuilderImpl<T, V, any>;
}

/**
 * 슬라이스 얕은 병합 — 구조 값 열 모듈이 meta 를 쓰는 **유일한** 통로.
 *
 * 팩을 만드는 사람이 같은 꼴의 열을 다시 정의할 수 있게, 구조 값 열 모듈은 자기 슬라이스의
 * **공개 세터**(`setRelationColumns` · `setLinearConfig` …)를 내보낸다. 그 세터들도 여기를 거친다.
 */
export function assignMeta<B extends ColumnBuilder<any, any, any>>(builder: B, slice: Partial<ColumnMeta>): B {
  builderImpl(builder).mergeMeta(slice);
  return builder;
}

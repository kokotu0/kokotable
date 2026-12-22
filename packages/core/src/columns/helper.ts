/**
 * `createColumnHelper` — 데이터 종류 넷(`text` · `number` · `date` · `boolean`), 구조 값 열 셋(`relation` · `linear` ·
 * `composite`), 그리기만 하는 열 `display`, 팩을 더하는 `extend`.
 *
 * 모든 열이 같은 차례로 선다(demo-site/docs/column-definition.md '순서와 병합 규칙'):
 * ① 생성자(id · 값 읽기 · 데이터 종류의 기본 필터와 기본 셀) → ② 그 종류의 기본값 → ③ 그 종류만의 칸 →
 * ④ 공통 칸을 `applyColumnProps` 가 정해진 순서로 같은 이름 메서드에 넘김 → ⑤ 그 뒤에 부른 `.setX()` 가 마지막에 이김.
 * 구조 값 열이 쓰는 meta 슬라이스와 그 접근자는 그 모듈(`columns/presets/*`) 안에 있다.
 */
import type { RowData } from "@tanstack/react-table";
import type { ColumnDataType } from "../types/column";
import { ColumnBuilderImpl } from "./ColumnBuilder";
import type { ColumnDataKind, ColumnFactory, ColumnHelper, ColumnProps, DisplayProps } from "./props";
import { applyColumnProps, createBuilder, headerLabel, keepFilterHidden, type CommonProps } from "./applyProps";
import { relationColumn } from "./presets/relation";
import { linearColumn } from "./presets/linear";
import { compositeColumn } from "./presets/composite";

export type { ColumnFactory, ColumnHelper };
export { applyColumnProps };

function makeBase<T extends RowData>() {
  const kind = <D extends ColumnDataKind>(dataType: (p: any) => ColumnDataType) =>
    (p: ColumnProps<T, string, any, D> & { withTime?: boolean }) =>
      applyColumnProps(createBuilder<T, D>(p.key, p.header, dataType(p)), p);

  return {
    text: kind<"text">(() => "text"),
    number: kind<"number">(() => "number"),
    date: kind<"date">((p) => (p.withTime ? "datetime" : "date")),
    boolean: kind<"boolean">(() => "boolean"),
    relation: relationColumn<T>(),
    linear: linearColumn<T>(),
    composite: compositeColumn<T>(),

    /**
     * 그리기만 하는 열 — 값을 읽지 않고(`accessorFn` 없음) `cell` 로 그린다. 두 칸을 합쳐 그리는 열(이름 + 전화)처럼
     * 값 하나에 매이지 않는 열을 키를 꾸며 내지 않고 만든다. 필터·정렬·묶기·집계가 꺼진 것이 기본이고 내보내기에서 빠진다.
     * TanStack `columnHelper.display()` 와 같은 낱말이다.
     */
    display: (p: DisplayProps<T>) => {
      const builder = new ColumnBuilderImpl<T, any, "display">(p.id, headerLabel(p.header), "text", { accessor: false });
      builder.setSort(false).setGroup(false).setAgg(false);
      const { id: _id, ...props } = p;
      applyColumnProps(builder, props as CommonProps);
      return keepFilterHidden(builder, props as CommonProps);
    },
  };
}

/**
 * 열 헬퍼 — 인자를 받지 않는다. 팩은 `extend` 로 더하고, 팩의 열도 빌더 **하나**를 돌려준다.
 *
 * @example
 * const h = createColumnHelper<Row>().extend((self) => ({
 *   money: (p: { key: "amount"; header: string }) => self.number({ ...p, cell: { format: { currency: "KRW" } } }),
 * }));
 * h.money({ key: "amount", header: "금액" }); // 타입 추론됨
 */
export function createColumnHelper<T extends RowData>(): ColumnHelper<T> {
  const attach = <H extends object>(helper: H): H & { extend: unknown } => {
    const withExtend = helper as H & { extend: (ext: unknown) => unknown };
    withExtend.extend = (ext: unknown) => {
      const resolved = typeof ext === "function" ? (ext as (self: unknown) => object)(withExtend) : ext;
      return attach(Object.assign(Object.create(Object.getPrototypeOf(withExtend)), withExtend, resolved));
    };
    return withExtend;
  };

  return attach(makeBase<T>()) as unknown as ColumnHelper<T>;
}

/**
 * 열 하나가 서는 차례의 조각 — 생성자(①)와 공통 칸 넘기기(④). 헬퍼(`helper.ts`)·구조 값 열(`presets/*`)이 같이 쓴다.
 */
import type { RowData } from "@tanstack/react-table";
import type { ColumnDataType } from "../types/column";
import { ColumnBuilderImpl } from "./ColumnBuilder";
import type { CellProp, ColumnBuilder, ColumnDataKind, ColumnProps, HeaderProp } from "./props";

/** 머리글 칸의 글자 */
export function headerLabel(header: HeaderProp): string {
  return typeof header === "string" ? header : header.label;
}

/** 생성자 — id · 값 읽기 · 데이터 종류의 기본 필터와 기본 셀(①) */
export function createBuilder<T extends RowData, D extends ColumnDataKind = ColumnDataKind>(
  key: string, header: HeaderProp, dataType: ColumnDataType,
): ColumnBuilderImpl<T, any, D> {
  return new ColumnBuilderImpl<T, any, D>(key, headerLabel(header), dataType);
}

/** 공통 칸 — `key` 를 뺀 것. 그 열 종류만의 칸이 섞여 있어도 아는 칸만 읽는다 */
export type CommonProps = Omit<Partial<ColumnProps<any, string, any, any>>, "key">;

/**
 * 공통 칸을 같은 이름 메서드에 정해진 순서로 넘긴다(④): `header` → 폭 → `visibility` → `options` → `filter` → `sort` →
 * `group` → `agg` → `custom` → `cell` → `edit` → `align`. 준 칸만 부른다.
 *
 * `options` 가 `filter` 보다 먼저인 것은 선택지가 필터를 고르기로 바꾼 뒤 앱이 준 `filter.variant` 가 이기게 하려는 것이다.
 * 팩을 만드는 사람은 기본값을 먼저 걸고 이것으로 앱의 props 를 얹는다.
 *
 * @param builder - 설정을 적용할 열 빌더.
 * @param props - 부품에 전달할 속성.
 */
export function applyColumnProps<B extends ColumnBuilder<any, any, any>>(builder: B, props: CommonProps): B {
  const p = props;
  if (p.header !== undefined) builder.setHeader(p.header);
  if (p.size !== undefined || p.minSize !== undefined || p.maxSize !== undefined) {
    builder.setSizing({ size: p.size, minSize: p.minSize, maxSize: p.maxSize });
  }
  if (p.visibility !== undefined) builder.setVisibility(p.visibility);
  if (p.options !== undefined) builder.setOptions(p.options);
  // props 의 `filter.kind` 는 kind 마다 좁히지 못한다(제네릭 자리가 없다) — 메서드의 kind 꼴로 넘긴다
  if (p.filter !== undefined) builder.setFilter(p.filter as Parameters<B["setFilter"]>[0] & { kind?: undefined });
  if (p.sort !== undefined) builder.setSort(p.sort);
  if (p.group !== undefined) builder.setGroup(p.group);
  if (p.agg !== undefined) builder.setAgg(p.agg);
  if (p.custom !== undefined) builder.setCustom(p.custom);
  if (p.cell !== undefined) builder.setCell(p.cell);
  if (p.edit !== undefined) builder.setEdit(p.edit);
  if (p.align !== undefined) builder.setAlign(p.align);
  return builder;
}

/** 필터를 숨기는 것이 기본인 열(`display` · `composite`) — 앱이 `visibility.filter` 를 주지 않았으면 숨김을 지킨다 */
export function keepFilterHidden<B extends ColumnBuilderImpl<any, any, any>>(builder: B, props: CommonProps): B {
  if (props.visibility?.filter === undefined) builder.hideFilter();
  return builder;
}

/**
 * 값이 배열·객체라 글자로 그릴 수 없는 열(관계·선형)의 셀 — 앱의 렌더러가 없거나 `null` 을 돌려주면 "-".
 * 이것은 빈 값 글자가 아니라 그 열의 기본 렌더러다.
 */
export function dashCell<T extends RowData, V>(cell: CellProp<T, V, any> | undefined): CellProp<T, V, any> | undefined {
  if (cell === undefined) return undefined;
  if (typeof cell === "function") return (props) => cell(props) ?? "-";
  if (!cell.render) return cell;
  const render = cell.render;
  return { ...cell, render: (props) => render(props) ?? "-" };
}

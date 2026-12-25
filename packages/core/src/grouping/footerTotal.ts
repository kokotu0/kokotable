import type { GroupTreeNode } from "./grouping";
import type { ColumnMetaSource } from "../columns/read";
import { aggregateRows } from "./aggregate";
import { formatAggValue } from "./aggregateText";
import { compareNumbers, sumExact } from "../utils/exact";
import { tableLocaleOf } from "../tableLocale";

/**
 * 바닥 줄(`footer`)이 받는 이 쪽의 모양 — 렌더러가 footer 문맥에 `page` 로 싣는다.
 * 묶었으면 이 쪽의 맨 위 그룹 노드, 묶지 않았으면 `null`.
 */
export interface FooterPage<T = unknown> {
  /** 이 쪽의 맨 위 그룹 노드 — 묶지 않았으면 `null`. */
  groups: Array<GroupTreeNode<T>> | null;
}

/** `footerTotal` · `pageTotal` 이 읽는 footer 문맥 — TanStack footer 문맥에 렌더러가 `page` 를 더한 것. */
export interface FooterTotalContext<T = unknown> {
  /** TanStack 표 — 묶지 않았을 때 지금 쪽의 행을 읽고, 합계를 낼 열의 표기를 찾는다. */
  table: {
    getRowModel(): { rows: Array<{ getValue(columnId: string): unknown }> };
    getColumn?(columnId: string): { columnDef: ColumnMetaSource } | undefined;
  };
  /** 렌더러가 실은 이 쪽의 모양. 없으면 묶지 않은 것으로 본다. */
  page?: FooterPage<T>;
}

/** `footerTotal` 이 합치는 집계 — 그룹 노드의 값끼리 다시 합칠 수 있는 것만. */
export type FooterTotalFn = "sum" | "count" | "min" | "max" | "avg";

/** 유한한 숫자 — number 가 담지 못하는 합계는 글자로 온다 */
const numberOf = (value: unknown): number | string | undefined =>
  (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) && Number.isFinite(Number(value)) ? value : undefined;

/** 맨 위 그룹 노드의 집계를 하나로 — 노드에 그 집계가 없으면 `null` */
function combineGroups<T>(nodes: Array<GroupTreeNode<T>>, columnId: string, fn: FooterTotalFn): number | string | null {
  if (fn === "avg") {
    const sums: Array<number | string> = [];
    let count = 0;
    for (const node of nodes) {
      const values = node.aggregates?.[columnId];
      const n = numberOf(values?.count);
      const sum = numberOf(values?.sum);
      if (n !== undefined && sum !== undefined) {
        sums.push(sum);
        count += Number(n);
        continue;
      }
      if (values?.avg === null || (n === 0 && values?.sum === null)) continue;
      const avg = numberOf(values?.avg);
      if (avg === undefined) return null;
      const weight = Number(n ?? node.count);
      sums.push(Number(avg) * weight);
      count += weight;
    }
    return count === 0 ? null : Number(sumExact(sums)) / count;
  }
  const list: Array<number | string> = [];
  for (const node of nodes) {
    const raw = node.aggregates?.[columnId]?.[fn];
    if (fn !== "count" && raw === null) continue;
    const value = numberOf(raw);
    if (value === undefined) return null;
    list.push(value);
  }
  if (list.length === 0) return null;
  if (fn === "min") return list.reduce((a, b) => (compareNumbers(b, a) < 0 ? b : a));
  if (fn === "max") return list.reduce((a, b) => (compareNumbers(b, a) > 0 ? b : a));
  return sumExact(list);
}

/**
 * 이 쪽의 합계(또는 개수 · 최소 · 최대 · 평균) — 두 모드에서 같은 뜻이다.
 *
 * - 묶지 않았으면: 지금 쪽에 실린 행의 그 열 값(계산 열이면 셀 값)을 모은다.
 * - 묶었으면: 쪽은 맨 위 그룹 단위라, 이 쪽의 맨 위 그룹 노드 집계를 합친다. 서버 모드는 접힌 그룹의 행을 받지 않아
 *   행을 더하면 펼친 행만 세게 되므로 노드 집계를 쓴다 — 그래서 그 열의 집계 명세(`agg`)에 이 함수(평균이면 `sum`·`count`
 *   또는 `avg`)가 있어야 한다. 없으면 `null`.
 *
 * @param ctx - footer 문맥(`({ table, page }) => …` 의 인자).
 * @param columnId - 열 id.
 * @param fn - 집계 함수. 기본 `"sum"`.
 * @returns 값, 셀 수 없으면 `null`. number 가 담지 못하는 합계 · 최소 · 최대는 글자다.
 */
export function pageTotal<T>(ctx: FooterTotalContext<T>, columnId: string, fn: FooterTotalFn = "sum"): number | string | null {
  const groups = ctx.page?.groups;
  if (groups) return combineGroups(groups, columnId, fn);
  const rows = ctx.table.getRowModel().rows;
  const result = aggregateRows(rows, { [columnId]: [fn] }, {}, undefined, (row, path) =>
    (row as { getValue(id: string): unknown }).getValue(path));
  return numberOf(result[columnId]?.[fn]) ?? null;
}

/**
 * 바닥 줄 칸 — 열의 `footer` 에 그대로 넣는다. `pageTotal` 을 글자로 낸다(셀 수 없으면 빈 칸).
 * 합계 · 최소 · 최대 · 평균은 그 열의 표기(통화 · 단위 · 소수 자릿수)를 따른다. 자릿수가 없으면 소수는 2자리까지.
 *
 * ```ts
 * { type: "number", key: "amount", header: "금액", agg: "sum", props: { footer: footerTotal("amount") } }
 * ```
 *
 * @param columnId - 열 id.
 * @param fn - 집계 함수. 기본 `"sum"`.
 * @param format - 값 → 글자. 기본은 열의 표기와 표의 로캘(`<KokoProvider defaults={{ locale }}>`)로 쓴 숫자.
 */
export function footerTotal<T = unknown>(
  columnId: string,
  fn: FooterTotalFn = "sum",
  format?: (value: number | string) => string,
): (ctx: FooterTotalContext<T>) => string {
  return (ctx) => {
    const value = pageTotal(ctx, columnId, fn);
    if (value === null) return "";
    return format ? format(value)
      : formatAggValue(value, fn, undefined, tableLocaleOf(ctx.table), ctx.table.getColumn?.(columnId)?.columnDef);
  };
}

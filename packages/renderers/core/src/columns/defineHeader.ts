import type { Column, Header, RowData, Table } from "@tanstack/react-table";
import { headerMetaOf as coreHeaderMetaOf } from "../../../../core/src/columns/headerMeta";
import { isGroupableColumn } from "../../../../core/src/columns/read";
import type { SortSource } from "../../../../core/src/types/sources";
import { createRegistry, type Registry } from "../registry";
import type { KokoTableLabels } from "../labels";
import type { HeaderCapabilities, HeaderContext, HeaderDef, HeaderDefMeta, HeaderRules } from "./headerTypes";

/** 헤더 정의 — 타입을 좁혀 주는 항등 함수. Provider `headers[]` 나 `setHeader({ label, def })` 에 넣는다
 * @param def - 헤더 정의.
 */
export function defineHeader<T extends RowData = any>(def: HeaderDef<T>): HeaderDef<T> {
  return def;
}

/** 코어 `headerMetaOf` 의 `header` 를 `HeaderDef<T>` 로 좁힌 것 — `setHeader({ label, def })` 가 남긴 정의 참조
 * @param columnDef - 메타를 읽을 열 정의.
 */
export function headerDefOf<T extends RowData = any>(columnDef: { meta?: unknown } | undefined): HeaderDefMeta<T> {
  const { header } = coreHeaderMetaOf(columnDef);
  return header === undefined ? {} : { header: header as string | HeaderDef<T> };
}

/**
 * 적용 순서: `setHeader({ label, def })`(id 또는 정의) > Provider `headers[]` 중 `when` 이 참인 첫 정의 > 내장 기본.
 * 문자열 id 는 Provider 정의 → 내장 레지스트리 순으로 찾고, 없으면 기본이다.
 *
 * @param ctx - 헤더 문맥.
 * @param providerHeaders - 앞에서부터 적용 여부를 검사할 Provider 헤더 정의.
 * @param builtin - id 로 찾을 내장 헤더 정의 레지스트리.
 * @param fallback - 아무것도 맞지 않을 때의 정의.
 */
export function resolveHeaderDef<T extends RowData>(
  ctx: HeaderContext<T>,
  providerHeaders: ReadonlyArray<HeaderDef<T>>,
  builtin: Registry<HeaderDef<any>>,
  fallback: HeaderDef<any>,
): HeaderDef<T> {
  const meta = headerDefOf<T>(ctx.column.columnDef).header;
  if (meta && typeof meta === "object") return meta;
  if (typeof meta === "string") {
    return providerHeaders.find((def) => def.id === meta) ?? (builtin.get(meta) as HeaderDef<T> | undefined) ?? fallback;
  }
  return providerHeaders.find((def) => !def.when || def.when(ctx)) ?? fallback;
}

type EnableKey = "enableSorting" | "enablePinning" | "enableHiding" | "enableResizing" | "enableGrouping" | "enableColumnFilter";

const RULE_TO_OPTION: Record<keyof HeaderRules, EnableKey> = {
  canSort: "enableSorting",
  canPin: "enablePinning",
  canHide: "enableHiding",
  canResize: "enableResizing",
  canGroup: "enableGrouping",
  canFilter: "enableColumnFilter",
};

function fallbackOf<T extends RowData>(column: Column<T, unknown>, table: Table<T>, key: keyof HeaderRules): boolean {
  const def = column.columnDef as unknown as Record<string, unknown> & { filter?: { hidden?: boolean } };
  switch (key) {
    case "canSort": return column.getCanSort();
    case "canPin": return column.getCanPin();
    case "canHide": return column.getCanHide();
    // 테이블에서 리사이즈를 켜지 않았으면 핸들도 항목도 의미가 없다
    case "canResize": return !!table.options.enableColumnResizing && column.getCanResize();
    // 그룹핑은 TanStack 이 아니라 `useGrouping` 이 맡는다 — 그룹 바 후보와 같은 판정
    case "canGroup": return isGroupableColumn(column.columnDef);
    case "canFilter": return def.enableColumnFilter !== false && !!def.filter && !def.filter.hidden;
  }
}

/**
 * 규칙을 해석하고 그 결과를 TanStack 컬럼 정의에 되쓴다.
 *
 * `column.columnDef` 는 테이블 인스턴스가 만든 사본이라 소비자의 정의 객체는 바뀌지 않는다.
 * 되쓰는 이유: `ColumnVisibilityMenu` 처럼 `column.getCanHide()` 만 보는 곳도 같은 답을 내야 한다.
 * 규칙이 없는 항목은 건드리지 않는다. 멱등이라 렌더 중에 불러도 안전하다.
 *
 * @param ctx - 헤더 문맥.
 * @param def - 규칙을 읽을 헤더 정의.
 */
export function applyHeaderRules<T extends RowData>(ctx: HeaderContext<T>, def: HeaderDef<T> | undefined): HeaderCapabilities {
  const rules = def?.rules ?? {};
  const out = {} as HeaderCapabilities;
  const target = ctx.column.columnDef as unknown as Record<string, unknown>;
  for (const key of Object.keys(RULE_TO_OPTION) as Array<keyof HeaderRules>) {
    const rule = rules[key];
    if (rule) {
      const allowed = !!rule(ctx);
      if (key === "canGroup") {
        // 묶기 허용 범위는 표와 열이 정한다. 머리 규칙은 그 안에서 메뉴와 끌기를 제한한다.
        out[key] = allowed && fallbackOf(ctx.column, ctx.table, key);
        continue;
      }
      const option = RULE_TO_OPTION[key];
      if (target[option] !== allowed) target[option] = allowed;
      // TanStack 은 accessor 없는 컬럼은 규칙이 허용해도 정렬·필터할 수 없다
      out[key] = key === "canFilter" ? allowed : allowed && fallbackOf(ctx.column, ctx.table, key);
    } else {
      out[key] = fallbackOf(ctx.column, ctx.table, key);
    }
  }
  return out;
}

/** `HeaderContext` — 헤더 셀과 메뉴가 같은 모양으로 만든다
 * @param input - TanStack 헤더·열·표와 정렬 소스·라벨.
 */
export function createHeaderContext<T extends RowData>(input: {
  header: Header<T, unknown>; column: Column<T, unknown>; table: Table<T>; sort?: SortSource; labels: KokoTableLabels;
}): HeaderContext<T> {
  const { header, column, table, sort, labels } = input;
  const sortState = sort?.getColumnSort(column.id) ?? null;
  const multiSortIndex = sortState && sort && sort.getSort().length > 1 ? sortState.index + 1 : null;
  return { header, column, table, sort, labels, sortState, multiSortIndex };
}

/**
 * 화면 키트와 무관한 기본 헤더 정의 — 슬롯은 키트의 기본 슬롯이 채운다.
 * 규칙(`rules`)이 없어 기능 판정은 TanStack 옵션을 그대로 따른다.
 */
export const headlessDefaultHeader: HeaderDef<any> = { id: "default" };

/** 촘촘한 헤더 정의 — 메뉴 버튼·폭 조절 손잡이·고정 표시를 빈 자리로 둔다. 키트가 나머지 기본 슬롯을 채운다. */
export const headlessCompactHeader: HeaderDef<any> = {
  id: "compact",
  slots: { menuTrigger: () => null, resizeHandle: () => null, pinIndicator: () => null },
};

/** 화면 키트와 무관한 내장 헤더 정의 — `setHeader({ label, def: "compact" })` 처럼 id 로 고른다. */
export const headlessHeaderRegistry: Registry<HeaderDef<any>> = createRegistry<HeaderDef<any>>([
  headlessDefaultHeader, headlessCompactHeader,
]);

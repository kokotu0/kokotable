import type { ReactNode } from "react";
import type { MenuItemDef } from "../registry";
import type { MenuItemSpec } from "./menuSpec";

function resolveFn<Ctx, V>(value: V | ((ctx: Ctx) => V), ctx: Ctx): V {
  return typeof value === "function" ? (value as (ctx: Ctx) => V)(ctx) : value;
}

/**
 * 레지스트리 항목 → 실제로 보일 항목.
 * 1. `when` 이 거짓인 항목 제거
 * 2. 숫자 `order` 로 정렬 — `order` 가 없는 항목은 레지스트리 위치를 지킨다
 *    (바로 앞의 `order` 있는 항목 뒤에 붙는다. 그래서 `with({ order: [...] })` 로 정한 자리도 살아 있다)
 * 3. `items` 가 있으면 그 자리에 펼침 (펼쳐진 항목에도 `when` 적용)
 *
 * @param defs - 문맥에 따라 숨김·순서를 해석할 메뉴 정의.
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 */
export function resolveMenuDefs<Ctx>(defs: ReadonlyArray<MenuItemDef<Ctx>>, ctx: Ctx): Array<MenuItemDef<Ctx>> {
  let anchor = Number.NEGATIVE_INFINITY;
  const keyed = defs.map((def, index) => {
    if (def.order !== undefined) anchor = def.order;
    return { def, key: def.order ?? anchor, index };
  });
  const visible = keyed
    .filter(({ def }) => !def.when || def.when(ctx))
    .sort((a, b) => a.key - b.key || a.index - b.index)
    .map(({ def }) => def);
  const out: Array<MenuItemDef<Ctx>> = [];
  for (const def of visible) {
    if (def.items) {
      for (const child of def.items(ctx)) {
        if (child.when && !child.when(ctx)) continue;
        out.push({ group: def.group, ...child });
      }
    } else {
      out.push(def);
    }
  }
  return out;
}

/**
 * 보일 항목 → `MenuItemList` 가 그리는 `MenuItemSpec` 배열.
 * `group` 이 바뀌는 자리와 `divider: true` 항목 앞에 구분선을 넣는다 (앞·뒤·연속 구분선은 그릴 때 합쳐진다).
 *
 * @param defs - 표시용 메뉴 항목으로 바꿀 정의 목록.
 * @param ctx - 실행이나 렌더링에 사용할 문맥.
 */
export function menuSpecsFrom<Ctx>(defs: ReadonlyArray<MenuItemDef<Ctx>>, ctx: Ctx): Array<MenuItemSpec<Ctx>> {
  const specs: Array<MenuItemSpec<Ctx>> = [];
  let lastGroup: string | undefined;
  let first = true;
  for (const def of resolveMenuDefs(defs, ctx)) {
    const groupChanged = !first && def.group !== lastGroup;
    if (def.divider || groupChanged) specs.push({ key: `divider-${def.id}`, divider: true });
    specs.push({
      key: def.id,
      label: resolveFn<Ctx, string>(def.label, ctx),
      icon: resolveFn<Ctx, ReactNode>(def.icon, ctx),
      disabled: def.disabled ? def.disabled(ctx) : false,
      onClick: (c) => def.run(c),
    });
    lastGroup = def.group;
    first = false;
  }
  return specs;
}

'use client';
import { createElement, memo, useContext, useRef, type ComponentType, type ReactNode } from "react";
import { RendererBoundary, useRenderer } from "kokotable/renderers/core";
import { bundleOf } from "kokotable/engine";
import { ROOT_PARTS, TableRootContext, isTableInstance, screenRootParts, type RootFilledProps, type RootPart } from "./rootContext";

/** 번들러가 `process.env.NODE_ENV` 를 치환한다 — 치환되지 않은 브라우저에서는 참조가 throw 하므로 감싼다 */
declare const process: { env: Record<string, string | undefined> };
function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

const MEMO = Symbol.for("react.memo");

/**
 * 화면 구역 — 앱이 `components` 로 바꾸면 바꾼 부품이 같은 props 에 기본 부품 `Default` 를 더 받아 감쌀 수 있다
 * (`<Default {...props} />`). 다른 부품에는 `Default` 를 넘기지 않는다(DOM 에 흘리지 않게).
 */
export const REGION_PARTS: ReadonlySet<string> = new Set(["FilterArea", "SearchBar", "TableContent", "Pagination", "GroupingBar"]);

/** 앱이 `KokoTable` 밖에 따로 놓을 수 있는 부품 — 표 안에서처럼 키트의 색 변수를 두른다(이미 표 안이면 그대로 그린다) */
const PLACED_PARTS: ReadonlySet<string> = new Set([
  "TopFilterLayout", "SideFilterLayout", "FilterArea", "FilterInput", "MultiSelectFilterInput", "DateField", "DateRangeField", "OperatorMenu",
  "SearchField", "SearchBar", "TableContent", "CardContent", "AddRowButton", "SortControl", "SelectionBar", "ColumnVisibilityMenu", "Pagination",
  "GroupingBar", "GroupingSettingsButton", "AppliedFiltersButton", "FilterStatusContent", "FilterModalButton", "FormulaColumnSection",
  "ExportButtons", "ShareMenu", "PresetBar", "PivotChart", "PivotConfigPanel", "PivotView",
]);

/**
 * 렌더러가 바꿔 끼울 수 있는 부품으로 내보낸다. 그릴 때 가장 가까운 렌더러(`KokoProvider renderer` · `components`)에
 * 같은 이름의 부품이 있으면 그것을, 없으면 `impl` 을 그린다. 타입은 `impl` 그대로다.
 *
 * `TableRoot` 안이면 Root 가 이 이름으로 준 기본 props 를 아래에 깐다 — 넘긴 prop(값이 `undefined` 가 아닌 것)이 이긴다.
 * `table` 에 표 객체(`useKokoTable` 결과)를 넘기면 그 표에서 기본 props 를 만든다(`<SortControl table={table} />`).
 * Root 밖에서 꼭 받아야 할 prop(`ROOT_PARTS`)이 없으면 그 이름을 대며 던진다.
 * 구역(`REGION_PARTS`)을 렌더러나 앱이 바꿨으면 바꾼 부품에 `Default`(그 밑의 렌더러 부품, 없으면 공통 구현)를 더 넘긴다.
 */
export function replaceable<C, N extends string = string>(
  name: N, impl: C,
): N extends keyof RootFilledProps ? RootPart<C, RootFilledProps[N]> : C {
  const required = ROOT_PARTS.get(name);
  const region = REGION_PARTS.has(name);
  const place = PLACED_PARTS.has(name) ? (part: ReactNode) => createElement(RendererBoundary, null, part) : (part: ReactNode) => part;
  function Part(props: object) {
    const renderer = useRenderer();
    const part = (renderer.components as Record<string, ComponentType<object> | undefined>)[name];
    // 부품마다 정해진 값이라 훅 순서가 렌더마다 같다
    const root = required ? useContext(TableRootContext) : null; // eslint-disable-line react-hooks/rules-of-hooks
    const regionRef = region ? useRef<unknown>(undefined) : undefined; // eslint-disable-line react-hooks/rules-of-hooks
    // 표 객체를 받으면 그 표에서 만든 기본값이 Root 의 것을 대신한다 — `table` 은 TanStack 표를 받는 부품(TableContent)도 있어 뺀다
    const given = (props as { table?: unknown }).table;
    let own = props;
    let defaults = root?.parts[name];
    if (required && isTableInstance(given)) {
      const { table: _instance, ...rest } = props as { table?: unknown };
      own = rest;
      defaults = screenRootParts(bundleOf(given))[name];
    }
    const merged = defaults ? withDefaults(defaults, own) : own;
    // Root 밖 + prop 없음은 안쪽에서 undefined 를 읽다 깨지기 전에 뜻이 분명한 말로 멈춘다(그룹핑을 안 켠 Root 의 GroupingBar 도)
    if (required?.length && required.every((key) => (merged as Record<string, unknown>)[key] === undefined)) {
      const want = required.map((key) => `\`${key}\``).join(" 나 ");
      throw new Error(`[kokotable] <${name} />: ${want} 가 없습니다 — <TableRoot> 안에 두거나 ${want} 를 넘기세요.`);
    }
    if (region && part) {
      // 렌더러(`defineRenderer` 의 parts)에서 바꿨든 앱 `components` 에서 바꿨든 바꾼 부품은 기본 부품을 받는다.
      // 앱이 렌더러 위에 또 덮었으면 기본은 렌더러의 것
      const kit = (renderer.renderer?.parts as Record<string, ComponentType<object> | undefined> | undefined)?.[name];
      const regionProps = { ...merged, Default: kit && kit !== part ? kit : impl } as object;
      // 렌더마다 새로 만든 함수(`components={{ FilterArea: (p) => … }}`)도 구역을 다시 마운트하지 않게 — 늘 같은 감싸개 안에서 부른다.
      // 함수 본문이 다르면(다른 부품으로 바꿈) key 가 달라 새로 마운트한다
      if (isPlainFunction(part)) {
        if (regionRef) warnInlineRegion(name, regionRef, part);
        return place(createElement(InlineRegion, { key: String(part), render: part, props: regionProps }));
      }
      return place(createElement(part, regionProps));
    }
    return place(createElement(part ?? (impl as ComponentType<object>), merged));
  }
  Part.displayName = name;
  // memo 로 감싼 구현(행 · 칸)은 감싸개도 memo 여야 부모가 다시 그릴 때 건너뛴다
  return ((impl as { $$typeof?: symbol }).$$typeof === MEMO ? memo(Part) : Part) as never;
}

/**
 * 개발 경고 — 렌더마다 새로 만든 구역 함수의 본문이 바뀌면(다른 값을 가둔 클로저 등) 구역이 다시 마운트되어 안쪽 상태를 잃는다.
 * 본문이 같으면 `InlineRegion` 이 상태를 지켜 주므로 조용히 둔다.
 */
const inlineRegionWarned = new Set<string>();
function warnInlineRegion(name: string, ref: { current: unknown }, part: (props: object) => ReactNode) {
  const previous = ref.current as ((props: object) => ReactNode) | undefined;
  ref.current = part;
  if (!previous || previous === part || String(previous) === String(part)) return;
  if (!isDevelopment() || typeof console === "undefined" || inlineRegionWarned.has(name)) return;
  inlineRegionWarned.add(name);
  console.warn(
    `[kokotable] components.${name}: 렌더마다 본문이 다른 새 함수가 와서 구역을 다시 마운트합니다(입력 · 펼침 상태를 잃습니다) — ` +
      "부품은 컴포넌트 밖에서 정의하거나 useMemo 로 고정하세요.",
  );
}

/** 클래스 · memo · forwardRef 가 아닌 함수 부품 — 함수로 불러도 같은 뜻이다 */
function isPlainFunction(part: unknown): part is (props: object) => ReactNode {
  return typeof part === "function" && !(part as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent;
}

/** 바꾼 구역을 그리는 고정 감싸개 — 부품 함수가 렌더마다 새것이어도 이 감싸개가 남아 안쪽 상태(입력 포커스 · 값)가 산다 */
function InlineRegion({ render, props }: { render: (props: object) => ReactNode; props: object }) {
  return render(props);
}

function withDefaults(defaults: object, props: object): object {
  const merged: Record<string, unknown> = { ...defaults };
  for (const [key, value] of Object.entries(props)) if (value !== undefined) merged[key] = value;
  return merged;
}

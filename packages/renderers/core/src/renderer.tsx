'use client';
import { createContext, useContext, useMemo, useState, type ComponentPropsWithRef, type ComponentType, type CSSProperties, type ReactNode } from "react";
import type { FilterField, FilterRender } from "../../../core/src/filters/filter";
import type { FilterVariant } from "../../../core/src/filters/operators";
import type { CellEditorProps } from "./body/useCell";
import type { UseColumnMenuReturn } from "./columns/useColumnMenu";
import type { KokoTableSlot, KokoPivotSlot } from "./slots";
import type { KokoTableDefaults } from "./config";
import type { ViewParts } from "../../../table/parts";
import { useStableProps } from "./stableProps";
import type { KokoTableRegionComponents } from "../../../table/KokoTable";

/**
 * 렌더러를 처음부터 만들 때 꼭 줄 기본 부품 12개. `satisfies RendererPrimitives` 로 빠진 부품과 props 를 확인한다.
 * 나머지 부품(`RendererParts`)은 주지 않으면 이 12개로 그린 공통 구현을 쓴다.
 *
 * ```tsx
 * import { defineRenderer, htmlRenderer } from "kokotable/renderers/core";
 * export const myRenderer = defineRenderer(htmlRenderer, {
 *   parts: { Button, Badge, Input, Label, Skeleton, Separator, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell },
 * });
 * ```
 */
export interface RendererPrimitives {
  /** variant와 size를 키트 속성으로 바꾸고 클릭, disabled, ref를 전달한다. */
  Button: ComponentType<RendererButtonProps>;
  /** 상태와 조건의 요약을 표시한다. */
  Badge: ComponentType<RendererBadgeProps>;
  /** value, onChange, 키보드·한글 조합 이벤트와 ref를 실제 입력칸에 연결한다. */
  Input: ComponentType<ComponentPropsWithRef<"input">>;
  /** htmlFor가 가리키는 입력칸으로 초점을 옮긴다. */
  Label: ComponentType<ComponentPropsWithRef<"label">>;
  /** 로딩 중에도 요청한 크기를 유지한다. */
  Skeleton: ComponentType<ComponentPropsWithRef<"div">>;
  /** 필터 영역을 나누는 구분선. */
  Separator: ComponentType;

  /** 머리글 행을 담는 영역. 개별 머리 칸은 TableHead가 담당한다. */
  TableHeader: ComponentType<ComponentPropsWithRef<"thead">>;
  /** 데이터 행을 담는 영역. */
  TableBody: ComponentType<ComponentPropsWithRef<"tbody">>;
  /** 합계 행을 담는 영역. */
  TableFooter: ComponentType<ComponentPropsWithRef<"tfoot">>;
  /** 선택 상태와 행 이벤트를 전달한다. */
  TableRow: ComponentType<ComponentPropsWithRef<"tr">>;
  /** 머리 칸의 정렬 상태, 열 너비와 ref를 전달한다. */
  TableHead: ComponentType<ComponentPropsWithRef<"th">>;
  /** 본문 칸의 colSpan, 스타일과 편집 이벤트를 전달한다. */
  TableCell: ComponentType<ComponentPropsWithRef<"td">>;

  /** 키트에 테마 Provider가 필요할 때만 사용한다. */
  KitBoundary?: ComponentType<{ children: ReactNode }>;
}

/** 키트가 실제 버튼에 연결할 속성과 공통 모양 옵션. */
export type RendererButtonProps = ComponentPropsWithRef<"button"> & {
  size?: "sm" | "icon" | "default";
  variant?: "default" | "ghost" | "outline" | "destructive";
};

/** 상태 배지에 연결할 속성과 공통 모양 옵션. */
export type RendererBadgeProps = ComponentPropsWithRef<"span"> & {
  variant?: "default" | "secondary" | "outline";
};

/** 스타일과 부품에 전달하는 현재 자리의 상태. `T` 는 원본 행 — 표 하나의 `styles` 면 그 표의 행 타입, 앱 전체(Provider)면 `unknown`. */
export interface RendererState<T = unknown> {
  /** 열 식별자. */
  columnId?: string;
  /** 행 식별자. */
  rowId?: string;
  /** 원본 행. */
  original?: T;
  /** 현재 값. */
  value?: unknown;
  /** 행 선택 여부. */
  selected?: boolean;
  /** 고정 여부. */
  pinned?: boolean;
  /** 편집 여부. */
  editing?: boolean;
  /** 입력 오류 여부. */
  error?: boolean;
  /** 조작 금지 여부. */
  disabled?: boolean;
  /** 펼침 여부. */
  expanded?: boolean;
  /** 정렬 여부. */
  sorted?: boolean;
  /** 좁은 화면(모바일 폭)에서 그리는 중인지. */
  narrow?: boolean;
}

/** 동작과 접근성 속성을 건드리지 않고 덧붙이는 모양. */
export interface RendererAppearance {
  /** 기존 클래스 뒤에 붙인다. */
  className?: string;
  /** 지정한 속성만 덮어쓴다. */
  style?: CSSProperties;
}
/**
 * 고정 모양 또는 현재 상태를 보고 해당 속성만 돌려주는 함수.
 * `null` 은 아래 층(렌더러 · 바깥 Provider)이 그 자리에 준 모양을 **지운다** — 키트의 틀 · 띠 색을 걷어 낼 때.
 * 함수가 `null` 을 돌려주면 그 상태에서만 지운다(예: 좁은 화면에서만 틀 없애기).
 */
export type RendererStyleRule<T = unknown> = RendererAppearance | null | ((state: RendererState<T>) => RendererAppearance | null | undefined);
type StyleMap<K extends string> = Partial<Record<K, RendererStyleRule>>;
/** 일반 표와 필터, 편집기, 메뉴의 스타일 키. */
export type RendererSlot = KokoTableSlot | "editInput" | "menuItem";
/** 표 자리별 모양. 상태에 따라 바뀌는 자리는 함수를 준다. */
export type RendererStyles<T = unknown> = Partial<Record<RendererSlot, RendererStyleRule<T>>>;
/** 피벗 자리별 모양. 일반 표와 따로 지정한다. */
export type RendererPivotStyles = Partial<Record<KokoPivotSlot, RendererStyleRule>>;

/** 입력 요소에 ref와 이벤트를 잇고 새 문자열을 onValueChange로 전달한다. */
export type RendererTextInputProps = ComponentPropsWithRef<"input"> & {
  columnId: string;
  value: string;
  onValueChange: (value: string) => void;
};
/** 열린 메뉴. 항목의 onSelect는 실행과 닫기를 맡고 Esc로 닫으면 앵커로 초점을 돌린다. */
export type RendererColumnMenuProps = RendererAppearance &
  Pick<UseColumnMenuReturn<unknown>, "entries" | "close" | "anchorElement" | "anchorPosition"> &
  { columnId: string; label: string };
/** 기본 표를 새로 그릴 때 제공할 부품. DOM 속성, 이벤트와 ref를 실제 요소에 전달한다. */
export interface RendererComponents {
  /** 필터 문자열 입력. */
  TextInput: ComponentType<RendererTextInputProps>;
  /** 셀 값 편집과 확정·취소. */
  EditInput: <T>(props: CellEditorProps<T> & RendererAppearance) => ReactNode;
  /** 열 작업 메뉴. */
  ColumnMenu: ComponentType<RendererColumnMenuProps>;
  /** 본문 칸. state는 DOM에 전달하지 않는다. */
  Cell: ComponentType<ComponentPropsWithRef<"td"> & { state: RendererState }>;
  /** 표를 담는 table. */
  Table: ComponentType<ComponentPropsWithRef<"table">>;
  /** 머리 칸. */
  HeaderCell: ComponentType<ComponentPropsWithRef<"th">>;
  /** 행. */
  Row: ComponentType<ComponentPropsWithRef<"tr">>;
  /** 정렬·검색·메뉴·쪽 이동 단추. */
  Button: ComponentType<ComponentPropsWithRef<"button">>;
}

function mergeComponents<T extends object>(base: T, overrides?: object): T {
  const parts = { ...base };
  for (const [key, component] of Object.entries(overrides ?? {})) {
    if (component !== undefined) Object.assign(parts, { [key]: component });
  }
  return parts;
}

/**
 * 렌더러가 줄 수 있는 부품 전체 — 기본 부품(단추 · 입력칸 · 표 뼈대 …), 자리 부품(행 · 칸 · 열 메뉴 · 입력기 …),
 * 공통 화면의 구역 부품(도구 띠 · 쪽 넘김 · 필터 입력기 …). 이름마다 하나다.
 */
export type RendererParts = RendererPrimitives & Omit<RendererComponents, keyof RendererPrimitives>
  & Omit<ViewParts, keyof RendererPrimitives | keyof RendererComponents | keyof KokoTableRegionComponents>
  // 구역(본문 · 필터 · 쪽 …)은 행 타입을 정한 부품도 받고, 기본 부품 `Default` 를 더 받는다
  & KokoTableRegionComponents;

/**
 * 렌더러 — 표를 어떤 부품 · 모양 · 기본값으로 그릴지 한 객체에 담는다. `KokoProvider` · `KokoTable` 의 `renderer` 로 넘긴다.
 * `muiRenderer` · `shadcnRenderer` 같은 키트도 이 객체이고, `defineRenderer` 로 일부만 바꾼다.
 */
export interface Renderer {
  /** 부품. 주지 않은 것은 기본 HTML 부품과 공통 구현을 쓴다. */
  parts?: Partial<RendererParts>;
  /** 표가 직접 그리는 구역의 모양 — 앱의 `styles` 보다 먼저 깔린다. */
  styles?: RendererStyles;
  /** 피벗 구역의 모양. */
  pivotStyles?: RendererPivotStyles;
  /** 밀도 · 입력칸 모양 같은 기본값 — 앱의 `defaults` 가 덮는다. */
  defaults?: Partial<KokoTableDefaults>;
  /** 렌더러가 테마 변수 등을 까는 감싸개. */
  Boundary?: ComponentType<{ children: ReactNode }>;
}

const appearance = (rule: RendererStyleRule, state: RendererState) => typeof rule === "function" ? rule(state) : rule;
function mergeStyles<K extends string>(base?: Partial<Record<K, RendererStyleRule>>, extra?: Partial<Record<K, RendererStyleRule>>) {
  if (!base || !extra) return base ?? extra;
  const result: Partial<Record<K, RendererStyleRule>> = { ...base };
  for (const [key, rule] of Object.entries(extra) as [K, RendererStyleRule][]) {
    const before = result[key];
    result[key] = before === undefined ? rule : (state: RendererState) => {
      const a = appearance(before, state);
      const b = appearance(rule, state);
      // 위 층의 null 은 아래 층 모양을 지운다
      if (b === null) return null;
      if (!a || !b) return b ?? a ?? undefined;
      return { className: [a.className, b.className].filter(Boolean).join(" ") || undefined, style: a.style || b.style ? { ...a.style, ...b.style } : undefined };
    };
  }
  return result;
}

/** 렌더러 위에 바꿀 것만 얹는다 — 부품은 이름마다 바꾸고, 모양은 자리마다 이어 붙이고, 기본값은 키마다 덮는다. */
export function defineRenderer(base: Renderer, extra: Renderer = {}): Renderer {
  return {
    parts: mergeComponents(base.parts ?? {}, extra.parts),
    styles: mergeStyles(base.styles, extra.styles),
    pivotStyles: mergeStyles(base.pivotStyles, extra.pivotStyles),
    defaults: base.defaults || extra.defaults ? { ...base.defaults, ...extra.defaults } : undefined,
    Boundary: extra.Boundary ?? base.Boundary,
  };
}

/** 입력기 설정. 같은 종류에 대한 설정은 안쪽에서 우선한다. */
export interface RendererFilters {
  /** 입력 방식별 앱 편집기. */
  filterInputs?: Partial<Record<FilterVariant, FilterRender>>;
  /** 종류 id별 앱 편집기. */
  filterKinds?: Readonly<Record<string, { editor?: FilterRender; chip?(value: unknown, operator: string): ReactNode }>>;
}

/** 열, 앱의 종류·입력 방식, 종류 자체 순서로 찾는다. 없으면 각 화면의 기본 입력기를 쓴다. */
export function resolveRendererFilter(field: FilterField, config: RendererFilters = {},
  kit: RendererFilters = {},
): FilterRender | undefined {
  return field.render ?? (field.kind && config.filterKinds?.[field.kind.id]?.editor)
    ?? (field.kind && kit.filterKinds?.[field.kind.id]?.editor)
    ?? config.filterInputs?.[field.variant] ?? kit.filterInputs?.[field.variant] ?? field.kind?.editor;
}

/** 렌더러 설정. 바깥에서 지정한 값 중 전달한 것만 바꾼다. */
export interface RendererProviderProps extends RendererFilters {
  /** 렌더러 — 부품 · 구역 모양 · 감싸개. 안쪽 Provider 의 렌더러가 이긴다. */
  renderer?: Renderer;
  /** 렌더러 위에 덮을 부품. */
  components?: Partial<RendererParts>;
  /** 일반 표 스타일. */
  styles?: RendererStyles;
  /** 피벗 전용 스타일. */
  pivotStyles?: RendererPivotStyles;
  /** 설정을 적용할 영역. */
  children?: ReactNode;
}

function layer<K extends string>(base?: StyleMap<K>[], next?: StyleMap<K>) {
  const layers = next ? [...base ?? [], next] : base ?? [];
  return {
    layers,
    resolve(key: K, state: RendererState = {}, local?: StyleMap<K>): RendererAppearance {
      const result: RendererAppearance = {};
      for (const map of local ? [...layers, local] : layers) {
        const rule: RendererStyleRule | undefined = map[key];
        const props = typeof rule === "function" ? rule(state) : rule;
        // null 은 지금까지 쌓인(아래 층) 모양을 지운다
        if (props === null) { delete result.className; delete result.style; continue; }
        if (props?.className) result.className = result.className ? result.className + " " + props.className : props.className;
        if (props?.style) result.style = { ...result.style, ...props.style };
      }
      return result;
    },
  };
}
interface Layers {
  /** 가장 가까운 렌더러 — 안쪽 Provider 가 렌더러를 주면 바깥 것을 통째로 바꾼다(부품 · 모양이 섞이지 않게). */
  renderer?: Renderer;
  /** 앱이 Provider · 표에 준 부품을 바깥부터 합친 것 */
  appParts: Partial<RendererParts>;
  /** 앱이 준 표 · 피벗 모양 층 */
  appTables: RendererStyles[];
  appPivots: RendererPivotStyles[];
}
function config(parent: Required<RendererFilters> & Layers, props: RendererProviderProps) {
  const filterKinds = { ...parent.filterKinds };
  for (const [id, display] of Object.entries(props.filterKinds ?? {})) {
    filterKinds[id] = { ...filterKinds[id], ...display };
  }
  const renderer = props.renderer ?? parent.renderer;
  const appParts = mergeComponents(parent.appParts, props.components);
  const appTables = props.styles ? [...parent.appTables, props.styles] : parent.appTables;
  const appPivots = props.pivotStyles ? [...parent.appPivots, props.pivotStyles] : parent.appPivots;
  // 렌더러의 모양이 맨 아래, 그 위에 앱의 모양을 바깥부터 쌓는다
  const table = layer<RendererSlot>(renderer?.styles ? [renderer.styles, ...appTables] : appTables);
  const pivot = layer<KokoPivotSlot>(renderer?.pivotStyles ? [renderer.pivotStyles, ...appPivots] : appPivots);
  // 렌더러의 `Button`(기본 부품)과 앱 `components.Button`(정렬 · 메뉴 단추 자리의 맨 단추)은 이름만 같고 다른 자리다
  const { Button: partButton, ...rendererParts } = renderer?.parts ?? {};
  return {
    renderer, appParts, appTables, appPivots, partButton,
    components: mergeComponents(rendererParts as Partial<RendererParts>, appParts),
    filterInputs: { ...parent.filterInputs, ...props.filterInputs },
    filterKinds,
    slot: table.resolve, pivotSlot: pivot.resolve,
  };
}
const Context = createContext(config({ appParts: {}, appTables: [], appPivots: [], filterInputs: {}, filterKinds: {} }, {}));

/** Provider의 설정을 합친 결과. 지정하지 않은 부품은 각 렌더러가 기본 구현으로 채운다. */
export interface RendererContextValue extends Required<RendererFilters> {
  /** 가장 가까운 Provider 가 준 렌더러. */
  renderer?: Renderer;
  /** 렌더러의 기본 부품 `Button`. `components.Button` 은 앱이 바꾼 정렬 · 메뉴 단추다. */
  partButton?: RendererPrimitives["Button"];
  /** 렌더러와 Provider 가 준 부품을 합친 것. */
  components: Partial<RendererParts>;
  /** 일반 표 자리의 클래스와 인라인 스타일을 합친다. */
  slot: (key: RendererSlot, state?: RendererState, local?: RendererStyles) => RendererAppearance;
  /** 피벗 자리의 클래스와 인라인 스타일을 합친다. */
  pivotSlot: (key: KokoPivotSlot, state?: RendererState, local?: RendererPivotStyles) => RendererAppearance;
}

/** 가장 가까운 렌더러의 부품과 자리별 스타일 해석기를 읽는다. */
export function useRenderer(): RendererContextValue {
  return useContext(Context);
}

/** 중첩 설정은 바깥 클래스와 스타일을 유지한다. 포털에도 같은 React 문맥이 이어진다. */
export function RendererProvider({ children, renderer, styles, pivotStyles, components, filterInputs, filterKinds }: RendererProviderProps) {
  const parent = useContext(Context);
  const props = useStableProps({ styles, pivotStyles, components, filterInputs, filterKinds });
  // 렌더러는 참조로 견준다 — 안쪽 Provider 가 같은 객체인지 보고 바깥 `defaults` 를 지킬지 정한다
  const value = useMemo(() => config(parent, { renderer, ...props }), [parent, renderer, props]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

const BoundaryContext = createContext<Renderer["Boundary"]>(undefined);

/**
 * 렌더러의 경계(키트 색 변수 등)를 표 하나에만 두른다 — Provider 에 두르면 앱 뿌리를 감쌀 때
 * 앱 전체에 `--muted` 같은 변수가 번지고, 렌더러를 바꿀 때 앱 트리가 통째로 다시 마운트된다.
 */
export function RendererBoundary({ children }: { children: ReactNode }) {
  const Boundary = useContext(Context).renderer?.Boundary;
  const outer = useContext(BoundaryContext);
  if (!Boundary || Boundary === outer) return children;
  return <BoundaryContext.Provider value={Boundary}><Boundary>{children}</Boundary></BoundaryContext.Provider>;
}

/** 겹침 맥락을 만드는가 — 안쪽의 z-index 는 이 요소 밖으로 나가지 못한다 */
function isolates(style: CSSStyleDeclaration): boolean {
  return /fixed|sticky/.test(style.position) || Number(style.opacity || 1) < 1 || style.isolation === "isolate"
    || [style.transform, style.translate, style.scale, style.rotate, style.filter, style.backdropFilter, style.perspective].some(value => value && value !== "none")
    || (style.mixBlendMode || "normal") !== "normal" || /layout|paint|strict|content/.test(style.contain)
    || /transform|translate|scale|rotate|opacity|filter|perspective|z-index/.test(style.willChange);
}

/**
 * 메뉴나 창을 연 자리가 페이지에서 놓인 층. 앱의 창 안이면 그 창의 z-index 다.
 * 메뉴를 그 층에 두면 body 에 나중에 붙어 창보다 앞이고, 더 위에 두는 알림은 가리지 않는다.
 * 자리는 열기 직전의 초점으로 찾는다 — 단추 없이 연 창과 메뉴에서 연 메뉴도 같다. 우리 메뉴(z 120)보다 높은 층일 때만 옮긴다.
 */
function openerLayer(): number | undefined {
  if (typeof document === "undefined") return;
  let layer = 0;
  // 안에서 밖으로 — 가장 바깥의 겹침 맥락이 마지막에 정한다
  for (let node = document.activeElement; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    const placed = style.position !== "static" || /flex|grid/.test(node.parentElement ? getComputedStyle(node.parentElement).display : "");
    const zIndex = placed ? Number.parseInt(style.zIndex) : NaN;
    if (!Number.isNaN(zIndex)) layer = zIndex;
    else if (isolates(style)) layer = 0;
  }
  return layer > 120 ? layer : undefined;
}

/**
 * body 에 붙는 메뉴와 창의 자리. 표의 경계 밖이라 경계를 한 번 더 두른다 — 표와 창의 밝기가 갈리지 않게.
 * `kokoPortal` 을 적은 우리 키트의 경계만 두른다. 앱이 만든 경계는 상자를 그릴 수 있어 메뉴를 열 때 빈 상자가 하나 더 보인다.
 */
export function PortalBoundary({ children }: { children: ReactNode }) {
  const Boundary = useContext(Context).renderer?.Boundary;
  const kit = Boundary && "kokoPortal" in Boundary;
  const [layer] = useState(openerLayer);
  // Mantine 의 창은 이 표시가 있는 층에서 누른 Esc 를 제 것으로 받지 않는다
  return <div className={layer ? "koko-portal relative z-(--koko-layer)" : "koko-portal"} data-koko-portal="" data-mantine-escape-popover="" style={layer ? { "--koko-layer": layer } as CSSProperties : undefined}>{kit ? <BoundaryContext.Provider value={undefined}><RendererBoundary>{children}</RendererBoundary></BoundaryContext.Provider> : children}</div>;
}

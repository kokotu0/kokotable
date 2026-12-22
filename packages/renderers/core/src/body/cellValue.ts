import type { MouseEvent, ReactNode } from "react";
import { flexRender, type Cell, type RowData } from "@tanstack/react-table";
import { CELL_OPTION_LABELS, cellDecorOf, cellPlaceholderOf } from "../../../../core/src/columns/cellDecor";
import type { OptionLabels } from "../../../../core/src/columns/optionLabels";
import { columnMetaOf } from "../../../../core/src/columnFilters/deriveOperators";
import { linkOf, safeLinkHref } from "../../../../core/src/columns/presets/link";
import { columnValueKind } from "../../../../core/src/columns/read";
import { createRegistry, isRegistry, toRegistry, type Registry } from "../../../../core/src/registry";
import { isEmptyCellValue, type CellContext, type CellRendererDef } from "../cells";

/** 번들러가 `process.env.NODE_ENV` 를 치환한다 — 치환되지 않은 브라우저에서는 참조가 throw 하므로 아래에서 감싼다 */
declare const process: { env: Record<string, string | undefined> };

function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
}

/** 거부된 링크 경고는 열마다 한 번 — 행마다 찍으면 콘솔이 묻힌다 */
const unsafeLinkWarned = new Set<string>();

function warnUnsafeLink(columnId: string, href: unknown): void {
  if (unsafeLinkWarned.has(columnId) || typeof console === "undefined" || !isDevelopment()) return;
  unsafeLinkWarned.add(columnId);
  console.warn(
    `[koko-table] 링크 열 "${columnId}": 안전하지 않은 주소라 링크 없이 글자만 그립니다 (${JSON.stringify(String(href)).slice(0, 120)}). ` +
      '`to` 는 "/" 로 시작하는 앱 안 경로(또는 ?…·#…)를 돌려줘야 합니다. 외부 http(s) 주소는 `cell: { link: { to, external: true } }`.',
  );
}

/** `renderCellContent` 의 선택 사항 — 링크 클릭 처리(`onNavigate`), 추가 셀 렌더러·레지스트리, 선택지 문구를 준다. */
export interface CellContentOptions<T extends RowData> {
  /**
   * 링크 셀 클릭. 주면 `<a href>` 기본 이동을 막고 이 콜백을 부른다(SPA 라우터 연결 자리).
   * 없으면 일반 `<a href>` 로 동작한다 — 렌더러는 라우터를 모른다.
   */
  onNavigate?: (href: string, row: T, event: MouseEvent<HTMLAnchorElement>) => void;
  /** 추가 셀 렌더러 정의 배열 또는 레지스트리 — 배열은 `registry` 위에 같은 id 로 얹힌다 */
  renderers?: CellRendererDef[] | Registry<CellRendererDef>;
  /** 셀 렌더러 레지스트리 — 미지정 시 키트의 기본 세트(`renderCellContent` 의 `base`). `useCellRegistry()` 결과를 넣는다 */
  registry?: Registry<CellRendererDef>;
  /** 선택지 문구(Provider `labels.ui` 의 "참"·"거짓") — 칸의 라벨과 앱 렌더러의 `renderedValue` 가 이 문구를 쓴다 */
  optionLabels?: Partial<OptionLabels>;
}

/** 칸 값을 잠시 바꿔 그릴 때 — 기다리는 확정 동안 고친 값을 먼저 보인다 */
export interface CellValueOverride {
  /** 칸 값 대신 그릴 값. */
  value: unknown;
}

/** 빈 레지스트리 — 키트가 기본 세트를 주지 않으면 장식 슬롯 없이 글자만 그린다 */
const EMPTY_CELL_REGISTRY: Registry<CellRendererDef> = createRegistry<CellRendererDef>();

/** `renderers` 배열 + 레지스트리 조합을 셀마다 다시 만들지 않게 잡아 둔다 */
const combined = new WeakMap<object, WeakMap<object, Registry<CellRendererDef>>>();

function effectiveRegistry<T extends RowData>(
  options: CellContentOptions<T>, fallback: Registry<CellRendererDef>,
): Registry<CellRendererDef> {
  const base = options.registry ?? fallback;
  const given = options.renderers;
  if (!given) return base;
  if (isRegistry<CellRendererDef>(given)) return given;
  if (given.length === 0) return base;
  let byBase = combined.get(given);
  if (!byBase) combined.set(given, (byBase = new WeakMap()));
  let result = byBase.get(base);
  if (!result) {
    result = toRegistry(given, base.list());
    byBase.set(base, result);
  }
  return result;
}

/**
 * 값 렌더러 해석 — `when` 이 참인 것 중 order 순 첫 것 → `id === dataType`(when 없음) → undefined.
 * 장식 슬롯(`link`·`chip`·`placeholder`)은 `when` 이 없으므로 여기서 걸리지 않는다.
 *
 * @param ctx - 셀 문맥.
 * @param registry - 찾을 셀 렌더러 레지스트리.
 */
export function resolveCellRenderer<T extends RowData>(
  ctx: CellContext<T>,
  registry: Registry<CellRendererDef>,
): CellRendererDef | undefined {
  const defs = registry.list();
  let best: { def: CellRendererDef; order: number; index: number } | undefined;
  defs.forEach((def, index) => {
    if (!def.when || !def.when(ctx as CellContext)) return;
    const order = def.order ?? Number.MAX_SAFE_INTEGER;
    if (!best || order < best.order || (order === best.order && index < best.index)) best = { def, order, index };
  });
  if (best) return best.def;
  // 선택지가 있는 글자 열은 `enum` 렌더러에 닿는다 — 헬퍼는 enum 열을 만들지 않는다
  const dataType = columnValueKind(ctx.column.columnDef);
  const byType = defs.find((def) => def.id === dataType && !def.when);
  return byType ?? undefined;
}

/**
 * 셀 값 렌더 — 칸이 값을 그리는 차례 하나(`demo-site/docs/cell-definition.md`):
 * 빈 값(`null` · `undefined` · `""`)이고 빈 값 글자(`cellPlaceholderOf` — 준 것, 링크 열이면 "-")가 있으면 `placeholder` 슬롯 → 끝
 * (앱의 렌더러를 부르지 않는다) → 컬럼 `cell`(라벨 → 포맷, 앱의 렌더러는 그 글자를 `renderedValue` 로 받음) →
 * `when` 이 참인 정의(order 순) → `id === dataType` 정의 → 그대로 → `chip` 이면 `chip` 슬롯, `linkOf` 가 있으면 `link` 슬롯이 감싼다.
 * 화면 키트는 자기 장식 슬롯(`placeholder`·`chip`·`link`) 세트를 `base` 로 준다 — 없으면 장식 없이 글자만 그린다.
 *
 * @param cell - 대상 TanStack 셀.
 * @param options - 링크 클릭 · 레지스트리 · 선택지 문구.
 * @param override - 기본 셀 표시를 덮어쓸 값.
 * @param base - `options.registry` 가 없을 때 쓸 키트의 기본 레지스트리.
 */
export function renderCellContent<T extends RowData>(
  cell: Cell<T, unknown>,
  options: CellContentOptions<T> = {},
  override?: CellValueOverride,
  base: Registry<CellRendererDef> = EMPTY_CELL_REGISTRY,
): ReactNode {
  // 전체 meta 는 렌더러 ctx 로 통째로 넘기는 용도 — 읽기는 슬라이스 접근자로
  const meta = columnMetaOf(cell.column.columnDef);
  const { chip } = cellDecorOf(cell.column.columnDef);
  const placeholder = cellPlaceholderOf(cell.column.columnDef);
  const link = linkOf(cell.column.columnDef);
  const value = override ? override.value : cell.getValue();
  const registry = effectiveRegistry(options, base);
  // 그리기만 하는 열(`display`)은 읽을 값이 없다 — 늘 비어 보이므로 빈 값 규칙(빈 값 글자 · 장식 건너뛰기)을 걸지 않는다
  const empty = typeof cell.column.accessorFn === "function" && isEmptyCellValue(value);

  const ctxOf = (renderedValue: ReactNode, href?: string): CellContext<T> => ({
    value,
    row: cell.row.original,
    rowIndex: cell.row.index,
    columnId: cell.column.id,
    renderedValue,
    cell,
    column: cell.column,
    table: cell.getContext().table,
    meta,
    href,
    onNavigate: options.onNavigate,
  });

  if (empty && placeholder !== undefined) {
    const slot = registry.get("placeholder");
    return slot ? slot.render(ctxOf(placeholder)) : placeholder;
  }

  const baseContext = cell.getContext();
  // 선택지 문구를 컨텍스트에 실어 보낸다 — 코어의 기본 셀·`setCell` 렌더러가 라벨을 이 문구로 그린다
  const context = {
    ...baseContext,
    ...(override ? { getValue: () => override.value, renderValue: () => override.value } : {}),
    ...(options.optionLabels ? { [CELL_OPTION_LABELS]: options.optionLabels } : {}),
  };
  let content: ReactNode = flexRender(cell.column.columnDef.cell, context as typeof baseContext);
  if (empty) return content;

  const renderer = resolveCellRenderer(ctxOf(content), registry);
  if (renderer) content = renderer.render(ctxOf(content));

  if (chip) {
    const slot = registry.get("chip");
    if (slot) content = slot.render(ctxOf(content));
  }

  if (link) {
    const row = cell.row;
    const target = link.to({
      value,
      row: row.original,
      rowIndex: row.index,
      columnId: cell.column.id,
      renderedValue: content,
    });
    // 행 값(서버 데이터)으로 만든 주소다 — `javascript:`·`//host`·(허용하지 않은) 외부 URL 은 링크로 두지 않는다.
    // 슬롯은 `href` 가 없으면 글자만 그리고, `onNavigate` 에도 걸러진 값만 간다
    const href = safeLinkHref(target, { allowExternal: link.external === true });
    if (href === undefined && typeof target === "string" && target !== "") warnUnsafeLink(cell.column.id, target);
    const slot = registry.get("link");
    if (slot) content = slot.render(ctxOf(content, href));
  }

  return content;
}

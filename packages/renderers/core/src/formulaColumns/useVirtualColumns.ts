'use client';
import { useCallback, useMemo } from "react";
import { useTableLabels } from "../provider";
import type { RowData } from "@tanstack/react-table";
import type { VirtualColumnSpec } from "../../../../core/src/contract";
import type { SearchState, SearchStatePatch, TableSearch } from "../../../../core/src/state/search";
import { applySearchStatePatch } from "../../../../core/src/state/searchStatePatch";
import {
  validateExpression, localizeExpressionValidation,
  type ExpressionValidation, type VirtualColumnField, type VirtualColumnType,
} from "./expression";

/** 식 열의 슬롯 키·이름·표현식·결과 타입. */
export interface VirtualColumn {
  /** vc 슬롯 키 (`vc_1` …) — 요청 `virtualColumns` 의 키이자 응답 행의 필드명 */
  slotKey: string;
  /** 사용자 지정 이름 (예: "할인액"). 검색 상태(`virtualColumnNames`)에 살고 요청에는 실리지 않는다 — 헤더 표시용 */
  name: string;
  /** 계산 수식 (예: `{amount} * {quantity}`) */
  expr: string;
  /** 표현식 결과의 값 타입. */
  type: VirtualColumnType;
}

/** 식 열을 추가·수정할 때 넘기는 값 — 슬롯 키 없이 이름·수식·타입만 담는다(슬롯은 훅이 배정한다). */
export type VirtualColumnInput = Omit<VirtualColumn, "slotKey">;

/** 식 열 추가·수정의 결과 — 성공이면 배정된 슬롯 키, 실패면 이유 문구(`message`)다. */
export type VirtualColumnResult =
  | { ok: true; slotKey: string }
  | { ok: false; message: string };

/** `useVirtualColumns` 의 옵션 — 즉시 적용 여부·슬롯 상한·접두·수식이 참조할 필드를 정한다. */
export interface UseVirtualColumnsOptions {
  /**
   * true(기본) — 추가·수정·삭제가 `patchImmediate` 로 **즉시 적용**된다 (정렬·페이지처럼 버튼 없는 조작).
   * 아직 검색하지 않은 필터 입력·전역 검색 글자는 그대로 남는다.
   * false — `patchDraft` 에 쌓이고 `search.apply()` 가 반영한다 (필터와 함께 검색 버튼으로).

   * @default true
   */
  applyImmediately?: boolean;
  /** 슬롯 상한. 기본 10 (`vc_1` ~ `vc_10`) */
  maxSlots?: number;
  /** 슬롯 접두. 기본 `vc_` */
  slotPrefix?: string;
  /** 수식이 참조할 수 있는 필드. 주면 식별자 검증을 건다 (`virtualColumnFields(columns)`)
   * @default []
   */
  fields?: ReadonlyArray<VirtualColumnField>;
  /** 슬롯별 이름 초기값 — 검색 상태의 `virtualColumnNames` 에 없는 슬롯에만 쓴다 */
  initialNames?: Record<string, string>;
}

/** `useVirtualColumns` 의 결과 — 지금 식 열 목록과 추가·수정·삭제·검증, 요청에 실리는 값, 슬롯별 이름을 담는다. */
export interface UseVirtualColumnsReturn<T extends RowData = RowData> {
  /** 검색 상태와 조건 변경 API. */
  search: TableSearch<T>;
  /** 현재 식 열 목록 (즉시 모드면 params, draft 모드면 draft 기준) */
  columns: VirtualColumn[];
  /** 추가 — 슬롯은 빈 것 중 가장 앞 번호. 검증 실패면 상태를 바꾸지 않고 이유를 돌려준다 */
  add: (column: VirtualColumnInput) => VirtualColumnResult;
  /** 슬롯 키에 해당하는 식 열을 부분 변경하고 검증 결과를 반환한다. */
  update: (slotKey: string, patch: Partial<VirtualColumnInput>) => VirtualColumnResult;
  /** 슬롯 키에 해당하는 식 열을 삭제한다. */
  remove: (slotKey: string) => void;
  /** 저장 전 검증 — 다이얼로그가 같은 규칙으로 미리 보여 준다 */
  validate: (column: VirtualColumnInput, slotKey?: string) => ExpressionValidation;
  /** 요청에 실리는 값 (`search.request.virtualColumns` 와 같다 — 즉시 모드 기준) */
  request: Record<string, VirtualColumnSpec>;
  /** 식 열 슬롯을 모두 사용했는지 여부. */
  isMaxReached: boolean;
  /** 다음에 배정될 슬롯. 꽉 찼으면 null */
  nextSlot: string | null;
  /** 식 열 변경을 검색 조건에 즉시 반영할지 여부. */
  applyImmediately: boolean;
  /** 슬롯별 표시 이름 — `virtualColumnDefs(spec, { names })` 에 넘긴다 */
  names: Record<string, string>;
  /** 표현식에서 참조할 수 있는 열 목록. */
  fields: ReadonlyArray<VirtualColumnField>;
}

const DEFAULT_MAX_SLOTS = 10;
const DEFAULT_PREFIX = "vc_";

/** 슬롯 목록 `vc_1 … vc_N`
 * @param maxSlots - 만들 슬롯 수. 기본 10.
 * @param prefix - 슬롯 키의 접두사. 기본 vc_.
 */
export function virtualColumnSlots(maxSlots = DEFAULT_MAX_SLOTS, prefix = DEFAULT_PREFIX): string[] {
  return Array.from({ length: maxSlots }, (_, i) => `${prefix}${i + 1}`);
}

function slotOrder(slot: string, prefix: string): number {
  const n = Number(slot.slice(prefix.length));
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

/**
 * 식 열 상태 — `SearchState.virtualColumns` 위에서 CRUD 를 제공한다.
 *
 * 검색 상태가 **원본**이다 — `search.request.virtualColumns`
 * 로 자동으로 실리고, URL 동기화·프리셋·reset 도 같은 경로를 탄다. 이름도 검색 상태(`virtualColumnNames`)에
 * 두어 공유 링크로 되살려도 남는다 — 요청 계약 `VirtualColumnSpec` 에는 이름 자리가 없어 요청에는 실리지 않는다.
 */
export function useVirtualColumns<T extends RowData>(
  search: TableSearch<T>,
  options: UseVirtualColumnsOptions = {},
): UseVirtualColumnsReturn<T> {
  const {
    applyImmediately = true,
    maxSlots = DEFAULT_MAX_SLOTS,
    slotPrefix = DEFAULT_PREFIX,
    fields = [],
    initialNames,
  } = options;

  const source = applyImmediately ? search.params : search.draft;
  const spec = source.virtualColumns;
  const appliedNames = search.params.virtualColumnNames;
  const sourceNames = source.virtualColumnNames;
  // 헤더는 적용된 이름으로 그리고(draft 모드), 카드는 편집 중인 이름을 본다 — 둘을 합쳐 편집 중인 쪽이 이긴다
  const names = useMemo<Record<string, string>>(
    () => ({ ...initialNames, ...appliedNames, ...sourceNames }),
    [initialNames, appliedNames, sourceNames],
  );

  const columns = useMemo<VirtualColumn[]>(() => {
    if (!spec) return [];
    return Object.entries(spec)
      .sort(([a], [b]) => slotOrder(a, slotPrefix) - slotOrder(b, slotPrefix))
      .map(([slotKey, value]) => ({
        slotKey,
        name: names[slotKey] ?? slotKey,
        expr: value.expr,
        type: value.type ?? "number",
      }));
  }, [spec, names, slotPrefix]);

  const nextSlot = useMemo(() => {
    const used = new Set(Object.keys(spec ?? {}));
    return virtualColumnSlots(maxSlots, slotPrefix).find((slot) => !used.has(slot)) ?? null;
  }, [spec, maxSlots, slotPrefix]);

  /** 즉시 모드는 params·draft 에 따로, draft 모드는 draft 에만 — 미적용 필터 입력은 건드리지 않는다 */
  const write = useCallback(
    (patch: (state: SearchState) => SearchStatePatch) => {
      if (applyImmediately) search.patchImmediate(patch);
      else search.setDraft((prev) => applySearchStatePatch(prev, patch(prev)));
    },
    [applyImmediately, search],
  );

  const ui = useTableLabels().ui;

  const orUndefined = <V,>(record: Record<string, V>) => (Object.keys(record).length > 0 ? record : undefined);

  const validate = useCallback(
    (column: VirtualColumnInput): ExpressionValidation => {
      if (!column.name.trim()) return { ok: false, message: ui.virtualColumnNameRequired };
      return localizeExpressionValidation(
        validateExpression(column.expr, { type: column.type, fields: fields.length > 0 ? fields : undefined }),
        ui.virtualColumnExpressionError,
      );
    },
    [fields, ui],
  );

  const add = useCallback(
    (column: VirtualColumnInput): VirtualColumnResult => {
      const check = validate(column);
      if (!check.ok) return check;
      const current = (applyImmediately ? search.params : search.draft).virtualColumns ?? {};
      const used = new Set(Object.keys(current));
      const slot = virtualColumnSlots(maxSlots, slotPrefix).find((s) => !used.has(s));
      if (!slot) return { ok: false, message: ui.virtualColumnTooMany(maxSlots) };
      const spec: VirtualColumnSpec = { expr: column.expr.trim(), type: column.type };
      write((state) => ({
        virtualColumns: { ...state.virtualColumns, [slot]: spec },
        virtualColumnNames: { ...state.virtualColumnNames, [slot]: column.name.trim() },
      }));
      return { ok: true, slotKey: slot };
    },
    [validate, applyImmediately, search, maxSlots, slotPrefix, write, ui],
  );

  const update = useCallback(
    (slotKey: string, patch: Partial<VirtualColumnInput>): VirtualColumnResult => {
      const current = (applyImmediately ? search.params : search.draft).virtualColumns ?? {};
      const existing = current[slotKey];
      if (!existing) return { ok: false, message: ui.virtualColumnMissingSlot(slotKey) };
      const merged: VirtualColumnInput = {
        name: patch.name ?? names[slotKey] ?? slotKey,
        expr: patch.expr ?? existing.expr,
        type: patch.type ?? existing.type ?? "number",
      };
      const check = validate(merged);
      if (!check.ok) return check;
      const spec: VirtualColumnSpec = { expr: merged.expr.trim(), type: merged.type };
      // 결과 타입이 바뀌면 그 슬롯의 필터 · 연산자를 지운다 — 숫자 카드의 `>= 500` 이 참/거짓 열에 남으면
      // 카드는 '전체' 로 보이는데 요청은 옛 조건으로 0건이나 400 을 받는다
      const typeChanged = (existing.type ?? "number") !== merged.type;
      write((state) => ({
        virtualColumns: { ...state.virtualColumns, [slotKey]: spec },
        ...(patch.name !== undefined
          ? { virtualColumnNames: { ...state.virtualColumnNames, [slotKey]: merged.name.trim() } }
          : {}),
        ...(typeChanged
          ? { columnFilters: state.columnFilters.filter((entry) => entry.id !== slotKey), columnFilterFns: { [slotKey]: undefined } }
          : {}),
      }));
      return { ok: true, slotKey };
    },
    [applyImmediately, search, names, validate, write, ui],
  );

  const remove = useCallback(
    (slotKey: string) => {
      const current = (applyImmediately ? search.params : search.draft).virtualColumns ?? {};
      if (!(slotKey in current)) return;
      // 지운 슬롯의 필터·연산자·정렬도 지운다 — 남으면 서버가 모르는 열이라 400 을 내고,
      // 다음 새 카드가 같은 슬롯 id 를 받아 옛 조건을 물려받는다
      write((state) => {
        const { [slotKey]: _removed, ...specs } = state.virtualColumns ?? {};
        const { [slotKey]: _name, ...names } = state.virtualColumnNames ?? {};
        // 집계 설정도 — 남으면 다음 요청의 `aggregation` 에 없는 열이 실린다
        const { [slotKey]: _aggregation, ...aggregation } = state.aggregation ?? {};
        return {
          ...(state.aggregation && slotKey in state.aggregation ? { aggregation } : {}),
          virtualColumns: orUndefined(specs),
          virtualColumnNames: orUndefined(names),
          columnFilters: state.columnFilters.filter((entry) => entry.id !== slotKey),
          sorting: state.sorting.filter((entry) => entry.id !== slotKey),
          columnFilterFns: { [slotKey]: undefined },
        };
      });
    },
    [applyImmediately, search, write],
  );

  const request = useMemo(() => search.request.virtualColumns ?? {}, [search.request.virtualColumns]);

  return useMemo(
    (): UseVirtualColumnsReturn<T> => ({
      search,
      columns,
      add,
      update,
      remove,
      validate,
      request,
      isMaxReached: nextSlot === null,
      nextSlot,
      applyImmediately,
      names,
      fields,
    }),
    [search, columns, add, update, remove, validate, request, nextSlot, applyImmediately, names, fields],
  );
}

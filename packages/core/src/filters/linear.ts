import { getValue } from "../utils/getValue";

/** 수량 비교 연산자 — 백엔드 `LINEAR_QUANTITY_OPERATORS` 와 같다 */
export type LinearQuantityOp = "eq" | "gte" | "lte" | "gt" | "lt";

/** 선형결합 필터 연산자 — 정확히(`linearExact`) · 수량 조건 포함(`linearContains`) · 존재만(`linearExists`). */
export type LinearOperatorName = "linearExact" | "linearContains" | "linearExists";

/** 선형결합 필터의 항 하나 — 대상 엔티티(`target_idx`)와 선택적 수량 조건을 담는다. */
export interface LinearFilterTerm {
  /** 대상 엔티티 idx (SKU, Item 등) */
  target_idx: number;
  /** 대상 항목의 표시 이름. */
  target_name?: string;
  /** 대상 항목의 코드. */
  target_code?: string;
  /** 수량 조건. 없으면 수량 무관 */
  quantity?: number;
  /** 기본값 `"gte"` */
  quantity_op?: LinearQuantityOp;
}

/** 선형결합 필터 값 — 1:N 관계(`relation`)에 "무엇을 몇 개" 조건(`terms`)을 거는 wire 모양이다. */
export interface LinearFilterValue {
  /** 관계 경로 (`"composition.items"`) */
  relation: string;
  /** 전체 일치·부분 포함·존재 여부 중 비교 방식. */
  mode: "exact" | "contains" | "exists";
  /** 대상 ID와 수량 조건을 묶은 비교 항목. */
  terms: LinearFilterTerm[];
  /** true = 모든 term 충족(AND), false = 하나라도(OR) */
  match_all: boolean;
  /** 대상 FK 컬럼명. 기본 `"idx"` */
  target_fk?: string;
  /** 수량 필드명. 기본 `"quantity"` */
  quantity_field?: string;
}

function evalQuantity(itemQty: number, required: number, op: LinearQuantityOp = "gte"): boolean {
  switch (op) {
    case "eq": return itemQty === required;
    case "gte": return itemQty >= required;
    case "lte": return itemQty <= required;
    case "gt": return itemQty > required;
    case "lt": return itemQty < required;
    default: return true;
  }
}

function relationItems(row: unknown, columnId: string, relation?: string): unknown[] {
  const data = getValue(row, relation || columnId);
  return Array.isArray(data) ? data : [];
}

const termExists = (items: unknown[], term: LinearFilterTerm, fk: string): boolean =>
  items.some((item) => getValue(item, fk) === term.target_idx);

function termMatches(
  items: unknown[],
  term: LinearFilterTerm,
  fk: string,
  quantityField: string,
  op: LinearQuantityOp = term.quantity_op ?? "gte",
): boolean {
  // 서버의 EXISTS처럼 대상과 수량을 같은 행에서 검사한다. 같은 대상이 여러 행일 수 있다.
  return items.some((item) => {
    if (getValue(item, fk) !== term.target_idx) return false;
    // NaN · Infinity 는 JSON 으로 null 이 되어 서버는 "수량 없음" 으로 읽는다 — 클라이언트도 같게
    if (term.quantity == null || !Number.isFinite(term.quantity)) return true;
    const qty = getValue(item, quantityField);
    return qty != null && evalQuantity(Number(qty), term.quantity, op);
  });
}

/**
 * 선형결합 필터 — 1:N 관계에 "무엇을 몇 개 이상" 조건을 건다.
 *
 * - `linearExists`: 수량 무관, 항목 존재만
 * - `linearContains`: 수량 조건 포함
 * - `linearExact`: 지정 항목만 정확히 (여분 항목 없음)
 *
 * @param row - 대상 행.
 * @param columnId - 대상 열의 ID.
 * @param filterValue - 필터 입력으로 받은 조건 값.
 */
export function matchLinear(
  row: unknown,
  columnId: string,
  filterValue: unknown,
  operator: LinearOperatorName,
): boolean {
  const value = filterValue as LinearFilterValue | undefined;
  if (!value?.terms?.length) return true;

  const items = relationItems(row, columnId, value.relation);
  const fk = value.target_fk || "idx";
  const quantityField = value.quantity_field || "quantity";

  if (operator === "linearExact") {
    // 서버와 같은 두 조건: (1) 각 항이 정확한 수량으로 존재 (2) 항에 없는 대상이 없음.
    // 항목 수 비교는 하지 않는다 — 서버도 (parent, target) 유니크를 전제로 개수를 세지 않는다.
    // 정확히 일치할 때는 항에 지정된 quantity_op와 무관하게 동등 비교한다.
    const allMatched = value.terms.every((t) => termMatches(items, t, fk, quantityField, "eq"));
    const noExtra = items.every((item) =>
      value.terms.some((t) => t.target_idx === getValue(item, fk)),
    );
    return allMatched && noExtra;
  }

  const check =
    operator === "linearExists"
      ? (t: LinearFilterTerm) => termExists(items, t, fk)
      : (t: LinearFilterTerm) => termMatches(items, t, fk, quantityField);

  return value.match_all ? value.terms.every(check) : value.terms.some(check);
}

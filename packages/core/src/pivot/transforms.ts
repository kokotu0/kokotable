import { parseDateValue } from "../filters/date";
/**
 * 피벗 축 변환 — 백엔드 `PivotBuilder/transforms` 와 값·라벨을 맞춘다.
 * 변환된 **값**이 같은 그룹으로 묶이므로, 값이 어긋나면 축이 쪼개진다.
 * `month` · `quarter` · `week` 는 해를 담지 않는 주기 값(11월)이다. 해를 담은 달력 구간은 `year_month`(연*100+월, 202611 → "2026년 11월") ·
 * `year_quarter`(연*10+분기, 20264 → "2026년 4분기")로, 행 묶기의 같은 이름 단위와 값 · 라벨이 같다.
 * 그래서 "전체 › 2026년 › 11월" 처럼 축 한 단계에서 해를 넘는 달을 나누고, 값 순서가 곧 시간 순서다.
 */

export type ColumnTransform =
  | "none"
  | "year" | "quarter" | "month" | "week" | "day_of_week" | "date" | "year_month" | "year_quarter"
  | "range_10k" | "range_100k" | "range_1m" | "range_10m" | "range_100m";

/** 달력 구간의 바로 위 단계. 해 없는 주기 값에는 상위 구간이 없다. */
export const PARENT_TRANSFORM: Partial<Record<ColumnTransform, ColumnTransform>> = {
  year_month: "year", year_quarter: "year", date: "year_month",
};

/** 피벗 축 변환 → 화면 라벨(`month` → "월", `range_10k` → "1만 단위") — 변환 고르기 메뉴에 쓴다. */
export const TRANSFORM_LABELS: Record<ColumnTransform, string> = {
  none: "변환 없음",
  month: "월", quarter: "분기", year: "연도", week: "주차",
  day_of_week: "요일", date: "날짜", year_month: "연-월", year_quarter: "연-분기",
  range_10k: "1만 단위", range_100k: "10만 단위", range_1m: "100만 단위",
  range_10m: "1000만 단위", range_100m: "1억 단위",
};

/** 컬럼 타입별 사용 가능한 변환 — 백엔드 `COLUMN_TYPE_TRANSFORMS` 와 같다 */
export const TRANSFORMS_BY_TYPE: Record<string, ColumnTransform[]> = {
  date: ["month", "quarter", "year", "week", "day_of_week", "date", "year_month", "year_quarter"],
  datetime: ["month", "quarter", "year", "week", "day_of_week", "date", "year_month", "year_quarter"],
  number: ["range_10k", "range_100k", "range_1m", "range_10m", "range_100m"],
  text: [], boolean: [], enum: [], common_code: [], other: [],
};

const RANGE_UNITS: Partial<Record<ColumnTransform, number>> = {
  range_10k: 10_000,
  range_100k: 100_000,
  range_1m: 1_000_000,
  range_10m: 10_000_000,
  range_100m: 100_000_000,
};

const DAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

/** 한국식 금액 표기 — 백엔드 `_format_korean` 과 같은 규칙
 * @param value - 억·만 단위로 표시할 금액.
 */
export function formatKoreanAmount(value: number): string {
  if (value === 0) return "0";
  const negative = value < 0;
  const abs = Math.abs(value);
  const eok = Math.floor(abs / 100_000_000);
  const man = Math.floor((abs % 100_000_000) / 10_000);
  const parts: string[] = [];
  if (eok > 0) parts.push(`${eok}억`);
  if (man > 0) parts.push(`${man}만`);
  const body = parts.length > 0 ? parts.join("") : String(abs);
  return negative ? `-${body}` : body;
}

/** ISO 주차 (월요일 시작)
 * @param date - 계산에 사용할 날짜.
 */
export function isoWeek(date: Date): number {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // 목요일 기준 — ISO 8601 은 그 주의 목요일이 속한 해를 그 주의 해로 본다
  const dayOfWeek = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayOfWeek + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayOfWeek = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayOfWeek + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
}

/** `applyTransform` 의 결과 — 묶음 키가 되는 변환 값과 축 헤더에 보일 라벨. */
export interface TransformedValue {
  /** 그룹 키가 되는 값 */
  value: unknown;
  /** 변환한 축 값의 표시 문자열. */
  label: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

function toDate(raw: unknown): Date | null {
  // 필터와 같은 읽기 — 날짜만인 "2026-01-01" 은 로컬 자정(new Date 는 UTC 자정이라 서쪽 시간대에서 하루 앞 해 · 달이 된다)
  return parseDateValue(raw)?.date ?? null;
}

/**
 * 변환한 축 값 → 그 값의 라벨(`applyTransform` 이 붙이는 것과 같다). 링크로 온 갈래처럼 값만 있을 때 쓴다.
 * 변환이 없으면 `undefined` — 열 선택지 라벨은 부르는 쪽이 찾는다.
 * @param value - 변환한 값(2026 · 202611 · 20264 · "2026-11-30" …).
 * @param transform - 그 축의 변환.
 */
export function transformedLabel(value: unknown, transform: ColumnTransform): string | undefined {
  if (transform === "none") return undefined;
  if (value === null || value === undefined) return "(비어 있음)";
  const unit = RANGE_UNITS[transform];
  const n = Number(value);
  if (unit !== undefined) return `${formatKoreanAmount(n)}~${formatKoreanAmount(n + unit)}`;
  switch (transform) {
    case "year": return `${n}년`;
    case "quarter": return `Q${n}`;
    case "month": return `${n}월`;
    case "week": return `${n}주차`;
    case "day_of_week": return DAY_LABELS[n] ?? String(value);
    case "year_month": return `${Math.floor(n / 100)}년 ${n % 100}월`;
    case "year_quarter": return `${Math.floor(n / 10)}년 ${n % 10}분기`;
    default: return String(value);
  }
}

/** 값 하나에 변환을 적용한다
 * @param raw - 변환 전의 원본 축 값.
 */
export function applyTransform(raw: unknown, transform: ColumnTransform): TransformedValue {
  if (transform === "none") {
    return { value: raw, label: raw === null || raw === undefined ? "(비어 있음)" : String(raw) };
  }

  const unit = RANGE_UNITS[transform];
  if (unit !== undefined) {
    if (raw === null || raw === undefined || raw === "") return { value: null, label: "(비어 있음)" };
    const num = Number(raw);
    if (Number.isNaN(num)) return { value: null, label: "(비어 있음)" };
    const floor = Math.floor(num / unit) * unit;
    return { value: floor, label: `${formatKoreanAmount(floor)}~${formatKoreanAmount(floor + unit)}` };
  }

  const date = toDate(raw);
  if (date === null) return { value: null, label: "(비어 있음)" };

  switch (transform) {
    case "year": {
      const year = date.getFullYear();
      return { value: year, label: `${year}년` };
    }
    case "quarter": {
      const quarter = Math.floor(date.getMonth() / 3) + 1;
      return { value: quarter, label: `Q${quarter}` };
    }
    case "month": {
      const month = date.getMonth() + 1;
      return { value: month, label: `${month}월` };
    }
    case "week": {
      const week = isoWeek(date);
      return { value: week, label: `${week}주차` };
    }
    case "day_of_week": {
      const day = date.getDay();
      return { value: day, label: DAY_LABELS[day]! };
    }
    case "year_month": {
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      return { value: year * 100 + month, label: `${year}년 ${month}월` };
    }
    case "year_quarter": {
      const year = date.getFullYear();
      const quarter = Math.floor(date.getMonth() / 3) + 1;
      return { value: year * 10 + quarter, label: `${year}년 ${quarter}분기` };
    }
    case "date": {
      const ymd = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      return { value: ymd, label: ymd };
    }
    default:
      return { value: raw, label: String(raw) };
  }
}

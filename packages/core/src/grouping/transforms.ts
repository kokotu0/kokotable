/**
 * 그룹 묶는 단위 — 연속 값(날짜 · 숫자)을 구간으로 묶는다. 요청 `groupingTransforms` 의 값이다.
 *
 * 네 백엔드(`query/grouping/transforms`)와 같은 값을 낸다. 그룹 값은 변환한 값이고, 같은 값으로 경로를 펼친다.
 * - 시각 열만: `hour` → `"YYYY-MM-DD HH"` · `minute` → `"YYYY-MM-DD HH:MM"` · `second` → `"YYYY-MM-DD HH:MM:SS"`(서버는 시각 글자의 앞 13 · 16 · 19자, `T` 는 공백)
 * - `date` → `"YYYY-MM-DD"` · `year_month` → 연*100+월(202611) · `year_quarter` → 연*10+분기(20264) · `year` → 연
 * - `range_*` · `range:<정수>` → `floor(값 / 단위) * 단위` — `range:5000` 처럼 단위를 직접 정할 수 있다
 *
 * 피벗 축 변환(`pivot/transforms`)의 `month`·`quarter` 는 해를 넘어 같은 달을 합치는 주기 값이라
 * 행 그룹에는 쓰지 않는다 — 그룹은 시간 순서대로 이어지는 구간이어야 한다.
 */
import { formatKoreanAmount, TRANSFORM_LABELS, transformedLabel, type ColumnTransform } from "../pivot/transforms";

/**
 * 그룹 값을 묶는 단위 — 날짜는 일 · 월 · 분기 · 연, 금액은 만 · 10만 · 100만 · 1천만 · 1억 구간이나 직접 정한 구간(`range:5000`).
 * 날짜 단위 이름에 `year_` 가 붙는 것은 해를 담은 달력 구간(2026년 11월)이라서다. 피벗 축 변환의 `month` · `quarter` 는
 * 해를 넘어 같은 달을 합치는 다른 값(11월)이라 이름을 나눠 둔다.
 */
export type GroupingTransform =
  | "second" | "minute" | "hour" | "date" | "year_month" | "year_quarter" | "year"
  | "range_10k" | "range_100k" | "range_1m" | "range_10m" | "range_100m"
  | `range:${number}`;

/** 열 id → 묶는 단위 */
export type GroupingTransforms = Record<string, GroupingTransform>;

/** 날짜 · 시각 열에 고를 수 있는 단위 — 짧은 구간부터 */
export const DATE_GROUPING_TRANSFORMS: readonly GroupingTransform[] = ["date", "year_month", "year_quarter", "year"];
/** 시각 열에 고를 수 있는 단위 — 초 · 분 · 시 위에 날짜 단위. 원래 값(밀리초까지)으로는 묶지 않는다 */
export const DATETIME_GROUPING_TRANSFORMS: readonly GroupingTransform[] = ["second", "minute", "hour", ...DATE_GROUPING_TRANSFORMS];
/** 이름이 정해진 숫자 단위 — 작은 단위부터. 기본 선택지가 아니다. 쓸 열이 `group: { transforms }` 에 적는다 */
export const NUMBER_GROUPING_TRANSFORMS: readonly GroupingTransform[] = [
  "range_10k", "range_100k", "range_1m", "range_10m", "range_100m",
];

const RANGE_UNITS: Partial<Record<GroupingTransform, number>> = {
  range_10k: 10_000, range_100k: 100_000, range_1m: 1_000_000, range_10m: 10_000_000, range_100m: 100_000_000,
};

/** 직접 정한 구간 단위 — 1 이상 1조 이하 정수. 네 백엔드의 계약 패턴(`^range:[1-9][0-9]{0,12}$`)과 같다 */
const CUSTOM_RANGE = /^range:([1-9][0-9]{0,12})$/;

/** 구간 단위 — 날짜 단위 · 모르는 이름이면 `undefined` */
export function groupingRangeUnit(transform: string): number | undefined {
  const named = RANGE_UNITS[transform as GroupingTransform];
  if (typeof named === "number") return named;
  const match = CUSTOM_RANGE.exec(transform);
  return match ? Number(match[1]) : undefined;
}

/** 아는 단위인가 — 정해 둔 이름, `range:<정수>` */
export function isGroupingTransform(value: unknown): value is GroupingTransform {
  return typeof value === "string"
    && ((DATETIME_GROUPING_TRANSFORMS as readonly string[]).includes(value)
      || groupingRangeUnit(value) !== undefined);
}

/** 숫자 단위(구간)가 읽는 수 — 숫자와 숫자 글자만. 빈 글자 · 공백 · 불리언 · 날짜는 수가 아니다(서버도 숫자 열에만 건다) */
function numberOf(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

type CalendarParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

/**
 * 날짜 · 시각 값의 연 · 월 · 일 · 시 · 분 · 초 — `"2026-01-31T23:59:59"` 는 시간대와 상관없이 1월 31일 23시다.
 * `Date` · 숫자(밀리초) · 시간대가 붙은 글자(`Z` · `+09:00`)는 날짜 필터 · 정렬과 같이 **로컬 시각**으로 읽는다.
 */
function calendarParts(raw: unknown): CalendarParts | null {
  const local = raw instanceof Date ? raw
    : typeof raw === "number" ? new Date(raw)
    : typeof raw === "string" && /(?:Z|[+-]\d{2}:?\d{2})$/.test(raw) ? new Date(raw)
    : null;
  if (local) {
    return Number.isNaN(local.getTime()) ? null : {
      year: local.getFullYear(), month: local.getMonth() + 1, day: local.getDate(),
      hour: local.getHours(), minute: local.getMinutes(), second: local.getSeconds(),
    };
  }
  if (typeof raw !== "string") return null;
  // 서버와 같이 글자 앞부분을 읽는다 — `new Date()` 로 풀면 시간대가 달 · 시를 옮길 수 있다
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(raw);
  return match ? {
    year: Number(match[1]), month: Number(match[2]), day: Number(match[3]),
    hour: Number(match[4] ?? 0), minute: Number(match[5] ?? 0), second: Number(match[6] ?? 0),
  } : null;
}

/**
 * 원래 값에 묶는 단위를 씌운다 — 비었거나 읽을 수 없으면 `null`(빈 그룹).
 * @param raw - 원래 값.
 * @param transform - 묶는 단위.
 */
export function applyGroupingTransform(raw: unknown, transform: GroupingTransform): unknown {
  if (!isGroupingTransform(transform)) throw new Error("지원하지 않는 그룹 단위입니다.");
  if (raw === null || raw === undefined || raw === "") return null;
  const unit = groupingRangeUnit(transform);
  if (unit !== undefined) {
    const num = numberOf(raw);
    return num === null ? null : Math.floor(num / unit) * unit;
  }
  const parts = calendarParts(raw);
  if (!parts) return null;
  switch (transform) {
    case "date": return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
    case "hour": return `${parts.year}-${pad(parts.month)}-${pad(parts.day)} ${pad(parts.hour)}`;
    case "minute": return `${parts.year}-${pad(parts.month)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}`;
    case "second":
      return `${parts.year}-${pad(parts.month)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`;
    case "year_month": return parts.year * 100 + parts.month;
    case "year_quarter": return parts.year * 10 + Math.floor((parts.month - 1) / 3) + 1;
    case "year": return parts.year;
    default: return null;
  }
}

/** 변환한 그룹 값의 라벨 — `202611` → "2026년 11월", `100000`(10만 단위) → "10만~20만" */
export function groupingTransformLabel(value: unknown, transform: GroupingTransform): string | undefined {
  if (value === null || value === undefined) return undefined;
  const unit = groupingRangeUnit(transform);
  const num = Number(value);
  if (unit !== undefined) return Number.isFinite(num) ? `${formatKoreanAmount(num)}~${formatKoreanAmount(num + unit)}` : undefined;
  switch (transform) {
    case "year_month": return `${Math.floor(num / 100)}년 ${num % 100}월`;
    case "year_quarter": return `${Math.floor(num / 10)}년 ${num % 10}분기`;
    case "year": return `${num}년`;
    case "hour": return `${String(value)}시`;
    default: return String(value);
  }
}

/**
 * 묶은 값의 이름을 짓는 함수 — 화면 문구 `labels.ui.bucketLabel` 의 모양이다. 행 묶기와 피벗 축이 함께 쓴다.
 * `short` 는 바로 위 단계에 해 · 달이 보일 때의 짧은 이름("2026년 5월" → "5월"), 단위 `"all"` 은 축이 빈 피벗의 "전체"다.
 */
export type BucketLabel = (value: unknown, transform: ColumnTransform | GroupingTransform | "all", short?: boolean) => string;

/** 엔진이 붙이는 기본(한국어) 이름 */
export const bucketLabel: BucketLabel = (value, transform, short) => {
  if (transform === "all") return "전체";
  if (value === null || value === undefined) return "(비어 있음)";
  if (short) {
    if (transform === "year_month") return `${Number(value) % 100}월`;
    if (transform === "year_quarter") return `${Number(value) % 10}분기`;
    if (transform === "date") return `${Number(String(value).slice(-2))}일`;
  }
  return (transform in TRANSFORM_LABELS
    ? transformedLabel(value, transform as ColumnTransform)
    : groupingTransformLabel(value, transform as GroupingTransform)) ?? String(value);
};

/** 엔진이 붙인 기본 이름만 `format` 의 이름으로 바꾼다 — 앱이나 서버가 따로 정한 이름은 그대로 둔다 */
export function relabelBucket(
  label: string, value: unknown, transform: Parameters<BucketLabel>[1], format: BucketLabel, short?: boolean,
): string {
  return (value == null || transform !== "none") && label === bucketLabel(value, transform, short) ? format(value, transform, short) : label;
}

/**
 * 단위 이름 — 화면 문구(`names`)에 있으면 그것, 직접 정한 구간은 `format` 의 문구(없으면 금액 표기 "5만").
 * @param transform - 단위.
 * @param names - 정해 둔 단위의 화면 문구.
 * @param format - 구간 크기의 문구(화면 문구 `groupRangeName`).
 */
export function groupingTransformName(
  transform: GroupingTransform,
  names?: Partial<Record<string, string>>,
  format?: { range?: (unit: number) => string },
): string {
  const named = names?.[transform];
  if (named) return named;
  const unit = groupingRangeUnit(transform);
  return unit !== undefined ? format?.range?.(unit) ?? formatKoreanAmount(unit) : transform;
}

/** 열이 단위를 적지 않았을 때의 선택지 — 날짜 · 시각만 있다. 숫자는 알맞은 간격이 열마다 달라 앱이 적는다 */
export function groupingTransformsFor(dataKind: string | undefined): readonly GroupingTransform[] {
  if (dataKind === "datetime") return DATETIME_GROUPING_TRANSFORMS;
  if (dataKind === "date") return DATE_GROUPING_TRANSFORMS;
  return [];
}

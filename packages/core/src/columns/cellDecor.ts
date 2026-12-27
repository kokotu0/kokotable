/**
 * 셀 정의 슬라이스 — 칸이 값을 **어떻게 보이는지**(`demo-site/docs/cell-definition.md`).
 *
 * 쓰는 곳: 열의 `cell` 칸 — 렌더러 함수나 `{ render, format, chip, placeholder, ellipsis, link, tooltip }`. `link` 만은 자기 슬라이스(`link.ts` 의 `LinkMeta`)에 놓인다.
 * 읽는 곳: 코어 기본 포맷(`cellText`) · 내보내기 · mui `content/cellValue.tsx`(빈 값 → placeholder 슬롯, chip 슬롯) ·
 * `content/BodyCell.tsx`(ellipsis · tooltip).
 *
 * 칸이 값을 그리는 차례는 하나다: 값 → 라벨(선택지가 있으면) → 포맷(종류 · 소수) → 빈 값이면 빈 값 글자 →
 * 앱의 렌더러(`renderedValue` = 앞의 결과) → 칩 · 링크.
 */
import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import type { ColumnDataType } from "../types/column";
import type { ColumnMetaSource } from "./read";
import { columnDataType, hasSelectOptions, selectOptionsOf } from "./read";
import { optionsLoadingOf } from "./options";
import { localizeOptions, type OptionLabels } from "./optionLabels";
import { linkOf } from "./link";
import { formatLocaleNumber } from "../defaults";
import { ALL_FILTER_VALUE } from "../filters/list";
import { numberForFormat } from "../utils/exact";
import { isBlank } from "../utils/getValue";

/** 셀 렌더러가 받는 값 — table·row 인스턴스가 아니라 순수 값이다. `V` 는 셀 값 타입(기본 `unknown`) */
export interface CellRenderProps<T extends RowData, V = unknown> {
  /** 셀에서 읽은 값. */
  value: V;
  /** 셀에 해당하는 원본 행. 그룹 이름을 그릴 때는 묶은 열의 값만 있다 — 다른 칸을 읽으면 그 이름은 `renderedValue` 로 보인다. */
  row: T;
  /** 행의 0부터 시작하는 인덱스. */
  rowIndex: number;
  /** 대상 열의 ID. */
  columnId: string;
  /** 라벨과 포맷을 거친 글자 — 감싸기만 하는 렌더러는 이것을 그대로 쓴다 */
  renderedValue: ReactNode;
}

/** 셀 렌더러 함수 — 순수 값 props(`CellRenderProps`)를 받아 칸에 그릴 것을 돌려준다. `cell` 칸에 함수만 주면 이것이다 */
export type CellRender<T extends RowData, V = unknown> = (props: CellRenderProps<T, V>) => ReactNode;

/** 숫자 표기 — 숫자 열만 */
export interface NumberFormat {
  /** 소수 자릿수 — 기본 포맷이 이 자릿수로 그린다 */
  decimals?: number;
  /** 통화 코드(`KRW` 등) */
  currency?: string;
  /** 숫자 뒤에 붙는 단위 글자(`개`) — 칸과 내보내기가 같은 글자를 쓴다 */
  unit?: string;
}

/**
 * 칸 툴팁 — `true` 면 칸의 글자 전체(라벨 · 포맷을 거친 것), 함수면 그 글. 빈 글이면 띄우지 않는다.
 * 말줄임(`ellipsis`)과는 따로 켠다.
 */
export type CellTooltip<T extends RowData = any, V = any> = true | ((props: CellRenderProps<T, V>) => string | undefined | null);

/** 칸을 링크로 — `to` 는 "/" 로 시작하는 앱 안 경로(또는 `?…`·`#…`)를 돌려준다. 렌더러가 `safeLinkHref` 로 검사한다 */
export interface CellLink<T extends RowData = any, V = any> {
  /** 셀 값과 행을 받아 이동할 URL을 만든다. */
  to: (props: CellRenderProps<T, V>) => string;
  /** `http:`/`https:` 외부 URL 도 링크로 둔다 (기본 false) */
  external?: boolean;
}

/** 열의 `cell` 에 적는 객체 — 칸이 보이는 법을 모두 여기 하나에 */
export interface CellSpec<T extends RowData, V = unknown> {
  /** 앱이 그림 — `renderedValue` 는 라벨과 포맷을 거친 글자 */
  render?: CellRender<T, V>;
  /** 숫자 표기(소수 · 통화 · 단위) — 숫자 열만 */
  format?: NumberFormat;
  /** 값을 칩으로 감싼다 */
  chip?: boolean;
  /** 빈 칸(`null` · `undefined` · `""`)에 그릴 글자 — 있으면 앱의 렌더러를 부르지 않는다 */
  placeholder?: string;
  /** 한 줄로 자르고 말줄임 */
  ellipsis?: boolean;
  /** 칸을 링크로 — 빈 값 기본 글자는 "-" */
  link?: CellLink<T, V>;
  /** 마우스를 올리면 뜨는 글 */
  tooltip?: CellTooltip<T, V>;
}

/** 열 meta 에 놓이는 셀 슬라이스 */
export interface CellDecorMeta {
  /** 값을 칩으로 감싼다 */
  chip?: boolean;
  /** 값이 비었을 때 대신 그릴 것 */
  placeholder?: string;
  /** 좁은 컬럼 말줄임 — 렌더러가 읽는다 */
  ellipsis?: boolean;
  /** 칸 툴팁 */
  tooltip?: CellTooltip;
  /** 숫자 표기 */
  format?: NumberFormat;
}

/** 셀 장식 읽기 — 없으면 빈 객체 */
export function cellDecorOf(column: ColumnMetaSource): CellDecorMeta {
  const meta = column?.meta as CellDecorMeta | undefined;
  return {
    ...(meta?.chip !== undefined ? { chip: meta.chip } : {}),
    ...(meta?.placeholder !== undefined ? { placeholder: meta.placeholder } : {}),
    ...(meta?.ellipsis !== undefined ? { ellipsis: meta.ellipsis } : {}),
    ...(meta?.tooltip !== undefined ? { tooltip: meta.tooltip } : {}),
    ...(meta?.format !== undefined ? { format: meta.format } : {}),
  };
}

/** 숫자 표기 읽기 — 없으면 빈 객체 */
export function numberFormatOf(column: ColumnMetaSource): NumberFormat {
  return { ...((column?.meta as CellDecorMeta | undefined)?.format ?? {}) };
}

/** 빈 칸에 그릴 글자 — 준 것, 없으면 링크 열의 기본 "-" */
export function cellPlaceholderOf(column: ColumnMetaSource): string | undefined {
  const { placeholder } = cellDecorOf(column);
  if (placeholder !== undefined) return placeholder;
  return linkOf(column) ? "-" : undefined;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 기본 포맷터 — 순수 함수라 렌더러가 없어도 동작한다 (CSV·PDF 내보내기 공용)
 * @param value - 데이터 타입에 맞게 문자열로 바꿀 셀 값.
 * @param locale - 숫자 로캘. 안 주면 앱 기본.
 */
export function formatByDataType(value: unknown, dataType: ColumnDataType, locale?: string): string {
  if (value === null || value === undefined) return "";
  switch (dataType) {
    case "number":
      return formatNumberText(value, {}, locale);
    case "date":
    case "datetime": {
      // 날짜만 적힌 글자는 적힌 그대로 — Date 로 읽으면 UTC 자정이라 미국에서는 전날이 된다
      if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return dataType === "datetime" && !Number.isNaN(Date.parse(value)) ? `${value} 00:00` : value;
      }
      // 필터(`parseDateValue`) · 편집과 같이 숫자는 epoch ms
      const date = new Date(typeof value === "number" || value instanceof Date ? value : String(value));
      if (Number.isNaN(date.getTime())) return String(value);
      const ymd = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      return dataType === "datetime"
        ? `${ymd} ${pad(date.getHours())}:${pad(date.getMinutes())}`
        : ymd;
    }
    default:
      return String(value);
  }
}

/**
 * 렌더러 패키지가 TanStack 셀 컨텍스트에 실어 보내는 선택지 문구(Provider `labels.ui`)의 자리.
 * 열 정의는 Provider 밖에서 만들어지므로, 칸을 그릴 때 이 자리로 "참"·"거짓" 을 바꾼다.
 */
export const CELL_OPTION_LABELS = "kokoOptionLabels";

/** 셀 컨텍스트에서 선택지 문구 꺼내기 — 없으면 `undefined`(정의의 기본 문구) */
export function cellOptionLabelsOf(ctx: unknown): Partial<OptionLabels> | undefined {
  return (ctx as Record<string, Partial<OptionLabels> | undefined> | undefined)?.[CELL_OPTION_LABELS];
}

/** 열의 선택지 — "전체" 항목을 뺀 것. 선택지가 없으면 `undefined` */
export function valueOptionsOf(column: ColumnMetaSource, labels?: Partial<OptionLabels>) {
  const options = selectOptionsOf(column);
  if (!options) return undefined;
  return localizeOptions(options.filter((option) => option.value !== ALL_FILTER_VALUE), labels);
}

/**
 * 칸의 글자 — 값 → 라벨(선택지가 있으면, 배열 값은 쉼표로 이음) → 포맷(종류 · 소수 자릿수).
 *
 * 칸의 기본 그림, 앱 렌더러의 `renderedValue`, 칸 툴팁(`tooltip: true`), 행 복사, 내보내기가 모두 이것을 쓴다 —
 * 같은 값이 칸에서는 "완료", 복사한 글에서는 "done" 으로 갈라지지 않게.
 *
 * @param value - 표시 라벨과 서식을 적용할 셀 값.
 * @param labels - 표시 문구를 재정의하는 라벨 묶음.
 * @param locale - 숫자 로캘(표에 실린 Provider `defaults.locale`). 안 주면 앱 기본.
 */
export function cellText(column: ColumnMetaSource, value: unknown, labels?: Partial<OptionLabels>, locale?: string): string {
  if (value === null || value === undefined) return "";
  const options = valueOptionsOf(column, labels);
  if (options && options.length > 0) {
    const labelOf = (item: unknown) => options.find((option) => option.value === String(item))?.label;
    if (Array.isArray(value)) {
      return value.map((item) => labelOf(item) ?? (item === null || item === undefined ? "" : String(item))).join(", ");
    }
    const label = labelOf(value);
    if (label !== undefined) return label;
  }
  // 선택지 열의 값은 코드다 — 받는 동안은 비우고(코드 번호가 잠깐 보였다 바뀌지 않게), 목록에 없는 코드는 천 단위 없이 그대로
  if (hasSelectOptions(column)) return optionsLoadingOf(column) ? "" : String(value);
  const dataType = columnDataType(column);
  if (dataType === "number" && hasNumberFormat(numberFormatOf(column))) return formatNumberText(value, numberFormatOf(column), locale);
  return formatByDataType(value, dataType, locale);
}

/** 숫자 표기 가운데 기본 포맷과 다르게 그릴 것이 있는가 */
export function hasNumberFormat(format: NumberFormat): boolean {
  return format.decimals !== undefined || !!format.currency || !!format.unit;
}

/**
 * 숫자 → 표기한 글자: 소수 자릿수, 통화(앱 로캘의 통화 표기, `ko-KR` 의 `KRW` 면 `₩1,000`), 숫자 뒤 단위 글자(`1,000개`).
 * 칸과 내보내기가 같은 글자를 쓴다. 숫자가 아니면 빈 글자.
 */
export function formatNumberText(value: unknown, format: NumberFormat, locale?: string): string {
  // `Number("")` 은 0 이다 — 값이 없는 칸을 0 으로 적지 않는다
  if (isBlank(value)) return "";
  const num = numberForFormat(value);
  if (Number.isNaN(num)) return "";
  const { decimals, currency, unit } = format;
  const digits: Intl.NumberFormatOptions = decimals !== undefined
    ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals }
    : {};
  let text: string;
  try {
    text = formatLocaleNumber(num, currency ? { ...digits, style: "currency", currency } : digits, locale);
  } catch {
    // 통화 코드가 ISO 4217 꼴이 아니면 Intl 이 RangeError 를 던진다 — 칸 하나 때문에 표가 깨지지 않게 통화 없이 그린다
    text = formatLocaleNumber(num, digits, locale);
  }
  return unit ? `${text}${unit}` : text;
}

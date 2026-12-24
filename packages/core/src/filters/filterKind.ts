/**
 * 필터 kind — 확장 계약 (demo-site/docs/extension-design.md 1절).
 *
 * 컬럼의 `filter.kind` 자리에 넣는 **정의 객체**다. 의미 부분(판정·직렬화·문구·codec)은
 * core 가, 표시 부분(editor·chip)은 mui 가 같은 id 로 합친다(`withEditor`).
 * 내장 kind(text·number·date·…)도 같은 `defineFilterKind` 로 정의한다(dogfooding).
 */
import type { ReactNode } from "react";
import type { FilterOperator, FilterVariant } from "./operators";
import type { FilterRender, FilterLayout } from "../columnFilters/filter";
import type { ApplyMode } from "../options/types";
import type { SelectOption } from "../types/column";

/** `operators[op].client` 가 받는 행 문맥 */
export interface FilterClientContext<TRow = unknown> {
  /** 필터를 평가할 원본 행. */
  row: TRow;
  /** 필터를 적용할 열 ID. */
  columnId: string;
  /** 상대 기간(`inPeriod`) 기준 시각 — 테스트에서 고정한다 */
  now?: Date;
}

/**
 * describe 가 쓰는 문구. core 는 React·Provider 를 모르므로 **문자열 묶음**만 받는다
 * (설계 문서의 `labels: Labels` 자리 — mui 가 자기 `labels` 에서 이 모양으로 뽑아 넘긴다).
 */
export interface FilterDescribeLabels {
  /** 값이 비어 있음 — 기본 "(없음)" */
  empty: string;
  /** 값 없는 연산자의 값 칸 — 기본 "-" */
  valueless: string;
  /** 참 값의 표시 문구. */
  yes: string;
  /** 거짓 값의 표시 문구. */
  no: string;
  /** "외 N개" */
  more: (count: number) => string;
  /** "N개 그룹 · 조건 M개" */
  relationGroups: (groups: number, conditions: number) => string;
  /** 모든 조건 일치의 표시 문구. */
  matchAll: string;
  /** 하나 이상 조건 일치의 표시 문구. */
  matchAny: string;
  /** 연산자 라벨 (문구에 연산자를 섞는 kind 용) */
  operators?: Partial<Record<string, string>>;
  /** 상대 기간 토큰 라벨 (`period` kind) */
  periods?: Partial<Record<string, string>>;
}

/** 연산자 `describe` 가 받는 문맥 — 열 머리글, 문구 묶음, 선택지·관계 하위 열 라벨처럼 문구를 만드는 데 쓰는 것을 담는다. */
export interface FilterDescribeContext {
  /** 조건 요약에 표시할 열 이름. */
  header: string;
  /** 조건 요약에서 사용할 문구. */
  labels: FilterDescribeLabels;
  /** 선택지 라벨 — 선택형 필터가 값 대신 라벨을 보일 때 (`meta.selectOptions`) */
  options?: readonly SelectOption[];
  /** 관계 컬럼의 하위 컬럼 라벨 (`meta.relationColumns`) */
  relationColumns?: ReadonlyArray<{ key: string; header: string }>;
  /** 배열 값이 이보다 길면 앞부분만 (기본 5) */
  maxListItems?: number;
}

/**
 * 필터 kind 의 연산자 하나의 정의 — 클라이언트 판정(`client`), 요청 값 직렬화, 사람이 읽는 문구를 정한다.
 * `client` 는 서버 QueryBuilder 와 같은 뜻이어야 한다.
 */
export interface FilterOperatorDef<TValue, TRow = unknown> {
  /** 클라이언트 모드 판정. 서버 QueryBuilder 와 같은 의미여야 한다 */
  client(cell: unknown, value: TValue, ctx: FilterClientContext<TRow>): boolean;
  /** 요청(`columnFilters[].value`)에 실을 값. 미지정 시 그대로 */
  serialize?(value: TValue): unknown;
  /**
   * 사람이 읽는 문구 — 필터 상태 모달·칩·AI 컨텍스트.
   * 값이 비어 있거나(`isEmpty`) 값 없는 연산자면 `describeFilter` 가 먼저 처리하므로
   * 여기는 **값이 있을 때만** 불린다.
   */
  describe(value: TValue, ctx: FilterDescribeContext): string;
  /** 값 없는 연산자(empty/hasChild 류) — 값은 `true` 로 실리고 입력창을 그리지 않는다 */
  valueless?: boolean;
  /** 서버 연산자 이름이 다르면 매핑 (기본 = 키) */
  wire?: FilterOperator;
}

/** 필터 kind 의 데이터 종류 — 서버 `column_type` 에 대응하며, 판정 경로와 기본 입력 UI 를 고르는 데 쓴다. */
export type FilterDataKind = "text" | "number" | "date" | "boolean" | "relation";

/** 필터 값을 URL · 프리셋에 담는 변환 — `encode` 는 JSON 안전 값으로, `decode` 는 되돌리고 못 읽으면 `undefined` 를 준다. */
export interface FilterKindCodec<TValue> {
  /** 필터 값을 저장·전송 가능한 값으로 직렬화한다. */
  encode(value: TValue): unknown;
  /** 저장한 값을 복원한다. 해석할 수 없으면 undefined를 반환한다. */
  decode(raw: unknown): TValue | undefined;
}

/**
 * 필터 kind 의 정의 — id, 연산자 정의, 기본 연산자, 직렬화 · 비어 있음 판정 · 입력 UI 힌트를 담는다.
 * 만들 때는 `defineFilterKind` 를 쓰고, `editor` · `chip` 은 여기나 Provider `filterKinds` 에 적는다.
 */
export interface FilterKindDef<Id extends string, TValue, TOp extends string, TRow = unknown> {
  /** kind 이름 — Provider `filterKinds` 는 이 이름을 키로 편집기 · 칩을 덮어쓴다 */
  id: Id;
  /** 연산자 이름 → 연산자 정의(클라이언트 판정 · 설명 등) */
  operators: Record<TOp, FilterOperatorDef<TValue, TRow>>;
  /** 처음 고른 연산자 */
  defaultOperator: TOp;
  /**
   * 드롭다운에 **노출**할 축약 목록 (`OFFERED_OPERATORS` 대응). 미지정 시 `operators` 전부.
   * 첫 항목이 기본 연산자가 아니어도 된다 — 기본은 `defaultOperator` 다.
   */
  offered?: readonly TOp[];
  /** URL·프리셋 직렬화 (JSON 안전 값으로). 미지정 시 그대로 */
  codec?: FilterKindCodec<TValue>;
  /** 비어 있음 판정 — 미입력 필터를 요청에서 뺄 때. 미지정 시 `isUnsetFilterValue` */
  isEmpty?(value: TValue | undefined): boolean;
  /** 서버 `column_type` 대응 — `resolveDataKind` 분기용 */
  dataKind?: FilterDataKind;
  /**
   * 기본 입력 UI 힌트 — `editor` 가 없을 때 mui 가 variant 별 기본 입력을 고른다.
   * 미지정 시 `dataKind` 에서 유추, 그것도 없으면 `"custom"`(입력을 그리지 않는다).
   */
  variant?: FilterVariant;
  /** 값을 고르는 입력칸. Provider `filterKinds` 에 같은 id 로 적은 것이 먼저다 */
  editor?: FilterRender<TValue>;
  /**
   * 적용된 필터 칩에 보일 글. Provider `filterKinds` 에 같은 id 로 적은 것이 먼저다.
   * 메서드 문법이라 Provider 의 느슨한 `(value: unknown, operator: string)` 자리에 그대로 들어간다.
   */
  chip?(value: TValue, operator: TOp): ReactNode;
  /**
   * 요청에 실을 때 이 열의 조건을 **다른 필터 id 여럿**으로 나눈다 — 나무 선택(`cascade({ levels, tree })`)이
   * 경로 값을 단계 필드별 목록으로 펴는 자리. 나뉜 id 의 연산자는 `columnFilterFns` 에 이미 있어야 한다.
   */
  split?(value: TValue): Array<{ id: string; value: unknown }>;
}

/**
 * `defineFilterKind` 의 **입력** 모양 — `FilterKindDef` 와 같은 필드지만 추론 위치를 고정한다.
 * `TOp` 는 `operators` 의 키에서만, `TValue` 는 `operators[*].client/describe` 의 값 인자에서만 추론되고
 * 나머지(`defaultOperator`·`offered`·`isEmpty`·`codec`·`editor`·`chip`)는 `NoInfer` 로 **검사만** 받는다.
 * (그렇지 않으면 `defaultOperator: "a"` 가 TOp 를 `"a"` 로, `isEmpty: isUnsetFilterValue` 가 TValue 를 `unknown` 으로 끌어내린다.)
 */
export interface FilterKindInput<Id extends string, TValue, TOp extends string, TRow = unknown> {
  /** 필터 kind의 고유 ID. */
  id: Id;
  /** 연산자 ID별 비교·직렬화·설명 정의. */
  operators: Record<TOp, FilterOperatorDef<TValue, TRow>>;
  /** 값을 지정하지 않았을 때 쓸 기본 연산자. */
  defaultOperator: NoInfer<TOp>;
  /** UI에서 선택하도록 제공할 연산자 목록. */
  offered?: readonly NoInfer<TOp>[];
  /** 저장·복원에 사용할 값 변환기. */
  codec?: FilterKindCodec<NoInfer<TValue>>;
  /** 조건을 적용하지 않을 빈 값인지 판정한다. */
  isEmpty?(value: NoInfer<TValue> | undefined): boolean;
  /** 필터가 다루는 값의 분류. */
  dataKind?: FilterDataKind;
  /** 기본 입력 UI 종류. */
  variant?: FilterVariant;
  /** 필터 값을 편집할 렌더러. */
  editor?: FilterRender<NoInfer<TValue>>;
  /** 필터 값을 요약하는 칩 렌더러. */
  chip?(value: NoInfer<TValue>, operator: NoInfer<TOp>): ReactNode;
  /** 요청에 실을 때 조건을 다른 필터 id 여럿으로 나눈다. */
  split?(value: NoInfer<TValue>): Array<{ id: string; value: unknown }>;
}

/** `defineFilterKind` 가 돌려주는 브랜드된 정의 객체 (`as const` 불필요) */
export interface FilterKind<
  Id extends string = string,
  TValue = unknown,
  TOp extends string = string,
  TRow = unknown,
> extends FilterKindDef<Id, TValue, TOp, TRow> {
  /** `defineFilterKind` 로 만든 것이라는 표식 — 늘 `true` */
  readonly __filterKind: true;
  /** `operators` 의 키 (선언 순서) */
  readonly operatorNames: readonly TOp[];
}

/** 아무 필터 kind — 값 · 연산자 타입을 묻지 않고 kind 객체를 받는 자리에 쓴다. */
export type AnyFilterKind = FilterKind<any, any, any, any>;

/** kind 타입에서 필터 값 타입을 꺼낸다 — `FilterKindValue<typeof moneyKind>`. */
export type FilterKindValue<K> = K extends FilterKind<any, infer V, any, any> ? V : never;
/** kind 타입에서 연산자 이름의 유니온을 꺼낸다. */
export type FilterKindOperator<K> = K extends FilterKind<any, any, infer O, any> ? O : never;
/** kind 타입에서 id 리터럴을 꺼낸다. */
export type FilterKindId<K> = K extends FilterKind<infer Id, any, any, any> ? Id : never;

/**
 * 문자열 id → kind 타입 맵. 소비자가 module augmentation 으로 병합한다:
 *
 * ```ts
 * import "kokotable"; // 이 줄이 있어야 보강이 된다 — 없으면 선언 파일이 모듈을 통째로 대신해 export 가 사라진다
 * declare module "kokotable" { interface FilterKindRegistry { money: typeof moneyKind } }
 * // 이후 filter: { kind: "money", defaultOperator: "gte" } — 틀리면 컴파일 에러
 * ```
 * 내장 kind 는 `BuiltinFilterKindMap` 으로 미리 들어 있다.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-interface
export interface FilterKindRegistry extends BuiltinFilterKindMap {}

/** 내장 kind 맵 — `filters/kinds/index.ts` 가 채운다 (타입만 순환 참조) */
export interface BuiltinFilterKindMap {}

/** 컬럼 `filter.kind` 자리에 올 수 있는 것 — kind 객체 또는 등록된 문자열 id */
export type FilterKindRef = AnyFilterKind | (keyof FilterKindRegistry & string);

/** kind 와 무관한 공통 항목 */
export interface FilterSpecCommon<V = unknown> {
  /** 커스텀 입력. 지정하면 kind.editor·variant 기본 렌더러보다 우선한다 */
  render?: FilterRender<V>;
  /** 필터 UI 에서 완전히 제외 */
  hidden?: boolean;
  /** @deprecated 입력해도 무시됨. 배치는 `layout` 을 쓴다. */
  detail?: boolean;
  /** 배치 — `"compact"`(요약 한 줄 + 팝오버 편집) / `"inline"`. 미지정이면 렌더러 기본 */
  layout?: FilterLayout;
  /** 선택·다중선택 입력에 "(비어 있음)" 선택지를 둘지 (기본 false — nullable 컬럼에서 켠다) */
  allowEmpty?: boolean;
  /** 이 칸만 거는 때를 표의 `apply` 와 다르게 — `"instant"` 는 입력 즉시, `"button"` 은 '검색' 버튼으로 */
  apply?: ApplyMode;
  /** 즉시 조회의 지연(ms) */
  debounceMs?: number;
  /**
   * 입력 UI 힌트. kind 가 있으면 **editor 선택에만** 쓰인다 (enum kind 의 select/multiSelect 구분 등).
   * 없으면 지금의 variant 경로(연산자 후보·판정의 근거).
   */
  variant?: FilterVariant;
}

/** 컬럼 정의의 filter 자리 — kind 객체를 넣으면 value/operator 가 좁혀진다 */
export interface FilterSpecOf<K extends AnyFilterKind> extends FilterSpecCommon<FilterKindValue<K>> {
  /** 이 필터의 비교·직렬화 의미를 정의하는 kind. */
  kind: K;
  /** 이 열에서 제공할 연산자 목록. */
  operators?: readonly FilterKindOperator<K>[];
  /** 이 열의 초기 연산자. */
  defaultOperator?: FilterKindOperator<K>;
  /** 이 열 필터의 초기 값. */
  defaultValue?: FilterKindValue<K>;
}

/** 등록된 문자열 id 로 좁히는 버전 (`FilterKindRegistry` 병합 후) */
export type FilterSpecOfId<Id extends keyof FilterKindRegistry> =
  FilterKindRegistry[Id] extends AnyFilterKind ? FilterSpecOf<FilterKindRegistry[Id]> : never;

/**
 * 등록된 kind(내장 + augmentation) 하나하나에 대한 좁혀진 spec 의 유니온.
 * `kind` 는 객체(`numberKind`)로도 문자열(`"number"`)로도 쓸 수 있다.
 */
export type RegisteredFilterSpec = {
  [Id in keyof FilterKindRegistry & string]: FilterKindRegistry[Id] extends AnyFilterKind
    ? Omit<FilterSpecOf<FilterKindRegistry[Id]>, "kind"> & { kind: FilterKindRegistry[Id] | Id }
    : never;
}[keyof FilterKindRegistry & string];

/**
 * 등록되지 않은 kind 객체를 **인라인**으로 쓸 때 — 좁힐 근거가 없으므로 연산자·기본값을 여기서 줄 수 없다.
 * 연산자·기본값을 주려면 (1) `FilterKindRegistry` 를 병합하거나 (2) kind 가 제네릭 인자로 잡히는
 * `filterSpec(kind, spec)` 을 쓴다(`CheckedFilterSpec`).
 * (TS 는 객체 리터럴 안에서 한 속성의 타입을 다른 속성의 값으로 좁히지 못한다 — 등록이 그 대체다.)
 */
export interface UnregisteredFilterSpec extends FilterSpecCommon<any> {
  /** 등록 없이 직접 전달한 필터 kind. */
  kind: AnyFilterKind;
  /** 직접 전달한 kind에서 이 속성은 허용되지 않는다. */
  operators?: never;
  /** 직접 전달한 kind에서 이 속성은 허용되지 않는다. */
  defaultOperator?: never;
  /** 직접 전달한 kind에서 이 속성은 허용되지 않는다. */
  defaultValue?: never;
}

declare const FILTER_SPEC_CHECKED: unique symbol;

/**
 * `filterSpec(kind, spec)` 이 돌려주는 모양 — 제네릭 자리에서 이미 검사됐으므로 느슨하게 들어간다.
 * 브랜드 심볼은 타입에만 있다(런타임 속성 없음). 인라인 리터럴은 이 멤버에 맞지 않는다.
 */
export interface CheckedFilterSpec extends FilterSpecCommon<any> {
  /** `filterSpec()` 이 검사했다는 타입 표시 — 런타임에는 없다. */
  readonly [FILTER_SPEC_CHECKED]: true;
  /** 이 필터의 비교·직렬화 의미를 정의하는 kind. */
  kind: AnyFilterKind;
  /** 이 열에서 제공할 연산자 목록. */
  operators?: readonly string[];
  /** 이 열의 초기 연산자. */
  defaultOperator?: string;
  /** 이 열 필터의 초기 값. */
  defaultValue?: unknown;
}

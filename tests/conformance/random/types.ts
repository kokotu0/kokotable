/**
 * 무작위 공통 시험(tests/conformance/random)의 공용 모양 — 생성기 · 비교기 · 실행기가 이 파일로 맞물린다.
 *
 * 일반 표(`/query`, 묶기 포함)와 피벗(`/pivot`)은 생성 · 실행 · 비교 · 보고를 끝까지 따로 둔다.
 * 묶기는 원본 행을 그룹 경로로 펼치고 접는 일반 표 요청이고, 피벗은 축과 칸을 따로 계산하는 다른 기능이다.
 */
import type { ActualResult } from "../compare.mjs";

/** 비교하는 네 구현. 서버 셋은 HTTP, 클라이언트는 같은 프로세스의 엔진이다. */
export type Impl = "client" | "python" | "node" | "rust";
export const SERVER_IMPLS = ["python", "node", "rust"] as const;
export const ALL_IMPLS: readonly Impl[] = ["client", "python", "node", "rust"];

/**
 * 문서에 적힌 두 모드 차이 — 클라이언트를 이 까닭으로만 비교에서 뺀다(서버 셋은 늘 서로 견준다).
 * 새 항목은 demo-site/docs/client-server-parity.md 에 적힌 차이일 때만 더한다.
 */
export const CLIENT_EXCLUSIONS = {
  /** 1:N 경로(`items.*`)는 서버 전용 — 클라이언트 모드에 같은 것이 없다. */
  "server-only:one-to-many": "1:N 관계 경로는 서버 전용",
  /**
   * 대소문자 · 앞뒤 공백 · 숫자 모양만 다른 글자의 순서 — 클라이언트는 소문자 · trim · 숫자로 읽어 견주고 DB 는 코드 포인트 순이다.
   * 그 열로 정렬 · 묶기한 요청은 순서와 상관없는 부분(총 건수, 모든 행이 한 쪽에 들 때의 행 집합, 모든 그룹이 한 쪽에 들 때의 그룹 집합)만 견준다.
   */
  "text-collation-order": "글자 정렬 순서(클라이언트 소문자 · trim 비교 대 DB 코드 포인트)",
  /** 해석할 수 없는 날짜 값 — 서버 셋은 400, 클라이언트는 0건 또는 그 경계를 무시한다. */
  "unparseable-date": "해석할 수 없는 날짜 값",
} as const;
export type ExclusionId = keyof typeof CLIENT_EXCLUSIONS;

interface DrawBase {
  table: string;
  /**
   * 무엇을 덮었는지의 이름표 — 보고서가 이름표마다 뽑힌 수 · 일치 수 · 결과가 비지 않은 수를 센다.
   * 꼴: `영역:종류:세부`, 예: `op:text:contains`, `logic:or`, `logic:not`, `pipe`, `rel:n1`, `rel:1n`, `global`,
   * `sort:multi`, `sort:none`, `page:beyond`, `page:zero`, `page:all`, `group:depth2`, `group:leaf`,
   * `agg:sum`, `pivot:transform:month`, `pivot:agg:COUNT_DISTINCT`.
   */
  features: string[];
  /** 클라이언트를 빼는 까닭(`CLIENT_EXCLUSIONS`). null 이면 네 구현을 모두 견준다. */
  clientExclusion: ExclusionId | null;
}

/** 일반 표 요청 하나 — `POST /{table}/query`. 묶기(`grouping` · `groupExpansion`)도 여기 든다. */
export interface TableDraw extends DrawBase {
  kind: "table";
  /** 계약 스키마(`contract/table-request.schema.json`)를 따르는 TableRequest. `pagination` 은 늘 싣는다. */
  request: Record<string, unknown>;
}

/** 피벗 하나 — `POST /{table}/pivot` 본문 `{ request, spec }`. 묶기와 섞지 않는다. */
export interface PivotDraw extends DrawBase {
  kind: "pivot";
  /** 원본 필터(SourceRequest) — 일반 표와 같은 필터 생성기를 쓴다. */
  request: Record<string, unknown> | null;
  spec: Record<string, unknown>;
}

/** 거절돼야 하는 요청 — 모든 구현이 400 과 같은 사유를 내야 한다. 새 문법은 만들지 않는다. */
export interface RejectDraw extends DrawBase {
  kind: "reject";
  request: Record<string, unknown>;
  /** 모든 구현의 `detail` 에 들어 있어야 하는 글. */
  detailContains: string;
}

export type Draw = TableDraw | PivotDraw | RejectDraw;

/**
 * 필터 부분 — 일반 표 요청과 피벗 원본 필터가 같은 생성기(`filterArb.ts` 의 `filterPartArb`)를 쓴다.
 * 요청에는 `columnFilters` · `columnFilterFns` · `globalFilter` 로 그대로 싣는다.
 */
export interface FilterPart {
  columnFilters: Array<{ id: string; value: unknown }>;
  columnFilterFns: Record<string, string>;
  /** 빈 글자면 전역 검색 없음. */
  globalFilter: string;
  features: string[];
  clientExclusion: ExclusionId | null;
}

/** `filterPartArb` 의 선택 — 피벗 원본처럼 일부를 끌 때. */
export interface FilterOptions {
  /** 1:N 경로(`items.*`) 를 낼까(기본 true). 내면 `clientExclusion` 이 `server-only:one-to-many`. */
  oneToMany?: boolean;
  /** 전역 검색을 낼까(기본 true). */
  global?: boolean;
  /** 열 필터 개수 상한(기본 4). */
  maxFilters?: number;
}
export type DrawKind = Draw["kind"];

/** 한 구현이 낸 것. 실행기가 HTTP 응답 · 클라이언트 엔진 결과를 이 꼴로 맞춘다. */
export type Outcome =
  /** 200 — 서버는 `fromTableResponse` · `fromPivotResponse`, 클라이언트는 `runClientCase` 의 결과. `raw` 는 받은 본문 그대로. */
  | { ok: true; result: ActualResult; raw: unknown; ms: number }
  /** 200 이 아닌 상태(400 · 422 · 500 …). */
  | { ok: false; kind: "status"; status: number; detail: string; ms: number }
  /** 닿지 못함 · 시간 초과 · JSON 아님 · 모양이 틀림 · 클라이언트 엔진이 던짐. */
  | { ok: false; kind: "transport"; message: string; ms: number };

export type Outcomes = Partial<Record<Impl, Outcome>>;

/**
 * 문서 놀이터의 약속 — 예제 파일 · 놀이터 틀 · 데모 백엔드가 함께 기대는 모양.
 *
 * - 안내서 md 의 한 줄 `<!-- example: <guide>/<name> -->` 자리에 놀이터 틀이
 *   `demo-site/src/examples/<guide>/<name>.example.tsx` 를 살아 있는 표로 끼운다.
 * - 예제 파일은 `meta` · `controls` 와 화면 컴포넌트(default)를 내보낸다. 컴포넌트는 앱 코드와 똑같이
 *   `useKokoTable({ ...source, columns })` 로 표를 만들고 `<KokoTable table={table} />` 로 그린다.
 *   틀은 그 파일의 소스(`?raw`)를 코드로 보이며 표·검색 상태·요청·SQL·응답 JSON 을 옆에 띄운다.
 * - 서버 모드는 선택한 demo_shop 백엔드로 간다.
 *   클라이언트 모드는 같은 백엔드의 `/orders/all` 로 행을 전부 받아 브라우저에서 계산한다.
 * - 틀은 예제가 가져오는 `kokotable/table` 을 얇게 감싸(`_frame/table.tsx`, vite.config 의 example-frame)
 *   표의 지금 상태를 패널에 싣고 데모 설정(필터 적용 · 그룹 열 배치 · 모바일 접기)을 얹는다 — 예제 소스는 앱 코드 그대로다.
 */
import type { ComponentType } from "react";
import type { TablePreset, TableRequest, TableResponse, TableSource } from "kokotable";

/** 데모 백엔드 조회 — `GetRows` 중 계약 응답 본문(`TableResponse`)만 돌려주는 꼴. 응답을 손보는 예제가 감싼다 */
export type DemoRead<T> = (request: TableRequest, ctx: { signal: AbortSignal }) => Promise<TableResponse<T>>;
import type { KokoProviderDefaults } from "kokotable/renderers/core";

export type ExampleMode = "client" | "server";

/** 예제 컴포넌트가 받는 것 — 틀이 채운다 */
export interface ExampleProps<T> {
  /**
   * 자료 자리 — 서버 모드는 데모 백엔드에 조건마다 묻는 함수(요청 · 응답 · SQL 을 적는다),
   * 클라이언트 모드는 백엔드에서 전부 받아 온 행(받는 동안은 `undefined`). `useKokoTable({ ...source, columns })` 로 펼친다.
   * 코드 탭의 '앱에 넣을 코드' 는 이 자리를 앱의 조회 함수(`getRows`)나 행 배열(`rows`)로 바꿔 보인다.
   */
  source: TableSource<T>;
  /**
   * 표 위 컨트롤 줄에서 지금 고른 값 — 예제 파일의 `controls` 가 선언한 `key` 마다 하나.
   * 코드 탭의 '앱에 넣을 코드' 는 이 자리를 고른 값의 글자로 바꿔 보인다.
   * 그래서 예제는 `rowNumbers: opts.numbers` 처럼 값을 그대로 쓴다(변환을 끼우면 앱 코드에 `Boolean(true)` 가 남는다) —
   * 타입을 느슨히 둔 까닭이다. 값의 모양은 `controls` 선언이 정한다.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  opts: Record<string, any>;
}

/** 컨트롤 값 — 스위치는 boolean, 라디오 · 고르기는 고른 `value`, 숫자는 number */
export type ExampleControlValues = Record<string, boolean | string | number>;

interface ControlBase {
  /** `opts.<key>` 의 이름 */
  key: string;
  /** 컨트롤 줄에 보이는 이름 */
  label: string;
  /** 마우스를 올리면 뜨는 한 줄 */
  hint?: string;
  /**
   * 표 옵션의 `initial`(처음 정렬 · 묶기 · 쪽 크기 …)처럼 표를 처음 열 때만 읽는 자리를 바꾸는 컨트롤이면 `true` —
   * 틀이 표를 새로 띄운다. 그때 지금 걸린 필터 · 전역 검색 · 정렬만 들고 가고, 쪽 · 묶기는 새 옵션의 처음 값으로 연다.
   */
  remount?: boolean;
  /** 컨트롤 자체가 처음 검색 · 정렬 조건을 정하면 앞 표의 조건으로 덮지 않는다. */
  resetConditions?: boolean;
  /**
   * `false` 를 돌려주면 컨트롤을 숨긴다 — 다른 컨트롤 값이나 데모 설정에 따라 뜻이 없어지는 컨트롤.
   * 숨겨도 값은 그대로 `opts` 에 남으므로, 예제는 그 값을 써도 화면이 틀리지 않게 짠다.
   */
  when?: (values: ExampleControlValues, env: ExampleControlEnv) => boolean;
  /**
   * 까닭(한국어 한 줄)을 돌려주면 컨트롤을 막고 그 까닭을 옆에 보인다 — 지금 조합에서는 효과가 없거나 함께 쓸 수 없을 때.
   * 막아도 값은 그대로 `opts` 에 남는다.
   */
  disabled?: (values: ExampleControlValues, env: ExampleControlEnv) => string | false;
  /** 지금 조합에서 사용할 수 없는 값의 대안. 다시 활성화하면 사용자가 고른 값으로 돌아간다. */
  disabledValue?: boolean | string | number;
}

/** `when` · `disabled` 가 함께 보는 데모 설정 — 컨트롤 줄을 그리는 틀이 준다 */
export interface ExampleControlEnv {
  /** 사이트 위 데모 설정의 '필터 적용' */
  searchMode: "auto" | "button";
  /** 이 예제가 지금 그리는 데이터 모드 */
  mode: ExampleMode;
}

export interface ExampleChoice {
  value: string | number;
  label: string;
}

/**
 * 예제 파일의 `export const controls` 한 칸 — Storybook 의 argTypes 처럼 예제가 자기 컨트롤을 선언하고,
 * 틀이 표 위에 컨트롤 줄로 그린다(MRT 예제 위의 스위치들).
 * - `switch`: 켜기/끄기(boolean)
 * - `radio`: 몇 가지를 단추로 나란히(고른 `value`)
 * - `select`: 여러 가지를 펼침 목록으로(고른 `value`)
 * - `number`: 끌기 막대로 숫자(`min` · `max` · `step`)
 *
 * 값이 바뀌면 예제 컴포넌트가 새 `opts` 로 다시 그려져 표가 그 자리에서 바뀌고, TypeScript 탭의 코드도 그 값으로 다시 쓰여
 * 바뀐 줄이 잠깐 밝아진다 — 상태가 바뀔 때 선언이 어떻게 바뀌는지를 보이는 것이 목적이다.
 */
export type ExampleControl =
  | (ControlBase & { kind: "switch"; default: boolean })
  | (ControlBase & { kind: "radio"; choices: ExampleChoice[]; default: string | number })
  | (ControlBase & { kind: "select"; choices: ExampleChoice[]; default: string | number })
  | (ControlBase & { kind: "number"; default: number; min: number; max: number; step?: number; unit?: string });

/** 예제 파일의 `export const meta` */
export interface ExampleMeta {
  title: string;
  /** 한두 줄 — 이 예제에서 무엇을 만져 보면 되는지 */
  try?: string;
  /** 지원하는 모드. 다른 모드는 이유를 표시하고 실행하지 않는다. */
  modes: ExampleMode[];
  /** 데모 백엔드의 어느 표인가 (모델 · TableQuery 패널이 이것을 보여 준다) */
  resource: DemoResource;
  /** 주문 목록과 별도로 교차표를 조회한다. */
  pivot?: boolean;
  /** 예제 안에 원본 행이 있어 서버 연결 없이 클라이언트 표를 그린다. */
  local?: boolean;
  /** 백엔드가 돌려준 응답 자체를 보는 예제 — 서버 없이 올린 사이트에서는 브라우저가 대신 답하지 않고 이유를 표시한다. */
  backendOnly?: boolean;
  /**
   * 모드 둘을 바꾸기 단추 대신 **나란히** 띄운다 — 같은 정의가 두 모드에서 받는 크기·시간을 견주는 예제용.
   * `modes` 에 둘이 다 있어야 한다.
   */
  compare?: boolean;
  /**
   * 틀이 표 위 도구 줄에 띄울 부가 기능.
   * - `presets`: `PresetBar`(이 브라우저의 localStorage 에 저장) — 표 옵션에 `key` 가 있어야 표마다 갈린다
   * - `share`: 공유 메뉴 — 표 옵션에 `urlSync` 가 있어야 한다
   * - `history`: 뒤로 · 앞으로 단추 — 표 옵션에 `history` 가 있어야 한다
   * 표 옵션에 `urlSync` · `history` 가 있으면 `share` · `history` 는 적지 않아도 뜬다. `urlSync` 가 있으면 'URL' 탭도 생긴다.
   */
  features?: ExampleFeature[];
}

export type ExampleFeature = "presets" | "share" | "history";

/** 예제 파일 하나가 내보낼 수 있는 것 전부 — 틀이 이 모양으로 읽는다 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ExampleFile<T = any> {
  meta: ExampleMeta;
  /** 화면 — 표를 만들고 그린다 */
  default: ComponentType<ExampleProps<T>>;
  /** 표 위 컨트롤 줄 — 이 예제가 다루는 상태를 바꾸며 표와 선언 코드가 함께 바뀌는 것을 본다 */
  controls?: ExampleControl[];
  /**
   * 앱 기본값(선택) — 표 옵션에 자리가 없는 값(`debounceMs` …)을 앱처럼 Provider 의 `defaults` 로 준다.
   * 앱 코드에서는 키트 Provider 의 `defaults` 에 그대로 실린다. 꼴: `export const defaults = (opts) => ({ … });`
   */
  defaults?: (opts: Record<string, any>) => KokoProviderDefaults;
  /** 미리 만든 프리셋(선택) — `features: ["presets"]` 인 예제의 프리셋 막대 앞에 붙는다. 고치거나 지울 수 없다 */
  presets?: ExamplePreset[];
}

/** 예제가 미리 넣어 두는 프리셋 — 이름 · 칩 툴팁 · 표 상태 */
export type ExamplePreset = Pick<TablePreset, "name" | "description" | "state">;

// ── 데모 백엔드 ──────────────────────────────────────────────

/** `order_items` 는 품목 한 줄이 한 행 — 계산 열 `line_total`(단가 × 수량)을 서버가 계산해 싣는다 */
export type DemoResource = "orders" | "customers" | "products" | "order_items";

export { DEMO_API } from "../../siteMode";

/** 틀이 조회 함수의 `ctx` 에 싣는 '지금 예제의 데모 백엔드 조회' — 예제는 `readOrders` 로만 쓴다 */
export const FRAME_READER = Symbol.for("kokotable-docs.reader");

/**
 * 주문을 데모 백엔드에 묻는 조회 — POST 로 TableRequest 를 보내 TableResponse 를 받는다(서버 모드 예제). 응답을 손보는 예제는 이것을 감싼다:
 * `getRows: withSaved(readOrders)`. 코드 탭의 '앱에 넣을 코드' 에서는 같은 이름의 `fetch` 함수가 된다.
 */
export const readOrders: DemoRead<OrderRow> = (request, ctx) => {
  const read = (ctx as unknown as Record<symbol, DemoRead<OrderRow> | undefined>)[FRAME_READER];
  if (!read) throw new Error("readOrders: 예제 틀 밖에서 불렸습니다 — 틀의 useKokoTable 이 조회 함수를 싣습니다.");
  return read(request, ctx);
};

/**
 * 엔드포인트
 * - POST `${DEMO_API}/<resource>/query`  본문 TableRequest → TableResponse, `meta.debug.sql` 에 실행한 SQL(파라미터 채운 글)
 * - POST `${DEMO_API}/orders/pivot`     본문 { request, spec } → ServerPivotLongResponse
 * - GET  `${DEMO_API}/<resource>/all`    클라이언트 모드용 전체 행(JSON 배열)
 * - GET  `${DEMO_API}/schema`            DemoSchema
 * - GET  `${DEMO_API}/lookups/…`         DemoLookups — 선택지 · 종속 필터 항목(`_shared/lookup.ts` 의 `lookup()`)
 */
export interface DemoSchema {
  /** 선택한 백엔드의 모델 선언 */
  modelsSource: string;
  /** 선택한 백엔드의 쿼리 선언 */
  tableQuerySource: string;
  /** mermaid erDiagram */
  erDiagram: string;
  /** 표마다 행 수 */
  counts: Record<string, number>;
  /** 표마다 앞 5행 */
  samples: Record<string, unknown[]>;
}

// ── 응답 모델과 같은 모양(servers/python/examples/demo_shop 의 *Row 모델) ──────

export type Grade = "VIP" | "GOLD" | "NORMAL";
export type OrderStatus = "대기" | "진행" | "완료" | "취소";
export type Channel = "온라인" | "매장" | "전화";

export interface CustomerRow {
  idx: number;
  name: string;
  grade: Grade;
  region: string;
  /** 시·군 — `region` 아래 단계 */
  city: string;
  created_at: string;
}

export interface ProductRow {
  idx: number;
  name: string;
  category: string;
  price: number;
}

export interface OrderItemRow {
  idx: number;
  product_idx: number;
  product: Pick<ProductRow, "idx" | "name" | "category">;
  quantity: number;
  unit_price: number;
}

/** 주문 한 줄 — 고객(customer.*)과 품목(items[].product.*)을 관계로 가진다. 시드 30,000건 */
export interface OrderRow {
  idx: number;
  order_no: string;
  status: OrderStatus;
  channel: Channel;
  ordered_at: string;
  amount: number;
  quantity: number;
  memo: string | null;
  /** 입금했는가 */
  paid: boolean;
  customer: Pick<CustomerRow, "idx" | "name" | "grade" | "region" | "city">;
  items: OrderItemRow[];
}

/**
 * 품목 한 줄(`/order_items`) — 시드 59,759건. `line_total` 은 서버 응답 모델의 계산 열(`@computed_field`,
 * 단가 × 수량)이라 서버가 필터 · 정렬 · 묶기 · 집계를 SQL 로 한다. 클라이언트 모드에서는 같은 곱을 accessorFn 이 낸다
 */
export interface OrderLineRow {
  idx: number;
  order_idx: number;
  product_idx: number;
  product: Pick<ProductRow, "idx" | "name" | "category">;
  quantity: number;
  unit_price: number;
  line_total: number;
}

// ── 선택지 조회 (GET /lookups/…) ─────────────────────────────

/** 경로마다 돌려주는 것 — 행 모양 그대로 주고, 라벨 · 값으로 바꾸는 것은 예제가 한다 */
export interface DemoLookups {
  /** 고객 지역 (중복 없이, 가나다순) */
  "/lookups/regions": string[];
  /** 상품 분류 (중복 없이, 가나다순) */
  "/lookups/categories": string[];
  /** 상품 — `category` 를 주면 그 분류만 */
  "/lookups/products": Array<Pick<ProductRow, "idx" | "name" | "category">>;
  /** 고객 — `region` 을 주면 그 지역만, `q` 를 주면 이름에 그 글자가 든 것만 */
  "/lookups/customers": Array<Pick<CustomerRow, "idx" | "name" | "grade" | "region" | "city">>;
}

/** 경로마다 받는 쿼리 파라미터 */
export interface DemoLookupParams {
  "/lookups/regions": undefined;
  "/lookups/categories": undefined;
  "/lookups/products": { category?: string };
  "/lookups/customers": { region?: string; q?: string };
}

export type DemoLookupPath = keyof DemoLookups;

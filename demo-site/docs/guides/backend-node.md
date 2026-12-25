# Node 백엔드 (`kokotable-server`)

`kokotable-server`는 kokotable 표가 보낸 조회 조건을 SQL로 바꾸는 Node 패키지입니다. Express 같은 Node 서버에서 SQLite나 PostgreSQL의 데이터를 서버 모드 표로 보여 줄 때 씁니다. SQL은 [Kysely](https://kysely.dev)로 만듭니다.

요청이 어떤 SQL이 되는지는 [백엔드 모듈이 하는 일](backend-modules.md)에, 함수와 타입의 전체 목록은 [Node 백엔드 API](backend-node-api.md)에 있습니다.

<!-- example: backends/same-request -->

**해 볼 것**: [데모 설정](../features.md#예제-쓰는-법)에서 서버 모드와 **Node**를 고르고 **고객별 묶기**를 켜세요. **요청** 탭에 `grouping`이 생기고, **응답** 탭의 `groups.nodes`에 고객별 건수가 들어옵니다.

## 1. 설치

Node 24 이상이 필요합니다. 아직 npm에 올리지 않아 저장소에서 설치 파일을 만듭니다. 앱 폴더에서 실행하세요.

```bash
git clone https://github.com/kokotu0/kokotable.git
(cd kokotable/servers/node && npm ci && npm pack)
npm install ./kokotable/servers/node/kokotable-server-0.103.0.tgz kysely@0.29 better-sqlite3
```

PostgreSQL을 쓰면 `better-sqlite3` 대신 `pg@8`을 설치합니다. 아래의 서버 예제까지 따라 하려면 `npm install express@5`도 실행하세요. Kysely는 0.28과 0.29를 지원합니다. 이 패키지는 ESM이므로 앱에서도 `import`로 불러오세요.

<a id="공개할-고객과-품목-열-선택하기"></a>
<a id="주문에-고객과-품목-연결하기"></a>

## 2. 표 선언

서버에서 조회를 허용할 테이블과 열을 `defineTable`로 적습니다. **여기에 적은 열만 조회할 수 있습니다.** 프런트엔드의 열 정의에 다른 열을 추가해도 데이터가 새어 나가지 않습니다.

아래는 고객 한 명과 품목 여러 개가 연결된 주문의 예입니다.

```ts
// tables.ts
import { defineTable } from "kokotable-server";

export const customers = defineTable({
  name: "customers",                       // 데이터베이스의 테이블 이름
  columns: {
    idx: { type: "integer" },
    name: { type: "text" },
    grade: { type: "enum", values: ["VIP", "GOLD", "NORMAL"] },
    region: { type: "text", nullable: true },
  },
});

export const orderItems = defineTable({
  name: "order_items",
  columns: {
    idx: { type: "integer" },
    order_idx: { type: "integer" },
    sku: { type: "text" },
    unit_price: { type: "integer" },
    qty: { type: "integer" },
    deleted: { type: "boolean", hidden: true },
  },
  computed: { line_total: { type: "integer", expr: "unit_price * qty" } },   // 테이블에 없는 계산 열
  softDelete: "deleted",
});

export const orders = defineTable({
  name: "orders",
  columns: {
    idx: { type: "integer" },
    order_no: { type: "text" },
    status: { type: "enum", values: ["대기", "진행", "완료", "취소"] },
    amount: { type: "integer", nullable: true },
    created_at: { type: "datetime" },
    customer_idx: { type: "integer", hidden: true },   // 서버만 쓰는 열
    deleted: { type: "boolean", hidden: true },
  },
  relations: {
    customer: { kind: "manyToOne", table: customers, localKey: "customer_idx", remoteKey: "idx", columns: ["idx", "name", "grade", "region"] },
    items: { kind: "oneToMany", table: orderItems, localKey: "idx", remoteKey: "order_idx", columns: ["idx", "sku", "unit_price", "qty"] },
  },
  softDelete: "deleted",
  globalSearch: ["order_no", "status", "customer.name"],
});
```

<a id="열과-관계-설정-확인하기"></a>

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `columns` | 열과 타입(`integer` · `number` · `text` · `enum` · `boolean` · `datetime` · `date`). `hidden: true`인 열은 응답에 없고, 요청에 쓰면 400입니다. 조회는 허용하고 응답에서만 뺄 수는 없습니다. | 필수 |
| `primaryKey` | 기본 키 열 | `idx` |
| `computed` | 계산 열. 사칙연산 식이나 Kysely 식을 돌려주는 함수로 적습니다. 필터, 정렬, 그룹, 집계에도 쓸 수 있습니다. | 없음 |
| `relations` | 연결된 테이블([아래](#관계)) | 없음 |
| `softDelete` | 삭제 표시 열. 참인 행은 모든 조회에서 빠집니다. 빈 값(NULL)은 지우지 않은 행입니다. | 없음 |
| `globalSearch` | 전역 검색에서 찾을 열 | 허용한 `text` · `enum` 열 |
| `aggregations` | [직접 만든 집계](#직접-만든-집계) | 없음 |

없는 열을 적으면 서버를 시작할 때 `defineTable`에서 오류가 납니다.

### 관계

주문마다 하나인 고객은 `manyToOne`, 여러 개인 품목은 `oneToMany`로 적습니다. `columns`에 적은 열은 `customer.name`이나 `items.sku`처럼 점으로 이어서 조회합니다.

- `manyToOne`의 대상은 응답에 객체로, `oneToMany`의 대상은 배열로 들어갑니다.
- 품목으로 필터를 적용하면 조건에 맞는 품목이 하나라도 있는 주문을 찾습니다. 맞는 품목이 여러 개여도 주문은 한 번만 나옵니다.
- 품목에 연결된 상품도 조회할 수 있습니다. 품목 선언에 `product` 관계가 있다면 `items`의 `columns`에 `"product"`를 더하세요. `items.product.name`이 열립니다.
- 삭제된 품목은 품목 선언의 `softDelete`에 따라 빠집니다. 삭제된 품목도 포함하려면 관계에 `softDelete: null`을 적습니다.
- 필터에만 쓰고 응답에는 넣지 않으려면 `oneToMany`에 `filterOnly: true`를 적습니다.

<a id="3-연결하고-부르기"></a>
<a id="4-express-에-꽂기"></a>
<a id="4-http-연결"></a>
<a id="express-서버-실행하기"></a>

## 3. HTTP 연결

<a id="sqlite-연결하기"></a>
<a id="postgresql-연결하기"></a>

### 데이터베이스 연결

SQLite는 연결마다 `registerSqliteFunctions`를 적용합니다. SQLite에 없는 함수를 등록하며, 전역 검색에 필요합니다.

```ts
// db.ts
import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import { registerSqliteFunctions } from "kokotable-server";

const database = registerSqliteFunctions(new Database("app.db"));
export const db = new Kysely<any>({ dialect: new SqliteDialect({ database }) });
```

PostgreSQL은 아래처럼 날짜와 시각을 글자 그대로 받도록 설정하세요. 그러면 서버의 시간대가 달라도 값이 바뀌지 않습니다.

```ts
// db.ts
import pg from "pg";
import { Kysely, PostgresDialect } from "kysely";

const RAW_TYPES = new Set([1082, 1114]);   // date · timestamp
const types = {
  getTypeParser: ((oid: number, format?: "text" | "binary") =>
    RAW_TYPES.has(oid) ? (value: string) => value : pg.types.getTypeParser(oid, format as "text")) as typeof pg.types.getTypeParser,
};
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, types });
export const db = new Kysely<any>({ dialect: new PostgresDialect({ pool }) });
```

### Express 서버

`runTableRequest`에 요청 본문을 넘기면 응답 객체를 돌려줍니다. `runPivot`은 [피벗](pivot-server.md) 요청을 처리합니다. 웹 프레임워크를 가리지 않으므로 Fastify나 Hono에서도 같은 방식으로 호출합니다.

```ts
// server.ts
import express, { type ErrorRequestHandler } from "express";
import { TableQueryError, runPivot, runTableRequest } from "kokotable-server";
import { db } from "./db.js";
import { orders } from "./tables.js";

const app = express();
app.use(express.json({ limit: "1mb" }));

app.post("/api/orders/query", async (req, res) => {
  res.json(await runTableRequest(db, orders, req.body));
});
app.post("/api/orders/pivot", async (req, res) => {
  res.json(await runPivot(db, orders, req.body));
});

const onError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof TableQueryError) return void res.status(error.status).json({ detail: error.detail });
  if (error.type === "entity.parse.failed") return void res.status(400).json({ detail: "본문이 JSON이 아닙니다" });
  console.error(error);
  res.status(500).json({ detail: "서버 오류" });
};
app.use(onError);
app.listen(8791, "127.0.0.1");
```

`npx tsx server.ts`로 실행합니다. TypeScript 타입은 `npm install -D @types/express@5 @types/better-sqlite3`로 추가하세요. PostgreSQL이면 `@types/pg`입니다.

<a id="react-표에-조회-함수-연결하기"></a>

그대로 실행할 수 있는 연결 코드는 저장소의 [`examples/connect`](../../../servers/node/examples/connect/)에 있습니다. SQLite와 PostgreSQL 연결, 조회 주소, 로그인한 고객의 주문만 주는 주소가 파일 하나씩입니다.

React 화면을 이 주소에 연결하는 방법은 [서버에 연결하기](server-quickstart.md)에 있습니다. 오류 응답의 문구만 화면에 보여 주려면 `getRows`에서 `detail`을 꺼내세요.

```ts
if (!res.ok) {
  const body = await res.json().catch(() => null);
  throw Object.assign(new Error(body?.detail ?? `HTTP ${res.status}`), { status: res.status });
}
```

<a id="5-요청과-응답"></a>
<a id="공통-시험-서버-실행하기"></a>

## 4. 요청과 응답

데이터베이스가 없어도 저장소의 예제 서버로 응답을 볼 수 있습니다. 메모리 SQLite에 주문 16건을 넣고 시작합니다. `/api` 없이 `/{표}/query`와 `/{표}/pivot`을 엽니다.

```bash
cd kokotable/servers/node
npx tsx examples/express.ts --port 8791
```

<a id="51-목록--필터--정렬--쪽"></a>
<a id="조회-조건-보내기"></a>
<a id="고객-정보와-품목-목록-읽기"></a>

### 목록

완료되거나 진행 중인 주문에서 금액이 1,000원 이상인 것을 금액이 큰 순서로 두 건 요청합니다.

```bash
curl -s http://127.0.0.1:8791/orders/query -H 'Content-Type: application/json' -d '{
  "columnFilters": [{ "id": "status", "value": ["완료", "진행"] }, { "id": "amount", "value": [1000, null] }],
  "columnFilterFns": { "status": "inArray", "amount": "betweenInclusive" },
  "sorting": [{ "id": "amount", "desc": true }],
  "pagination": { "pageIndex": 0, "pageSize": 2 }
}'
```

조건에 맞는 주문은 모두 6건이고, `data`에는 첫 페이지 두 건이 들어옵니다. 아래에서는 열 몇 개를 줄였습니다.

```jsonc
{
  "success": true,
  "message": "Success",
  "data": [
    { "idx": 4, "order_no": "A-004", "status": "완료", "amount": 12000, "created_at": "2026-01-31T23:59:59",
      "customer": { "idx": 1, "name": "김하늘", "grade": "VIP", "region": "서울" },
      "items": [{ "idx": 4, "sku": "C", "unit_price": 3000, "qty": 4 }] },
    { "idx": 14, "order_no": "A-014", "status": "진행", "amount": 9000, "created_at": "2026-01-15T14:00:00",
      "customer": { "idx": 5, "name": "Alice Kim", "grade": "NORMAL", "region": "대구" },
      "items": [{ "idx": 12, "sku": "B", "unit_price": 3000, "qty": 3 }] }
  ],
  "meta": { "total_count": 6, "failed_count": 0, "success_count": 0 },
  "groups": null
}
```

<a id="52-그룹--집계"></a>
<a id="상태별로-주문-묶기"></a>
<a id="완료-주문-펼치기"></a>

### 그룹과 집계

상태별로 묶고 금액의 합계와 개수를 요청합니다.

```json
{
  "grouping": ["status"],
  "groupExpansion": { "path": [], "offset": 0, "limit": 50 },
  "aggregation": { "amount": ["sum", "count"] }
}
```

`data`는 비고 `groups.nodes`에 그룹이 들어옵니다. 아래는 그중 두 개입니다.

```jsonc
"nodes": [
  { "group_key": "status", "group_value": "대기", "count": 3, "aggregates": { "amount": { "sum": 7000, "count": 3 } } },
  { "group_key": "status", "group_value": "완료", "count": 6, "aggregates": { "amount": { "sum": 19200, "count": 5 } } }
]
```

완료 주문은 6건이지만 그중 한 건은 금액이 비어 있습니다. 집계는 빈 값을 빼므로 `amount`의 `count`는 5입니다. `path`에 `[{ "key": "status", "value": "완료" }]`를 넣으면 완료 주문 6건이 `data`로 들어옵니다.

<a id="53-계산-필드"></a>
<a id="금액이-큰-품목부터-조회하기"></a>
<a id="계산한-품목-금액-확인하기"></a>

### 계산 열

품목의 `line_total`은 테이블에 없지만 다른 열처럼 필터와 정렬에 쓸 수 있습니다. `POST /order_items/query`로 3,000원 이상인 품목을 요청합니다.

```json
{
  "columnFilters": [{ "id": "line_total", "value": 3000 }],
  "columnFilterFns": { "line_total": "greaterThanOrEqualTo" },
  "sorting": [{ "id": "line_total", "desc": true }],
  "pagination": { "pageIndex": 0, "pageSize": 1 }
}
```

응답의 첫 행은 `{ "idx": 13, "order_idx": 15, "sku": "A", "unit_price": 99999, "qty": 1, "line_total": 99999 }`입니다.

<a id="54-피벗"></a>

### 피벗

`POST /orders/pivot`은 필터(`request`)와 피벗 설정(`spec`)을 받습니다. 지역과 상태로 나눈 금액 합계는 다음과 같이 요청합니다.

```json
{ "request": null, "spec": {
  "axes": [[{ "source": "region" }], [{ "source": "status" }]],
  "values": [{ "agg": "SUM", "source": "amount" }]
} }
```

응답의 `facts`에 셀이 하나씩 들어옵니다. 대구의 완료 주문은 `{ "dim_values": { "region": "대구", "status": "완료" }, "values": { "amount@@SUM": 4200, … } }`입니다. 형식은 [서버 피벗](pivot-server.md#돌려줄-응답)에 있습니다.

<a id="55-단계별-필터"></a>

### 단계별 필터

`filterStages`는 앞 단계를 통과한 행에만 다음 조건을 적용합니다. 아래 요청은 서울 사람을 먼저 고른 다음 60점 이상인 사람을 찾습니다. 두 명이 남습니다.

```bash
curl -s http://127.0.0.1:8791/stage_rows/query -H 'Content-Type: application/json' -d '{
  "filterStages": [
    { "columnFilters": [{ "id": "region", "value": "서울" }], "columnFilterFns": { "region": "equals" } },
    { "columnFilters": [{ "id": "score", "value": 60 }], "columnFilterFns": { "score": "greaterThanOrEqualTo" } }
  ]
}'
```

<a id="고객별로-주문-조회하기"></a>

## 5. 조회 범위와 상한

사용자마다 볼 수 있는 행이 다르면 네 번째 인자(옵션 객체)의 `where`에 조건을 적습니다. `col("이름")`은 그 테이블의 열을 가리킵니다. 아래는 로그인한 고객의 주문만 보여 주는 예입니다. 이 조건은 목록, 건수, 그룹, 집계, 피벗에 모두 적용됩니다. 숨긴 열도 쓸 수 있습니다.

```ts
import { sql } from "kysely";

app.post("/api/orders/query", async (req, res) => {
  const user = await currentUser(req);     // 앱의 로그인 확인 함수
  res.json(await runTableRequest(db, orders, req.body, {
    where: (col) => sql`${col("customer_idx")} = ${user.customerIdx}`,
    limits: { maxPageSize: 1000 },
  }));
});
```

- `where`를 적었는데 조건이 없으면(`undefined`) 모든 행이 아니라 `TypeError`입니다. 모두 볼 사람에게는 `where`를 적지 마세요.
- 피벗 주소에도 같은 `where`를 넘기세요. 빠뜨리면 다른 사용자의 데이터가 집계에 들어갑니다.
- 조건은 주문에만 적용됩니다. 연결된 고객이나 품목은 다시 검사하지 않습니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `where` | 서버가 추가하는 행 조건 | 없음 |
| `loadDeleted` | `true`면 삭제된 행도 조회 | `false` |
| `limits.maxPageSize` | `pageSize`의 상한. 정하면 전체 행 조회(`pageSize: 999999`)도 400이 되므로, 전체 내보내기가 필요하면 주소를 따로 만드세요. | 없음 |
| `limits.maxGroupExpansionLimit` | 그룹을 펼칠 때 한 번에 받는 수 | `maxPageSize`와 같음 |
| `limits.maxInList` | 필터 값에 든 목록의 길이 | 10,000 |
| `limits.maxTextLength` | 필터 문자열, 검색어, 식 열의 수식 길이 | 1,000자 |
| `now` | "최근 7일" 같은 기간의 기준 시각을 돌려주는 함수 | 서버의 현재 시각 |
| `dialect` | `"sqlite"` 또는 `"postgres"` | Kysely 연결로 판단 |

필터나 정렬의 개수에도 [공통 상한](../backend-contract.md#모든-백엔드에-공통인-규칙)이 있습니다. 이 값은 바꿀 수 없습니다.

<a id="6-오류"></a>

### 오류 응답

잘못된 요청에는 `TableQueryError`를 던집니다. `status`는 400이고, `detail`은 화면에 그대로 보여 줘도 되는 문구입니다.

| 요청 | `detail` |
|---|---|
| 숨긴 열 `secret`으로 필터 | `columnFilters: 허용되지 않은 컬럼 경로 — 'secret'` |
| 검색어 하나에 `∨`와 `∧`를 섞음 | `name: 텍스트 논리식이 올바르지 않습니다 — …` |
| 계약에 없는 키나 형식 | 어긋난 위치와 이유 |

데이터베이스 오류는 원래 오류를 그대로 던집니다. 위의 `onError`처럼 500으로 바꾸고 자세한 내용은 로그에만 남기세요.

### 직접 만든 집계

합계나 평균으로 부족하면 함수를 만들어 `defineTable`의 `aggregations`에 넘깁니다. 프런트엔드에도 같은 이름으로 등록해야 합니다([집계](aggregation.md#서버-모드에서-쓰기)).

```ts
import type { GroupAggregation } from "kokotable-server";

export const p90: GroupAggregation = {
  id: "p90",                                                       // 90번째 백분위수
  applies: (type) => type === "integer" || type === "number",
  compute(values) {
    const numbers = values.filter((value): value is number => typeof value === "number").sort((a, b) => a - b);
    return numbers[Math.floor(numbers.length * 0.9)] ?? null;
  },
};
```

<a id="7-python-서버와-다른-점"></a>

## 6. Python 백엔드와 다른 점

같은 요청에는 같은 결과를 돌려줍니다. 다음 경우만 다릅니다.

| 경우 | Node | Python |
|---|---|---|
| 1:N 관계의 열로 그룹이나 피벗을 요청 | 400 | [자식의 값으로 묶고 부모는 그룹마다 한 번만 셈](grouping.md#품목의-열로-묶을-때) |
| 목록을 [`reduce`](computed-columns.md#목록의-값을-하나로-줄이기--reduce)로 줄인 열, [목록 안의 목록](filters-structured.md#목록-안의-목록에-조건-걸기)에 거는 필터 | 400 | 지원 |
| 사용자별 조건(`where`)을 빠뜨렸을 때 | 모든 행을 조회. 알려 주지 않음 | 라우터에서는 오류 |
| 등록, 수정, 삭제 | 없음 | [`Records`](backend-python-api.md#한-건-읽기와-저장) |
| 조회할 수 있는 관계 | `customer.name`과 `items.product.name`까지 | 세 단계까지 |
| [선형 필터](filters-structured.md)의 대상 | 연결된 행에 바로 있는 열 | 그 행에 연결된 열까지 |

<a id="8-공통-시험-묶음-돌리기"></a>

## 저장소에서 개발하기

패키지를 고칠 때 쓰는 시험 명령과 쇼핑몰 데모 서버는 [패키지 README](../../../servers/node/README.md#공통-시험-묶음-돌리기)에 있습니다. 네 백엔드의 결과를 비교하는 방법은 [공통 시험 묶음](conformance.md)을 보세요.

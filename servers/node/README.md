# koko-table-server-node

kokotable의 서버 모드(`useKokoTable({ getRows })`)가 보내는 `TableRequest`를 SQL로 바꿔 `TableResponse`를 돌려주는 **Node 백엔드**입니다. 쿼리는 [Kysely](https://kysely.dev)로 만들고 SQLite(better-sqlite3)와 PostgreSQL(pg)에서 실행합니다. 처음 쓴다면 [Node 백엔드 안내서](../../demo-site/docs/guides/backend-node.md)부터 읽으세요.

웹 프레임워크에 의존하지 않습니다. `runTableRequest`는 본문을 받아 결과 객체를 돌려주고, Express는 `examples/`에서만 씁니다. 기준 구현인 Python 서버와 결과가 같은지는 [공통 시험 묶음](#공통-시험-묶음-돌리기) 386건으로 확인합니다.

| 저장소 폴더 | 내용 |
|---|---|
| `servers/python/` | Python 백엔드 `koko-table-server`(SQLAlchemy, 기준 구현) |
| `servers/node/` | 이 패키지 — Node 백엔드 `koko-table-server-node`(Kysely) |
| `servers/rust/` | Rust 백엔드 `koko-table-server-rs`(SeaQuery) |
| `servers/java/` | Java 백엔드(JDBC) |

## 설치

아직 npm에 배포하지 않았습니다. 저장소를 받아 패키지 파일을 만들어 설치합니다.

```bash
# 앱 폴더에서 실행
git clone https://github.com/kokotu0/kokotable.git
(cd kokotable/servers/node && npm ci && npm pack)
npm install ./koko-table/servers/node/koko-table-server-node-0.1.0.tgz kysely@0.29 better-sqlite3   # Postgres면 better-sqlite3 대신 pg@8
```

Node 24 이상, ESM입니다. `kysely`와 드라이버(`better-sqlite3` · `pg`)는 앱에 설치한 버전을 씁니다(peer).

## 표 선언

조회할 수 있는 열은 **서버 코드에** 적습니다(Python의 `TableQuery(model, response_model)`과 같습니다). 화면의 열 정의에 열을 하나 더해도 숨겨야 할 열이 나가지 않습니다.

```ts
import { defineTable } from "koko-table-server-node";

export const customers = defineTable({
  name: "customers",
  columns: {
    idx: { type: "integer" },
    name: { type: "text" },
    grade: { type: "enum", values: ["VIP", "GOLD", "NORMAL"] },
    region: { type: "text", nullable: true },
  },
  globalSearch: ["name", "grade", "region"],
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
  computed: { line_total: { type: "integer", expr: "unit_price * qty" } },
  softDelete: "deleted",
  globalSearch: ["sku"],
});

export const orders = defineTable({
  name: "orders",
  primaryKey: "idx",
  columns: {
    idx: { type: "integer" },
    order_no: { type: "text" },
    status: { type: "enum", values: ["대기", "진행", "완료", "취소"] },
    amount: { type: "integer", nullable: true },
    paid: { type: "boolean", nullable: true },
    created_at: { type: "datetime" },
    customer_idx: { type: "integer", hidden: true },
    secret: { type: "text", hidden: true },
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

| 선언 | 뜻 |
|---|---|
| `columns` | 열과 타입(`integer` `number` `text` `enum` `boolean` `datetime` `date`). `hidden: true`인 열은 응답에 없고, 필터 · 정렬 · 그룹 · 집계 · 식 열 · 피벗에 쓰면 400입니다. |
| `primaryKey` | 기본 키 열. 기본값은 `idx`입니다. |
| `relations` | `manyToOne`(LEFT JOIN, 응답에 객체) · `oneToMany`(`EXISTS`, 응답에 배열). `columns`에 적은 대상 열만 `customer.name` · `items.sku` 경로로 조회합니다. 자식의 `manyToOne` 관계 이름(`product`)을 적으면 그 관계의 열(`items.product.name`)도 쓸 수 있습니다. `filterOnly: true`인 `oneToMany`는 필터에만 쓰고 응답에 넣지 않습니다. |
| `softDelete` | 삭제 표시 열. 참인 행은 목록 · 건수 · 그룹 · 집계 · 피벗에서 빠집니다. `oneToMany`의 자식은 대상 표의 `softDelete`를 따릅니다(관계에 `softDelete: null`을 적으면 끕니다). |
| `computed` | DB에 없는 계산 열. 식(`"unit_price * qty"`)이나 Kysely 식을 돌려주는 함수 `(col) => sql\`${col("a")} * ${col("b")}\``로 적습니다. 응답에 들어가고 필터 · 정렬 · 그룹 · 집계에도 쓸 수 있습니다. |
| `globalSearch` | 전역 검색에서 찾을 열. 생략하면 허용한 `text` · `enum` 열을 모두 찾습니다. |
| `aggregations` | [직접 만든 집계](../../demo-site/docs/guides/backend-node.md#직접-만든-집계) |

없는 열을 가리키는 관계처럼 선언이 잘못되면 서버를 시작할 때 `defineTable`에서 오류가 납니다.

## 연결과 실행

```ts
import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import { registerSqliteFunctions, runTableRequest, runPivot, TableQueryError } from "koko-table-server-node";

// SQLite에는 regexp_replace가 없어 연결마다 등록합니다(fuzzy 필터와 전역 검색에 필요)
const database = registerSqliteFunctions(new Database("app.db"));
const db = new Kysely<any>({ dialect: new SqliteDialect({ database }) });

const response = await runTableRequest(db, orders, requestBody);          // TableResponse
const pivot = await runPivot(db, orders, { request: sourceRequest, spec }); // PivotLongResult
```

Postgres는 `new Kysely<any>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString }) }) })`로 연결합니다. 시각은 시간대가 없는 값으로 다룹니다. 풀의 `types`에서 1114(timestamp)와 1082(date)를 글자 그대로 받게 하면 서버의 시간대가 달라도 값이 바뀌지 않습니다(`examples/conformance/seed.ts`).

잘못된 요청에는 `TableQueryError`(`status` 400, `detail` 문구)를 던집니다. 화면이 `detail`을 그대로 보여 주므로 문구의 앞부분은 Python 서버와 같습니다.

`runTableRequest(db, table, body, options)` · `runPivot(db, table, { request, spec }, options)` 의 `options`:

| 옵션 | 뜻 |
|---|---|
| `where` | 서버가 추가하는 행 조건(회사 · 권한). `(col) => sql\`${col("tenant_idx")} = ${tenant}\``. 목록 · 건수 · 그룹 · 집계 · 피벗에 모두 적용됩니다. |
| `loadDeleted` | `true`면 삭제 표시가 있는 행(부모 · 자식)도 조회합니다. |
| `limits` | 요청 크기 상한 `{ maxPageSize, maxGroupExpansionLimit, maxInList, maxTextLength }`. 외부에 공개하는 주소라면 `maxPageSize`를 정하세요. |
| `now` | "최근 7일" 같은 기간(`inPeriod`)의 기준 시각을 돌려주는 함수 |
| `dialect` | `"sqlite"` · `"postgres"`. 생략하면 Kysely 연결로 판단합니다. |

## Express 예

Express 5(`npm install express@5`)를 사용합니다. 타입과 오류 처리를 포함한 코드는 [Node 안내서](../../demo-site/docs/guides/backend-node.md#3-http-연결)에서 확인하세요.

```ts
import express from "express";

const tables = { orders, customers, order_items: orderItems };
const app = express();
app.use(express.json({ limit: "1mb" }));

app.post("/:table/query", async (req, res) => {
  const table = tables[req.params.table as keyof typeof tables];
  if (!table) return void res.status(404).json({ detail: "없는 표" });
  res.json(await runTableRequest(db, table, req.body));
});
app.post("/:table/pivot", async (req, res) => {
  res.json(await runPivot(db, tables[req.params.table as keyof typeof tables], req.body));
});
app.use((error, _req, res, _next) => {
  if (error instanceof TableQueryError) return void res.status(error.status).json({ detail: error.detail });
  if (error?.type === "entity.parse.failed") return void res.status(400).json({ detail: "본문이 JSON이 아닙니다" });
  res.status(500).json({ detail: "서버 오류" });
});
app.listen(8791, "127.0.0.1");
```

바로 실행할 수 있는 예제는 `examples/express.ts`입니다. 공통 시험용 데이터로 여섯 표를 엽니다: `npx tsx examples/express.ts --port 8791` (Postgres면 `--pg postgresql://…`).

## 문서 사이트의 쇼핑몰 데모

저장소 루트에서 공용 SQLite 파일(`.demo-data/demo-<지문>.db`)을 준비하세요. DB 생성에는 `python3` 표준 라이브러리만 필요합니다.

```bash
DB=$(node scripts/demo-db.mjs)
cd servers/node
npx tsx examples/demo-shop.ts --db "$DB" --port 8766
```

Node 서버는 이 파일을 읽기 전용으로 엽니다. 파일이 없으면 새로 만들지 않고 멈춥니다. `127.0.0.1`에서만 열리고, 브라우저 요청도 이 컴퓨터의 주소에서 온 것만 받습니다. `--port 0`을 주면 빈 포트를 골라 실제 주소를 출력합니다.

`orders`, `customers`, `products`, `order_items` 각각에 `POST /<표>/query`와 `GET /<표>/all`을 엽니다. 응답의 `meta.debug.sql`은 SQLite가 실제로 실행한 문장입니다. `GET /schema`는 표 선언의 TypeScript 소스, ER 도식, 건수와 앞 다섯 행을 돌려줍니다. `GET /health`와 `GET /lookups/{regions,categories,products,customers}`도 있습니다.

## 요청과 응답

`POST /orders/query`:

```json
{
  "columnFilters": [{ "id": "status", "value": ["완료"] }, { "id": "amount", "value": [1000, null] }],
  "columnFilterFns": { "status": "inArray", "amount": "betweenInclusive" },
  "globalFilter": "김",
  "sorting": [{ "id": "amount", "desc": true }],
  "pagination": { "pageIndex": 0, "pageSize": 20 }
}
```

```json
{
  "success": true,
  "message": "Success",
  "data": [
    {
      "idx": 4, "order_no": "A-004", "status": "완료", "amount": 12000, "paid": true,
      "created_at": "2026-01-31T23:59:59",
      "customer": { "idx": 1, "name": "김하늘", "grade": "VIP", "region": "서울" },
      "items": [{ "idx": 4, "sku": "C", "unit_price": 3000, "qty": 4 }]
    },
    { "idx": 1, "order_no": "A-001", "amount": 1500, "…": "…" }
  ],
  "meta": { "total_count": 2, "failed_count": 0, "success_count": 0 },
  "groups": null
}
```

그룹 요청(`grouping` + `groupExpansion`)에서 `path`가 `grouping`보다 짧으면 `data`는 빈 배열이고 `groups.nodes`에 다음 단계의 그룹이 들어옵니다:

```json
{ "groups": { "headers": null, "nodes": [
  { "group_key": "status", "group_value": "대기", "count": 3, "aggregates": { "amount": { "sum": 7000, "avg": 2333.3333333333335 } } }
] } }
```

`POST /orders/pivot`은 `{ "request": { …필터… } | null, "spec": { "axes": [[{ "source": "status" }], [{ "source": "created_at", "transform": "month" }]], "values": [{ "agg": "SUM", "source": "amount" }] } }` 를 받아 `{ dimensions, values_meta, facts: [{ dim_values: { status, created_at_month }, values: { "amount@@SUM": … } }], total_source_rows, total_row_groups }` 를 돌려줍니다.

요청 본문은 계약 스키마(`contract/table-request.schema.json`, 빌드할 때 포함)로 먼저 검사합니다. 모르는 키도 400입니다. 필터 연산자와 값의 뜻(NULL, 날짜 경계, 텍스트 논리식 등)은 [`tests/conformance/README.md`](../../tests/conformance/README.md)에 있습니다.

## 코어 규칙을 패키지에 넣는 법

연산자 표, 텍스트 논리식(`∨ ∧ ¬`), 값 읽기, 상대 기간, 검색어 정규화는 프런트엔드 코어의 파일(`packages/core/src/filters/`와 `utils/{compare,getValue}.ts`)을 그대로 씁니다. npm의 `kokotable`은 React가 필수라 의존하지 않습니다. `src/query/filters/common.ts`만 코어 파일을 상대 경로로 가져오고, `npm run build`(tsup)가 그 파일들과 계약 스키마를 `dist/index.js`에 넣습니다. `tests/bundle.test.ts`는 결과 파일에 React · @tanstack · @mui가 들어가지 않는지 확인합니다.

## 공통 시험 묶음 돌리기

```bash
cd servers/node
npm ci
npx tsc --noEmit
npx vitest run                                    # SQLite: 서버 사례 전부 + 행 없는 표의 400 + HTTP 실행기 + 빌드 결과 검사
cd ../.. && sh servers/node/scripts/conformance-http.sh                 # Express 예제를 빈 포트에서 실행하고 npm run conformance
sh tests/conformance/conformance-pg.sh -- sh -c "cd servers/node && npx vitest run"          # 임시 Postgres에서 같은 시험
sh tests/conformance/conformance-pg.sh -- sh servers/node/scripts/conformance-http.sh        # 임시 Postgres에서 HTTP로
```

`KOKO_CONFORMANCE_PG_URL`이 있으면 vitest가 그 DB에 새 스키마를 만들어 시험 데이터를 넣고 Postgres에서도 실행합니다. 실패한 사례는 무엇이 다른지 출력합니다.

## Python 서버와 다른 점

같은 요청에는 같은 결과를 돌려줍니다. 다음 경우만 다릅니다.

| 경우 | Node | Python |
|---|---|---|
| 계약에 없는 최상위 키 | 400 | 무시 |
| 1:N 관계의 열로 그룹이나 피벗을 요청 | 400 | 자식 행마다 한 줄로 계산(부모 행이 겹침) |
| 조회할 수 있는 관계 | `customer.name`과 `items.product.name`까지 | 세 단계까지 |
| 선형 필터(`linear*`)의 대상 | 1:N 관계의 자식 열 | 자식에 연결된 열까지 |

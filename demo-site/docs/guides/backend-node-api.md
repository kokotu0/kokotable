# Node 백엔드 API

`koko-table-server-node`가 제공하는 함수와 타입의 목록입니다. 옵션의 기본값을 찾거나, 하려는 일에 맞는 함수를 고를 때 씁니다. 설치와 첫 연결은 [Node 백엔드](backend-node.md)에 있습니다.

```ts
import { defineTable, runTableRequest, runPivot } from "koko-table-server-node";
```

모든 이름은 `koko-table-server-node`에서 불러옵니다.

## 무엇을 호출할지 고르기

| 하고 싶은 일 | 호출할 것 |
|---|---|
| 표에 줄 응답 만들기 | [`runTableRequest`](#runtablerequest) |
| 행만 받기 | `runTableRequest`의 결과에서 `data` 읽기 |
| 건수만 구하기 | `pageSize: 0`을 보내고 `meta.total_count` 읽기 |
| 전체 행 받기 | `pageSize: PAGE_SIZE_ALL` 보내기([상한](#전체-행-내보내기)) |
| 피벗 | [`runPivot`](#runpivot) |
| 실행한 SQL 보기 | [Kysely의 `log`](#실행한-sql-보기) |
| 내가 쓴 `SELECT`를 표로 보여 주기 | [데이터베이스 뷰로 만들기](#내-select를-표로-보여-주기) |
| 계산 열 추가하기 | [`defineTable`의 `computed`](#계산-열) |
| 집계 함수 추가하기 | [`defineTable`의 `aggregations`](#직접-만든-집계--groupaggregation) |

요청의 필터만 적용한 Kysely 쿼리를 돌려주는 함수는 없습니다. 대신 쓸 방법은 [필터만 가져다 내 쿼리에 쓰기](backend-modules.md#필터만-가져다-내-쿼리에-쓰기)에 있습니다.

## 조회 함수

### runTableRequest

표가 보낸 요청 하나를 처리합니다.

```ts no-check
runTableRequest(db: Kysely<any>, table: KokoTableOptions, body: unknown, options?: RunOptions): Promise<TableResponse>
```

| 인자 | 뜻 |
|---|---|
| `db` | Kysely 연결. 트랜잭션(`trx`)도 넘길 수 있습니다. |
| `table` | `defineTable`로 만든 표 선언 |
| `body` | 표가 보낸 JSON. 형식을 검사하므로 그대로 넘깁니다. 본문이 없으면 400입니다. |
| `options` | [서버 쪽 설정](#runoptions) |

저장과 조회를 한 트랜잭션에서 처리하려면 `trx`를 넘깁니다.

```ts
await db.transaction().execute(async (trx) => {
  await trx.updateTable("orders").set({ status: "완료" }).where("idx", "=", 7).execute();
  return runTableRequest(trx, orders, body);   // 방금 고친 값이 보입니다
});
```

### runPivot

피벗 요청 하나를 처리합니다. `body`는 `{ request, spec }`입니다. `request`에는 필터와 검색어를, `spec`에는 피벗 설정을 넣습니다.

```ts no-check
runPivot(db: Kysely<any>, table: KokoTableOptions, body: PivotRequestBody | unknown, options?: RunOptions): Promise<PivotLongResult>
```

`request`가 없거나 `null`이면 전체 행을 집계합니다. 사용자마다 볼 수 있는 행이 다르면 `runTableRequest`와 같은 `where`를 여기에도 넘기세요.

### RunOptions

두 함수의 마지막 인자입니다. 모두 생략할 수 있습니다.

| 옵션 | 타입 | 뜻 | 기본값 |
|---|---|---|---|
| `where` | `(col) => Expression<SqlBool>` | 서버가 추가하는 행 조건 | 없음 |
| `loadDeleted` | `boolean` | 삭제 표시가 있는 행도 조회 | `false` |
| `limits` | `TableLimits` | 요청 상한 | 아래 표 |
| `now` | `() => Date` | "최근 7일" 같은 기간의 기준 시각 | 현재 시각 |
| `dialect` | `"sqlite" \| "postgres"` | 데이터베이스 종류 | Kysely 연결로 판단 |

| `TableLimits` | 뜻 | 기본값 |
|---|---|---|
| `maxPageSize` | `pageSize`의 상한 | `null`(없음) |
| `maxGroupExpansionLimit` | 그룹을 펼칠 때 한 번에 받는 수 | `maxPageSize`와 같음 |
| `maxInList` | 필터 값에 든 목록의 길이 | 10,000 |
| `maxTextLength` | 필터 문자열, 검색어, 식 열의 수식 길이 | 1,000 |

`where`는 표 선언에 저장되지 않습니다. **호출할 때마다 넘겨야 합니다.**

## 표 선언 — defineTable

`defineTable(options)`은 조회를 허용할 열과 관계를 정합니다. 선언이 잘못되면 바로 오류를 던지므로 서버를 시작할 때 드러납니다. 한 번 만들어 모든 요청에 씁니다.

| `TableOptions` | 타입 | 기본값 |
|---|---|---|
| `name` | 테이블이나 뷰의 이름 | 필수 |
| `columns` | `Record<string, ColumnOptions>` | 필수 |
| `primaryKey` | `string`. `columns`에 있어야 합니다. | `"idx"` |
| `computed` | `Record<string, ComputedOptions>` | 없음 |
| `relations` | `Record<string, RelationOptions>` | 없음 |
| `softDelete` | `string \| null` | `null` |
| `globalSearch` | `string[]` | 허용한 `text` · `enum` 열 |
| `aggregations` | `GroupAggregation[]` | 없음 |

옵션의 뜻과 예는 [표 선언](backend-node.md#2-표-선언)에 있습니다.

| `ColumnOptions` | 뜻 | 기본값 |
|---|---|---|
| `type` | `integer` · `number` · `text` · `enum` · `boolean` · `datetime` · `date` | 필수 |
| `hidden` | `true`면 응답에 없고 요청에 쓰면 400 | `false` |
| `nullable` · `values` | 빈 값이 있는지, `enum`의 값 목록. 읽는 사람을 위한 설명이며 동작은 바뀌지 않습니다. | 없음 |

| `RelationOptions` | 뜻 | 기본값 |
|---|---|---|
| `kind` | 하나만 연결되면 `manyToOne`, 여러 개면 `oneToMany` | 필수 |
| `table` | 대상 표의 선언 | 필수 |
| `localKey` · `remoteKey` | 이 표의 열과 대상 표의 열 | 필수 |
| `columns` | 조회를 허용할 대상 열 | 필수 |
| `filterOnly` | `oneToMany`만. `true`면 필터에만 쓰고 응답에 넣지 않습니다. | `false` |
| `softDelete` | `oneToMany`만. 자식의 삭제 표시 열. `null`이면 삭제된 자식도 포함합니다. | 대상 표의 `softDelete` |

`allowsPath(table, path)`는 선언이 그 열을 허용하면 `true`를 돌려줍니다. 예를 들어 `allowsPath(orders, "customer.name")`은 `true`, 숨긴 열인 `customer_idx`는 `false`입니다.

### 계산 열

`computed`에 이름, 타입, 식을 적습니다. 응답에 들어가고 필터, 정렬, 그룹, 집계에도 쓸 수 있습니다.

```ts
import { sql } from "kysely";

export const orderItems = defineTable({
  name: "order_items",
  columns: { idx: { type: "integer" }, sku: { type: "text" }, unit_price: { type: "integer" }, qty: { type: "integer" } },
  computed: {
    line_total: { type: "integer", expr: "unit_price * qty" },                       // 사칙연산
    sku_group: { type: "text", expr: (col) => sql`substr(${col("sku")}, 1, 1)` },     // SQL 식
  },
});
```

문자열로 적으면 같은 표의 열, 숫자, `+ - * /`, 괄호만 쓸 수 있습니다. 함수로 적으면 Kysely의 SQL 식을 쓸 수 있습니다.

### 내 SELECT를 표로 보여 주기

여러 테이블을 합친 결과를 표로 보여 주려면 데이터베이스에 뷰를 만들고 `name`에 뷰 이름을 적습니다.

```sql
CREATE VIEW customer_sales AS
SELECT c.idx, c.name, SUM(o.amount) AS total
FROM customers c JOIN orders o ON o.customer_idx = c.idx
GROUP BY c.idx, c.name;
```

```ts
export const customerSales = defineTable({
  name: "customer_sales",
  columns: { idx: { type: "integer" }, name: { type: "text" }, total: { type: "integer" } },
});
```

뷰 안의 삭제된 행이나 다른 회사의 행은 자동으로 빠지지 않습니다. 뷰의 `SELECT`에서 빼거나, 뷰에 그 열을 넣고 `softDelete`와 `where`를 지정하세요.

### 직접 만든 집계 — GroupAggregation

`{ id, applies, compute }` 객체를 만들어 `aggregations`에 넘깁니다. 예는 [직접 만든 집계](backend-node.md#직접-만든-집계)에 있습니다.

| 필드 | 뜻 |
|---|---|
| `id` | 요청에 쓸 이름. 영문자로 시작하고 영문자, 숫자, `_`만 씁니다. `__`와 내장 집계의 이름은 쓸 수 없습니다. |
| `applies(type)` | 그 타입의 열에 쓸 수 있으면 `true` |
| `compute(values)` | 그룹에 속한 값의 배열을 받아 결과 하나를 돌려줍니다. `null`도 들어오며 순서는 정해져 있지 않습니다. |

## 데이터베이스 함수

| 함수 | 뜻 |
|---|---|
| `registerSqliteFunctions(database)` | better-sqlite3 연결에 필요한 함수를 등록하고 그 연결을 돌려줍니다. SQLite에서 전역 검색과 `fuzzy` 필터를 쓰려면 연결마다 한 번 호출하세요. |
| `detectDialect(db)` | Kysely 연결이 `"sqlite"`인지 `"postgres"`인지 돌려줍니다. 다른 데이터베이스면 오류를 던집니다. |

Python의 SQLAlchemy가 만든 SQLite 파일에는 시각이 `2026-01-31 09:00:00.000000`처럼 저장되어 있습니다. 소수점이 없는 `2026-01-31 09:00:00`과 같은 시각으로 조회합니다.

### 실행한 SQL 보기

SQL을 돌려주는 옵션은 없습니다. Kysely를 만들 때 `log`를 적으면 실행한 SQL이 모두 전달됩니다.

```ts
export const db = new Kysely<any>({
  dialect: new SqliteDialect({ database }),
  log: (event) => {
    if (event.level === "query") console.log(event.query.sql, event.query.parameters);
  },
});
```

### 전체 행 내보내기

`PAGE_SIZE_ALL`(999999) 이상의 `pageSize`를 보내면 모든 행을 돌려줍니다. `limits.maxPageSize`를 정했으면 400입니다. 내보내기 주소에서는 그 상한 없이 호출하세요.

## 오류 — TableQueryError

잘못된 요청에 던지는 오류입니다. `status`는 400이고 `detail`은 화면에 보여 줄 문구입니다. 데이터베이스 오류는 이 클래스가 아니라 드라이버의 오류 그대로 나옵니다. HTTP 응답으로 바꾸는 코드는 [Express 서버](backend-node.md#express-서버)에 있습니다.

## 타입

| 타입 | 뜻 |
|---|---|
| `TableResponse<Row>` | `runTableRequest`의 결과. `success`, `message`, `data`, `meta`, `groups` |
| `GroupNode` | `groups.nodes`의 항목. `group_key`, `group_value`, `count`, `aggregates` |
| `TableRequest` | 기본값을 채운 요청 |
| `SourceRequest` | 필터, 검색어, 식 열만 담은 요청. 피벗의 `request`에 씁니다. |
| `PivotRequestBody` | `runPivot`의 `body`. `{ request?, spec }` |
| `PivotSpec` | 피벗 설정([아래](#피벗-설정--pivotspec)) |
| `PivotColumnSpec` · `PivotValueSpec` | `PivotSpec`의 행·열 기준 하나, 값 하나 |
| `PivotLongResult` · `PivotFact` | 피벗 결과와 그 안의 셀 하나 |
| `AggFunc` | `SUM` · `COUNT` · `AVG` · `MIN` · `MAX` · `COUNT_DISTINCT` |
| `ColumnTransform` | `none` · `date` · `week` · `month` · `quarter` · `year` · `year_month` · `year_quarter` · `day_of_week` · `range_10k` · `range_100k` · `range_1m` · `range_10m` · `range_100m` |
| `KokoTableOptions` | `defineTable`이 돌려주는 표 선언 |
| `TableOptions` · `ColumnOptions` · `ColumnType` · `ComputedOptions` · `ManyToOneOptions` · `OneToManyOptions` · `RelationOptions` | `defineTable`에 넘기는 옵션 |
| `ColumnRef` | `where`와 `computed`의 함수가 받는 `col`의 타입 |
| `GroupAggregation` · `RunOptions` · `TableLimits` | 위에서 설명한 옵션 |
| `DialectName` · `SqliteFunctionHost` | `detectDialect`의 결과, `registerSqliteFunctions`의 인자 |

### 피벗 설정 — PivotSpec

| 필드 | 뜻 | 기본값 |
|---|---|---|
| `axes` | 행 기준 목록과 열 기준 목록. 항목은 `{ source, transform?, alias? }` | 필수 |
| `values` | 집계할 값. 항목은 `{ source, agg, alias?, aggs? }` | 필수. 하나 이상 |
| `sort` | 행을 정렬할 값. `{ value, agg?, column?, direction? }` | 없음 |
| `group_pagination` | 행 그룹을 페이지로 나누기. `{ enabled, page, page_size, group_column }` | 없음 |
| `subtotals` | `true`면 소계와 총계도 계산 | `false` |
| `having` · `max_pivot_values` · `row_grouping` | 형식만 확인합니다. 결과를 거르거나 자르지 않습니다. | 없음 |

`aggs`를 생략하면 그 열에 쓸 수 있는 집계를 모두 계산합니다. 숫자 열이 아니면 `COUNT`와 `COUNT_DISTINCT`만 쓸 수 있습니다. 요청과 응답의 예는 [서버 피벗](pivot-server.md)에 있습니다.

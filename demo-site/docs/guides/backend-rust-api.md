# Rust 백엔드 API

`kokotable-server` 크레이트가 공개하는 함수와 타입의 목록입니다. 메서드의 인자와 기본값을 찾거나, 하려는 일에 맞는 함수를 고를 때 씁니다. 설치와 첫 연결은 [Rust 백엔드](backend-rust.md)에 있습니다.

```rust
use kokotable_server::{ColumnType, Db, Table, TableRequest, run_table_request};
```

따로 적지 않은 이름은 모두 `kokotable_server`에서 불러옵니다.

## 무엇을 호출할지 고르기

| 하고 싶은 일 | 호출할 것 |
|---|---|
| 표마다 주소 열기 | [`axum::router`](#axum-기능) |
| 표에 줄 응답 만들기 | [`run_table_request`](#조회-함수) |
| 행만 받기 | `run_table_request`의 결과에서 `data` 읽기 |
| 건수만 구하기 | `page_size: 0`을 보내고 `meta.total_count` 읽기. 행을 읽는 쿼리는 실행하지 않습니다. |
| 전체 행 받기 | `page_size: PAGE_SIZE_ALL` 보내기. `max_page_size`를 정했으면 400입니다. |
| 피벗 | [`run_pivot`](#조회-함수) |
| 실행한 SQL 보기 | [`run_table_request_with_sql`](#실행한-sql-보기) |
| 내가 쓴 `SELECT`를 표로 보여 주기 | 데이터베이스 뷰를 만들고 `Table::new`에 뷰 이름 넘기기 |
| 계산 열 추가하기 | [`Table`의 `computed`](#table) |
| 집계 함수 추가하기 | [`Table`의 `aggregation`](#table) |

다음 기능은 없습니다.

- **사용자마다 볼 수 있는 행을 제한하는 옵션**: [데이터베이스에서 제한](backend-rust.md#사용자별-행-범위)하세요.
- **요청의 필터만 적용한 쿼리를 돌려주는 함수**: 대신 쓸 방법은 [필터만 가져다 내 쿼리에 쓰기](backend-modules.md#필터만-가져다-내-쿼리에-쓰기)에 있습니다.
- **앱의 트랜잭션 안에서 조회하기**: 연결 풀만 받습니다. 아직 커밋하지 않은 변경은 조회되지 않습니다.

## 조회 함수

모두 `async`이고, 실패하면 [`TableError`](#오류--tableerror)를 돌려줍니다.

| 함수 | 돌려주는 값 |
|---|---|
| `run_table_request(db: &Db, table: &Table, request: &TableRequest)` | `TableResponse` |
| `run_table_request_with_sql(db: &Db, table: &Table, request: &TableRequest)` | `(TableResponse, Vec<String>)`. 실행한 SQL이 함께 나옵니다. |
| `run_pivot(db: &Db, table: &Table, spec: &PivotSpec, source: Option<&SourceRequest>)` | `PivotLongResult`. `source`가 `None`이면 전체 행을 집계합니다. |

`TableRequest`로 읽을 때는 모르는 필드가 버려집니다. 직접 만든 주소에서는 읽기 전에 [`axum::validate_keys(&body)`](backend-rust.md#다른-웹-프레임워크)를 호출하세요. axum 라우터는 저절로 확인합니다.

### 실행한 SQL 보기

```rust
let (response, statements) = run_table_request_with_sql(&db, &orders(), &request).await?;
for sql in &statements {
    println!("{sql}");
}
```

SQL에는 값이 채워져 있습니다. 개발할 때 확인하는 용도로만 쓰고, 외부에 공개하는 응답에는 넣지 마세요.

### TableQueryOptions

SQLite에 시각이 `2026-01-31 09:00:00.000000`처럼 소수점 여섯 자리까지 저장되어 있을 때 씁니다. Python의 SQLAlchemy가 만든 파일이 이런 형식입니다. 이 옵션이 없으면 시각을 똑같이 비교하는 필터(`equals`)가 행을 찾지 못합니다. axum 라우터에는 이 옵션이 없으므로 주소를 직접 만드세요.

```rust
use kokotable_server::TableQueryOptions;

let options = TableQueryOptions { sqlite_datetime_micros: true };   // 기본값은 false
let (response, _sql) = options.run_with_sql(&db, &orders(), &request).await?;
let pivot = options.run_pivot(&db, &orders(), &spec, None).await?;
```

## 데이터베이스 연결 — Db

`Db`는 SQLite나 PostgreSQL의 연결 풀입니다.

| 이름 | 뜻 |
|---|---|
| `Db::connect(url).await` | 주소로 연결합니다. `postgres://`나 `postgresql://`로 시작하면 PostgreSQL, 아니면 SQLite입니다. 연결은 최대 8개이고 메모리 SQLite는 1개입니다. **SQLite 파일이 없으면 빈 파일을 만듭니다.** |
| `Db::from(pool)` | 앱의 `PgPool`이나 `SqlitePool`을 씁니다. |
| `db.dialect()` | `Dialect::Sqlite`나 `Dialect::Postgres` |
| `db.execute(sql).await` | SQL 문자열을 실행합니다. 테이블 만들기 같은 준비 작업에 씁니다. 사용자가 보낸 값을 문자열에 넣지 마세요. |
| `db.execute_statement(&statement).await` | SeaQuery의 `INSERT` 같은 문장을 실행합니다. |
| `sqlite_pool_options()` | 필요한 함수를 연결마다 등록하는 `SqlitePoolOptions`. SQLite 풀을 직접 만들 때 씁니다. |
| `register_sqlite_functions(&mut conn).await` | 직접 연 SQLite 연결에 함수를 등록합니다. |

## 표 선언

### Table

`Table::new(name)`에 메서드를 이어 씁니다. 선언이 잘못되면 그 자리에서 패닉이 납니다. 한 번 만들어 모든 요청에 쓸 수 있습니다.

| 메서드 | 뜻 |
|---|---|
| `new(name)` | 테이블이나 뷰의 이름으로 시작 |
| `primary_key(column)` | 기본 키. 생략하면 `idx` |
| `column(name, kind)` | 조회할 수 있는 열 |
| `enum_column(name, values)` | 값이 정해진 열. 예: `enum_column("status", ["대기", "완료"])` |
| `hidden_column(name, kind)` | 응답에 없고 요청에 쓰면 400인 열 |
| `computed(name, kind, expr)` | 계산 열. 같은 표의 열, 숫자, `+ - * /`, 괄호로 적습니다. |
| `relation(relation)` | 연결된 테이블 |
| `filter_relation(relation)` | 필터에만 쓰는 `one_to_many` 관계 |
| `soft_delete(column)` | 삭제 표시 열. 먼저 선언한 열이어야 합니다. |
| `global_search(columns)` | 전역 검색에서 찾을 열. 생략하면 공개한 텍스트 열을 모두 찾습니다. 먼저 선언한 열과 관계만 적을 수 있습니다. |
| `aggregation(id, applies, compute)` | [직접 만든 집계](backend-rust.md#직접-만든-집계) |
| `limits(limits)` | [요청 상한](backend-rust.md#요청-상한) |
| `find_column(name)` · `exposed_column(name)` | 선언한 열 찾기. `exposed_column`은 숨긴 열을 빼고 찾습니다. |
| `find_relation(name)` · `find_computed(name)` | 선언한 관계나 계산 열 찾기 |

`aggregation`의 `compute`는 그룹에 속한 값을 모두 받습니다. 빈 값(`Value::Null`)도 들어오며 순서는 정해져 있지 않습니다.

필드 `name`, `primary_key`, `columns`, `relations`, `computed`, `soft_delete`, `global_search`, `limits`는 직접 읽을 수 있습니다. `period_date`는 "최근 7일" 같은 기간의 기준일입니다. 기본값 `None`이면 서버의 오늘입니다.

### Relation

| 메서드 | 뜻 |
|---|---|
| `Relation::many_to_one(name, table, local_key, remote_key)` | 주문의 고객처럼 하나만 연결된 테이블 |
| `Relation::one_to_many(name, table, local_key, remote_key)` | 주문의 품목처럼 여러 개 연결된 테이블 |
| `column(name, kind)` | 조회를 허용할 대상 열 |
| `primary_key(column)` | `one_to_many`에서 자식의 기본 키. 자식 목록의 순서를 정합니다. |
| `soft_delete(column)` | `one_to_many`에서 자식의 삭제 표시 열 |
| `column_type(name)` | 선언한 대상 열의 타입 |

`one_to_many`의 자식은 `idx`의 오름차순으로 나옵니다. 자식의 기본 키 이름이 다르면 `primary_key`로 적으세요. 둘 다 없으면 `Relation`에 처음 적은 열의 순서입니다.

### 그 밖의 선언 타입

| 이름 | 뜻 |
|---|---|
| `ColumnType` | `Integer` · `Number` · `Text` · `Enum` · `Boolean` · `Date` · `DateTime`. `is_numeric()`, `is_textual()`, `is_temporal()`로 종류를 확인하고 `as_str()`로 이름을 읽습니다. |
| `TableLimits` | `max_page_size: None`, `max_group_expansion_limit: None`(`max_page_size`와 같음), `max_in_list: 10_000`, `max_text_length: 1_000` |
| `Column` · `Computed` · `RelationKind` | 선언한 열, 계산 열, 관계의 종류. `find_*` 메서드의 결과를 읽을 때 씁니다. |

## axum 기능

`features = ["axum"]`을 켜면 `kokotable_server::axum`을 쓸 수 있습니다.

| 이름 | 뜻 |
|---|---|
| `router(db, tables)` | 표마다 `POST /{표 이름}/query`와 `POST /{표 이름}/pivot`을 여는 `Router`. `tables`는 `Table`의 배열이나 `Vec`입니다. |
| `validate_sorting(&body)` | JSON의 `sorting` 형식이 틀리면 400을 돌려줍니다. 직접 만든 주소에서 라우터와 같은 상태 코드를 내려고 할 때 씁니다. |

`TableError`는 axum 처리 함수에서 그대로 돌려줄 수 있습니다. 상태 코드와 `{"detail": "…"}` 본문으로 바뀝니다. 로그인 확인은 라우터에 없습니다. 앞에 미들웨어를 두세요.

## 오류 — TableError

| 이름 | 뜻 |
|---|---|
| `status` | HTTP 상태 코드. 400, 422, 500 중 하나입니다. 라우터는 등록하지 않은 표에 404를 씁니다. |
| `detail` | 화면에 보여 줄 문구 |
| `cause` | 데이터베이스가 보낸 원래 오류. 로그에만 남기고 응답에는 넣지 마세요. |
| `TableError::bad_request(detail)` | 400 오류 만들기 |
| `TableError::unprocessable(detail)` | 422 오류 만들기 |
| `TableError::internal(detail, cause)` | 500 오류 만들기 |

`sqlx::Error`는 `?`로 `TableError`가 됩니다.

## 요청과 응답 타입

필드의 뜻은 [서버 모드](server-mode.md#요청--tablerequest)에 있습니다. JSON의 `pageIndex`는 Rust에서 `page_index`입니다.

| 타입 | 필드와 기본값 |
|---|---|
| `TableRequest` | `source`, `pagination`, `sorting`, `grouping`, `group_expansion`, `aggregation`, `grouping_transforms`. `TableRequest::default()`는 조건 없는 첫 페이지 10건입니다. |
| `SourceRequest` | `column_filters`, `column_filter_fns`, `global_filter`, `global_filter_fields`, `global_filter_fns`, `filter_stages`, `virtual_columns`. `TableRequest::from(source)`로 바꿀 수 있습니다. |
| `ColumnFilter` | `id`, `value` |
| `FilterStage` | `column_filters`, `column_filter_fns` |
| `Pagination` | `page_index: 0`, `page_size: 10` |
| `Sorting` | `id`, `desc: false`, `key: None` |
| `GroupExpansion` | `path: []`, `offset: 0`, `limit: 250` |
| `GroupPathItem` | `key`, `value` |
| `GroupingTransform` | `Date` · `Year` · `YearMonth` · `YearQuarter` · `Hour` · `Minute` · `Second` · `Range10k` · `Range100k` · `Range1m` · `Range10m` · `Range100m` · `Range(i64)` |
| `VirtualColumnDef` | `expr`, `kind: VirtualColumnType::Number`. `String`과 `Boolean`도 있습니다. |
| `TableResponse` | `success`, `message`, `data`, `meta`, `groups` |
| `TableResponseMeta` | `total_count`, `failed_count`, `success_count`, `global_filter_fields` |
| `GroupsResult` | `nodes`, `headers`. `headers`는 항상 `None`입니다. |
| `GroupNode` | `group_key`, `group_value`, `count`, `aggregates` |

상수 `PAGE_SIZE_ALL`은 999,999이고, `INVALID_OPERATOR`는 지원하지 않는 연산자를 받았을 때의 오류 문구입니다.

`text_logic::parse(value)`는 `김 ∨ 이`처럼 `∨`, `∧`, `¬`가 든 검색어를 항으로 나눕니다. 기호가 없으면 `Ok(None)`입니다. 모듈이 텍스트 필터를 읽을 때 쓰는 함수이며, 같은 규칙을 내 코드에서도 쓰고 싶을 때만 필요합니다. 결과 타입은 `TextLogic`, `Term`, `LogicOp`입니다. 기호는 상수 `OR`, `AND`, `NOT`에, 항의 최대 개수 20은 `MAX_TERMS`에 있습니다.

## 피벗 타입

| 타입 | 필드와 기본값 |
|---|---|
| `PivotBody` | `request: Option<SourceRequest>`, `spec: PivotSpec`. 피벗 주소의 본문입니다. |
| `PivotSpec` | `axes`(행 기준 목록과 열 기준 목록), `values`, `having: []`, `max_pivot_values: 50`, `group_pagination: None`, `row_grouping: None`, `sort: None`, `subtotals: false` |
| `ColumnSpec` | `source`, `transform: None`, `alias: None`. `result_name()`은 응답에 쓰는 이름입니다. |
| `ValueSpec` | `source`, `agg`, `alias: None`, `aggs: None`. `aggs`를 생략하면 그 열에 쓸 수 있는 집계를 모두 계산합니다. |
| `PivotSortSpec` | `value`, `agg: Sum`, `column: None`, `direction: Desc` |
| `SortDirection` | `Asc` · `Desc` |
| `HavingCondition` · `HavingOperator` | 형식만 확인합니다. 결과를 거르는 일은 화면이 합니다. |
| `AggFunc` | `Sum` · `Count` · `Avg` · `Min` · `Max` · `CountDistinct`. 숫자 열이 아니면 `Count`와 `CountDistinct`만 쓸 수 있습니다. |
| `ColumnTransform` | 날짜나 금액을 묶는 단위. JSON에서는 `none` · `date` · `week` · `month` · `quarter` · `year` · `year_month` · `year_quarter` · `day_of_week` · `range_10k` · `range_100k` · `range_1m` · `range_10m` · `range_100m`입니다. |
| `PivotLongResult` | `dimensions`, `values_meta`, `facts`, `total_source_rows`, `total_row_groups` |
| `DimensionMeta` · `DimensionValue` | 행이나 열 기준 하나와 그 값 하나 |
| `ValueMeta` | 집계한 값의 이름과 계산한 집계 목록 |
| `Fact` | 셀 하나. `dim_values`, `values`, `rolled_up`(소계일 때 접은 기준의 이름) |

요청과 응답의 예는 [서버 피벗](pivot-server.md)에 있습니다.

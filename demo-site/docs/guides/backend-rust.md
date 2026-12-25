# Rust 백엔드 (`kokotable-server`)

`kokotable-server`는 kokotable 표가 보낸 조회 조건을 SQL로 바꾸는 Rust 크레이트입니다. axum 같은 Rust 서버에서 SQLite나 PostgreSQL의 데이터를 서버 모드 표로 보여 줄 때 씁니다. [SeaQuery](https://github.com/SeaQL/sea-query)로 SQL을 만들고 [sqlx](https://github.com/launchbadge/sqlx)로 실행합니다.

요청이 어떤 SQL이 되는지는 [요청이 SQL이 되는 과정](backend-modules.md)에, 함수와 타입의 전체 목록은 [Rust 백엔드 API](backend-rust-api.md)에 있습니다.

<!-- example: backends/same-request -->

**해 볼 것**: [데모 설정](../features.md#예제-쓰는-법)에서 서버 모드와 **Rust**를 고르고 **고객별 묶기**를 켜세요. **요청** 탭에 `grouping`이 생기고, **응답** 탭의 `groups.nodes`에 고객별 건수가 들어옵니다.

<a id="1-들이기"></a>

## 1. 설치

Rust 1.94 이상이 필요합니다. 아직 crates.io에 올리지 않아 저장소를 받아 경로로 연결합니다. 앱 폴더에서 실행하세요.

```bash
git clone https://github.com/kokotu0/kokotable.git
```

```toml
# Cargo.toml
[dependencies]
kokotable-server = { path = "kokotable/servers/rust", features = ["axum"] }
tokio = { version = "1", features = ["macros", "rt-multi-thread", "net"] }
axum = "0.8"
serde_json = "1"
```

크레이트 이름은 `kokotable-server`이고, 코드에서는 `kokotable_server`로 불러옵니다. `axum` 기능은 아래에서 쓰는 라우터를 추가합니다. SQLite는 함께 들어 있습니다.

<a id="3-표-선언"></a>
<a id="주문과-연결된-고객-및-품목-공개하기"></a>
<a id="품목별-금액-계산하기"></a>

## 2. 표 선언

서버에서 조회를 허용할 테이블과 열을 `Table`로 적습니다. **여기에 적은 열만 조회할 수 있습니다.** 적지 않은 열을 요청에 쓰면 400을 돌려줍니다.

아래는 고객 한 명과 품목 여러 개가 연결된 주문의 예입니다. `src/main.rs`에 넣으세요.

```rust
use kokotable_server::{ColumnType, Relation, Table};

pub fn orders() -> Table {
    Table::new("orders")                                     // 데이터베이스의 테이블 이름
        .column("idx", ColumnType::Integer)
        .column("order_no", ColumnType::Text)
        .enum_column("status", ["대기", "진행", "완료", "취소"])
        .column("amount", ColumnType::Integer)
        .column("paid", ColumnType::Boolean)
        .column("created_at", ColumnType::DateTime)
        .hidden_column("customer_idx", ColumnType::Integer)  // 서버만 쓰는 열
        .hidden_column("deleted", ColumnType::Boolean)
        .relation(
            Relation::many_to_one("customer", "customers", "customer_idx", "idx")
                .column("idx", ColumnType::Integer)
                .column("name", ColumnType::Text),
        )
        .relation(
            Relation::one_to_many("items", "order_items", "idx", "order_idx")
                .column("idx", ColumnType::Integer)
                .column("sku", ColumnType::Text)
                .soft_delete("deleted"),
        )
        .soft_delete("deleted")
        .global_search(["order_no", "status", "customer.name"])
}

pub fn order_items() -> Table {
    Table::new("order_items")
        .column("idx", ColumnType::Integer)
        .column("unit_price", ColumnType::Integer)
        .column("qty", ColumnType::Integer)
        .hidden_column("deleted", ColumnType::Boolean)
        .soft_delete("deleted")
        .computed("line_total", ColumnType::Integer, "unit_price * qty")   // 테이블에 없는 계산 열
}
```

<a id="표-선언-옵션-확인하기"></a>

| 메서드 | 뜻 |
|---|---|
| `column` · `enum_column` | 조회할 수 있는 열. 타입은 `Integer` · `Number` · `Text` · `Boolean` · `Date` · `DateTime`입니다. |
| `hidden_column` | 응답에 없고, 요청에 쓰면 400인 열 |
| `primary_key` | 기본 키. 기본값은 `idx`입니다. |
| `computed` | 사칙연산 식으로 만드는 계산 열. 필터, 정렬, 그룹, 집계에도 쓸 수 있습니다. |
| `relation` | 연결된 테이블([아래](#관계)) |
| `soft_delete` | 삭제 표시 열. 참인 행은 모든 조회에서 빠집니다. 빈 값(NULL)은 지우지 않은 행입니다. |
| `global_search` | 전역 검색에서 찾을 열. 적지 않으면 공개한 텍스트 열을 모두 찾습니다. 여기에 적을 열과 관계는 먼저 선언하세요. |
| `limits` | [요청 상한](#5-조회-범위와-상한) |
| `aggregation` | [직접 만든 집계](#직접-만든-집계) |

없는 열로 계산하거나 선언하지 않은 열을 삭제 표시로 쓰면 표를 만들 때 패닉이 납니다. 서버를 시작할 때 바로 드러납니다.

### 관계

주문마다 하나인 고객은 `many_to_one`, 여러 개인 품목은 `one_to_many`로 적습니다. 인자는 관계 이름, 대상 테이블, 이 테이블의 열, 대상 테이블의 열 순서입니다. 연결한 열은 `customer.name`이나 `items.sku`처럼 점으로 이어서 조회합니다.

- 응답에 고객은 객체로, 품목은 배열로 들어갑니다.
- 품목으로 필터를 적용하면 조건에 맞는 품목이 하나라도 있는 주문을 찾습니다. 맞는 품목이 여러 개여도 주문은 한 번만 나옵니다.
- 삭제된 품목을 빼려면 관계에도 `soft_delete`를 적습니다.
- 품목에 연결된 상품도 조회할 수 있습니다. 품목 다음에 `Relation::many_to_one("items.product", …)`를 추가하세요. 연결에 쓰는 품목의 `product_id` 열도 품목 테이블에 선언해야 합니다.
- 필터에만 쓰고 응답에는 넣지 않으려면 `relation` 대신 `filter_relation`을 씁니다.

<a id="2-연결"></a>
<a id="3-연결하고-부르기"></a>
<a id="4-axum-에-꽂기"></a>
<a id="4-http-연결"></a>
<a id="공통-경로-등록하기"></a>

## 3. HTTP 연결

`router`에 표를 넘기면 표마다 `/{표 이름}/query`와 `/{표 이름}/pivot` 주소가 열립니다. 아래 코드는 `/api/orders/query`와 `/api/orders/pivot`을 만듭니다.

```rust
use kokotable_server::{Db, axum::router};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let db = Db::connect(&std::env::var("DATABASE_URL")?).await?;
    let app = axum::Router::new().nest("/api", router(db, [orders(), order_items()]));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8080").await?;
    axum::serve(listener, app).await?;
    Ok(())
}
```

`DATABASE_URL`에는 `sqlite://app.db`나 `postgresql://app@127.0.0.1/app`을 넣고 `cargo run`으로 실행합니다. SQLite 파일이 없으면 빈 파일을 만들므로 경로를 확인하세요. React 화면을 연결하는 방법은 [서버에 연결하기](server-quickstart.md)에 있습니다.

### 이미 있는 연결 풀 쓰기

앱에 PostgreSQL 풀이 있으면 `Db::from(pg_pool)`로 넘깁니다. SQLite 풀은 `kokotable_server::sqlite_pool_options()`로 만드세요. 전역 검색에 필요한 함수를 연결마다 등록합니다. 연결을 직접 열었다면 `register_sqlite_functions(&mut conn).await?`를 호출합니다.

<a id="axum-없이-요청-읽기"></a>

### 다른 웹 프레임워크

axum이 아니어도 됩니다. 본문을 `TableRequest`로 읽어 `run_table_request`에 넘기세요. **읽기 전에 `validate_keys`를 호출해야** 철자가 틀린 필드에 400을 돌려줍니다. 빠뜨리면 틀린 필드가 조용히 버려져 필터가 빠진 결과가 나갑니다. 이 함수는 `axum` 기능에 들어 있습니다.

```rust
use kokotable_server::{TableError, TableRequest, TableResponse, axum::validate_keys, run_table_request};

async fn list_orders(db: &kokotable_server::Db, body: &[u8]) -> Result<TableResponse, TableError> {
    let unreadable = |error: serde_json::Error| TableError { status: 422, detail: error.to_string(), cause: None };
    let body: serde_json::Value = serde_json::from_slice(body).map_err(unreadable)?;
    validate_keys(&body)?;
    let request: TableRequest = serde_json::from_value(body).map_err(unreadable)?;
    run_table_request(db, &orders(), &request).await
}
```

axum을 쓰면서 주소만 직접 만들 때의 코드는 저장소의 [`examples/connect/route.rs`](../../../servers/rust/examples/connect/route.rs)에 있습니다. 같은 폴더에 준비된 라우터와 SQLite, PostgreSQL 연결도 있습니다.

오류가 나면 `error.status`를 상태 코드로, `{"detail": error.detail}`을 본문으로 보냅니다. 피벗 요청은 `validate_keys(&body["request"])`로 확인한 뒤 `PivotBody`로 읽고 `run_pivot(&db, &table, &body.spec, body.request.as_ref())`를 호출합니다.

<a id="5-요청과-응답"></a>
<a id="공통-시험-서버-실행하기"></a>

## 4. 요청과 응답

데이터베이스가 없어도 저장소의 예제 서버로 응답을 볼 수 있습니다. 임시 SQLite에 주문 16건을 넣고 시작합니다. 이 서버의 주소에는 `/api`가 없습니다.

```bash
cd kokotable/servers/rust
cargo run --features axum --example server -- --port 8791
```

<a id="51-목록--텍스트-논리식--전역-검색--식-열"></a>
<a id="이름과-지역-조건-보내기"></a>
<a id="계산한-금액-읽기"></a>

이름에 "김"이나 "Alice"가 들어 있고 금액이 1,000원 이상인 주문을 요청합니다. "서울"은 전역 검색어이고, `vc_double`은 금액을 두 배로 계산하는 [식 열](formula-columns.md)입니다.

```bash
curl -s http://127.0.0.1:8791/orders/query -H 'Content-Type: application/json' -d '{
  "columnFilters": [{ "id": "name", "value": "김 ∨ Alice" }, { "id": "amount", "value": [1000, null] }],
  "columnFilterFns": { "name": "contains", "amount": "betweenInclusive" },
  "globalFilter": "서울",
  "sorting": [{ "id": "amount", "desc": true }],
  "pagination": { "pageIndex": 0, "pageSize": 2 },
  "virtualColumns": { "vc_double": { "expr": "{amount} * 2", "type": "number" } }
}'
```

조건에 맞는 주문은 모두 3건이고, `data`에는 첫 페이지 두 건이 들어옵니다. 아래에서는 열 몇 개를 줄였습니다.

```jsonc
{
  "success": true,
  "message": "Success",
  "data": [
    { "idx": 4, "order_no": "A-004", "name": "김 철 수 재주문", "status": "완료", "amount": 12000, "region": "서울",
      "customer": { "idx": 1, "name": "김하늘", "grade": "VIP", "region": "서울" },
      "items": [{ "idx": 4, "sku": "C", "unit_price": 3000, "qty": 4 }],
      "vc_double": 24000 },
    { "idx": 8, "order_no": "A-008", "name": "Alice order", "status": "대기", "amount": 2500, "region": "서울",
      "customer": { "idx": 5, "name": "Alice Kim", "grade": "NORMAL", "region": "대구" },
      "items": [{ "idx": 7, "sku": "A", "unit_price": 500, "qty": 5 }],
      "vc_double": 5000 }
  ],
  "meta": { "total_count": 3, "failed_count": 0, "success_count": 0 },
  "groups": null
}
```

<a id="52-그룹--집계"></a>
<a id="53-계산-필드"></a>
<a id="6-피벗"></a>
<a id="54-피벗"></a>
<a id="월별-피벗-요청-만들기"></a>
<a id="월별-피벗-결과-읽기"></a>
<a id="55-단계별-필터"></a>

그룹, 계산 열, 피벗, 단계별 필터의 요청과 응답은 네 백엔드가 같습니다. [Node 백엔드의 예](backend-node.md#4-요청과-응답)를 이 서버에 그대로 보내도 됩니다.

시각은 시간대를 바꾸지 않고 저장된 그대로 다룹니다. `2025-12-31 23:30:00`은 언제나 12월입니다.

## 5. 조회 범위와 상한

<a id="사용자-권한-검사하기"></a>

### 사용자별 행 범위

**Rust 백엔드에는 사용자마다 행을 제한하는 옵션이 없습니다.** 고객사별 뷰나 스키마를 따로 두거나 PostgreSQL의 행 단위 보안(RLS)을 설정하세요.

표 전체를 볼 수 있는지만 확인한다면 처리 함수를 직접 만들어 조회하기 전에 검사하면 됩니다. 아래에서 `OrdersAccess`는 인증 미들웨어가 요청에 추가하는 표시입니다.

```rust
use axum::{Extension, Json, extract::State};
use kokotable_server::{TableError, TableRequest, TableResponse, axum::validate_keys, run_table_request};

#[derive(Clone)]
struct OrdersAccess;   // 미들웨어: request.extensions_mut().insert(OrdersAccess)

async fn query_orders(
    State(db): State<kokotable_server::Db>,
    access: Option<Extension<OrdersAccess>>,
    Json(body): Json<serde_json::Value>,
) -> Result<Json<TableResponse>, TableError> {
    if access.is_none() {
        return Err(TableError { status: 401, detail: "로그인이 필요합니다".into(), cause: None });
    }
    validate_keys(&body)?;   // 모르는 필드에 400
    let request: TableRequest = serde_json::from_value(body)
        .map_err(|error| TableError { status: 422, detail: error.to_string(), cause: None })?;
    Ok(Json(run_table_request(&db, &orders(), &request).await?))
}
```

### 요청 상한

표마다 `.limits(TableLimits { max_page_size: Some(1000), ..Default::default() })`처럼 지정합니다. 넘으면 400입니다.

| 필드 | 뜻 | 기본값 |
|---|---|---|
| `max_page_size` | `pageSize`의 상한. 정하면 전체 행 조회(`pageSize: 999999`)도 거절합니다. | 없음 |
| `max_group_expansion_limit` | 그룹을 펼칠 때 한 번에 받는 수 | `max_page_size`와 같음 |
| `max_in_list` | 필터 값에 든 목록의 길이 | 10,000 |
| `max_text_length` | 필터 문자열, 검색어, 식 열의 수식 길이 | 1,000자 |

필터나 정렬의 개수에도 [공통 상한](../backend-contract.md#모든-백엔드에-공통인-규칙)이 있습니다. 이 값은 바꿀 수 없습니다.

"최근 7일" 같은 기간은 서버의 오늘을 기준으로 계산합니다. 기준일을 바꾸려면 표의 `period_date`에 날짜를 넣으세요.

<a id="53-오류"></a>
<a id="6-오류"></a>

### 오류 응답

axum 라우터는 오류를 `{"detail": "…"}`로 보냅니다. 400의 문구는 화면에 그대로 보여 줘도 됩니다.

| 상태 | 원인 | `detail`의 예 |
|---|---|---|
| 400 | 허용하지 않은 열, 해석할 수 없는 값, 상한 초과 | `sorting: 허용되지 않은 컬럼 경로 — 'secret'` |
| 400 | 지원하지 않는 연산자, `sorting`이나 페이지 번호의 형식, 피벗 설정의 형식 | `spec: 피벗 스펙이 올바르지 않습니다` |
| 422 | 그 밖의 요청 형식 | `request: 계약(table-request.schema.json)에 맞지 않는다 — /pagination must be object` |
| 404 | 라우터에 등록하지 않은 표 | `Not Found` |
| 500 | 데이터베이스 오류. 자세한 내용은 `TableError.cause`에만 있습니다. | `데이터베이스 오류` |

### 직접 만든 집계

합계나 평균으로 부족하면 함수를 만들어 `aggregation`으로 등록합니다. 프런트엔드에도 같은 이름으로 등록해야 합니다([집계](aggregation.md#서버-모드에서-쓰기)).

```rust
fn p90(values: &[serde_json::Value]) -> serde_json::Value {       // 90번째 백분위수
    let mut numbers: Vec<f64> = values.iter().filter_map(|value| value.as_f64()).collect();
    numbers.sort_by(f64::total_cmp);
    numbers.get(numbers.len() * 9 / 10).copied().into()
}

let orders = orders().aggregation("p90", ColumnType::is_numeric, p90);
```

<a id="7-python--node-와-다른-점"></a>

## 6. Python · Node 백엔드와 다른 점

같은 요청에는 같은 결과를 돌려줍니다. 다음 경우만 다릅니다.

- 사용자별 행 범위를 정하는 옵션(`scope` · `where`)이 없습니다.
- 1:N 관계의 열로 그룹이나 피벗을 요청하면 400입니다. Node도 같고, Python은 [자식의 값으로 묶고 부모는 그룹마다 한 번만 셉니다](grouping.md#품목의-열로-묶을-때).
- 목록을 [`reduce`](computed-columns.md#목록의-값을-하나로-줄이기--reduce)로 줄인 열과 [목록 안의 목록](filters-structured.md#목록-안의-목록에-조건-걸기)에 거는 필터는 400입니다. Node도 같고, Python은 지원합니다.

<a id="8-공통-시험-묶음-돌리기"></a>

## 저장소에서 개발하기

패키지를 고칠 때 쓰는 시험 명령과 쇼핑몰 데모 서버는 [패키지 README](../../../servers/rust/README.md#공통-시험-묶음-돌리기)에 있습니다. 네 백엔드의 결과를 비교하는 방법은 [공통 시험 묶음](conformance.md)을 보세요.

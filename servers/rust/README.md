# kokotable-server

kokotable의 서버 모드가 보내는 `TableRequest`를 SQL로 바꿔 실행하는 Rust 백엔드입니다. SeaQuery로 SQL을 만들고 sqlx로 SQLite와 PostgreSQL에서 실행합니다. 처음 쓴다면 [Rust 백엔드 안내서](../../demo-site/docs/guides/backend-rust.md)부터 읽으세요.

- 웹 프레임워크에 의존하지 않습니다. `run_table_request(&db, &table, &request)`와 `run_pivot(...)`이 `Result<_, TableError>`를 돌려줍니다. axum 라우터는 기능 플래그 `axum`을 켜면 쓸 수 있습니다.
- Python 서버(`servers/python/`)와 같은 요청에 같은 결과를 돌려줍니다. `cargo test`가 [공통 시험 묶음](../../tests/conformance/README.md)의 서버 사례 519건을 SQLite와 PostgreSQL에서 확인합니다.
- 프런트엔드와는 계약 스키마([`contract/table-request.schema.json`](../../contract/table-request.schema.json))만 함께 씁니다.

<a id="들이기"></a>

## 설치

아직 crates.io에 배포하지 않았습니다. 앱 폴더에서 `git clone https://github.com/kokotu0/kokotable.git`으로 소스를 받고 앱의 `Cargo.toml`에 경로를 적으세요.

```toml
[dependencies]
kokotable-server = { path = "kokotable/servers/rust", features = ["axum"] }
axum = "0.8"
serde_json = "1"
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }
```

Rust 1.94 이상(stable, edition 2024)이 필요합니다. sea-query 1.0, sqlx 0.9(SQLite 포함), axum 0.8(선택)을 씁니다.

## 연결

```rust
use kokotable_server::Db;

let db = Db::connect("postgresql://app@127.0.0.1/app").await?;   // PostgreSQL
let db = Db::connect("sqlite://app.db").await?;                   // SQLite 파일
```

앱에 있는 풀을 넘겨도 됩니다(`Db::from(pg_pool)`). **SQLite 풀은 `kokotable_server::sqlite_pool_options()`로 만드세요.** `fuzzy` 필터와 전역 검색에 필요한 `regexp_replace`가 SQLite에 없어, 이 옵션이 연결마다 등록합니다. 연결을 직접 열었다면 `register_sqlite_functions(&mut conn)`을 호출합니다.

## 표 선언

조회할 수 있는 열은 서버 코드에 적은 열뿐입니다. 적지 않은 열이나 `hidden_column`을 필터 · 정렬 · 그룹 · 집계 · 식 열 · 피벗에 쓰면 400입니다.

```rust
use kokotable_server::{ColumnType, Relation, Table};

let orders = Table::new("orders")                       // 기본 키는 idx (바꾸려면 .primary_key("id"))
    .column("idx", ColumnType::Integer)
    .column("order_no", ColumnType::Text)
    .enum_column("status", ["대기", "진행", "완료", "취소"])
    .column("amount", ColumnType::Integer)
    .column("rate", ColumnType::Number)                  // 실수
    .column("paid", ColumnType::Boolean)
    .column("created_at", ColumnType::DateTime)          // 시간대가 없는 값
    .column("due_date", ColumnType::Date)
    .hidden_column("customer_idx", ColumnType::Integer)  // DB에는 있지만 응답과 요청에서 쓰지 않는 열
    .hidden_column("secret", ColumnType::Text)
    .hidden_column("deleted", ColumnType::Boolean)
    .relation(
        // N:1 — customer.name 같은 경로, 응답에는 객체
        Relation::many_to_one("customer", "customers", "customer_idx", "idx")
            .column("idx", ColumnType::Integer)
            .column("name", ColumnType::Text),
    )
    .relation(
        // 1:N — items.sku 같은 경로(EXISTS), hasChild · hasNotChild, 응답에는 배열
        Relation::one_to_many("items", "order_items", "idx", "order_idx")
            .column("idx", ColumnType::Integer)
            .column("sku", ColumnType::Text)
            .soft_delete("deleted"),                     // 삭제된 자식은 필터와 응답에서 모두 빠짐
    )
    .soft_delete("deleted")                              // 참인 행은 목록 · 건수 · 그룹 · 집계 · 피벗에서 빠짐
    .global_search(["order_no", "status", "customer.name"]);  // 전역 검색에서 찾을 열. 적지 않으면 공개한 텍스트 열 모두

let items = Table::new("order_items")
    .column("idx", ColumnType::Integer)
    .column("unit_price", ColumnType::Integer)
    .column("qty", ColumnType::Integer)
    .hidden_column("deleted", ColumnType::Boolean)
    .soft_delete("deleted")
    // 계산 열 — DB에 없는 열. 응답에 들어가고 필터 · 정렬 · 그룹 · 집계에도 쓸 수 있음
    .computed("line_total", ColumnType::Integer, "unit_price * qty");
```

선언이 잘못되면(없는 열로 계산, 선언하지 않은 삭제 표시 열) 표를 만들 때 패닉이 납니다.

| 그 밖의 메서드 | 뜻 |
|---|---|
| `.filter_relation(…)` | 필터에만 쓰고 응답에는 넣지 않는 관계 |
| `.aggregation(이름, 타입 검사, 함수)` | [직접 만든 집계](../../demo-site/docs/guides/backend-rust.md#직접-만든-집계) |
| `.limits(TableLimits { … })` | 요청 상한. `max_page_size`(기본값 없음), `max_group_expansion_limit`(`max_page_size`와 같음), `max_in_list`(10,000개), `max_text_length`(1,000자). 예: `TableLimits { max_page_size: Some(500), ..Default::default() }` |

"최근 7일" 같은 기간은 서버의 오늘을 기준으로 합니다. 다른 날을 기준으로 하려면 표의 `period_date` 필드에 날짜를 넣으세요.

## 웹 프레임워크 없이

```rust
use kokotable_server::{TableRequest, axum::validate_keys, run_table_request, run_pivot, PivotBody};

let body: serde_json::Value = serde_json::from_slice(&bytes)?;
validate_keys(&body)?;                                  // 모르는 칸에 400. 기능 플래그 axum 에 들어 있다
let request: TableRequest = serde_json::from_value(body)?;
match run_table_request(&db, &orders, &request).await {
    Ok(response) => /* 200 serde_json::to_vec(&response) */,
    Err(error) => /* error.status(400 · 422 · 500), {"detail": error.detail} */,
}

let body: serde_json::Value = serde_json::from_slice(&pivot_bytes)?;
validate_keys(&body["request"])?;
let pivot: PivotBody = serde_json::from_value(body)?;
let result = run_pivot(&db, &orders, &pivot.spec, pivot.request.as_ref()).await?;
```

오류는 `TableError { status, detail, cause }`입니다. 잘못된 요청과 피벗 설정은 400이고 `detail`을 화면에 그대로 보여 줘도 됩니다. DB 오류는 500이고, 드라이버의 문구는 `cause`에만 있습니다.

## axum

```rust
use kokotable_server::{Db, axum::router};

let app = axum::Router::new().nest("/api/tables", router(db, [orders, items]));
let listener = tokio::net::TcpListener::bind("127.0.0.1:8080").await?;
axum::serve(listener, app).await?;
```

- `POST /api/tables/{table}/query` — 본문 `TableRequest`, 응답 `TableResponse`
- `POST /api/tables/{table}/pivot` — 본문 `{"request": SourceRequest | null, "spec": PivotSpec}`, 응답 `PivotLongResult`
- 오류는 `{"detail": "..."}`와 그 상태. 정렬 형식, 페이지 번호와 크기, 피벗 설정, 지원하지 않는 필터 연산자와 열의 오류는 400, 그 밖의 본문 형식 오류는 422, 없는 표는 404입니다.

로그인 확인은 라우터 앞의 미들웨어나, 직접 만든 처리 함수에서 `run_table_request`를 호출하기 전에 하세요. 사용자마다 볼 수 있는 행을 제한하는 옵션은 없습니다([사용자별 행 범위](../../demo-site/docs/guides/backend-rust.md#사용자별-행-범위)).

## 요청 · 응답 JSON

요청(`POST …/orders/query`):

```json
{
  "columnFilters": [{ "id": "status", "value": ["완료"] }, { "id": "amount", "value": 20 }],
  "columnFilterFns": { "status": "inArray", "amount": "greaterThanOrEqualTo" },
  "globalFilter": "김하늘",
  "sorting": [{ "id": "amount", "desc": true }, { "id": "idx", "desc": false }],
  "pagination": { "pageIndex": 0, "pageSize": 30 },
  "virtualColumns": { "vc_double": { "expr": "{amount} * 2", "type": "number" } }
}
```

응답(3건 가운데 첫 행만 옮겼습니다):

```json
{
  "success": true,
  "message": "Success",
  "data": [
    {
      "idx": 4, "order_no": "A-004", "status": "완료", "amount": 12000, "rate": 0.1, "paid": true,
      "created_at": "2026-01-31T23:59:59", "due_date": "2026-02-01",
      "customer": { "idx": 1, "name": "김하늘" },
      "items": [{ "idx": 4, "sku": "C" }],
      "vc_double": 24000
    }
  ],
  "meta": { "total_count": 3, "failed_count": 0, "success_count": 0 },
  "groups": null
}
```

그룹 요청(`grouping` + `groupExpansion`)에서 `path`가 `grouping`보다 짧으면 `data`는 빈 배열이고, `groups.nodes`는 `[{ "group_key", "group_value", "count", "aggregates": { 열: { 함수: 값 } } }]`, `total_count`는 그 단계의 그룹 수입니다. `path`가 `grouping`만큼 길면 그 그룹의 행이 `data`에 들어옵니다.

피벗 응답은 `{ "dimensions", "values_meta", "facts": [{ "dim_values": { "region": "서울", "created_at_month": 1 }, "values": { "amount@@SUM": 13500.0, … } }], "total_source_rows", "total_row_groups" }` 입니다.

## 조회 규칙 요약

자세한 규칙은 [tests/conformance/README.md](../../tests/conformance/README.md)에 있습니다.

- 순서: 전역 검색 → 열 필터 → 단계별 필터 → 정렬 → 그룹과 페이지. NULL은 정렬에서도 그룹에서도 맨 뒤입니다.
- 텍스트: `contains` 같은 연산자는 대소문자를 구분하지 않고, `%`와 `_`는 글자 그대로 찾습니다. `fuzzy`와 전역 검색은 공백을 무시합니다. 값에 `∨` · `∧` · `¬`가 있으면 논리식으로 읽습니다(잘못되면 400 `<열>: 텍스트 논리식이 올바르지 않습니다 — <이유>`).
- 날짜: 시각을 적지 않은 값은 그날 전체입니다. 시간대를 바꾸지 않습니다.
- 그룹과 집계: 그 단계에서 묶은 열은 집계하지 않습니다. `count_true`는 참이 없으면 0입니다. 모르는 집계 함수는 오류 없이 결과에서 빠집니다.
- 1:N 관계의 열: 필터에 맞는 자식이 여럿이어도 부모는 한 번만 나옵니다. 정렬이나 식 열에 쓰면 네 백엔드 모두 400입니다. 그룹에 쓰면 Rust · Node · Java는 400이고, Python은 자식의 값으로 묶고 부모는 그룹마다 한 번만 셉니다.

- 관계 조건(`hasAny` · `hasAll`): 한 조건 묶음의 조건은 같은 자식 한 행이 모두 만족해야 합니다.
- 선형 필터에는 관계에 선언한 숫자 열을 씁니다.
- 피벗의 `group_pagination`을 켜면 행 축의 그룹 단위로 페이지를 나눕니다.

## 쇼핑몰 데모

저장소 루트에서 공용 SQLite 파일(`.demo-data/demo-<지문>.db`)을 준비하세요. DB 생성에는 `python3` 표준 라이브러리만 필요합니다. Rust 서버는 이 파일을 읽기 전용으로 엽니다. 실행 중에는 파일을 바꾸지 마세요.

```bash
DB=$(node scripts/demo-db.mjs)
cd servers/rust
cargo run --features axum --example demo_shop -- --db "$DB" --port 8767
```

`--port 0`이면 빈 포트를 골라 `listening http://127.0.0.1:<포트>`로 출력합니다. 이 컴퓨터에서만 접속할 수 있습니다. 주소는 `GET /health`, `GET /schema`, `GET /lookups/{regions,categories,customers,products}`, `POST /{orders,order_items,customers,products}/query`, `GET /{같은 표}/all`입니다. `/query`의 응답에는 실행한 SQL이 `meta.debug.sql`로 들어 있고, `/schema`는 예제의 Rust 모델과 표 선언을 보여 줍니다.

## 공통 시험 묶음 돌리기

저장소 루트의 `tests/conformance/`를 읽습니다. 이 폴더를 저장소 밖으로 옮겼다면 `KOKO_FRONTEND_ROOT=<저장소 루트>`를 지정하세요.

```bash
cd servers/rust
cargo test                     # 단위 시험 + 서버 사례 전부(SQLite 메모리, 행이 없는 표의 400 포함)
cargo test --all-features      # axum 라우터까지 빌드

# PostgreSQL — 임시 Postgres를 /tmp에 띄우고 KOKO_CONFORMANCE_PG_URL로 주소를 넘깁니다
sh ../../tests/conformance/conformance-pg.sh -- cargo test

# HTTP — 예제 서버(examples/server.rs)를 빈 포트에 띄우고 npm run conformance를 실행합니다
sh scripts/conformance-http.sh                                        # SQLite
sh ../../tests/conformance/conformance-pg.sh -- sh scripts/conformance-http.sh   # PostgreSQL
```

예제 서버만 실행하려면 `cargo run --features axum --example server -- --port 8791 [--url postgresql://…]`를 쓰세요. 표 선언과 시험 데이터를 넣는 코드는 `examples/conformance/support.rs`에 있습니다.

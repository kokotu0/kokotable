use axum::body::{Body, to_bytes};
use axum::http::{Method, Request, StatusCode, header};
use axum::{Router, response::Response};
use kokotable_server::{Db, TableRequest, run_table_request, run_table_request_with_sql};
use serde_json::{Value, json};
use sqlx::AssertSqlSafe;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tower::ServiceExt;

async fn seed() -> SqlitePool {
    populate(Db::connect("sqlite::memory:").await.unwrap()).await
}

async fn populate(db: Db) -> SqlitePool {
    db.execute(
        "CREATE TABLE customers(idx INTEGER PRIMARY KEY, name TEXT, grade TEXT, region TEXT, created_at DATETIME, city TEXT);
         CREATE TABLE products(idx INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER);
         CREATE TABLE orders(idx INTEGER PRIMARY KEY, order_no TEXT, customer_idx INTEGER, status TEXT, channel TEXT,
           ordered_at DATETIME, amount INTEGER, quantity INTEGER, memo TEXT, paid BOOLEAN);
         CREATE TABLE order_items(idx INTEGER PRIMARY KEY, order_idx INTEGER, product_idx INTEGER,
           quantity INTEGER, unit_price INTEGER);
         INSERT INTO customers VALUES
           (1, 'Kim', 'GOLD', 'Busan', '2024-12-01 00:00:00.000000', 'Haeundae'),
           (2, 'Kim_100%', 'VIP', 'Seoul', '2024-12-02 00:00:00.000000', 'Mapo');
         INSERT INTO products VALUES (5, '무선 이어폰', '전자', 120), (6, '유선 마우스', '전자', 10),
           (7, '원목 책상', '가구', 500);
         INSERT INTO orders VALUES
           (11, 'A', 2, '진행', '매장', '2025-01-01 10:23:45.000000', 170, 6, NULL, 1),
           (22, 'B', 1, '완료', '전화', '2025-01-02 00:00:00.000000', 500, 1, '배송', 0),
           (33, 'C', 2, '완료', '온라인', '2025-01-03 00:00:00.000000', 240, 2, NULL, 1);
         INSERT INTO order_items VALUES
           (100, 11, 5, 1, 120), (101, 11, 6, 5, 10), (102, 22, 7, 1, 500), (103, 33, 5, 2, 120);",
    )
    .await
    .unwrap();
    let Db::Sqlite(pool) = db else { unreachable!() };
    pool
}

async fn send(app: &Router, path: &str, body: Option<Value>) -> Response {
    let request = Request::builder().uri(path);
    let request = match body {
        Some(body) => {
            request.method(Method::POST).header(header::CONTENT_TYPE, "application/json").body(body.to_string())
        }
        None => request.body(String::new()),
    };
    app.clone().oneshot(request.unwrap().map(Body::from)).await.unwrap()
}

async fn ok(response: Response) -> Value {
    let status = response.status();
    let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    assert_eq!(status, StatusCode::OK, "{}", String::from_utf8_lossy(&bytes));
    serde_json::from_slice(&bytes).unwrap()
}

async fn query(app: &Router, resource: &str, body: Value) -> Value {
    ok(send(app, &format!("/{resource}/query"), Some(body)).await).await
}

#[tokio::test]
async fn product_search_keeps_whole_orders_without_duplicates_and_replayable_sql() {
    let pool = seed().await;
    let app = super::router(pool.clone()).await.unwrap();
    let request = json!({
        "columnFilters": [{"id": "items.product.category", "value": "전자"}, {"id": "customer.grade", "value": ["VIP"]}],
        "columnFilterFns": {"items.product.category": "equals", "customer.grade": "inArray"},
        "sorting": [{"id": "idx"}],
        "pagination": {"pageSize": 1}
    });
    let result = query(&app, "orders", request).await;
    assert_eq!(result["meta"]["total_count"], 2);
    assert_eq!(result["data"].as_array().unwrap().len(), 1);
    let row = &result["data"][0];
    assert_eq!(row["ordered_at"], "2025-01-01T10:23:45");
    assert_eq!(row["paid"], true);
    assert!(row.get("customer_idx").is_none());
    assert_eq!(row["customer"]["name"], "Kim_100%");
    assert_eq!(row["items"].as_array().unwrap().len(), 2);
    assert_eq!(row["items"][0]["product_idx"], 5);
    assert_eq!(row["items"][1]["product"], json!({"idx": 6, "name": "유선 마우스", "category": "전자"}));
    let debug = &result["meta"]["debug"];
    let sql = debug["sql"].as_str().unwrap();
    let statements: Vec<_> = sql.split(";\n\n").collect();
    assert_eq!(debug["statements"], statements.len());
    let count: i64 = sqlx::query_scalar(AssertSqlSafe(statements[0])).fetch_one(&pool).await.unwrap();
    assert_eq!(count, 2);
    let searched = query(&app, "orders", json!({"globalFilter": "무선이어폰"})).await;
    assert_eq!(searched["meta"]["total_count"], 2);
    assert_eq!(searched["data"][1]["items"][1]["product"]["idx"], 6);
}

#[tokio::test]
async fn item_conditions_share_one_child_only_within_a_group() {
    let app = super::router(seed().await).await.unwrap();
    let phone = json!({"column": "product.name", "operator": "contains", "value": "이어폰"});
    let quantity = json!({"column": "quantity", "operator": "greaterThan", "value": 1});
    let filter = |operator: &str, groups: Value| {
        json!({
            "columnFilterFns": {"items": operator},
            "columnFilters": [{"id": "items", "value": {"groups": groups}}]
        })
    };
    let together = filter("hasAny", json!([{"conditions": [phone, quantity]}]));
    let result = query(&app, "orders", together).await;
    assert_eq!(result["meta"]["total_count"], 1);
    assert_eq!(result["data"][0]["idx"], 33);
    let separate = filter("hasAll", json!([{"conditions": [phone]}, {"conditions": [quantity]}]));
    assert_eq!(query(&app, "orders", separate).await["meta"]["total_count"], 2);
}

#[tokio::test]
async fn linear_filter_uses_the_exposed_product_key_and_exact_quantities() {
    let app = super::router(seed().await).await.unwrap();
    let filter = |operator: &str| {
        json!({
            "columnFilterFns": {"items": operator},
            "columnFilters": [{"id": "items", "value": {
                "relation": "items", "target_fk": "product_idx", "quantity_field": "quantity",
                "terms": [{"target_idx": 5, "quantity": 1, "quantity_op": "gt"}]
            }}]
        })
    };
    let contains = query(&app, "orders", filter("linearContains")).await;
    assert_eq!(contains["meta"]["total_count"], 1);
    assert_eq!(contains["data"][0]["idx"], 33);
    assert_eq!(query(&app, "orders", filter("linearExists")).await["meta"]["total_count"], 2);
    assert_eq!(query(&app, "orders", filter("linearExact")).await["meta"]["total_count"], 0);
}

#[tokio::test]
async fn group_expansion_keeps_the_customer_path_and_returns_leaf_items() {
    let app = super::router(seed().await).await.unwrap();
    let mut body = json!({
        "grouping": ["customer.grade", "status"],
        "groupExpansion": {"path": [{"key": "customer.grade", "value": "VIP"}]},
        "aggregation": {"amount": ["sum"]}
    });
    let result = query(&app, "orders", body.clone()).await;
    assert_eq!(result["meta"]["total_count"], 2);
    assert_eq!(result["groups"]["nodes"][0]["group_value"], "완료");
    assert_eq!(result["groups"]["nodes"][0]["aggregates"]["amount"]["sum"], 240);
    body["groupExpansion"]["path"].as_array_mut().unwrap().push(json!({"key": "status", "value": "진행"}));
    let leaf = query(&app, "orders", body).await;
    assert_eq!(leaf["meta"]["total_count"], 1);
    assert_eq!(leaf["data"][0]["items"][1]["product"]["idx"], 6);
}

#[tokio::test]
async fn datetime_equality_and_inclusive_upper_bounds_match_stored_zero_microseconds() {
    let app = super::router(seed().await).await.unwrap();
    let filter = |operator: &str, value: Value| {
        json!({
            "columnFilterFns": {"ordered_at": operator},
            "columnFilters": [{"id": "ordered_at", "value": value}]
        })
    };
    let at = "2025-01-02T00:00:00";
    let exact = query(&app, "orders", filter("equals", json!(at))).await;
    assert_eq!(exact["meta"]["total_count"], 1);
    assert_eq!(exact["data"][0]["idx"], 22);
    for upper in [filter("lessThanOrEqualTo", json!(at)), filter("betweenInclusive", json!([null, at]))] {
        let result = query(&app, "orders", upper).await;
        assert_eq!(result["meta"]["total_count"], 2);
        assert_eq!(result["data"][0]["idx"], 22);
        assert_eq!(result["data"][1]["idx"], 11);
    }
}

#[tokio::test]
async fn datetime_group_can_expand_without_the_stored_zero_microseconds() {
    let app = super::router(seed().await).await.unwrap();
    let groups = query(&app, "orders", json!({"grouping": ["ordered_at"]})).await;
    assert_eq!(groups["groups"]["nodes"][0]["group_value"], "2025-01-01T10:23:45");
    let body = json!({
        "grouping": ["ordered_at"],
        "groupExpansion": {"path": [{"key": "ordered_at", "value": "2025-01-01T10:23:45"}]}
    });
    let leaf = query(&app, "orders", body).await;
    assert_eq!(leaf["meta"]["total_count"], 1);
    assert_eq!(leaf["data"][0]["idx"], 11);
}

#[tokio::test]
async fn same_named_table_without_demo_options_keeps_second_precision() {
    let db = Db::from(seed().await);
    db.execute("UPDATE orders SET ordered_at = '2025-01-01 10:23:45' WHERE idx = 22").await.unwrap();
    let orders = super::models::orders();
    let request: TableRequest = serde_json::from_value(json!({
        "columnFilterFns": {"ordered_at": "equals"},
        "columnFilters": [{"id": "ordered_at", "value": "2025-01-01T10:23:45"}]
    }))
    .unwrap();
    let result = run_table_request(&db, &orders, &request).await.unwrap();
    assert_eq!(result.meta.total_count, 1);
    assert_eq!(result.data[0]["idx"], 22);
    let (traced, _) = run_table_request_with_sql(&db, &orders, &request).await.unwrap();
    assert_eq!(traced, result);
}

#[tokio::test]
async fn computed_totals_filter_sort_and_aggregate_before_pagination() {
    let app = super::router(seed().await).await.unwrap();
    let mut body = json!({
        "columnFilters": [{"id": "line_total", "value": 100}],
        "columnFilterFns": {"line_total": "greaterThan"},
        "sorting": [{"id": "line_total", "desc": true}],
        "aggregation": {"line_total": ["sum"]},
        "pagination": {"pageSize": 1}
    });
    let result = query(&app, "order_items", body.clone()).await;
    assert_eq!(result["meta"]["total_count"], 3);
    assert_eq!(result["data"][0]["line_total"], 500);
    assert_eq!(result["data"][0]["product"]["idx"], 7);
    body["grouping"] = json!(["product.category"]);
    body["groupExpansion"] = json!({"offset": 1, "limit": 1});
    let grouped = query(&app, "order_items", body).await;
    assert_eq!(grouped["groups"]["nodes"][0]["group_value"], "전자");
    assert_eq!(grouped["groups"]["nodes"][0]["aggregates"]["line_total"]["sum"], 360);
}

#[tokio::test]
async fn schema_samples_physical_rows_but_all_exposes_the_query_models() {
    let app = super::router(seed().await).await.unwrap();
    let schema = ok(send(&app, "/schema", None).await).await;
    assert_eq!(schema["counts"], json!({"orders": 3, "customers": 2, "order_items": 4, "products": 3}));
    assert_eq!(schema["samples"]["orders"][0]["customer_idx"], 2);
    assert!(schema["samples"]["order_items"][0].get("line_total").is_none());
    assert!(schema["erDiagram"].as_str().unwrap().contains("orders ||--o{ order_items"));
    for (name, first) in [("customers", 2), ("products", 7), ("order_items", 103), ("orders", 33)] {
        let all = ok(send(&app, &format!("/{name}/all"), None).await).await;
        assert_eq!(all[0]["idx"], first);
        let response = query(&app, name, json!({"pagination": {"pageSize": 999999}})).await;
        assert_eq!(all, response["data"]);
    }
}

#[tokio::test]
async fn lookups_filter_sort_escape_wildcards_and_reject_invalid_limits() {
    let app = super::router(seed().await).await.unwrap();
    let regions = ok(send(&app, "/lookups/regions", None).await).await;
    assert_eq!(regions, json!(["Busan", "Seoul"]));
    let categories = ok(send(&app, "/lookups/categories", None).await).await;
    assert_eq!(categories, json!(["가구", "전자"]));
    let desks = ok(send(&app, "/lookups/products?category=%EA%B0%80%EA%B5%AC", None).await).await;
    assert_eq!(desks, json!([{"idx": 7, "name": "원목 책상", "category": "가구"}]));
    let literal = ok(send(&app, "/lookups/customers?q=%25&limit=1", None).await).await;
    assert_eq!(literal, json!([{"idx": 2, "name": "Kim_100%", "grade": "VIP", "region": "Seoul", "city": "Mapo"}]));
    assert_eq!(ok(send(&app, "/lookups/customers?region=Busan&q=%25", None).await).await, json!([]));
    assert_eq!(send(&app, "/lookups/customers?limit=2001", None).await.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn unknown_request_keys_are_rejected() {
    let app = super::router(seed().await).await.unwrap();
    let spec = json!({"axes": [[], []], "values": [{"agg": "SUM", "source": "amount"}]});
    for (path, body) in [
        ("/orders/query", json!({"oops": 1})),
        ("/orders/query", json!({"pagination": {"oops": 1}})),
        ("/orders/pivot", json!({"request": {"oops": 1}, "spec": spec})),
    ] {
        assert_eq!(send(&app, path, Some(body)).await.status(), StatusCode::BAD_REQUEST);
    }
}

#[tokio::test]
async fn hidden_columns_and_oversized_pages_are_rejected() {
    let app = super::router(seed().await).await.unwrap();
    for path in ["customer_idx", "items.order_idx", "items.product.price"] {
        let body = json!({"columnFilters": [{"id": path, "value": 1}]});
        assert_eq!(send(&app, "/orders/query", Some(body)).await.status(), StatusCode::BAD_REQUEST);
    }
    let body = json!({"pagination": {"pageSize": 1_000_000}});
    assert_eq!(send(&app, "/orders/query", Some(body)).await.status(), StatusCode::BAD_REQUEST);
    assert_eq!(send(&app, "/other/all", None).await.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn only_loopback_origins_get_preflight_permission() {
    let app = super::router(seed().await).await.unwrap();
    for origin in ["http://localhost:5173", "http://127.0.0.1:4173", "http://localhost.example"] {
        let request = Request::options("/orders/query")
            .header(header::ORIGIN, origin)
            .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
            .body(Body::empty())
            .unwrap();
        let response = app.clone().oneshot(request).await.unwrap();
        let allowed = response.headers().get(header::ACCESS_CONTROL_ALLOW_ORIGIN);
        if origin == "http://localhost.example" {
            assert!(allowed.is_none());
        } else {
            assert!(response.status().is_success());
            assert_eq!(allowed.unwrap(), origin);
        }
    }
}

#[tokio::test]
async fn opens_the_provided_file_without_creating_or_modifying_it() {
    let root = std::env::temp_dir().join(format!("demo-shop-{}-{:?}", std::process::id(), std::thread::current().id()));
    std::fs::create_dir(&root).unwrap();
    let path = root.join("demo.db");
    assert!(super::open(&path).await.is_err());
    assert!(!path.exists());
    let options = SqliteConnectOptions::new().filename(&path).create_if_missing(true);
    let writer = super::sqlite_pool_options().connect_with(options).await.unwrap();
    populate(Db::from(writer)).await.close().await;
    let readonly = super::open(&path).await.unwrap();
    assert!(sqlx::query("DELETE FROM products").execute(&readonly).await.is_err());
    let app = super::router(readonly.clone()).await.unwrap();
    let package: Value = serde_json::from_str(include_str!("../../../../package.json")).unwrap();
    assert_eq!(
        ok(send(&app, "/health", None).await).await,
        json!({ "ok": true, "contractVersion": package["koko"]["contractVersion"] })
    );
    assert_eq!(query(&app, "products", json!({})).await["meta"]["total_count"], 3);
    drop(app);
    readonly.close().await;
    std::fs::remove_file(path).unwrap();
    std::fs::remove_dir(root).unwrap();
}

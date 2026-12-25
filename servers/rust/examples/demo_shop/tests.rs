use axum::body::{Body, to_bytes};
use axum::http::{Method, Request, StatusCode, header};
use axum::{Router, response::Response};
use kokotable_server::Db;
use serde_json::{Value, json};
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

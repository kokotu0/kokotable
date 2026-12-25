//! 데모의 '서버 코드' 탭이 보여 주는 연결 예시(`examples/connect`). DB 파일마다 연결 파일을 하나씩 붙여 실제로 묻는다.
//! SQLite 는 늘, PostgreSQL 은 `KOKO_CONFORMANCE_PG_URL` 이 있을 때 돈다(tests/conformance/conformance-pg.sh).
#![cfg(feature = "axum")]

#[path = "../examples/demo_shop/models.rs"]
mod models;
#[path = "../examples/connect/postgres.rs"]
mod postgres;
#[path = "../examples/connect/route.rs"]
mod route;
#[path = "../examples/connect/router.rs"]
mod router;
#[path = "../examples/connect/sqlite.rs"]
mod sqlite;
#[allow(dead_code)] // OPTIONS 는 데모 서버만 쓴다
#[path = "../examples/demo_shop/tablequery.rs"]
mod tablequery;

use axum::Router;
use axum::body::{Body, to_bytes};
use axum::http::{Request, StatusCode, header};
use kokotable_server::{Db, Dialect};
use serde_json::{Value, json};
use tower::ServiceExt;

async fn seed(db: &Db) {
    let at = if db.dialect() == Dialect::Sqlite { "DATETIME" } else { "TIMESTAMP" };
    db.execute(&format!(
        "CREATE TABLE customers(idx INTEGER PRIMARY KEY, name TEXT, grade TEXT, region TEXT, city TEXT, created_at {at});
         CREATE TABLE products(idx INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER);
         CREATE TABLE orders(idx INTEGER PRIMARY KEY, order_no TEXT, customer_idx INTEGER, status TEXT, channel TEXT,
           ordered_at {at}, amount INTEGER, quantity INTEGER, memo TEXT, paid BOOLEAN);
         CREATE TABLE order_items(idx INTEGER PRIMARY KEY, order_idx INTEGER, product_idx INTEGER, quantity INTEGER,
           unit_price INTEGER);
         INSERT INTO customers VALUES (1, '김하늘', 'VIP', '서울', '마포구', '2026-01-01 09:00:00');
         INSERT INTO products VALUES (7, '무선 이어폰', '전자', 500);
         INSERT INTO orders VALUES (1, 'A', 1, '완료', '매장', '2026-01-02 09:00:00', 500, 1, NULL, TRUE),
           (2, 'B', 1, '대기', '매장', '2026-01-02 09:00:00', 1000, 2, NULL, FALSE);
         INSERT INTO order_items VALUES (1, 1, 7, 1, 500), (2, 2, 7, 2, 500);"
    ))
    .await
    .unwrap();
}

async fn ask(app: &Router, body: Value) -> (StatusCode, Value) {
    let request = Request::post("/orders/query").header(header::CONTENT_TYPE, "application/json");
    let response = app.clone().oneshot(request.body(Body::from(body.to_string())).unwrap()).await.unwrap();
    let status = response.status();
    (status, serde_json::from_slice(&to_bytes(response.into_body(), usize::MAX).await.unwrap()).unwrap())
}

async fn every_connection_answers(db: Db) {
    seed(&db).await;
    for app in [router::connect(db.clone()), route::connect(db)] {
        let (status, page) = ask(&app, json!({})).await;
        assert_eq!(status, StatusCode::OK, "{page}");
        assert_eq!(page["meta"]["total_count"], 2);
        assert_eq!(page["data"][0]["idx"], 2);
        assert_eq!(page["data"][1]["ordered_at"], "2026-01-02T09:00:00");
        assert_eq!(page["data"][1]["customer"]["name"], "김하늘");
        assert_eq!(page["data"][1]["items"][0]["product"]["name"], "무선 이어폰");
        // 띄어쓰기를 무시하는 검색은 SQLite 에서는 등록한 함수로 돈다
        assert_eq!(ask(&app, json!({"globalFilter": "무선이어폰"})).await.1["meta"]["total_count"], 2);
        for wrong in [json!({"columnFilters": [{"id": "customer_idx", "value": 1}]}), json!({"oops": 1})] {
            assert_eq!(ask(&app, wrong).await.0, StatusCode::BAD_REQUEST);
        }
    }
}

#[tokio::test]
async fn sqlite_file() {
    let file = std::env::temp_dir().join(format!("koko-connect-{}.db", std::process::id()));
    std::fs::File::create(&file).unwrap();
    every_connection_answers(sqlite::open(&format!("sqlite://{}", file.display())).await.unwrap()).await;
    std::fs::remove_file(file).unwrap();
}

#[tokio::test]
async fn postgres_server() {
    let Ok(url) = std::env::var("KOKO_CONFORMANCE_PG_URL") else {
        eprintln!("KOKO_CONFORMANCE_PG_URL 이 없어 PostgreSQL 은 건너뛴다");
        return;
    };
    let admin = Db::connect(&url).await.unwrap();
    admin.execute("DROP SCHEMA IF EXISTS koko_connect_rust CASCADE; CREATE SCHEMA koko_connect_rust").await.unwrap();
    every_connection_answers(
        postgres::open(&format!("{url}?options=-c%20search_path%3Dkoko_connect_rust")).await.unwrap(),
    )
    .await;
}

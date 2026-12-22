//! 공통 시험 묶음의 HTTP 본보기 — 씨앗 DB 위에 표를 연다(HTTP 실행기 `npm run conformance` 가 붙는다).
//!
//!     cargo run --features axum --example server -- --port 8791
//!     cargo run --features axum --example server -- --port 8791 --url postgresql://postgres@127.0.0.1:5432/koko
//!
//! - POST /{table}/query  TableRequest → TableResponse
//! - POST /{table}/pivot  {"request": SourceRequest, "spec": PivotSpec} → PivotLongResult
//! - 잘못된 요청은 400 {"detail": "..."}
//!
//! 밖에서 닿지 않게 늘 127.0.0.1 에만 연다.

#[path = "conformance/server.rs"]
mod server;

#[tokio::main]
async fn main() {
    server::run().await;
}

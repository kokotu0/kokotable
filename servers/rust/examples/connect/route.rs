use axum::extract::State;
use axum::routing::post;
use axum::{Json, Router};
use kokotable_server::axum::{validate_keys, validate_sorting};
use kokotable_server::{Db, TableError, TableRequest, TableResponse, run_table_request};
use serde_json::Value;

use super::tablequery;

/// 앱의 라우터에 합친다. `POST /orders/query` 가 열린다
pub fn connect(db: Db) -> Router {
    Router::new().route("/orders/query", post(query_orders)).with_state(db)
}

// `TableError` 는 그 상태 코드와 `{"detail": …}` 로 나간다
async fn query_orders(State(db): State<Db>, Json(body): Json<Value>) -> Result<Json<TableResponse>, TableError> {
    // 읽고 나면 모르는 칸이 남지 않으므로 읽기 전에 거절한다
    validate_sorting(&body)?;
    validate_keys(&body)?;
    let request: TableRequest =
        serde_json::from_value(body).map_err(|error| TableError::unprocessable(error.to_string()))?;
    let [orders, ..] = tablequery::tables();
    Ok(Json(run_table_request(&db, &orders, &request).await?))
}

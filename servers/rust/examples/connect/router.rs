use axum::Router;
use kokotable_server::Db;

use super::tablequery;

/// 앱의 라우터에 합친다. 표마다 `POST /{표}/query` 와 `POST /{표}/pivot` 이 열린다
pub fn connect(db: Db) -> Router {
    kokotable_server::axum::router(db, tablequery::tables())
}

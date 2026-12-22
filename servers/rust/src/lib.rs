//! # koko-table-server-rs
//!
//! kokotable 프론트가 보내는 `TableRequest`(필터 · 전역 검색 · 정렬 · 쪽 · 묶기 · 집계 · 가상 열)와
//! 피벗 요청을 SeaQuery 로 SQL 로 옮기고 sqlx 로 SQLite · PostgreSQL 에서 돌린다.
//!
//! 본체는 웹 틀을 모른다 — [`run_table_request`] · [`run_pivot`] 이 `Result<_, TableError>` 를 돌려주고,
//! axum 도우미는 `axum` 기능 플래그 뒤에 있다. 뜻은 저장소의 공통 시험 묶음(`tests/conformance/`)이 못 박고,
//! 이 crate 의 `cargo test` 가 그 서버 케이스를 모두 돈다.
//!
//! ```no_run
//! use koko_table_server::{ColumnType, Db, Table, TableRequest, run_table_request};
//!
//! # async fn demo() -> Result<(), Box<dyn std::error::Error>> {
//! let db = Db::connect("sqlite://app.db").await?;
//! let customers = Table::new("customers")
//!     .column("idx", ColumnType::Integer)
//!     .column("name", ColumnType::Text)
//!     .global_search(["name"]);
//! let request: TableRequest = serde_json::from_str(r#"{"globalFilter":"kim","pagination":{"pageIndex":0,"pageSize":20}}"#)?;
//! let response = run_table_request(&db, &customers, &request).await?;
//! println!("{}", serde_json::to_string(&response)?);
//! # Ok(()) }
//! ```

mod db;
mod errors;
mod limits;
mod pivot {
    mod builder;
    pub(crate) mod date;
    pub(crate) mod number;
    mod transforms;
    mod types;
    pub use builder::run_pivot;
    pub use types::*;
}
mod query;
mod request;
mod serialize;
mod table;
pub use query::filters::text as text_logic;

#[cfg(feature = "axum")]
pub mod axum;

pub use db::{Db, Dialect, register_sqlite_functions, sqlite_pool_options};
pub use errors::TableError;
pub use pivot::*;
pub use query::builder::{TableQueryOptions, run_table_request, run_table_request_with_sql};
pub use request::*;
pub use table::{Column, ColumnType, Computed, Relation, RelationKind, Table, TableLimits};

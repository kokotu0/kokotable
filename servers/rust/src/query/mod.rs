//! 요청 → SQL 조각. 경로 허용 · 경로 해석(조인) · 가상 열 · 필터 · 전역 검색.
//!
//! 뜻은 Python 서버(`servers/python/src/kokotable_server/query`)를 따른다. 다른 점은 하나 — 1:N 경로(`items.sku`)를
//! 조인이 아니라 EXISTS 로 푼다. 조인은 자식 수만큼 부모 행을 불려 목록과 총 건수가 함께 부푼다.

pub(crate) mod builder;
pub(crate) mod filters;
pub(crate) mod grouping {
    pub(crate) mod aggregate;
    pub(crate) mod group;
    pub(crate) mod transforms;
}
pub(crate) mod expression;
mod pagination;
mod scope;
mod sorting;

use chrono::{Datelike, Duration, Local, Months, NaiveDate, NaiveDateTime, NaiveTime};
use indexmap::IndexMap;
use sea_query::{Alias, Expr, ExprTrait, Func, JoinType, LikeExpr, Query, SelectStatement, Value as SqlValue};
use serde_json::Value;

use crate::db::Dialect;
use crate::errors::TableError;
use crate::request::{ColumnFilter, SourceRequest, VirtualColumnType};
use crate::table::{ColumnType, Relation, RelationKind, Table};
use filters::common::*;
pub(crate) use scope::{Ctx, Scalar, Target, VirtualColumn};

pub(crate) use expression::custom;

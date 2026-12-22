use crate::db::{Dialect, Hint};
use crate::query::custom;
use crate::serialize::hint_for;
use crate::{ColumnType, Table};
use sea_query::Expr;
pub(crate) fn is_skipped_aggregation_key(table: &Table, key: &str) -> bool {
    key == table.primary_key || key == "idx" || key == "deleted" || table.soft_delete.as_deref() == Some(key)
}

pub(crate) const AGG_FUNCTIONS: [&str; 7] = ["count", "sum", "avg", "min", "max", "count_distinct", "count_true"];

pub(super) fn valid_aggregations(kind: ColumnType) -> &'static [&'static str] {
    match kind {
        ColumnType::Integer | ColumnType::Number => &["sum", "avg", "min", "max", "count", "count_distinct"],
        ColumnType::Date | ColumnType::DateTime => &["min", "max", "count", "count_distinct"],
        ColumnType::Boolean => &["count_true", "count", "count_distinct"],
        ColumnType::Text | ColumnType::Enum => &["min", "max", "count", "count_distinct"],
    }
}

pub(super) fn aggregate_expr(dialect: Dialect, function: &str, expr: Expr, kind: ColumnType) -> (Expr, Hint) {
    let pg = dialect == Dialect::Postgres;
    match function {
        "count" => (custom(dialect, "COUNT($1)", [expr]), Hint::Integer),
        "count_distinct" => (custom(dialect, "COUNT(DISTINCT $1)", [expr]), Hint::Integer),
        // 참이 하나도 없는 그룹(값이 모두 NULL 이어도)은 0 — 클라이언트 모드와 같다
        "count_true" => (custom(dialect, "COALESCE(SUM(CAST($1 AS INTEGER)), 0)", [expr]), Hint::Integer),
        "sum" if pg && kind == ColumnType::Integer => {
            (custom(dialect, "CAST(SUM($1) AS BIGINT)", [expr]), Hint::Integer)
        }
        "sum" if pg => (custom(dialect, "CAST(SUM($1) AS DOUBLE PRECISION)", [expr]), Hint::Auto),
        "sum" => {
            (custom(dialect, "SUM($1)", [expr]), if kind == ColumnType::Integer { Hint::Integer } else { Hint::Auto })
        }
        "avg" if pg => (custom(dialect, "CAST(AVG($1) AS DOUBLE PRECISION)", [expr]), Hint::Float),
        "avg" => (custom(dialect, "AVG($1)", [expr]), Hint::Float),
        "min" => (custom(dialect, "MIN($1)", [expr]), hint_for(kind)),
        _ => (custom(dialect, "MAX($1)", [expr]), hint_for(kind)),
    }
}

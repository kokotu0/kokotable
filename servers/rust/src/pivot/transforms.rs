use super::types::ColumnTransform;
use super::{date, number};
use crate::db::{Dialect, Hint};
use crate::query::filters::common::py_str;
use crate::table::ColumnType;
use sea_query::Expr;
use serde_json::Value;

pub(super) fn transform_expr(dialect: Dialect, transform: ColumnTransform, expr: Expr) -> (Expr, Option<Hint>) {
    if transform == ColumnTransform::None {
        (expr, None)
    } else if let Some(unit) = number::unit(transform) {
        (number::bucket(dialect, expr, unit), Some(Hint::Integer))
    } else {
        date::transform_expr(dialect, transform, expr)
    }
}

pub(super) fn transform_fits(transform: ColumnTransform, kind: ColumnType) -> bool {
    if transform == ColumnTransform::None {
        true
    } else if number::unit(transform).is_some() {
        kind.is_numeric()
    } else {
        kind.is_temporal()
    }
}

pub(super) fn dimension_label(transform: ColumnTransform, raw: &Value) -> String {
    if raw.is_null() {
        "NULL".into()
    } else if transform == ColumnTransform::None {
        py_str(raw)
    } else if let Some(unit) = number::unit(transform) {
        raw.as_i64().map_or_else(|| py_str(raw), |value| number::label(value, unit))
    } else {
        date::label(transform, raw)
    }
}

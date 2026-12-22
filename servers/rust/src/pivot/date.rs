use super::types::ColumnTransform;
use crate::db::{Dialect, Hint};
use crate::query::custom;
use sea_query::Expr;
use serde_json::Value;

pub(crate) fn transform_expr(dialect: Dialect, transform: ColumnTransform, expr: Expr) -> (Expr, Option<Hint>) {
    let sqlite = dialect == Dialect::Sqlite;
    let part = |sqlite_format: &str, pg_field: &str| {
        if sqlite {
            custom(dialect, format!("CAST(STRFTIME('{sqlite_format}', $1) AS INTEGER)"), [expr.clone()])
        } else {
            custom(dialect, format!("CAST(EXTRACT({pg_field} FROM $1) AS INTEGER)"), [expr.clone()])
        }
    };
    match transform {
        ColumnTransform::Month => (part("%m", "MONTH"), Some(Hint::Integer)),
        ColumnTransform::Year => (part("%Y", "YEAR"), Some(Hint::Integer)),
        // ISO 주차는 그 주 목요일이 속한 해의 첫 목요일부터 센다. %W 는 연초에 0주차를 낸다.
        ColumnTransform::Week if sqlite => (
            custom(
                dialect,
                "((CAST(STRFTIME('%j', DATE($1, '-3 days', 'weekday 4')) AS INTEGER) - 1) / 7 + 1)",
                [expr.clone()],
            ),
            Some(Hint::Integer),
        ),
        ColumnTransform::Week => (part("%W", "WEEK"), Some(Hint::Integer)),
        ColumnTransform::DayOfWeek => (part("%w", "DOW"), Some(Hint::Integer)),
        ColumnTransform::Quarter => (
            if sqlite {
                custom(dialect, "((CAST(STRFTIME('%m', $1) AS INTEGER) + 2) / 3)", [expr.clone()])
            } else {
                custom(dialect, "CAST(EXTRACT(QUARTER FROM $1) AS INTEGER)", [expr.clone()])
            },
            Some(Hint::Integer),
        ),
        // 해를 담은 달 · 분기 — 행 묶기 year_month · year_quarter 와 같은 식(연*100+월, 연*10+분기)
        ColumnTransform::YearMonth => (
            custom(
                dialect,
                "($1 * 100 + $2)",
                [
                    transform_expr(dialect, ColumnTransform::Year, expr.clone()).0,
                    transform_expr(dialect, ColumnTransform::Month, expr.clone()).0,
                ],
            ),
            Some(Hint::Integer),
        ),
        ColumnTransform::YearQuarter => (
            custom(
                dialect,
                "($1 * 10 + $2)",
                [
                    transform_expr(dialect, ColumnTransform::Year, expr.clone()).0,
                    transform_expr(dialect, ColumnTransform::Quarter, expr.clone()).0,
                ],
            ),
            Some(Hint::Integer),
        ),
        ColumnTransform::Date => (
            if sqlite {
                custom(dialect, "DATE($1)", [expr.clone()])
            } else {
                custom(dialect, "CAST($1 AS DATE)", [expr.clone()])
            },
            Some(Hint::Date),
        ),
        _ => unreachable!("날짜 변환만 허용"),
    }
}

pub(super) fn label(transform: ColumnTransform, raw: &Value) -> String {
    match (transform, raw.as_i64()) {
        (ColumnTransform::Month, Some(m)) if (1..=12).contains(&m) => format!("{m}월"),
        (ColumnTransform::Quarter, Some(q)) if (1..=4).contains(&q) => format!("Q{q}"),
        (ColumnTransform::Week, Some(w)) if (1..=53).contains(&w) => format!("{w}주차"),
        (ColumnTransform::DayOfWeek, Some(d)) if (0..=6).contains(&d) => {
            ["일", "월", "화", "수", "목", "금", "토"][d as usize].into()
        }
        (ColumnTransform::Year, Some(y)) => format!("{y}년"),
        (ColumnTransform::YearMonth, Some(v)) => format!("{}년 {}월", v.div_euclid(100), v.rem_euclid(100)),
        (ColumnTransform::YearQuarter, Some(v)) => format!("{}년 {}분기", v.div_euclid(10), v.rem_euclid(10)),
        _ => crate::query::filters::common::py_str(raw),
    }
}

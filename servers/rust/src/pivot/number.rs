use super::types::ColumnTransform;
use crate::db::Dialect;
use crate::query::custom;
use sea_query::Expr;

pub(super) fn unit(transform: ColumnTransform) -> Option<i64> {
    match transform {
        ColumnTransform::Range10k => Some(10_000),
        ColumnTransform::Range100k => Some(100_000),
        ColumnTransform::Range1m => Some(1_000_000),
        ColumnTransform::Range10m => Some(10_000_000),
        ColumnTransform::Range100m => Some(100_000_000),
        _ => None,
    }
}

pub(crate) fn bucket(dialect: Dialect, expr: Expr, unit: i64) -> Expr {
    // 계산식(`{amount} - 2000`)이 `/ 단위` 와 우선순위로 섞이지 않게 괄호로 감싼다
    let expr = custom(dialect, "($1)", [expr]);
    if dialect == Dialect::Sqlite {
        // SQLite의 정수 변환은 0 쪽으로 버리므로 음수 소수부가 남으면 구간을 하나 내린다.
        let truncated = format!("(CAST($1 / {unit} AS INTEGER) * {unit})");
        custom(dialect, format!("({truncated} - CASE WHEN $1 < {truncated} THEN {unit} ELSE 0 END)"), [expr])
    } else {
        custom(dialect, format!("CAST(FLOOR(CAST($1 AS DOUBLE PRECISION) / {unit}) * {unit} AS BIGINT)"), [expr])
    }
}

pub(super) fn label(value: i64, unit: i64) -> String {
    format!("{}~{}", korean_amount(value), korean_amount(value + unit))
}

fn korean_amount(value: i64) -> String {
    if value == 0 {
        return "0".into();
    }
    let eok = value / 100_000_000;
    let man = (value % 100_000_000) / 10_000;
    let mut out = String::new();
    if eok > 0 {
        out.push_str(&format!("{eok}억"));
    }
    if man > 0 {
        out.push_str(&format!("{man}만"));
    }
    if out.is_empty() { value.to_string() } else { out }
}

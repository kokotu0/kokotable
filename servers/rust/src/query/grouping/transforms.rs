//! 그룹 묶는 단위 — 연속 값(날짜 · 숫자)을 구간으로 묶는 SQL 식.
//!
//! 요청 `groupingTransforms` 의 값이다. 그룹 값은 변환한 값으로 나가고, 같은 값으로 경로를 펼친다.
//! 클라이언트 엔진(`packages/core/src/grouping/transforms.ts`)과 네 백엔드가 같은 값을 낸다:
//!
//! - `date` → `'YYYY-MM-DD'` 글자 · `year_month` → 연*100+월(202611) · `year_quarter` → 연*10+분기(20264)
//! - `hour` · `minute` · `second` → 시각 글자의 앞 13 · 16 · 19자, 'T' 는 공백으로(시각 열만)
//! - `year` → 연 · `range_*` · `range:<N>` → `floor(값 / 단위) * 단위`

use crate::db::Dialect;
use crate::pivot::{ColumnTransform, date, number};
use crate::query::{Scalar, custom};
use crate::{ColumnType, GroupingTransform, TableError};

/// 열 식에 묶는 단위를 씌운다. 열 타입에 맞지 않으면 400.
pub(crate) fn transform_scalar<'a>(
    dialect: Dialect,
    key: &str,
    scalar: Scalar<'a>,
    transform: GroupingTransform,
) -> Result<Scalar<'a>, TableError> {
    let expr = scalar.expr.clone();
    let part = |t| date::transform_expr(dialect, t, expr.clone()).0;
    let unit = match transform {
        GroupingTransform::Range10k => Some(10_000),
        GroupingTransform::Range100k => Some(100_000),
        GroupingTransform::Range1m => Some(1_000_000),
        GroupingTransform::Range10m => Some(10_000_000),
        GroupingTransform::Range100m => Some(100_000_000),
        GroupingTransform::Range(unit) => Some(unit),
        _ => None,
    };
    let width = match transform {
        GroupingTransform::Hour => Some(13),
        GroupingTransform::Minute => Some(16),
        GroupingTransform::Second => Some(19),
        _ => None,
    };
    let (expr, kind) = match unit {
        // SQLite 는 '2026-02-01T00:00:01' 처럼 T 로 저장하기도 하고, PostgreSQL 은 공백으로 글자가 된다
        None if width.is_some() && scalar.kind == ColumnType::DateTime => (
            custom(
                dialect,
                format!("REPLACE(SUBSTR(CAST($1 AS VARCHAR), 1, {}), 'T', ' ')", width.unwrap_or_default()),
                [expr.clone()],
            ),
            ColumnType::Text,
        ),
        Some(unit) if scalar.kind.is_numeric() => (number::bucket(dialect, expr.clone(), unit), ColumnType::Integer),
        None if scalar.kind.is_temporal() && width.is_none() => {
            match transform {
                // 시각 · 날짜 모두 앞 10자가 날짜다 — SQLite 는 글자로, PostgreSQL 은 varchar 로 바꿔 자른다
                GroupingTransform::Date => {
                    (custom(dialect, "SUBSTR(CAST($1 AS VARCHAR), 1, 10)", [expr.clone()]), ColumnType::Text)
                }
                GroupingTransform::Year => (part(ColumnTransform::Year), ColumnType::Integer),
                GroupingTransform::YearMonth => (part(ColumnTransform::YearMonth), ColumnType::Integer),
                _ => (part(ColumnTransform::YearQuarter), ColumnType::Integer),
            }
        }
        _ => return Err(TableError::bad_request(format!("groupingTransforms: 열 타입에 맞지 않는 단위 — '{key}'"))),
    };
    Ok(Scalar { expr, kind, child: scalar.child })
}

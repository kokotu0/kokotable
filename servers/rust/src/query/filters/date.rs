use super::*;
fn period(token: &str, day: NaiveDate) -> Option<(NaiveDate, NaiveDate)> {
    let week = day - Duration::days(day.weekday().num_days_from_monday().into());
    let month = day.with_day(1)?;
    let quarter = month.with_month0(month.month0() / 3 * 3)?;
    let year = month.with_month(1)?;
    let tomorrow = day + Duration::days(1);
    Some(match token {
        "today" => (day, tomorrow),
        "yesterday" => (day - Duration::days(1), day),
        "thisWeek" => (week, week + Duration::days(7)),
        "lastWeek" => (week - Duration::days(7), week),
        "thisMonth" => (month, month + Months::new(1)),
        "lastMonth" => (month - Months::new(1), month),
        "thisQuarter" => (quarter, quarter + Months::new(3)),
        "lastQuarter" => (quarter - Months::new(3), quarter),
        "thisYear" => (year, year + Months::new(12)),
        "lastYear" => (year - Months::new(12), year),
        "last7days" => (tomorrow - Duration::days(7), tomorrow),
        "last30days" => (tomorrow - Duration::days(30), tomorrow),
        "last90days" => (tomorrow - Duration::days(90), tomorrow),
        "last12months" => (month - Months::new(11), month + Months::new(1)),
        _ => return None,
    })
}

impl Ctx<'_> {
    pub(super) fn date_condition(&self, scalar: &Scalar, op: &str, value: &Value) -> Result<Expr, FilterError> {
        let fail = |message: String| {
            FilterError::Fatal(TableError::bad_request(format!("날짜 필터 값을 해석할 수 없습니다: {message}")))
        };
        let column = scalar.expr.clone();
        let kind = scalar.kind;
        let bound = |moment: NaiveDateTime| self.time_value(kind, moment);
        // 다음 날 0시 — 9999-12-31 의 다음 날은 없다(SQLite 는 '+10000-01-01' 을 글자로 비교해 0건이 된다). 그땐 None
        let day_after = |moment: NaiveDateTime| {
            Some(moment.date() + Duration::days(1))
                .filter(|day| day.year() <= 9999)
                .map(|day| bound(day.and_time(NaiveTime::MIN)))
        };
        // 그 날 끝까지(포함) — 다음 날이 없으면 값이 있기만 하면 된다
        let through = |column: Expr, moment: NaiveDateTime| match day_after(moment) {
            Some(next) => column.lt(next),
            None => column.is_not_null(),
        };
        // 그 날 다음부터 — 다음 날이 없으면 아무 행도 없다
        let after = |column: Expr, moment: NaiveDateTime| match day_after(moment) {
            Some(next) => column.gte(next),
            None => always_false(),
        };
        let parse = |item: &Value| -> Result<Option<(NaiveDateTime, bool)>, FilterError> {
            match item {
                // null · 빈 글자 경계는 열린 경계
                Value::Null => Ok(None),
                Value::String(text) if text.trim().is_empty() => Ok(None),
                Value::String(text) => parse_datetime(text).map(|m| Some((m, is_date_only(text)))).map_err(fail),
                _ => Err(fail("fromisoformat: argument must be str".into())),
            }
        };
        if op == "inPeriod" {
            let (start, end) =
                period(&py_str(value), self.table.period_date.unwrap_or_else(|| Local::now().date_naive()))
                    .ok_or_else(|| fail(format!("알 수 없는 기간 토큰: {}", py_repr(value))))?;
            return Ok(all_of(vec![
                column.clone().gte(bound(start.and_time(NaiveTime::MIN))),
                column.lt(bound(end.and_time(NaiveTime::MIN))),
            ]));
        }
        if matches!(op, "between" | "betweenInclusive" | "dateBetween") {
            let Value::Array(items) = value else {
                return Err(fail(format!("{op} 는 2원소 배열이 필요합니다 (받은 값: {})", py_type(value))));
            };
            if items.len() != 2 {
                return Err(fail(format!("{op} 는 2원소 배열이 필요합니다 (받은 값: list, 길이 {})", items.len())));
            }
            let (lo, hi) = (parse(&items[0])?, parse(&items[1])?);
            if lo.is_none() && hi.is_none() {
                return Ok(always_true());
            }
            let open = op == "between";
            let mut conditions = Vec::new();
            if let Some((lo, lo_day)) = lo {
                conditions.push(match (open, lo_day) {
                    (false, _) => column.clone().gte(bound(lo)),
                    // 열린 구간 "1/1 초과" 는 그 날을 통째로 뺀다 — 1/2 이상
                    (true, true) => after(column.clone(), lo),
                    (true, false) => column.clone().gt(bound(lo)),
                });
            }
            if let Some((hi, hi_day)) = hi {
                conditions.push(match (open, hi_day) {
                    // 닫힌 구간 "1/31 까지" 는 1/31 을 포함 — 2/1 미만
                    (false, true) => through(column.clone(), hi),
                    (false, false) => column.clone().lte(bound(hi)),
                    (true, _) => column.clone().lt(bound(hi)),
                });
            }
            return Ok(all_of(conditions));
        }
        let Value::String(text) = value else {
            return Err(fail(format!("날짜 글자가 아니다 ({})", py_repr(value))));
        };
        let moment = parse_datetime(text).map_err(fail)?;
        let date_only = is_date_only(text);
        let at = bound(moment);
        Ok(match op {
            "equals" if date_only => all_of(vec![column.clone().gte(at), through(column, moment)]),
            "notEquals" if date_only => any_of(vec![column.clone().lt(at), after(column, moment)]),
            "notEquals" => column.ne(at),
            "lessThan" => column.lt(at),
            "lessThanOrEqualTo" if date_only => through(column, moment),
            "lessThanOrEqualTo" => column.lte(at),
            "greaterThan" if date_only => after(column, moment),
            "greaterThan" => column.gt(at),
            "greaterThanOrEqualTo" => column.gte(at),
            _ => column.eq(at),
        })
    }
}
fn py_type(value: &Value) -> &'static str {
    match value {
        Value::Null => "NoneType",
        Value::Bool(_) => "bool",
        Value::Number(n) if n.is_f64() => "float",
        Value::Number(_) => "int",
        Value::String(_) => "str",
        Value::Array(_) => "list",
        Value::Object(_) => "dict",
    }
}

#[cfg(test)]
mod tests {
    use super::{NaiveDate, period};

    #[test]
    fn relative_periods_use_calendar_boundaries_across_new_year() {
        let date = |year, month, day| NaiveDate::from_ymd_opt(year, month, day).unwrap();
        let now = date(2025, 1, 3);
        assert_eq!(period("lastMonth", now), Some((date(2024, 12, 1), date(2025, 1, 1))));
        assert_eq!(period("thisWeek", now), Some((date(2024, 12, 30), date(2025, 1, 6))));
        assert_eq!(period("last7days", now), Some((date(2024, 12, 28), date(2025, 1, 4))));
    }
}

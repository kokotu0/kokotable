use super::*;
impl Ctx<'_> {
    pub(super) fn number_condition(&self, scalar: &Scalar, op: &str, value: &Value) -> Result<Expr, FilterError> {
        let column = scalar.expr.clone();
        if op == "isEmpty" {
            // 값 `false` 는 "비어 있지 않음" — 텍스트 `empty` 와 같은 방향
            return Ok(if *value == Value::Bool(false) { column.is_not_null() } else { column.is_null() });
        }
        let number = |v: &Value| to_number(v).map_err(FilterError::Invalid);
        let mut single = value;
        if let Value::Array(items) = value {
            if items.len() == 2 && matches!(op, "between" | "betweenInclusive" | "outsideRange") {
                let (lo, hi) = (number(&items[0])?, number(&items[1])?);
                return Ok(match (lo, hi) {
                    // 두 경계가 다 비면 조건 없음 — NULL 행도 남는다
                    (None, None) => always_true(),
                    // 한쪽만이면 열림 · 닫힘 없이 포함 비교, 범위 밖은 그 여집합
                    (Some(lo), None) => {
                        let lo = Self::num_value(&lo);
                        if op == "outsideRange" { column.lt(lo) } else { column.gte(lo) }
                    }
                    (None, Some(hi)) => {
                        let hi = Self::num_value(&hi);
                        if op == "outsideRange" { column.gt(hi) } else { column.lte(hi) }
                    }
                    (Some(lo), Some(hi)) => {
                        let (lo, hi) = (Self::num_value(&lo), Self::num_value(&hi));
                        match op {
                            "between" => all_of(vec![column.clone().gt(lo), column.lt(hi)]),
                            "betweenInclusive" => all_of(vec![column.clone().gte(lo), column.lte(hi)]),
                            _ => any_of(vec![column.clone().lt(lo), column.gt(hi)]),
                        }
                    }
                });
            }
            single = items.first().unwrap_or(&Value::Null);
        }
        let parsed = number(single)?;
        let Some(parsed) = parsed else {
            return Ok(match op {
                "lessThan" | "lessThanOrEqualTo" | "greaterThan" | "greaterThanOrEqualTo" => always_true(),
                "notEquals" => column.is_not_null(),
                _ => column.is_null(),
            });
        };
        let v = Self::num_value(&parsed);
        Ok(match op {
            "notEquals" => column.ne(v),
            "lessThan" => column.lt(v),
            "lessThanOrEqualTo" => column.lte(v),
            "greaterThan" => column.gt(v),
            "greaterThanOrEqualTo" => column.gte(v),
            _ => column.eq(v),
        })
    }
}

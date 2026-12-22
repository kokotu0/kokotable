use super::*;
impl Ctx<'_> {
    pub(super) fn list_condition(&self, scalar: &Scalar, op: &str, value: &Value) -> Result<Expr, FilterError> {
        let column = scalar.expr.clone();
        // 두 칸 between 은 자리로 읽는다 — null · 빈 글자 경계는 열린 경계, 둘 다 비면 조건 없음
        if op == "between"
            && let Value::Array(pair) = value
            && pair.len() == 2
        {
            let mut bounds = Vec::new();
            for (item, lower) in [(&pair[0], true), (&pair[1], false)] {
                if item.as_str() == Some("") {
                    continue;
                }
                if let Some(v) = self.bind(scalar.kind, item).map_err(FilterError::Invalid)? {
                    bounds.push(if lower { column.clone().gte(v) } else { column.clone().lte(v) });
                }
            }
            return Ok(all_of(bounds));
        }
        let mut items: Vec<&Value> = match value {
            Value::Array(items) => items.iter().collect(),
            other => vec![other],
        };
        items.retain(|item| item.as_str() != Some(""));
        let include_empty = items.iter().any(|item| item.as_str() == Some(EMPTY_VALUE));
        items.retain(|item| item.as_str() != Some(EMPTY_VALUE));
        let mut bound = Vec::new();
        for item in &items {
            if let Some(v) = self.bind(scalar.kind, item).map_err(FilterError::Invalid)? {
                bound.push(v);
            }
        }
        let negate = matches!(op, "notIn" | "notInArray");
        let textual = scalar.kind.is_textual();
        let mut conditions = Vec::new();
        if include_empty {
            conditions.push(match (negate, textual) {
                (false, true) => any_of(vec![column.clone().is_null(), column.clone().eq("")]),
                (true, true) => all_of(vec![column.clone().is_not_null(), column.clone().ne("")]),
                (false, false) => column.clone().is_null(),
                (true, false) => column.clone().is_not_null(),
            });
        }
        if !bound.is_empty() {
            conditions.push(if negate { column.is_not_in(bound) } else { column.is_in(bound) });
        }
        if conditions.is_empty() {
            return Ok(always_true());
        }
        Ok(if negate { all_of(conditions) } else { any_of(conditions) })
    }
}

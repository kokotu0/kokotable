use super::*;
impl Ctx<'_> {
    pub(super) fn boolean_condition(&self, scalar: &Scalar, value: &Value) -> Result<Expr, FilterError> {
        let items: Vec<&Value> = match value {
            Value::Array(items) => items.iter().collect(),
            other => vec![other],
        };
        let mut conditions = Vec::new();
        for item in items {
            if item.as_str() == Some(EMPTY_VALUE) {
                conditions.push(scalar.expr.clone().is_null());
            } else {
                let flag = to_bool(item).map_err(FilterError::Invalid)?;
                conditions.push(scalar.expr.clone().eq(self.sql_bool(flag)));
            }
        }
        if conditions.is_empty() {
            return Err(FilterError::Invalid("불리언 필터 값이 비어 있다".into()));
        }
        Ok(any_of(conditions))
    }
}

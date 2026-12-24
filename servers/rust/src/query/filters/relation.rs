use super::*;
use serde::Deserialize;
#[derive(Deserialize)]
struct Condition {
    column: String,
    operator: String,
    value: Value,
}

impl Ctx<'_> {
    pub(super) fn relation_condition(&self, relation: &Relation, op: &str, value: &Value) -> Result<Expr, FilterError> {
        match op {
            "hasChild" => Ok(self.child_exists(relation, None, false)),
            "hasNotChild" => Ok(self.child_exists(relation, None, true)),
            "hasAny" | "hasAll" => self.condition_groups(relation, op, value),
            "linearContains" | "linearExists" | "linearExact" => self.linear(relation, op, value),
            _ => Err(FilterError::Invalid(format!(
                "관계 경로에는 관계 연산자(hasAny/hasAll/hasChild/hasNotChild)만 쓸 수 있다 ({op})"
            ))),
        }
    }

    fn child_condition(&self, relation: &Relation, condition: Condition) -> Result<Expr, FilterError> {
        let path = format!("{}.{}", relation.name, condition.column);
        self.authorize(&path, "columnFilters").map_err(FilterError::Fatal)?;
        let (expr, kind) = self.related_column(&path).ok_or_else(|| {
            FilterError::Invalid(format!("관계 필터 조건의 컬럼을 찾을 수 없습니다: '{}'", condition.column))
        })?;
        let value = &condition.value;
        if value.is_array() || value.is_object() {
            return Err(FilterError::Invalid("관계 필터 조건의 값은 목록이나 객체일 수 없습니다".into()));
        }
        if value.is_null() && condition.operator != "isNull" {
            return Err(FilterError::Invalid("비교 값이 비어 있다".into()));
        }
        reject_size_operator(&path, kind, &condition.operator).map_err(FilterError::Fatal)?;
        // 숫자 칸의 빈 글자는 NULL 이다 — 어느 비교에도 걸리지 않는다
        let bound =
            || Ok(self.bind(kind, value).map_err(FilterError::Invalid)?.map_or_else(|| Expr::cust("NULL"), Expr::val));
        Ok(match condition.operator.as_str() {
            "isNull" if value == true => expr.is_null(),
            "isNull" => expr.is_not_null(),
            "equals" => expr.eq(bound()?),
            "notEquals" => expr.ne(bound()?),
            "greaterThan" => expr.gt(bound()?),
            "lessThan" => expr.lt(bound()?),
            "greaterThanOrEqual" => expr.gte(bound()?),
            "lessThanOrEqual" => expr.lte(bound()?),
            "contains" | "notContains" => {
                // 글자 필터 contains 와 같이 대소문자를 가리지 않는다
                let needle = escape_like(&py_str(value).to_lowercase());
                let condition_expr = like(lower(self.cast_text(expr, kind)), format!("%{needle}%"));
                if condition.operator == "contains" { condition_expr } else { condition_expr.not() }
            }
            op => return Err(FilterError::Invalid(format!("Unsupported operator: {op}"))),
        })
    }

    pub(super) fn condition_groups(&self, relation: &Relation, op: &str, value: &Value) -> Result<Expr, FilterError> {
        // 틀린 모양을 조건 없음으로 읽으면 자식이 있는 모든 행이 나간다
        let requested = value
            .get("groups")
            .and_then(Value::as_array)
            .ok_or_else(|| FilterError::Invalid("관계 필터 값은 groups 목록이 있는 객체여야 합니다".into()))?;
        let mut groups = Vec::new();
        for group in requested {
            let conditions = group.get("conditions").and_then(Value::as_array).ok_or_else(|| {
                FilterError::Invalid("관계 필터 그룹 형식이 올바르지 않습니다 (conditions 목록 필요)".into())
            })?;
            let terms = conditions
                .iter()
                .map(|condition| {
                    // serde 는 목록도 차례대로 칸에 넣는다
                    let read = condition.is_object().then(|| Condition::deserialize(condition).ok()).flatten();
                    let condition = read.ok_or_else(|| {
                        FilterError::Invalid(
                            "관계 필터 조건 형식이 올바르지 않습니다: column · operator · value 가 필요하다".into(),
                        )
                    })?;
                    self.child_condition(relation, condition)
                })
                .collect::<Result<Vec<_>, _>>()?;
            if terms.is_empty() {
                continue;
            }
            groups.push(self.child_exists(relation, Some(all_of(terms)), false));
        }
        Ok(if groups.is_empty() {
            self.child_exists(relation, None, false)
        } else if op == "hasAll" {
            all_of(groups)
        } else {
            any_of(groups)
        })
    }
}

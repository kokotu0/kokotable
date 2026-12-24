use super::*;
use serde::Deserialize;
#[derive(Deserialize)]
struct Groups {
    #[serde(default)]
    groups: Vec<Group>,
}

#[derive(Deserialize)]
struct Group {
    conditions: Vec<Condition>,
}

#[derive(Deserialize)]
struct Condition {
    column: String,
    operator: String,
    #[serde(default)]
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
        let (expr, kind) = self
            .related_column(&path)
            .ok_or_else(|| FilterError::Invalid(format!("허용되지 않은 관계 필터 경로 — '{path}'")))?;
        let value = &condition.value;
        if value.is_array() || value.is_object() {
            return Err(FilterError::Invalid("관계 필터 조건의 값은 목록이나 객체일 수 없습니다".into()));
        }
        let bound = || {
            self.bind(kind, value)
                .map_err(FilterError::Invalid)?
                .ok_or_else(|| FilterError::Invalid("비교 값이 비어 있다".into()))
        };
        Ok(match condition.operator.as_str() {
            "isNull" if value == true => expr.is_null(),
            "isNull" | "isNotNull" => expr.is_not_null(),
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
            op => return Err(FilterError::Invalid(format!("지원하지 않는 관계 필터 연산자: {op}"))),
        })
    }

    pub(super) fn condition_groups(&self, relation: &Relation, op: &str, value: &Value) -> Result<Expr, FilterError> {
        let filter = Groups::deserialize(value).map_err(|err| FilterError::Invalid(err.to_string()))?;
        let mut groups = Vec::new();
        for group in filter.groups {
            if group.conditions.is_empty() {
                continue;
            }
            let terms = group
                .conditions
                .into_iter()
                .map(|condition| self.child_condition(relation, condition))
                .collect::<Result<Vec<_>, _>>()?;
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

use super::*;
use serde::Deserialize;
#[derive(Deserialize)]
struct Linear {
    relation: Option<String>,
    mode: Option<String>,
    terms: Vec<Value>,
    target_fk: Option<String>,
    quantity_field: Option<String>,
    match_all: Option<bool>,
}

struct Term {
    target_idx: i64,
    quantity: Option<i64>,
    quantity_op: Option<String>,
}

const INVALID_TERM: &str = "선형결합 필터의 대상과 수량은 정수여야 한다";

/// 항 하나 — 객체여야 하고 대상 · 수량은 JSON 정수다(글자 "3" · 2.5 는 400).
fn term(value: &Value) -> Result<Term, FilterError> {
    let invalid = || FilterError::Invalid(INVALID_TERM.into());
    let object = value.as_object().ok_or_else(invalid)?;
    let target_idx = object.get("target_idx").and_then(Value::as_i64).ok_or_else(invalid)?;
    let quantity = match object.get("quantity") {
        None | Some(Value::Null) => None,
        Some(quantity) => Some(quantity.as_i64().ok_or_else(invalid)?),
    };
    let quantity_op = object.get("quantity_op").and_then(Value::as_str).map(str::to_string);
    Ok(Term { target_idx, quantity, quantity_op })
}

impl Ctx<'_> {
    pub(super) fn linear(&self, relation: &Relation, op: &str, value: &Value) -> Result<Expr, FilterError> {
        if !value.get("terms").is_some_and(Value::is_array) {
            return Err(FilterError::Invalid("선형결합 필터에는 relation 과 terms 가 필요하다".into()));
        }
        let filter = Linear::deserialize(value).map_err(|err| FilterError::Invalid(err.to_string()))?;
        let terms = filter.terms.iter().map(term).collect::<Result<Vec<_>, _>>()?;
        if terms.is_empty() {
            return Ok(always_true());
        }
        let mode = filter.mode.as_deref().unwrap_or("contains");
        let exists = op == "linearExists" || mode == "exists";
        let exact = !exists && (op == "linearExact" || mode == "exact");
        let target = filter.target_fk.as_deref().unwrap_or("idx");
        let quantity = filter.quantity_field.as_deref().unwrap_or("quantity");
        // 수량 칸은 수량을 보는 항이 있을 때만 묻는다(exists 는 수량을 보지 않는다)
        let uses_quantity = !exists && terms.iter().any(|term| term.quantity.is_some());
        if filter.relation.as_ref().is_some_and(|name| name != &relation.name)
            || !relation.column_type(target).is_some_and(|kind| kind.is_numeric())
            || (uses_quantity && !relation.column_type(quantity).is_some_and(|kind| kind.is_numeric()))
        {
            return Err(FilterError::Invalid("선형결합 필터의 관계 · 대상 · 수량 열을 확인하세요".into()));
        }
        let key = Self::col(&relation.name, target);
        let mut conditions = Vec::new();
        for term in &terms {
            let mut parts = vec![key.clone().eq(term.target_idx)];
            if !exists && let Some(qty) = term.quantity {
                let column = Self::col(&relation.name, quantity);
                let comparison = if exact { "eq" } else { term.quantity_op.as_deref().unwrap_or("gte") };
                parts.push(match comparison {
                    "eq" => column.eq(qty),
                    "gt" => column.gt(qty),
                    "gte" => column.gte(qty),
                    "lt" => column.lt(qty),
                    "lte" => column.lte(qty),
                    _ => return Err(FilterError::Invalid("잘못된 수량 비교 연산자".into())),
                });
            }
            conditions.push(self.child_exists(relation, Some(all_of(parts)), false));
        }
        if exact {
            let extra = key.is_not_in(terms.iter().map(|term| term.target_idx));
            conditions.push(self.child_exists(relation, Some(extra), true));
        }
        Ok(if exact || filter.match_all.unwrap_or(true) { all_of(conditions) } else { any_of(conditions) })
    }
}

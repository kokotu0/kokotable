use super::{Ctx, Target};
use crate::{TableError, TableRequest};
use sea_query::Expr;
pub(super) fn order_terms(ctx: &mut Ctx, request: &TableRequest) -> Result<Vec<(Expr, bool)>, TableError> {
    let mut terms = Vec::new();
    for sort in &request.sorting {
        let key = sort.key.as_ref().filter(|k| !k.is_empty());
        if let Some(key) = key {
            ctx.authorize(key, "sorting.key")?;
        }
        let mut path = sort.id.clone();
        // 여러 열을 보는 칸(`a|b`)의 정렬은 첫 경로 — 그 칸의 대표값이다
        if path.contains('|') {
            path = path.split('|').map(str::trim).find(|p| !p.is_empty()).unwrap_or("").to_string();
        }
        if let Some(key) = key
            && ctx.table.has_attribute(key)
        {
            path = key.clone();
        }
        ctx.authorize(&path, "sorting")?;
        match ctx.resolve(&path) {
            Some(Target::Scalar(scalar)) if scalar.child.is_none() => terms.push((scalar.expr, sort.desc)),
            Some(Target::Scalar(_)) => {
                ctx.invalid.push(format!("정렬 경로 오류 - {path}: 1:N 관계의 열로는 정렬할 수 없다"));
            }
            Some(Target::Relation(_)) => {
                ctx.invalid.push(format!("정렬 경로 오류 - {path}: 관계 컬럼 {path}는 정렬할 수 없습니다."));
            }
            None => ctx.invalid.push(format!("정렬 경로 오류 - {path}: 해석할 수 없다")),
        }
    }
    Ok(terms)
}

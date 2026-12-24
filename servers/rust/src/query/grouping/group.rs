use super::aggregate::{aggregate_expr, is_skipped_aggregation_key, valid_aggregations};
use super::transforms::transform_scalar;
use crate::db::{Dialect, Hint};
use crate::query::{
    Ctx, Scalar, Target,
    builder::{Reader, with_conditions},
    custom,
};
use crate::serialize::hint_for;
use crate::{
    GroupExpansion, GroupNode, GroupingTransform, GroupsResult, TableError, TableRequest, TableResponse,
    TableResponseMeta,
};
use indexmap::IndexMap;
use sea_query::{Alias, Expr, ExprTrait, NullOrdering, Order, Query};
use serde_json::Value;

const RELATION_KEY: &str = "관계 자체로는 그룹할 수 없다 — 관계 대상의 컬럼을 고른다";

pub(crate) struct Level<'a> {
    pub(crate) key: String,
    scalar: Scalar<'a>,
}

pub(crate) struct GroupPlan<'a> {
    pub(crate) levels: Vec<Level<'a>>,
    pub(crate) expansion: GroupExpansion,
    path: Vec<(Level<'a>, Value)>,
}

fn level<'a>(ctx: &Ctx<'a>, request: &TableRequest, key: &str, scalar: Scalar<'a>) -> Result<Level<'a>, TableError> {
    let transform = request.grouping_transforms.as_ref().and_then(|map| map.get(key)).copied();
    let scalar = match transform {
        None => scalar,
        Some(transform) => transform_scalar(ctx.dialect, key, scalar, transform)?,
    };
    Ok(Level { key: key.to_string(), scalar })
}

/// 묶는 단위가 낸 그룹 값의 JSON 꼴인가 — 글자 "2" 처럼 비슷한 값도 받지 않는다(네 백엔드 같은 규칙).
fn path_value_fits(transform: GroupingTransform, value: &Value) -> bool {
    use GroupingTransform::*;
    value.is_null()
        || match transform {
            Range(_) | Range10k | Range100k | Range1m | Range10m | Range100m => value.is_number(),
            Year | YearMonth | YearQuarter => value.is_i64() || value.is_u64(),
            Date | Hour | Minute | Second => value.is_string(),
        }
}

impl<'a> GroupPlan<'a> {
    /// 돌려주는 것: 지금 펼칠 단계(말단 행이면 없음)와 경로 조건.
    pub(crate) fn finish(&self, ctx: &Ctx<'a>) -> (Option<(&str, Scalar<'a>)>, Vec<Expr>) {
        let mut path_conditions = Vec::new();
        for (level, value) in &self.path {
            let scalar = &level.scalar;
            path_conditions.push(if value.is_null() {
                scalar.expr.clone().is_null()
            } else {
                match ctx.bind(scalar.kind, value) {
                    Ok(Some(value)) => scalar.expr.clone().eq(value),
                    // 그 열에 들어갈 수 없는 값의 그룹은 없다
                    _ => Expr::cust("1 = 0"),
                }
            });
        }
        let current =
            self.levels.get(self.expansion.path.len()).map(|level| (level.key.as_str(), level.scalar.clone()));
        (current, path_conditions)
    }
}

pub(crate) fn plan_grouping<'a>(
    ctx: &mut Ctx<'a>,
    request: &TableRequest,
) -> Result<Option<GroupPlan<'a>>, TableError> {
    if request.grouping.is_empty() {
        // 모르는 척하면 그룹 하나를 물은 자리에 모든 행이 나간다
        if request.group_expansion.as_ref().is_some_and(|expansion| !expansion.path.is_empty()) {
            return Err(TableError::bad_request("groupExpansion.path: 묶지 않은 요청에는 펼칠 그룹이 없다"));
        }
        return Ok(None);
    }
    let transforms = request.grouping_transforms.as_ref();
    for key in transforms.into_iter().flat_map(|map| map.keys()) {
        if !request.grouping.contains(key) {
            return Err(TableError::bad_request(format!("groupingTransforms: 묶지 않는 열 — '{key}'")));
        }
    }
    // 묶는 단위가 있으면 그 단위의 값으로 묶고 펼친다 — group_value 도 변환한 값이다
    let mut levels = Vec::new();
    for path in &request.grouping {
        // 그룹 축은 group_value 로 값이 그대로 나간다 — 해석 전에 허용 검사
        ctx.authorize(path, "grouping")?;
        // 1:N 경로는 Node와 같이 400이다. Python만 자식마다 펼쳐 묶는다.
        match ctx.resolve(path) {
            Some(Target::Scalar(scalar)) if scalar.child.is_none() => levels.push(level(ctx, request, path, scalar)?),
            Some(Target::Scalar(_)) => ctx.invalid.push(format!(
                "grouping 경로 오류 - {path}: 1:N 관계의 열로는 묶을 수 없다 — 부모 행이 자식 수만큼 겹친다"
            )),
            Some(Target::Relation(_)) if transforms.is_some_and(|map| map.contains_key(path)) => {
                return Err(TableError::bad_request(format!(
                    "groupingTransforms: 열 타입에 맞지 않는 단위 — '{path}'"
                )));
            }
            _ => ctx.invalid.push(format!("grouping 경로 오류 - {path}: {RELATION_KEY}")),
        }
    }
    if levels.is_empty() {
        return Ok(None);
    }
    let pagination = request.pagination;
    let expansion = request.group_expansion.clone().unwrap_or(GroupExpansion {
        path: Vec::new(),
        offset: pagination.page_index * pagination.page_size,
        limit: pagination.page_size,
    });
    let mut path = Vec::new();
    for item in &expansion.path {
        ctx.authorize(&item.key, "groupExpansion.path")?;
        if item.value.is_array() || item.value.is_object() {
            return Err(TableError::bad_request("groupExpansion.path: 그룹 값은 스칼라여야 한다"));
        }
        if let Some(transform) = transforms.and_then(|map| map.get(&item.key))
            && !path_value_fits(*transform, &item.value)
        {
            return Err(TableError::bad_request(format!(
                "groupExpansion: 묶는 단위에 맞지 않는 경로 값 — '{}'",
                item.key
            )));
        }
        let Some(Target::Scalar(scalar)) = ctx.resolve(&item.key) else {
            // 건너뛰면 펼치지 않은 그룹의 행까지 나간다
            ctx.invalid.push(format!("{}: {RELATION_KEY}", item.key));
            continue;
        };
        if scalar.child.is_some() {
            return Err(TableError::bad_request("groupExpansion.path: 1:N 관계의 열로는 묶을 수 없다"));
        }
        path.push((level(ctx, request, &item.key, scalar)?, item.value.clone()));
    }
    Ok(Some(GroupPlan { levels, expansion, path }))
}

pub(crate) async fn group_nodes(
    db: &mut Reader<'_>,
    ctx: &Ctx<'_>,
    request: &TableRequest,
    expansion: &GroupExpansion,
    (path, scalar): (&str, Scalar<'_>),
    conditions: &[Expr],
) -> Result<TableResponse, TableError> {
    // 그 그룹 열에 정렬이 걸려 있으면 그 방향 — 같은 열이 여럿이면 마지막 것
    let desc = request.sorting.iter().rev().find(|sort| sort.id == path).is_some_and(|sort| sort.desc);

    // 집계 — 그 단계에서 묶은 열 · 기본 키 · soft delete 열은 빼고, 열 종류가 받지 않는 함수 · 모르는 함수는 조용히 뺀다
    let mut aggregates: Vec<(String, String, Expr, Hint)> = Vec::new();
    // 같은 열의 여러 사용자 함수가 그룹마다 한 번 읽은 값 목록을 나눠 쓴다.
    let mut inputs = IndexMap::new();
    let mut agg_ctx = Ctx::new(ctx.table, ctx.dialect);
    agg_ctx.vcs = ctx.vcs.clone();
    for (key, functions) in request.aggregation.iter().flat_map(|map| map.iter()) {
        if key == path || is_skipped_aggregation_key(ctx.table, key) {
            continue;
        }
        let Some(Target::Scalar(target)) = agg_ctx.resolve(key) else { continue };
        for function in functions {
            if let Some(def) = ctx.table.aggregations.get(function) {
                if (def.applies)(target.kind) {
                    let (_, _, mut_fns) = inputs
                        .entry(key)
                        .or_insert_with(|| (target.expr.clone(), hint_for(target.kind), IndexMap::new()));
                    mut_fns.insert(function, def.compute);
                }
                continue;
            }
            if !valid_aggregations(target.kind).contains(&function.as_str()) {
                continue;
            }
            if aggregates.iter().any(|(k, f, _, _)| k == key && f == function) {
                continue;
            }
            let (expr, hint) = aggregate_expr(ctx.dialect, function, target.expr.clone(), target.kind);
            aggregates.push((key.clone(), function.clone(), expr, hint));
        }
    }

    let mut select = with_conditions(ctx.select_from(&[]), conditions);
    select
        .expr_as(scalar.expr.clone(), Alias::new("g"))
        .expr_as(Expr::cust("COUNT(*)"), Alias::new("n"))
        .expr_as(Expr::cust("COUNT(*) OVER ()"), Alias::new("total"));
    let mut hints = vec![hint_for(scalar.kind), Hint::Integer, Hint::Integer];
    for (i, (_, _, expr, hint)) in aggregates.iter().enumerate() {
        select.expr_as(expr.clone(), Alias::new(format!("a{i}")));
        hints.push(*hint);
    }
    // 행 쪽을 읽거나 그룹마다 다시 질의하면 필터·그룹 범위가 달라질 수 있다.
    for (expr, _, _) in inputs.values() {
        let template = match ctx.dialect {
            Dialect::Sqlite => "json_group_array($1)",
            Dialect::Postgres => "CAST(json_agg($1) AS TEXT)",
        };
        select.expr(custom(ctx.dialect, template, [expr.clone()]));
        hints.push(Hint::Text);
    }
    // 묶기 · 정렬은 칸 번호로 — 값을 묶은 식(가상 열)이 SELECT 와 GROUP BY 에서 다른 자리표가 되지 않게
    // 빈 그룹(NULL)은 방향과 상관없이 맨 뒤 — DB 기본에 맡기면 SQLite 와 PostgreSQL 이 다르다
    select
        .add_group_by([Expr::cust("1")])
        .order_by_expr_with_nulls(Expr::cust("1"), if desc { Order::Desc } else { Order::Asc }, NullOrdering::Last)
        .limit(expansion.limit)
        .offset(expansion.offset);
    let rows = db.fetch(&select, &hints).await?;

    let total = match rows.first() {
        Some(row) => row[2].as_i64().unwrap_or(0),
        None => {
            let mut groups = with_conditions(ctx.select_from(&[]), conditions);
            groups.expr(scalar.expr.clone()).add_group_by([Expr::cust("1")]);
            let mut outer = Query::select();
            outer.expr(Expr::cust("COUNT(*)")).from_subquery(groups, Alias::new("groups"));
            db.fetch(&outer, &[Hint::Integer]).await?.first().and_then(|row| row[0].as_i64()).unwrap_or(0)
        }
    };

    let nodes = rows
        .into_iter()
        .map(|row| {
            let mut node_aggregates: IndexMap<String, IndexMap<String, Value>> = IndexMap::new();
            for (i, (key, function, _, _)) in aggregates.iter().enumerate() {
                node_aggregates.entry(key.clone()).or_default().insert(function.clone(), row[3 + i].clone());
            }
            for (i, (key, (_, hint, functions))) in inputs.iter().enumerate() {
                let raw = &row[3 + aggregates.len() + i];
                let mut values: Vec<Value> = serde_json::from_str(raw.as_str().unwrap_or_default())
                    .map_err(|err| TableError::internal("그룹 집계 값 오류", err))?;
                for value in &mut values {
                    *value = crate::db::shape(value.take(), *hint);
                }
                let column = node_aggregates.entry((*key).clone()).or_default();
                for (name, compute) in functions {
                    column.insert((*name).clone(), compute(&values));
                }
            }
            // 화면은 값이 있는 첫 함수를 기본 칩으로 쓴다. SQL 열 순서에 따라 사용자 집계가 뒤로 밀리지 않게 한다.
            if !inputs.is_empty()
                && let Some(spec) = &request.aggregation
            {
                for (column, values) in &mut node_aggregates {
                    let order = &spec[column];
                    values.sort_by_cached_key(|name, _| order.iter().position(|id| id == name));
                }
            }
            Ok(GroupNode {
                group_key: path.to_string(),
                group_value: row[0].clone(),
                count: row[1].as_i64().unwrap_or(0),
                aggregates: node_aggregates,
            })
        })
        .collect::<Result<Vec<_>, TableError>>()?;
    Ok(TableResponse {
        success: true,
        message: "Success".into(),
        data: Vec::new(),
        meta: TableResponseMeta { total_count: total, ..Default::default() },
        groups: Some(GroupsResult { headers: None, nodes: Some(nodes) }),
    })
}

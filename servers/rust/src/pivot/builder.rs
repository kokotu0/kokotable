//! `run_pivot` — 소스 필터를 지난 행을 축으로 묶어 long 꼴 칸(facts)으로 낸다.
//!
//! 뜻은 Python `PivotBuilder.execute_long` 과 같다 — 값은 늘 실수(없으면 0), 축 값의 정수 꼴 실수는 정수로.

use indexmap::{IndexMap, IndexSet};
use sea_query::{Alias, Expr, ExprTrait, NullOrdering, Order, Query};
use serde::Deserialize;
use serde_json::Value;

use super::transforms::{dimension_label, transform_expr, transform_fits};
use super::types::{
    AggFunc, ColumnSpec, ColumnTransform, DimensionMeta, DimensionValue, Fact, INVALID_SPEC, PivotLongResult,
    PivotSpec, SortDirection, ValueMeta, value_needs,
};
use crate::db::{Db, Dialect, Hint};
use crate::errors::TableError;
use crate::limits::{MAX_OFFSET, MAX_PIVOT_CELLS, enforce_pivot_limits, enforce_source_limits};
use crate::query::builder::source_conditions;
use crate::query::filters::common::py_str;
use crate::query::{Ctx, Target, custom};
use crate::serialize::hint_for;
use crate::table::{ColumnType, Table};
use crate::{DimensionAttributes, SourceRequest, TableQueryOptions};
use std::collections::HashMap;

const NUMBER_AGGS: [AggFunc; 6] =
    [AggFunc::Sum, AggFunc::Count, AggFunc::Avg, AggFunc::Min, AggFunc::Max, AggFunc::CountDistinct];
const OTHER_AGGS: [AggFunc; 2] = [AggFunc::Count, AggFunc::CountDistinct];

struct Page {
    axis: usize,
    size: u64,
    offset: u64,
}

fn validate_spec(spec: &PivotSpec) -> Result<Option<Page>, TableError> {
    if spec.values.is_empty() {
        return Err(TableError::bad_request(INVALID_SPEC));
    }
    if let Some(grouping) = &spec.row_grouping {
        #[derive(Default, Deserialize)]
        #[serde(default)]
        struct RowGrouping {
            enabled: bool,
            group_columns: Vec<String>,
            #[serde(rename = "expanded")]
            _expanded: bool,
            #[serde(rename = "aggregations")]
            _aggregations: std::collections::HashMap<String, AggFunc>,
        }
        if !grouping.is_object() {
            return Err(TableError::bad_request(INVALID_SPEC));
        }
        let options = RowGrouping::deserialize(grouping).map_err(|_| TableError::bad_request(INVALID_SPEC))?;
        if options.enabled {
            for name in options.group_columns {
                if !spec.axes.0.iter().any(|column| column.source == name) {
                    return Err(TableError::bad_request(format!("spec: group_column '{name}' 이 axes[0] 에 없습니다")));
                }
            }
        }
    }
    if let Some(sort) = &spec.sort {
        if !spec.values.iter().any(|v| v.source == sort.value) {
            return Err(TableError::bad_request(format!("spec: sort.value '{}' 이 values 에 없습니다", sort.value)));
        }
        if let Some(column) = &sort.column {
            let names: Vec<String> = spec.axes.1.iter().map(ColumnSpec::result_name).collect();
            let mut unknown: Vec<&String> = column.keys().filter(|k| !names.contains(k)).collect();
            unknown.sort();
            if !unknown.is_empty() {
                let shown: Vec<String> = unknown.iter().map(|k| format!("'{k}'")).collect();
                return Err(TableError::bad_request(format!(
                    "spec: sort.column 의 [{}] 이 axes[1] 에 없습니다",
                    shown.join(", ")
                )));
            }
            if column.values().any(|value| value.is_array() || value.is_object()) {
                return Err(TableError::bad_request("spec: sort.column 의 값은 목록이나 객체일 수 없다"));
            }
        }
    }
    let Some(paging) = &spec.group_pagination else { return Ok(None) };
    #[derive(serde::Deserialize)]
    struct Options {
        #[serde(default)]
        enabled: bool,
        #[serde(default = "first")]
        page: u64,
        #[serde(default = "ten")]
        page_size: u64,
        group_column: Option<String>,
    }
    fn first() -> u64 {
        1
    }
    fn ten() -> u64 {
        10
    }
    let options = Options::deserialize(paging).map_err(|_| TableError::bad_request(INVALID_SPEC))?;
    let size = options.page_size;
    if options.page == 0 || !(1..=100).contains(&size) {
        return Err(TableError::bad_request(INVALID_SPEC));
    }
    if !options.enabled {
        return Ok(None);
    }
    let axis =
        match options.group_column.filter(|s| !s.is_empty()) {
            Some(name) => spec.axes.0.iter().position(|column| column.source == name).ok_or_else(|| {
                TableError::bad_request(format!("spec: group_column '{name}' 이 axes[0] 에 없습니다"))
            })?,
            None if spec.axes.0.is_empty() => return Ok(None),
            None => 0,
        };
    let offset = (options.page - 1)
        .checked_mul(size)
        .filter(|n| *n <= MAX_OFFSET)
        .ok_or_else(|| TableError::bad_request(INVALID_SPEC))?;
    Ok(Some(Page { axis, size, offset }))
}

fn match_key(ctx: &Ctx<'_>, dim: &(Expr, ColumnType), value: &Value) -> Result<Expr, TableError> {
    match ctx.bind(dim.1, value).map_err(TableError::bad_request)? {
        None => Ok(dim.0.clone().is_null()),
        Some(bound) => Ok(dim.0.clone().eq(bound)),
    }
}

fn available_aggs(kind: ColumnType) -> &'static [AggFunc] {
    if kind.is_numeric() { &NUMBER_AGGS } else { &OTHER_AGGS }
}

fn agg_expr(dialect: Dialect, agg: AggFunc, expr: Expr) -> Expr {
    let pg = dialect == Dialect::Postgres;
    match agg {
        AggFunc::Sum if pg => custom(dialect, "CAST(COALESCE(SUM($1), 0) AS DOUBLE PRECISION)", [expr]),
        AggFunc::Sum => custom(dialect, "COALESCE(SUM($1), 0)", [expr]),
        AggFunc::Count => custom(dialect, "COUNT($1)", [expr]),
        // 평균은 자르지 않는다 — 클라이언트 모드 · Python · Node 와 같은 값
        AggFunc::Avg if pg => custom(dialect, "CAST(COALESCE(AVG($1), 0) AS DOUBLE PRECISION)", [expr]),
        AggFunc::Avg => custom(dialect, "COALESCE(CAST(AVG($1) AS REAL), 0)", [expr]),
        AggFunc::Min if pg => custom(dialect, "CAST(MIN($1) AS DOUBLE PRECISION)", [expr]),
        AggFunc::Min => custom(dialect, "MIN($1)", [expr]),
        AggFunc::Max if pg => custom(dialect, "CAST(MAX($1) AS DOUBLE PRECISION)", [expr]),
        AggFunc::Max => custom(dialect, "MAX($1)", [expr]),
        AggFunc::CountDistinct => custom(dialect, "COUNT(DISTINCT $1)", [expr]),
    }
}

/// 응답에 더 실을 수 있는 줄 수. 다 받기 전에 끊는다 — 값이 수만 가지인 축에 소계를 겹치면 줄이 원본의 수십 배가 된다.
struct RowsLeft {
    max: usize,
    left: usize,
}

impl RowsLeft {
    fn new(max: usize) -> Self {
        Self { max, left: max }
    }

    async fn fetch(
        &mut self,
        db: &Db,
        select: &mut sea_query::SelectStatement,
        hints: &[Hint],
    ) -> Result<Vec<Vec<Value>>, TableError> {
        let rows = db.fetch(select.limit(self.left as u64 + 1), hints).await?;
        if rows.len() > self.left {
            return Err(TableError::bad_request(format!(
                "pivot: 결과가 너무 크다 (최대 {}줄). 필터로 줄이거나 행이나 열의 단계를 줄이세요",
                self.max
            )));
        }
        self.left -= rows.len();
        Ok(rows)
    }
}

/// 피벗 하나를 푼다 — `request` 는 소스 필터(`SourceRequest`), 없으면 모든 행.
pub async fn run_pivot(
    db: &Db,
    table: &Table,
    spec: &PivotSpec,
    request: Option<&SourceRequest>,
) -> Result<PivotLongResult, TableError> {
    TableQueryOptions::default().run_pivot(db, table, spec, request).await
}

impl TableQueryOptions {
    /// 목록과 같은 시각 경계로 소스 필터를 적용한다.
    pub async fn run_pivot(
        self,
        db: &Db,
        table: &Table,
        spec: &PivotSpec,
        request: Option<&SourceRequest>,
    ) -> Result<PivotLongResult, TableError> {
        let mut ctx = Ctx::new(table, db.dialect());
        ctx.sqlite_datetime_micros = self.sqlite_datetime_micros;
        execute(db, ctx, spec, request).await
    }

    /// 집계가 끝난 뒤 앱이 허용한 표시 속성을 붙여 JSON 응답을 만든다.
    /// `load(원본 열, 변환, 이번 쪽의 고유 값)`은 값별 속성 맵을 돌려준다. 별도 조회 권한은 앱이 확인한다.
    /// 요청이 만든 가상 열과 결과 이름이 겹친 축은 조회하지 않는다.
    pub async fn run_pivot_with_attributes(
        self,
        db: &Db,
        table: &Table,
        spec: &PivotSpec,
        request: Option<&SourceRequest>,
        mut load: impl AsyncFnMut(
            &str,
            ColumnTransform,
            &[Value],
        ) -> Result<HashMap<Value, DimensionAttributes>, TableError>,
    ) -> Result<Value, TableError> {
        let result = self.run_pivot(db, table, spec, request).await?;
        let mut wire = serde_json::to_value(&result).map_err(|e| TableError::internal("피벗 응답 변환 오류", e))?;
        drop(result.facts);
        let columns = spec.axes.0.iter().chain(&spec.axes.1);
        for (i, (column, dim)) in columns.zip(&result.dimensions).enumerate() {
            if dim.values.is_empty()
                || request.is_some_and(|r| r.virtual_columns.contains_key(&column.source))
                || result.dimensions.iter().filter(|d| d.source == dim.source).count() != 1
            {
                continue;
            }
            let keys: Vec<_> = dim.values.iter().map(|v| v.raw.clone()).collect();
            let mut attributes = load(&column.source, column.transform, &keys).await?;
            for (j, key) in keys.iter().enumerate() {
                if let Some(fields) = attributes.remove(key) {
                    if fields.values().any(|v| v.is_array() || v.is_object()) {
                        return Err(TableError::internal(
                            "피벗 표시 속성 오류",
                            "attributes 값은 JSON 스칼라여야 합니다",
                        ));
                    }
                    wire["dimensions"][i]["values"][j]["attributes"] = Value::Object(fields);
                }
            }
        }
        Ok(wire)
    }
}

async fn execute(
    db: &Db,
    mut ctx: Ctx<'_>,
    spec: &PivotSpec,
    request: Option<&SourceRequest>,
) -> Result<PivotLongResult, TableError> {
    let table = ctx.table;
    enforce_pivot_limits(spec)?;
    let page = validate_spec(spec)?;
    let source = request.cloned().unwrap_or_default();
    enforce_source_limits(table, &source)?;
    let conditions = source_conditions(&mut ctx, &source, None)?;
    ctx.reject_invalid()?;

    // 스펙도 클라이언트가 보낸다 — 축 · 값 · HAVING · 정렬 기준은 표와 같은 허용 검사를 지난다
    let mut paths: Vec<String> = spec.axes.0.iter().chain(spec.axes.1.iter()).map(|c| c.source.clone()).collect();
    paths.extend(spec.values.iter().map(|v| v.source.clone()));
    let mut authorized = paths.clone();
    authorized.extend(spec.having.iter().map(|h| h.source.clone()));
    if let Some(sort) = &spec.sort {
        authorized.push(sort.value.clone());
    }
    paths.sort();
    paths.dedup();
    authorized.sort();
    authorized.dedup();
    for path in &authorized {
        ctx.authorize(path, "pivot")?;
    }
    let mut resolved: IndexMap<String, (Expr, ColumnType)> = IndexMap::new();
    let mut missing: Vec<String> = Vec::new();
    for path in &paths {
        match ctx.resolve(path) {
            Some(Target::Scalar(scalar)) if scalar.child.is_none() => {
                resolved.insert(path.clone(), (scalar.expr, scalar.kind));
            }
            _ => missing.push(path.clone()),
        }
    }
    if !missing.is_empty() {
        let shown: Vec<String> = missing.iter().map(|m| format!("'{m}'")).collect();
        return Err(TableError::bad_request(format!("피벗 스펙이 없는 컬럼을 참조합니다: [{}]", shown.join(", "))));
    }

    let specs: Vec<&ColumnSpec> = spec.axes.0.iter().chain(spec.axes.1.iter()).collect();
    let mut select = ctx.select_from(&[]);
    for condition in &conditions {
        select.and_where(condition.clone());
    }
    let mut dims = Vec::new();
    let mut hints = Vec::new();
    for (i, column) in specs.iter().enumerate() {
        let (expr, kind) = resolved[&column.source].clone();
        if !transform_fits(column.transform, kind) {
            return Err(TableError::bad_request(format!(
                "pivot: '{}' 에는 {} 변환을 쓸 수 없다",
                column.source,
                column.transform.as_str()
            )));
        }
        let (expr, hint) = transform_expr(ctx.dialect, column.transform, expr);
        dims.push((
            expr.clone(),
            match hint {
                Some(Hint::Integer) => ColumnType::Integer,
                Some(Hint::Date) => ColumnType::Date,
                _ => kind,
            },
        ));
        select.expr_as(expr, Alias::new(format!("d{i}")));
        // 정수 꼴 실수는 원시값과 레이블에서 모두 정수로 쓴다.
        hints.push(hint.unwrap_or_else(|| if kind.is_numeric() { Hint::Integer } else { hint_for(kind) }));
    }
    // 같은 열을 값으로 여러 번 주면 한 번만 고른다 — 이름과 자리는 첫 선언을 따르고 집계는 합친다
    let mut values: Vec<(&super::types::ValueSpec, IndexSet<AggFunc>)> = Vec::new();
    for (source, need) in value_needs(&spec.values, &spec.having, spec.sort.as_ref()) {
        let value = need.first;
        let allowed = available_aggs(resolved[source].1);
        let mut aggs: IndexSet<AggFunc> = IndexSet::new();
        if need.every {
            aggs.extend(allowed);
        }
        aggs.extend(need.aggs);
        if let Some(bad) = aggs.iter().find(|agg| !allowed.contains(agg)) {
            return Err(TableError::bad_request(format!(
                "pivot: '{}' 에는 {} 집계를 쓸 수 없다",
                value.source,
                bad.as_str()
            )));
        }
        values.push((value, aggs));
    }
    let mut value_keys = Vec::new();
    let mut value_exprs = Vec::new();
    for (value, aggs) in &values {
        let expr = resolved[&value.source].0.clone();
        for agg in aggs {
            let index = value_keys.len();
            let aggregate = agg_expr(ctx.dialect, *agg, expr.clone());
            select.expr_as(aggregate.clone(), Alias::new(format!("v{index}")));
            value_exprs.push(aggregate);
            value_keys.push(format!("{}@@{}", value.source, agg.as_str()));
            hints.push(Hint::Float);
        }
    }
    if let Some(sort) = &spec.sort
        && !available_aggs(resolved[&sort.value].1).contains(&sort.agg)
    {
        return Err(TableError::bad_request(format!(
            "pivot: '{}' 에는 {} 집계를 쓸 수 없다",
            sort.value,
            sort.agg.as_str()
        )));
    }
    // 쪽을 나누지 않아도 만든다 — 정렬 열의 값이 틀리면 늘 400
    let mut sort_metric = None;
    if let Some(sort) = &spec.sort {
        let mut source = resolved[&sort.value].0.clone();
        let mut chosen = Expr::cust("1");
        // 열 좌표가 지정되면 그 칸에 들어갈 행만 정렬 지표에 포함한다.
        for (name, raw) in sort.column.iter().flatten() {
            let index = specs
                .iter()
                .rposition(|c| c.result_name() == *name)
                .ok_or_else(|| TableError::bad_request(INVALID_SPEC))?;
            let only = |matched, value| custom(ctx.dialect, "CASE WHEN $1 THEN $2 ELSE NULL END", [matched, value]);
            let matched = match_key(&ctx, &dims[index], raw)?;
            chosen = only(matched.clone(), chosen);
            source = only(matched, source);
        }
        let order = if sort.direction == SortDirection::Asc { Order::Asc } else { Order::Desc };
        let present = if sort.agg == AggFunc::Avg { source.clone() } else { chosen };
        let metric = agg_expr(ctx.dialect, sort.agg, source);
        // 고른 열에 칸이 없는 행과 값이 모두 NULL 인 평균은 0 이 아니라 NULL 이다 — 쪽을 나누든 아니든 맨 뒤에 선다
        sort_metric = Some((custom(ctx.dialect, "CASE WHEN COUNT($1) > 0 THEN $2 END", [present, metric]), order));
    }
    let mut total_row_groups = None;
    let mut ranks = None;
    let mut page_condition: Option<Expr> = None;
    if let Some(page) = page {
        let group = &dims[page.axis];
        let mut keys = ctx.select_from(&[]);
        for condition in &conditions {
            keys.and_where(condition.clone());
        }
        keys.expr(group.0.clone()).add_group_by([Expr::cust("1")]);
        let mut count = Query::select();
        count.expr(Expr::cust("COUNT(*)")).from_subquery(keys.clone(), Alias::new("groups"));
        total_row_groups = db.fetch(&count, &[Hint::Integer]).await?.first().and_then(|row| row[0].as_i64());
        if let Some((metric, order)) = &sort_metric {
            keys.order_by_expr_with_nulls(metric.clone(), order.clone(), NullOrdering::Last);
        }
        keys.order_by_expr_with_nulls(Expr::cust("1"), Order::Asc, NullOrdering::Last)
            .limit(page.size)
            .offset(page.offset);
        let mut rank = IndexMap::new();
        let mut condition = sea_query::Condition::any();
        for row in db.fetch(&keys, &[hints[page.axis]]).await? {
            condition = condition.add(match_key(&ctx, group, &row[0])?);
            rank.insert(row[0].clone(), rank.len());
        }
        let cut = if rank.is_empty() { Expr::cust("1 = 0") } else { Expr::from(condition) };
        select.and_where(cut.clone());
        page_condition = Some(cut);
        ranks = Some((page.axis, rank));
    }
    // 합계에는 HAVING으로 숨긴 칸도 들어가므로 long 응답은 해당 칸을 보존한다.
    if !specs.is_empty() {
        select.add_group_by((1..=specs.len()).map(|i| Expr::cust(i.to_string())));
    }
    for i in 1..=specs.len() {
        select.order_by_expr_with_nulls(Expr::cust(i.to_string()), Order::Asc, NullOrdering::Last);
    }
    let mut left = RowsLeft::new(MAX_PIVOT_CELLS / hints.len());
    let rows = left.fetch(db, &mut select, &hints).await?;

    let names: Vec<String> = specs.iter().map(|c| c.result_name()).collect();
    // 결과 한 줄 → Fact. 앞 칸은 `kept` 축 값, 뒤 칸은 값(없거나 수가 아니면 0)
    let to_fact = |row: Vec<Value>, kept: &[usize], rolled_up: Vec<String>| {
        let dim_values = kept.iter().enumerate().map(|(i, &d)| (names[d].clone(), row[i].clone())).collect();
        let values = value_keys
            .iter()
            .enumerate()
            .map(|(i, key)| {
                let number = row[kept.len() + i].as_f64().filter(|f| f.is_finite()).unwrap_or(0.0);
                (key.clone(), number)
            })
            .collect();
        Fact { dim_values, values, rolled_up }
    };
    let all: Vec<usize> = (0..specs.len()).collect();
    let mut facts: Vec<Fact> = rows.into_iter().map(|row| to_fact(row, &all, Vec::new())).collect();
    if let (Some(sort), Some((metric, _))) = (&spec.sort, &sort_metric)
        && !spec.axes.0.is_empty()
        && !facts.is_empty()
    {
        // 행 축 앞 `depth` 단계만 묶어 원본에서 다시 센 정렬 지표. 줄 수는 이미 상한을 지난 말단 칸보다 많을 수 없다
        let measure = async |depth: usize| -> Result<RowMetrics, TableError> {
            let mut query = ctx.select_from(&[]);
            for condition in conditions.iter().chain(page_condition.iter()) {
                query.and_where(condition.clone());
            }
            for (i, dim) in dims[..depth].iter().enumerate() {
                query.expr_as(dim.0.clone(), Alias::new(format!("d{i}")));
            }
            query.expr_as(metric.clone(), Alias::new("m"));
            query.add_group_by((1..=depth).map(|i| Expr::cust(i.to_string())));
            let mut query_hints = hints[..depth].to_vec();
            query_hints.push(Hint::Float);
            let rows = db.fetch(&query, &query_hints).await?;
            Ok(rows.iter().filter_map(|row| Some((row[..depth].to_vec(), row[depth].as_f64()?))).collect())
        };
        // 합과 건수는 칸을 더하면 행의 값이다. 나머지는 더할 수 없다 — 평균 50 인 칸 둘을 더하면 평균 80 인 행을 앞선다
        let exact = if matches!(sort.agg, AggFunc::Sum | AggFunc::Count) {
            None
        } else {
            let depth = spec.axes.0.len();
            // 쪽을 나누면 첫 단계의 순서는 쪽을 고른 SQL 이 정했다
            let groups = if ranks.is_some() { RowMetrics::new() } else { measure(1).await? };
            Some((if depth == 1 { groups.clone() } else { measure(depth).await? }, groups))
        };
        sort_facts(&mut facts, spec, sort, ranks.as_ref(), exact);
    }

    // 소계 · 총계 꼭짓점 — 같은 소스 · 같은 쪽 조건으로 축 앞부분만 다시 묶는다(HAVING 은 화면이 말단 행에만 건다)
    let mut rolled: Vec<Fact> = Vec::new();
    if spec.subtotals && !facts.is_empty() {
        let n_rows = spec.axes.0.len();
        for (r, c) in vertices(n_rows, spec.axes.1.len()) {
            let kept: Vec<usize> = (0..r).chain(n_rows..n_rows + c).collect();
            let folded: Vec<String> = all.iter().filter(|d| !kept.contains(d)).map(|&d| names[d].clone()).collect();
            let mut vertex = ctx.select_from(&[]);
            for condition in conditions.iter().chain(page_condition.iter()) {
                vertex.and_where(condition.clone());
            }
            let mut vertex_hints = Vec::new();
            for (i, &d) in kept.iter().enumerate() {
                vertex.expr_as(dims[d].0.clone(), Alias::new(format!("d{i}")));
                vertex_hints.push(hints[d]);
            }
            for (i, aggregate) in value_exprs.iter().enumerate() {
                vertex.expr_as(aggregate.clone(), Alias::new(format!("v{i}")));
                vertex_hints.push(Hint::Float);
            }
            if !kept.is_empty() {
                vertex.add_group_by((1..=kept.len()).map(|i| Expr::cust(i.to_string())));
            }
            for i in 1..=kept.len() {
                vertex.order_by_expr_with_nulls(Expr::cust(i.to_string()), Order::Asc, NullOrdering::Last);
            }
            for row in left.fetch(db, &mut vertex, &vertex_hints).await? {
                rolled.push(to_fact(row, &kept, folded.clone()));
            }
        }
    }

    let dimensions = specs
        .iter()
        .zip(names.iter())
        .map(|(column, name)| {
            let seen: IndexSet<&Value> =
                facts.iter().map(|fact| fact.dim_values.get(name).unwrap_or(&Value::Null)).collect();
            DimensionMeta {
                source: name.clone(),
                transform: column.transform,
                label: column.alias.clone().filter(|s| !s.is_empty()).unwrap_or_else(|| column.source.clone()),
                kind: resolved[&column.source].1.as_str().into(),
                values: seen
                    .into_iter()
                    .map(|raw| DimensionValue { label: dimension_label(column.transform, raw), raw: raw.clone() })
                    .collect(),
            }
        })
        .collect();
    let values_meta = values
        .iter()
        .map(|(value, aggs)| ValueMeta {
            source: value.source.clone(),
            label: value.alias.clone().filter(|s| !s.is_empty()).unwrap_or_else(|| value.source.clone()),
            available_aggs: aggs.iter().copied().collect(),
        })
        .collect();

    let mut total = ctx.select_from(&[]);
    for condition in &conditions {
        total.and_where(condition.clone());
    }
    total.expr(Expr::cust("COUNT(*)"));
    let total_source_rows = db.fetch(&total, &[Hint::Integer]).await?.first().and_then(|row| row[0].as_i64());

    facts.extend(rolled);
    Ok(PivotLongResult { dimensions, values_meta, facts, total_source_rows, total_row_groups })
}

/// 소계 꼭짓점 (행 앞 r 단계, 열 앞 c 단계) — 큰 것부터, 맨 아래 칸 (R, C) 는 뺀다. 네 백엔드가 같은 차례다.
fn vertices(n_rows: usize, n_cols: usize) -> Vec<(usize, usize)> {
    (0..=n_rows)
        .rev()
        .flat_map(|r| (0..=n_cols).rev().map(move |c| (r, c)))
        .filter(|&v| v != (n_rows, n_cols))
        .collect()
}

/// 행 축 값들 → 정렬 지표. 값이 없는 행은 싣지 않는다.
type RowMetrics = IndexMap<Vec<Value>, f64>;

/// 정렬 기준으로 칸을 세운다 — 쪽을 나누면 SQL의 그룹 순위, 아니면 첫 행 축의 합을 우선한다.
/// `exact` 는 원본에서 다시 센 (행, 첫 행 축)의 지표다. 없으면 칸을 더한다.
/// 프론트는 facts 의 등장 순서로 행을 세우므로 여기 순서가 곧 화면 순서다.
fn sort_facts(
    facts: &mut [Fact],
    spec: &PivotSpec,
    sort: &super::types::PivotSortSpec,
    ranks: Option<&(usize, IndexMap<Value, usize>)>,
    exact: Option<(RowMetrics, RowMetrics)>,
) {
    let row_names: Vec<String> = spec.axes.0.iter().map(ColumnSpec::result_name).collect();
    let col_names: Vec<String> = spec.axes.1.iter().map(ColumnSpec::result_name).collect();
    let value_key = format!("{}@@{}", sort.value, sort.agg.as_str());
    let wanted: Vec<_> = sort.column.iter().flat_map(|map| map.iter()).filter(|(k, _)| col_names.contains(k)).collect();
    // 축 값은 표시 문자열로 바꾸지 않는다. SQL NULL과 실제 문자열 "None"은 별도 그룹이다.
    let dim = |fact: &Fact, name: &str| fact.dim_values.get(name).cloned().unwrap_or(Value::Null);
    let row_key = |fact: &Fact| row_names.iter().map(|n| dim(fact, n)).collect::<Vec<_>>();
    let (metric, totals) = exact.unwrap_or_else(|| {
        let mut metric = RowMetrics::new();
        for fact in facts.iter() {
            if wanted.iter().all(|(k, v)| {
                let raw = fact.dim_values.get(*k).unwrap_or(&Value::Null);
                raw == *v || (!raw.is_null() && !v.is_null() && py_str(raw) == py_str(v))
            }) {
                *metric.entry(row_key(fact)).or_insert(0.0) += fact.values.get(&value_key).copied().unwrap_or(0.0);
            }
        }
        // 각 행의 지표가 완성된 뒤 같은 순서로 더해야 실수 합산 순서가 유지된다.
        let mut totals = RowMetrics::new();
        if ranks.is_none() {
            for (row, value) in &metric {
                *totals.entry(row[..1].to_vec()).or_default() += value;
            }
        }
        (metric, totals)
    });
    let sign = if sort.direction == SortDirection::Desc { -1.0 } else { 1.0 };
    // 지표가 같은 갈래는 쪽을 고르는 SQL 처럼 축 값 차례다(facts 는 그 차례로 온다). 말단 행의 값으로 섞지 않는다
    let ties: IndexSet<Value> =
        if ranks.is_none() { facts.iter().map(|fact| dim(fact, &row_names[0])).collect() } else { IndexSet::new() };
    let key = |fact: &Fact| {
        let row = row_key(fact);
        let group = match ranks {
            Some((axis, rank)) => rank.get(&fact.dim_values[&row_names[*axis]]).copied().unwrap_or(rank.len()) as f64,
            None => totals.get(&row[..1]).map(|value| sign * value).unwrap_or(f64::INFINITY),
        };
        let own = metric.get(&row).copied();
        (group, ties.get_index_of(&row[0]), own.is_none(), sign * own.unwrap_or(0.0))
    };
    facts.sort_by(|a, b| key(a).partial_cmp(&key(b)).unwrap_or(std::cmp::Ordering::Equal));
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[tokio::test]
    async fn rows_are_counted_across_queries_and_cut_off() {
        let pool = sqlx::sqlite::SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await.unwrap();
        sqlx::query("CREATE TABLE t AS SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3")
            .execute(&pool)
            .await
            .unwrap();
        let db = Db::Sqlite(pool);
        let mut select = Query::select().expr(Expr::cust("n")).from(Alias::new("t")).to_owned();
        let mut left = RowsLeft::new(5);
        assert_eq!(left.fetch(&db, &mut select, &[Hint::Integer]).await.unwrap().len(), 3);
        let error = left.fetch(&db, &mut select, &[Hint::Integer]).await.unwrap_err();
        assert!(error.to_string().contains("최대 5줄"), "{error}");
    }

    #[test]
    fn nested_rows_keep_ties_and_missing_metrics_when_sorting_by_one_column() {
        let spec: PivotSpec = serde_json::from_value(json!({
            "axes": [[{"source":"region"}, {"source":"name"}], [{"source":"status"}]],
            "values": [{"source":"amount", "agg":"SUM"}],
            "sort": {"value":"amount", "direction":"desc", "column":{"status":"완료"}}
        }))
        .unwrap();
        let cell = |region: Option<&str>, name: &str, status: &str, amount: f64| -> Fact {
            serde_json::from_value(json!({
                "dim_values": {"region":region, "name":name, "status":status},
                "values": {"amount@@SUM":amount}
            }))
            .unwrap()
        };
        let mut facts = vec![
            cell(None, "a", "완료", 7.0),
            cell(Some("서울"), "b", "대기", 90.0),
            cell(Some("서울"), "c", "완료", 4.0),
            cell(Some("서울"), "d", "완료", 4.0),
            cell(Some("부산"), "e", "대기", 100.0),
        ];
        sort_facts(&mut facts, &spec, spec.sort.as_ref().unwrap(), None, None);
        let names: Vec<_> = facts.iter().map(|f| f.dim_values["name"].as_str().unwrap()).collect();
        assert_eq!(names, ["c", "d", "b", "a", "e"]);
    }
}

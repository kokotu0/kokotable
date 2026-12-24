//! `run_table_request` — 표 요청 하나를 풀어 실행한다(목록 · 그룹 노드 · 그룹 말단 행).
//!
//! 차례는 Python 서버와 같다: 가상 열 → 집계 키 검사 → 전역 검색 → 열 필터 → 단계별 필터 → 묶기 → 정렬 → 쪽.
//! 오류 문구와 어느 오류가 먼저인지도 같게 둔다 — 프론트가 문구를 그대로 보여 준다.

use super::{
    Ctx,
    grouping::{
        aggregate::is_skipped_aggregation_key,
        group::{group_nodes, plan_grouping},
    },
    pagination::page_bounds,
    sorting::order_terms,
};
use crate::db::{Db, Dialect, Hint};
use crate::limits::enforce_limits;
use crate::serialize::fetch_rows;
use crate::{SourceRequest, Table, TableError, TableRequest, TableResponse, TableResponseMeta};
use sea_query::{Expr, PostgresQueryBuilder, SelectStatement, SqliteQueryBuilder};
use serde_json::Value;
/// 가상 열 등록 · 전역 검색 · 열 필터까지 — 표 요청과 피벗 소스가 함께 쓰는 앞부분.
pub(crate) fn source_conditions(
    ctx: &mut Ctx,
    source: &SourceRequest,
    check_aggregation: Option<&TableRequest>,
) -> Result<Vec<Expr>, TableError> {
    ctx.register_virtual_columns(source)?;
    if let Some(request) = check_aggregation {
        // 집계 키도 클라이언트 경로다 — 기본 키 · soft delete 열은 원래 건너뛰는 키라 묻지 않는다
        for key in request.aggregation.iter().flat_map(|map| map.keys()) {
            if !is_skipped_aggregation_key(ctx.table, key) {
                ctx.authorize(key, "aggregation")?;
                // 빼고 답하면 합계가 없는 까닭을 알 수 없다 — 관계를 지나는 집계는 아직 하지 않는다
                if key.contains('.') || ctx.table.find_relation(key).is_some() {
                    return Err(TableError::bad_request(format!("집계할 수 없는 열 — '{key}'")));
                }
            }
        }
    }
    let mut base = ctx.server_conditions();
    if !source.global_filter.is_empty()
        && let Some(condition) = ctx.global_condition(&source.global_filter, source.global_filter_fields.as_deref())?
    {
        base.push(condition);
    }
    ctx.apply_column_filters(source, &mut base)?;
    Ok(base)
}

pub(crate) fn with_conditions(mut select: SelectStatement, conditions: &[Expr]) -> SelectStatement {
    // 한 번에 반씩 묶어 건다 — and_where 를 조건마다 부르면 SQL 을 쓸 때 조건 수만큼 깊어진다
    if !conditions.is_empty() {
        select.and_where(super::filters::common::balanced(conditions.to_vec(), true));
    }
    select
}

pub(crate) struct Reader<'a> {
    db: &'a Db,
    sql: Option<Vec<String>>,
}

impl Reader<'_> {
    pub(crate) async fn fetch(
        &mut self,
        statement: &SelectStatement,
        hints: &[Hint],
    ) -> Result<Vec<Vec<Value>>, TableError> {
        let rows = self.db.fetch(statement, hints).await?;
        if let Some(sql) = &mut self.sql {
            sql.push(match self.db.dialect() {
                Dialect::Sqlite => statement.to_string(SqliteQueryBuilder),
                Dialect::Postgres => statement.to_string(PostgresQueryBuilder),
            });
        }
        Ok(rows)
    }
}

async fn count(db: &mut Reader<'_>, ctx: &Ctx<'_>, conditions: &[Expr]) -> Result<i64, TableError> {
    let mut select = with_conditions(ctx.select_from(&[]), conditions);
    select.expr(Expr::cust("COUNT(*)"));
    let rows = db.fetch(&select, &[Hint::Integer]).await?;
    Ok(rows.first().and_then(|row| row[0].as_i64()).unwrap_or(0))
}

/// 표 요청 하나를 푼다 — 웹 틀과 상관없는 본체.
///
/// 틀린 요청은 `TableError { status: 400, detail }`, DB 오류는 500 이다.
pub async fn run_table_request(db: &Db, table: &Table, request: &TableRequest) -> Result<TableResponse, TableError> {
    execute(&mut Reader { db, sql: None }, Ctx::new(table, db.dialect()), request).await
}

/// 실행한 SELECT 만 SeaQuery 로 값을 채워 보여 준다. 요청 값과 DB 구조가 드러나므로 공개 서버에는 쓰지 않는다.
pub async fn run_table_request_with_sql(
    db: &Db,
    table: &Table,
    request: &TableRequest,
) -> Result<(TableResponse, Vec<String>), TableError> {
    TableQueryOptions::default().run_with_sql(db, table, request).await
}

#[derive(Debug, Clone, Copy, Default)]
pub struct TableQueryOptions {
    /// SQLite DATETIME 이 소수점 아래 여섯 자리까지 저장된 경우에만 비교 값에도 붙인다.
    pub sqlite_datetime_micros: bool,
}

impl TableQueryOptions {
    /// [`run_table_request_with_sql`] 에 표의 저장 형식을 지정한다.
    pub async fn run_with_sql(
        self,
        db: &Db,
        table: &Table,
        request: &TableRequest,
    ) -> Result<(TableResponse, Vec<String>), TableError> {
        let mut reader = Reader { db, sql: Some(Vec::new()) };
        let mut ctx = Ctx::new(table, db.dialect());
        ctx.sqlite_datetime_micros = self.sqlite_datetime_micros;
        let response = execute(&mut reader, ctx, request).await?;
        Ok((response, reader.sql.unwrap()))
    }
}

async fn execute(db: &mut Reader<'_>, mut ctx: Ctx<'_>, request: &TableRequest) -> Result<TableResponse, TableError> {
    let table = ctx.table;
    enforce_limits(table, request)?;
    let base = source_conditions(&mut ctx, &request.source, Some(request))?;
    let grouping = plan_grouping(&mut ctx, request)?;

    if let Some(plan) = &grouping
        && plan.expansion.path.len() < plan.levels.len()
    {
        ctx.reject_invalid()?;
        let (current, path_conditions) = plan.finish(&ctx);
        let mut conditions = base;
        conditions.extend(path_conditions);
        let current = current.expect("펼칠 단계가 남아 있다");
        let mut response = group_nodes(db, &ctx, request, &plan.expansion, current, &conditions).await?;
        response.meta.global_filter_fields = ctx.global_filter_fields.clone();
        return Ok(response);
    }

    let mut order = order_terms(&mut ctx, request)?;
    ctx.reject_invalid()?;
    let mut conditions = base;

    if let Some(plan) = &grouping {
        conditions.extend(plan.finish(&ctx).1);
    }
    // 기본 키를 보조 정렬로 두어 동점의 쪽 경계를 고정한다.
    order.push((ctx.root(&table.primary_key), true));
    let (offset, limit) = page_bounds(request.pagination, grouping.as_ref().map(|plan| &plan.expansion));
    let total = count(db, &ctx, &conditions).await?;
    let data =
        if limit == Some(0) { Vec::new() } else { fetch_rows(db, &ctx, &conditions, &order, offset, limit).await? };
    Ok(TableResponse {
        success: true,
        message: "Success".into(),
        data,
        meta: TableResponseMeta {
            total_count: total,
            global_filter_fields: ctx.global_filter_fields.clone(),
            ..Default::default()
        },
        groups: None,
    })
}

use crate::{SourceRequest, Table, TableError, TableRequest};
use serde_json::Value;
/// 쪽 위치 상한 — 드라이버 정수 범위를 넘는 OFFSET 이 500 이 되지 않게.
const MAX_OFFSET: u64 = 1 << 53;
/// 항목 수 상한 — 네 백엔드 같은 값. 조건이 끝없이 늘어 SQL 이 커지는 것을 요청에서 막는다.
const MAX_COLUMN_FILTERS: usize = 100;
const MAX_SORTING: usize = 20;
const MAX_GROUPING: usize = 10;
const MAX_RELATION_GROUPS: usize = 20;
const MAX_RELATION_CONDITIONS: usize = 50;

fn too_many(place: &str, count: usize, max: usize) -> Result<(), TableError> {
    if count > max {
        Err(reject(format!("{place}: 항목이 너무 많다 ({count}개, 최대 {max})")))
    } else {
        Ok(())
    }
}

fn no_nul(place: &str, text: &str) -> Result<(), TableError> {
    // PostgreSQL 글자에는 NUL 을 담을 수 없다 — 드라이버 500 이 되기 전에 막는다
    if text.contains('\0') {
        Err(reject(format!("{place}: 문자열에 NUL 문자를 넣을 수 없다")))
    } else {
        Ok(())
    }
}

fn reject(detail: String) -> TableError {
    TableError::bad_request(detail)
}

fn check_value(value: &Value, table: &Table, place: &str, depth: usize) -> Result<(), TableError> {
    let limits = table.limits;
    if depth > 8 {
        return Err(reject(format!("{place}: 필터 값이 너무 깊게 중첩돼 있다")));
    }
    match value {
        Value::String(text) if text.chars().count() > limits.max_text_length => Err(reject(format!(
            "{place}: 문자열이 너무 길다 ({}자, 최대 {})",
            text.chars().count(),
            limits.max_text_length
        ))),
        Value::String(text) => no_nul(place, text),
        Value::Array(items) => {
            if items.len() > limits.max_in_list {
                return Err(reject(format!(
                    "{place}: 값 목록이 너무 길다 ({}개, 최대 {})",
                    items.len(),
                    limits.max_in_list
                )));
            }
            items.iter().try_for_each(|item| check_value(item, table, place, depth + 1))
        }
        Value::Object(map) => {
            if map.len() > limits.max_in_list {
                return Err(reject(format!(
                    "{place}: 값이 너무 크다 ({}개 키, 최대 {})",
                    map.len(),
                    limits.max_in_list
                )));
            }
            map.values().try_for_each(|item| check_value(item, table, place, depth + 1))
        }
        _ => Ok(()),
    }
}

/// 요청 크기 상한 — 넘으면 400(드라이버의 500 이 아니라).
pub(crate) fn enforce_source_limits(table: &Table, source: &SourceRequest) -> Result<(), TableError> {
    let limits = table.limits;
    let global = source.global_filter.chars().count();
    if global > limits.max_text_length {
        return Err(reject(format!("globalFilter 가 너무 길다 ({global}자, 최대 {})", limits.max_text_length)));
    }
    no_nul("globalFilter", &source.global_filter)?;
    too_many("columnFilters", source.column_filters.len(), MAX_COLUMN_FILTERS)?;
    for stage in &source.filter_stages {
        too_many("filterStages", stage.column_filters.len(), MAX_COLUMN_FILTERS)?;
    }
    crate::request::validate_operators(source.column_filter_fns.values().chain(&source.global_filter_fns))
        .map_err(TableError::bad_request)?;
    crate::request::validate_stages(&source.filter_stages).map_err(|detail| {
        if detail == crate::request::INVALID_OPERATOR {
            TableError::bad_request(detail)
        } else {
            TableError::unprocessable(detail)
        }
    })?;
    let staged = source.filter_stages.iter().flat_map(|stage| &stage.column_filters);
    for filter in source.column_filters.iter().chain(staged) {
        let id: String = filter.id.chars().take(60).collect();
        let place = format!("columnFilters[{id}]");
        // 관계 조건(`{groups: [{conditions: [...]}]}`)은 그룹 수와 그룹마다의 조건 수를 따로 센다
        if let Some(groups) = filter.value.get("groups").and_then(Value::as_array) {
            too_many(&place, groups.len(), MAX_RELATION_GROUPS)?;
            for group in groups {
                let conditions = group.get("conditions").and_then(Value::as_array).map_or(0, Vec::len);
                too_many(&place, conditions, MAX_RELATION_CONDITIONS)?;
            }
        }
        check_value(&filter.value, table, &place, 0)?;
    }
    for (alias, def) in &source.virtual_columns {
        let alias: String = alias.chars().take(60).collect();
        no_nul(&format!("virtualColumns[{alias}]"), &def.expr)?;
        if def.expr.chars().count() > limits.max_text_length {
            return Err(reject(format!(
                "virtualColumns[{alias}]: 수식이 너무 길다 (최대 {}자)",
                limits.max_text_length
            )));
        }
    }
    Ok(())
}

pub(crate) fn enforce_limits(table: &Table, request: &TableRequest) -> Result<(), TableError> {
    let limits = table.limits;
    let pagination = request.pagination;
    if let Some(max) = limits.max_page_size
        && pagination.page_size > max
    {
        return Err(reject(format!("pageSize 가 너무 크다 ({}, 최대 {max})", pagination.page_size)));
    }
    if pagination.page_index.saturating_mul(pagination.page_size) > MAX_OFFSET {
        return Err(reject("페이지 위치(pageIndex × pageSize)가 너무 크다".into()));
    }
    too_many("sorting", request.sorting.len(), MAX_SORTING)?;
    too_many("grouping", request.grouping.len(), MAX_GROUPING)?;
    if let Some(expansion) = &request.group_expansion {
        if let Some(cap) = limits.max_group_expansion_limit.or(limits.max_page_size)
            && expansion.limit > cap
        {
            return Err(reject(format!("groupExpansion.limit 이 너무 크다 ({}, 최대 {cap})", expansion.limit)));
        }
        if expansion.offset > MAX_OFFSET || expansion.limit > MAX_OFFSET {
            return Err(reject("groupExpansion 의 offset/limit 이 너무 크다".into()));
        }
    }
    enforce_source_limits(table, &request.source)
}

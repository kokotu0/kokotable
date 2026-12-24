use crate::{PivotSpec, SourceRequest, Table, TableError, TableRequest};
use serde_json::Value;
/// 쪽 위치 상한 — 드라이버 정수 범위를 넘는 OFFSET 이 500 이 되지 않게.
pub(crate) const MAX_OFFSET: u64 = 1 << 53;
/// 항목 수 상한 — 네 백엔드 같은 값. 조건이 끝없이 늘어 SQL 이 커지는 것을 요청에서 막는다.
const MAX_COLUMN_FILTERS: usize = 100;
const MAX_SORTING: usize = 20;
const MAX_GROUPING: usize = 10;
const MAX_RELATION_GROUPS: usize = 20;
const MAX_RELATION_CONDITIONS: usize = 50;
const MAX_LINEAR_TERMS: usize = 100;
/// 요청 하나가 그리고(AND)로 거는 `EXISTS` 수 — PostgreSQL 은 이것을 모두 조인으로 펴서, 50개면 행이 몇 없어도
/// 계획을 세우는 데만 십수 초가 걸린다.
const MAX_RELATION_LOOKUPS: usize = 30;
/// 요청 하나의 필터 목록 길이를 모두 더한 상한 — SQLite 는 SQL 하나에 변수 32,766개까지 받는다.
const MAX_FILTER_VALUES: usize = 30_000;
const MAX_FILTER_ID_COLUMNS: usize = 20;
const MAX_VIRTUAL_COLUMNS: usize = 100;
const MAX_PIVOT_AXIS_COLUMNS: usize = 20;
const MAX_PIVOT_VALUE_COLUMNS: usize = 20;
const MAX_PIVOT_AGGS: usize = 6;
const MAX_PIVOT_SUBTOTALS: usize = 35;
/// 피벗 응답의 칸 수 상한 — 소계까지 더한 줄 수 × (행 · 열 단계 + 값마다의 집계).
pub(crate) const MAX_PIVOT_CELLS: usize = 5_000_000;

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

/// 값 안의 목록 · 글자 길이. 목록 길이의 합을 돌려준다.
fn check_value(value: &Value, table: &Table, place: &str, depth: usize) -> Result<usize, TableError> {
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
        Value::String(text) => no_nul(place, text).map(|()| 0),
        Value::Array(items) => {
            if items.len() > limits.max_in_list {
                return Err(reject(format!(
                    "{place}: 값 목록이 너무 길다 ({}개, 최대 {})",
                    items.len(),
                    limits.max_in_list
                )));
            }
            items.iter().try_fold(items.len(), |sum, item| Ok(sum + check_value(item, table, place, depth + 1)?))
        }
        Value::Object(map) => {
            if map.len() > limits.max_in_list {
                return Err(reject(format!(
                    "{place}: 값이 너무 크다 ({}개 키, 최대 {})",
                    map.len(),
                    limits.max_in_list
                )));
            }
            map.values().try_fold(0, |sum, item| Ok(sum + check_value(item, table, place, depth + 1)?))
        }
        _ => Ok(0),
    }
}

fn list_len(value: &Value, key: &str) -> usize {
    value.get(key).and_then(Value::as_array).map_or(0, Vec::len)
}

/// 이 필터가 그리고(AND)로 거는 `EXISTS` 수 — `a|b` 와 hasAny 의 그룹, 하나만 맞아도 되는 항목은 또는(OR)이라
/// 조인으로 펴지지 않는다.
fn relation_lookups(id: &str, op: &str, value: &Value) -> usize {
    if !op.starts_with("has") && !op.starts_with("linear") && (!id.contains('.') || id.contains('|')) {
        return 0;
    }
    // 필터가 고르는 순서 그대로 — linearExists 는 저장된 값에 mode "exact" 가 남아 있어도 이긴다
    let mode = value.get("mode").and_then(Value::as_str).unwrap_or_default();
    let exact = op != "linearExists" && mode != "exists" && (op == "linearExact" || mode == "exact");
    let any_term = !exact && value.get("match_all") == Some(&Value::Bool(false));
    1 + if op == "hasAll" {
        list_len(value, "groups")
    } else if any_term {
        0
    } else {
        list_len(value, "terms")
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
    too_many("virtualColumns", source.virtual_columns.len(), MAX_VIRTUAL_COLUMNS)?;
    crate::request::validate_operators(source.column_filter_fns.values().chain(&source.global_filter_fns))
        .map_err(TableError::bad_request)?;
    crate::request::validate_stages(&source.filter_stages).map_err(|detail| {
        if detail == crate::request::INVALID_OPERATOR {
            TableError::bad_request(detail)
        } else {
            TableError::unprocessable(detail)
        }
    })?;
    let base = source.column_filters.iter().map(|filter| (filter, &source.column_filter_fns));
    let staged = source
        .filter_stages
        .iter()
        .flat_map(|stage| stage.column_filters.iter().map(|filter| (filter, &stage.column_filter_fns)));
    let (mut lookups, mut values) = (0, 0);
    for (filter, operators) in base.chain(staged) {
        let id: String = filter.id.chars().take(60).collect();
        let place = format!("columnFilters[{id}]");
        let columns = filter.id.split('|').count();
        too_many(&place, columns, MAX_FILTER_ID_COLUMNS)?;
        // 관계 조건(`{groups: [{conditions: [...]}]}`)은 그룹 수와 그룹마다의 조건 수를 따로 센다
        if let Some(groups) = filter.value.get("groups").and_then(Value::as_array) {
            too_many(&place, groups.len(), MAX_RELATION_GROUPS)?;
            for group in groups {
                too_many(&place, list_len(group, "conditions"), MAX_RELATION_CONDITIONS)?;
            }
        }
        too_many(&place, list_len(&filter.value, "terms"), MAX_LINEAR_TERMS)?;
        lookups += relation_lookups(&filter.id, operators.get(&filter.id).map_or("", String::as_str), &filter.value);
        // 여러 열을 함께 보면 같은 목록이 열마다 SQL 에 실린다
        values += check_value(&filter.value, table, &place, 0)? * columns;
        too_many("columnFilters 의 목록 값", values, MAX_FILTER_VALUES.max(limits.max_in_list))?;
    }
    too_many("columnFilters 의 연결된 행 조건", lookups, MAX_RELATION_LOOKUPS)?;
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

/// 피벗 스펙의 크기 상한 — 소계는 단계 조합마다 조건에 맞는 행 전체를 다시 묶는다.
pub(crate) fn enforce_pivot_limits(spec: &PivotSpec) -> Result<(), TableError> {
    let (rows, columns) = (spec.axes.0.len(), spec.axes.1.len());
    too_many("spec.axes[0]", rows, MAX_PIVOT_AXIS_COLUMNS)?;
    too_many("spec.axes[1]", columns, MAX_PIVOT_AXIS_COLUMNS)?;
    // 같은 열은 한 번만 집계하므로 열로 센다
    let sources: std::collections::HashSet<&str> = spec.values.iter().map(|value| value.source.as_str()).collect();
    too_many("spec.values", sources.len(), MAX_PIVOT_VALUE_COLUMNS)?;
    for (i, value) in spec.values.iter().enumerate() {
        too_many(&format!("spec.values[{i}].aggs"), value.aggs.as_ref().map_or(0, Vec::len), MAX_PIVOT_AGGS)?;
    }
    let combinations = (rows + 1) * (columns + 1) - 1;
    if spec.subtotals && combinations > MAX_PIVOT_SUBTOTALS {
        return Err(reject(format!(
            "spec.subtotals: 소계 조합이 너무 많다 ({combinations}개, 최대 {MAX_PIVOT_SUBTOTALS}). 행이나 열의 단계를 줄이세요"
        )));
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
        too_many("groupExpansion.path", expansion.path.len(), MAX_GROUPING)?;
        for item in &expansion.path {
            no_nul("groupExpansion", item.value.as_str().unwrap_or_default())?;
        }
    }
    enforce_source_limits(table, &request.source)
}

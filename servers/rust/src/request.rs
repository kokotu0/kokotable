//! 요청 · 응답 모양 — `contract/table-request.schema.json` 과 tests/conformance/README.md 'HTTP 약속'.
//!
//! 이 타입으로 읽으면 모르는 키는 버려진다(`flatten` 과 `deny_unknown_fields` 는 함께 쓸 수 없다). JSON 본문을 받는 라우트는
//! 읽기 전에 `axum::validate_keys` 로 막는다 — 새 조건을 모르는 서버가 말없이 무시하면 걸렀다고 믿고 다른 행을 본다.

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// 프론트 `PAGE_SIZE_ALL` — 이 값 이상이면 쪽을 자르지 않는다.
pub const PAGE_SIZE_ALL: u64 = 999_999;

// JSON Schema의 integer는 소수점이나 지수로 표기한 정수도 허용한다.
pub(crate) fn nonnegative_integer(value: &Value) -> Result<u64, &'static str> {
    if let Some(n) = value.as_u64() {
        return Ok(n);
    }
    match value.as_f64() {
        Some(n) if n.fract() == 0.0 && n < 0.0 => Err("must be >= 0"),
        Some(n) if n.fract() == 0.0 && n < u64::MAX as f64 => Ok(n as u64),
        _ => Err("must be integer"),
    }
}

pub(crate) fn read_integer<'de, D: serde::Deserializer<'de>>(d: D) -> Result<u64, D::Error> {
    nonnegative_integer(&Value::deserialize(d)?).map_err(serde::de::Error::custom)
}

/// 열 필터 하나. `value` 의 모양은 연산자마다 다르다(글자 · 숫자 · 배열 · `true` …).
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct ColumnFilter {
    pub id: String,
    /// 계약에서 필수다 — 빠지면 422(Python 과 같다). `null` 은 값 없음으로 받는다
    pub value: Value,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Pagination {
    #[serde(default, deserialize_with = "read_integer")]
    pub page_index: u64,
    #[serde(default = "default_page_size", deserialize_with = "read_integer")]
    pub page_size: u64,
}

fn default_page_size() -> u64 {
    10
}

impl Default for Pagination {
    fn default() -> Self {
        Self { page_index: 0, page_size: default_page_size() }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct Sorting {
    pub id: String,
    #[serde(default)]
    pub desc: bool,
    /// 가상 칸의 실제 정렬 대상 — 표 선언에 있는 열일 때만 쓴다
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct GroupPathItem {
    pub key: String,
    #[serde(default)]
    pub value: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct GroupExpansion {
    #[serde(default)]
    pub path: Vec<GroupPathItem>,
    #[serde(default, deserialize_with = "read_integer")]
    pub offset: u64,
    #[serde(default = "default_group_limit", deserialize_with = "read_integer")]
    pub limit: u64,
}

fn default_group_limit() -> u64 {
    250
}

impl Default for GroupExpansion {
    fn default() -> Self {
        Self { path: Vec::new(), offset: 0, limit: default_group_limit() }
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum VirtualColumnType {
    #[default]
    Number,
    String,
    Boolean,
}

/// 가상 열 — `{amount} * 2` 같은 사칙연산이나 `[{order_no}]{name}` 같은 글자 틀.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct VirtualColumnDef {
    pub expr: String,
    #[serde(default, rename = "type")]
    pub kind: VirtualColumnType,
}

/// 같은 단계의 조건은 모두 앞 단계가 남긴 행에서 계산한다.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FilterStage {
    #[serde(default, deserialize_with = "column_operators")]
    pub column_filter_fns: IndexMap<String, String>,
    #[serde(deserialize_with = "stage_columns")]
    pub column_filters: Vec<ColumnFilter>,
}

// 기존 열 필터만 value 생략을 허용한다.
fn stage_columns<'de, D: serde::Deserializer<'de>>(input: D) -> Result<Vec<ColumnFilter>, D::Error> {
    #[derive(Deserialize)]
    #[serde(deny_unknown_fields)]
    struct Entry {
        id: String,
        value: Value,
    }
    let entries = Vec::<Entry>::deserialize(input)?;
    Ok(entries.into_iter().map(|entry| ColumnFilter { id: entry.id, value: entry.value }).collect())
}

fn filter_stages<'de, D: serde::Deserializer<'de>>(input: D) -> Result<Vec<FilterStage>, D::Error> {
    let stages = Vec::<FilterStage>::deserialize(input)?;
    if stages.is_empty() {
        return Err(serde::de::Error::custom("filterStages 는 비울 수 없습니다"));
    }
    validate_stages(&stages).map_err(serde::de::Error::custom)?;
    Ok(stages)
}

pub(crate) const INVALID_STAGE_IDS: &str = "filterStages: 같은 단계에 빈 열 ID나 중복된 열 ID가 있다";

pub const INVALID_OPERATOR: &str = "지원하지 않는 필터 연산자입니다";

pub(crate) fn validate_operators<'a>(operators: impl IntoIterator<Item = &'a String>) -> Result<(), &'static str> {
    use crate::query::filters::common::{DATE_OPERATORS, LIST_OPERATORS, NUMBER_OPERATORS, TEXT_OPERATORS};
    for op in operators.into_iter().map(String::as_str) {
        if !TEXT_OPERATORS.contains(&op)
            && !NUMBER_OPERATORS.contains(&op)
            && !DATE_OPERATORS.contains(&op)
            && !LIST_OPERATORS.contains(&op)
            && !matches!(
                op,
                "hasAny"
                    | "hasAll"
                    | "hasChild"
                    | "hasNotChild"
                    | "linearExact"
                    | "linearContains"
                    | "linearExists"
                    | "auto"
                    | "custom"
            )
        {
            return Err(INVALID_OPERATOR);
        }
    }
    Ok(())
}

fn column_operators<'de, D: serde::Deserializer<'de>>(input: D) -> Result<IndexMap<String, String>, D::Error> {
    let operators =
        IndexMap::<String, String>::deserialize(input).map_err(|_| serde::de::Error::custom(INVALID_OPERATOR))?;
    validate_operators(operators.values()).map_err(serde::de::Error::custom)?;
    Ok(operators)
}

pub(crate) fn validate_stages(stages: &[FilterStage]) -> Result<(), &'static str> {
    if stages.len() > 8 {
        return Err("filterStages 는 최대 8단계입니다");
    }
    for stage in stages {
        let mut ids = std::collections::HashSet::new();
        if stage.column_filters.is_empty()
            || stage.column_filters.iter().any(|f| f.id.trim().is_empty() || !ids.insert(&f.id))
        {
            return Err(INVALID_STAGE_IDS);
        }
        validate_operators(stage.column_filter_fns.values())?;
    }
    Ok(())
}

/// **어떤 행을 볼 것인가** — 표로 그리든 피벗으로 접든 같은 부분.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SourceRequest {
    #[serde(default, deserialize_with = "column_operators")]
    pub column_filter_fns: IndexMap<String, String>,
    #[serde(default)]
    pub column_filters: Vec<ColumnFilter>,
    #[serde(default)]
    pub global_filter: String,
    #[serde(default, deserialize_with = "filter_stages", skip_serializing_if = "Vec::is_empty")]
    pub filter_stages: Vec<FilterStage>,
    /// 전역 검색은 표 선언의 칸을 늘 공백을 지운 부분 일치로 찾는다 — 받기만 한다
    #[serde(default, rename = "globalfilterFns", skip_serializing_if = "Option::is_none")]
    pub global_filter_fns: Option<String>,
    /// 전역 검색 대상 열 — 프론트가 검색어가 있을 때만 싣는다. 표의 `global_search` 와 겹치는 것만 본다
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub global_filter_fields: Option<Vec<String>>,
    #[serde(default)]
    pub virtual_columns: IndexMap<String, VirtualColumnDef>,
}

/// 그룹 묶는 단위 — 날짜는 날짜 · 연월 · 연분기 · 연도(시각은 시 · 분 · 초도), 숫자는 단위 구간 · 직접 정한 구간 (query/grouping/transforms.rs)
///
/// 선 위에서는 글자 하나다: `range:<N>` 은 `^range:[1-9][0-9]{0,12}$` 이다.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(try_from = "String", into = "String")]
pub enum GroupingTransform {
    Date,
    YearMonth,
    YearQuarter,
    Year,
    /// 시각 열만 — `'YYYY-MM-DD HH'` · `'YYYY-MM-DD HH:MM'` · `'YYYY-MM-DD HH:MM:SS'` 글자
    Hour,
    Minute,
    Second,
    Range10k,
    Range100k,
    Range1m,
    Range10m,
    Range100m,
    /// `range:<N>` — 직접 정한 단위 구간
    Range(i64),
}

impl TryFrom<String> for GroupingTransform {
    type Error = String;

    fn try_from(text: String) -> Result<Self, String> {
        // 앞에 0 · 부호 · 공백이 없는 십진수만 — 스키마의 정규식과 같다
        let digits = |s: &str, max: usize| {
            (!s.is_empty() && s.len() <= max && !s.starts_with('0') && s.bytes().all(|b| b.is_ascii_digit()))
                .then(|| s.parse::<i64>().ok())
                .flatten()
        };
        Ok(match text.as_str() {
            "date" => Self::Date,
            "year_month" => Self::YearMonth,
            "year_quarter" => Self::YearQuarter,
            "year" => Self::Year,
            "hour" => Self::Hour,
            "minute" => Self::Minute,
            "second" => Self::Second,
            "range_10k" => Self::Range10k,
            "range_100k" => Self::Range100k,
            "range_1m" => Self::Range1m,
            "range_10m" => Self::Range10m,
            "range_100m" => Self::Range100m,
            _ => match text.strip_prefix("range:").and_then(|n| digits(n, 13)) {
                Some(n) => Self::Range(n),
                _ => return Err(format!("groupingTransforms: 지원하지 않는 묶는 단위 `{text}`")),
            },
        })
    }
}

impl From<GroupingTransform> for String {
    fn from(transform: GroupingTransform) -> Self {
        use GroupingTransform::*;
        match transform {
            Date => "date".into(),
            YearMonth => "year_month".into(),
            YearQuarter => "year_quarter".into(),
            Year => "year".into(),
            Hour => "hour".into(),
            Minute => "minute".into(),
            Second => "second".into(),
            Range10k => "range_10k".into(),
            Range100k => "range_100k".into(),
            Range1m => "range_1m".into(),
            Range10m => "range_10m".into(),
            Range100m => "range_100m".into(),
            Range(n) => format!("range:{n}"),
        }
    }
}

/// 소스 + **표로 어떻게 그릴 것인가**(쪽 · 정렬 · 묶기 · 집계).
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TableRequest {
    #[serde(flatten)]
    pub source: SourceRequest,
    #[serde(default)]
    pub pagination: Pagination,
    #[serde(default)]
    pub sorting: Vec<Sorting>,
    #[serde(default)]
    pub grouping: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group_expansion: Option<GroupExpansion>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub aggregation: Option<IndexMap<String, Vec<String>>>,
    /// 묶는 단위: `{"ordered_at": "year_month", "amount": "range_100k"}` — 키는 grouping 에 있는 열
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub grouping_transforms: Option<IndexMap<String, GroupingTransform>>,
}

impl From<SourceRequest> for TableRequest {
    fn from(source: SourceRequest) -> Self {
        Self { source, ..Default::default() }
    }
}

// ── 응답 ──────────────────────────────

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct TableResponseMeta {
    pub total_count: i64,
    #[serde(default)]
    pub failed_count: i64,
    #[serde(default)]
    pub success_count: i64,
    /// 요청이 `globalFilterFields` 를 보냈을 때 전역 검색이 실제로 본 칸
    #[serde(default, rename = "globalFilterFields", skip_serializing_if = "Option::is_none")]
    pub global_filter_fields: Option<Vec<String>>,
}

/// `groupExpansion` 한 단계의 그룹 노드.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct GroupNode {
    pub group_key: String,
    pub group_value: Value,
    pub count: i64,
    /// 열 → 함수 → 값. 그 단계에서 묶은 열은 싣지 않는다
    #[serde(default)]
    pub aggregates: IndexMap<String, IndexMap<String, Value>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct GroupsResult {
    /// 옛 다단 머리 모드 — 이 엔진은 만들지 않는다(Python 응답과 같은 모양을 지키려고 칸만 둔다)
    pub headers: Option<Vec<Value>>,
    pub nodes: Option<Vec<GroupNode>>,
}

/// `POST {base}/{table}/query` 의 응답.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct TableResponse {
    pub success: bool,
    pub message: String,
    pub data: Vec<Map<String, Value>>,
    pub meta: TableResponseMeta,
    pub groups: Option<GroupsResult>,
}

#[cfg(test)]
mod tests {
    use super::GroupingTransform;

    #[test]
    fn 묶는_단위_글자() {
        let parse = |s: &str| serde_json::from_value::<GroupingTransform>(serde_json::json!(s)).ok();
        assert_eq!(parse("range:2000"), Some(GroupingTransform::Range(2000)));
        assert_eq!(parse("range:9999999999999"), Some(GroupingTransform::Range(9_999_999_999_999)));
        for bad in [
            "range:0",
            "range:012",
            "range:10000000000000",
            "range:-5",
            "range:",
            "quantile:4",
            "quantile:20",
            "quantile:21",
            "quantile:04",
            "nope",
        ] {
            assert_eq!(parse(bad), None, "{bad}");
        }
    }
}

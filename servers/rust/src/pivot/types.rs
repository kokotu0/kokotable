use crate::SourceRequest;
use indexmap::{IndexMap, IndexSet};
use serde::{Deserialize, Serialize};
use serde_json::Value;
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum AggFunc {
    #[serde(rename = "SUM")]
    Sum,
    #[serde(rename = "COUNT")]
    Count,
    #[serde(rename = "AVG")]
    Avg,
    #[serde(rename = "MIN")]
    Min,
    #[serde(rename = "MAX")]
    Max,
    #[serde(rename = "COUNT_DISTINCT")]
    CountDistinct,
}

impl AggFunc {
    pub fn as_str(self) -> &'static str {
        match self {
            AggFunc::Sum => "SUM",
            AggFunc::Count => "COUNT",
            AggFunc::Avg => "AVG",
            AggFunc::Min => "MIN",
            AggFunc::Max => "MAX",
            AggFunc::CountDistinct => "COUNT_DISTINCT",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum ColumnTransform {
    #[default]
    None,
    Month,
    Quarter,
    Year,
    Week,
    DayOfWeek,
    Date,
    YearMonth,
    YearQuarter,
    #[serde(rename = "range_10k")]
    Range10k,
    #[serde(rename = "range_100k")]
    Range100k,
    #[serde(rename = "range_1m")]
    Range1m,
    #[serde(rename = "range_10m")]
    Range10m,
    #[serde(rename = "range_100m")]
    Range100m,
}

impl ColumnTransform {
    pub fn as_str(self) -> &'static str {
        match self {
            ColumnTransform::None => "none",
            ColumnTransform::Month => "month",
            ColumnTransform::Quarter => "quarter",
            ColumnTransform::Year => "year",
            ColumnTransform::Week => "week",
            ColumnTransform::DayOfWeek => "day_of_week",
            ColumnTransform::Date => "date",
            ColumnTransform::YearMonth => "year_month",
            ColumnTransform::YearQuarter => "year_quarter",
            ColumnTransform::Range10k => "range_10k",
            ColumnTransform::Range100k => "range_100k",
            ColumnTransform::Range1m => "range_1m",
            ColumnTransform::Range10m => "range_10m",
            ColumnTransform::Range100m => "range_100m",
        }
    }
}

/// 피벗 축 칸 하나.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct ColumnSpec {
    pub source: String,
    #[serde(default)]
    pub transform: ColumnTransform,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
}

impl ColumnSpec {
    /// 결과 칸 이름 — `alias`, 없으면 변환이 없을 때 `source`, 있으면 `source_transform`.
    pub fn result_name(&self) -> String {
        if let Some(alias) = &self.alias
            && !alias.is_empty()
        {
            return alias.clone();
        }
        match self.transform {
            ColumnTransform::None => self.source.clone(),
            other => format!("{}_{}", self.source, other.as_str()),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ValueSpec {
    pub agg: AggFunc,
    pub source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
    /// 더 계산할 집계 — 없으면 열 종류가 받는 집계 전부
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub aggs: Option<Vec<AggFunc>>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum HavingOperator {
    Eq,
    Ne,
    Gt,
    Gte,
    Lt,
    Lte,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct HavingCondition {
    pub agg: AggFunc,
    pub source: String,
    pub operator: HavingOperator,
    pub value: f64,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SortDirection {
    Asc,
    #[default]
    Desc,
}

/// 행 정렬 — 말단 열(또는 행 합계)의 집계값 기준.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PivotSortSpec {
    pub value: String,
    #[serde(default = "default_sort_agg")]
    pub agg: AggFunc,
    #[serde(default)]
    pub column: Option<IndexMap<String, Value>>,
    #[serde(default)]
    pub direction: SortDirection,
}

fn default_sort_agg() -> AggFunc {
    AggFunc::Sum
}

/// 피벗 스펙 — `axes[0]` 이 행 자리, `axes[1]` 이 열 자리.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(from = "WirePivotSpec")]
pub struct PivotSpec {
    pub axes: (Vec<ColumnSpec>, Vec<ColumnSpec>),
    pub values: Vec<ValueSpec>,
    pub having: Vec<HavingCondition>,
    pub max_pivot_values: u64,
    /// 첫 행 축 또는 group_column으로 지정한 열의 그룹 단위로 쪽을 나눈다.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub group_pagination: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub row_grouping: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sort: Option<PivotSortSpec>,
    /// true 면 축 앞부분 조합(꼭짓점)마다 원본에서 다시 센 fact 를 `rolled_up` 과 함께 더 싣는다. HAVING 은 걸지 않는다.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub subtotals: bool,
}

// 공개 구조체에 필수 필드를 늘리지 않고 요청을 읽을 때만 조건부 소계를 푼다.
#[derive(Deserialize)]
struct WirePivotSpec {
    axes: (Vec<ColumnSpec>, Vec<ColumnSpec>),
    values: Vec<ValueSpec>,
    #[serde(default)]
    having: Vec<HavingCondition>,
    #[serde(default = "default_max_pivot_values", deserialize_with = "crate::request::read_integer")]
    max_pivot_values: u64,
    group_pagination: Option<Value>,
    row_grouping: Option<Value>,
    sort: Option<PivotSortSpec>,
    #[serde(default)]
    subtotals: bool,
    #[serde(default)]
    subtotals_if_many: bool,
}

/// 원본 열마다 셀 집계 — `every` 면 그 열이 받는 집계를 모두 센다.
pub(super) struct ValueNeed<'a> {
    pub first: &'a ValueSpec,
    pub every: bool,
    pub aggs: IndexSet<AggFunc>,
}

/// 같은 열의 선언 · HAVING · 정렬이 쓰는 집계를 합친다. `aggs` 를 생략한 선언이 하나라도 있으면 모두 센다.
pub(super) fn value_needs<'a>(
    values: &'a [ValueSpec],
    having: &[HavingCondition],
    sort: Option<&PivotSortSpec>,
) -> IndexMap<&'a str, ValueNeed<'a>> {
    let mut needs: IndexMap<&str, ValueNeed> = IndexMap::new();
    for value in values {
        let need = needs.entry(value.source.as_str()).or_insert_with(|| ValueNeed {
            first: value,
            every: false,
            aggs: IndexSet::new(),
        });
        let aggs = value.aggs.as_deref().unwrap_or_default();
        need.every |= value.aggs.is_none();
        if !aggs.contains(&value.agg) {
            need.aggs.insert(value.agg);
        }
        need.aggs.extend(aggs);
    }
    let used = having.iter().map(|h| (&h.source, h.agg)).chain(sort.map(|s| (&s.value, s.agg)));
    for (source, agg) in used {
        if let Some(need) = needs.get_mut(source.as_str()) {
            need.aggs.insert(agg);
        }
    }
    // 값이 모두 NULL 인 칸도 평균을 0 으로 싣는다. 건수가 있어야 화면이 실제 0 과 구별한다
    for need in needs.values_mut().filter(|need| need.aggs.contains(&AggFunc::Avg)) {
        need.aggs.insert(AggFunc::Count);
    }
    needs
}

impl From<WirePivotSpec> for PivotSpec {
    fn from(spec: WirePivotSpec) -> Self {
        // 목록 축은 빌더에서 거절한다. 고유 개수와 가중치를 모르는 평균은 원본 소계가 필요하다.
        let distinct = AggFunc::CountDistinct;
        let needs = value_needs(&spec.values, &spec.having, spec.sort.as_ref());
        let unweighted = |source: &str, agg: AggFunc| {
            agg == AggFunc::Avg
                && needs.get(source).is_some_and(|need| !need.every && !need.aggs.contains(&AggFunc::Sum))
        };
        let subtotals = spec.subtotals
            && (!spec.subtotals_if_many
                || spec.values.iter().any(|v| {
                    v.agg == distinct
                        || v.aggs.as_ref().is_some_and(|aggs| aggs.contains(&distinct))
                        || unweighted(&v.source, v.agg)
                })
                || spec.having.iter().any(|h| h.agg == distinct || unweighted(&h.source, h.agg))
                || spec.sort.as_ref().is_some_and(|s| s.agg == distinct));
        Self {
            axes: spec.axes,
            values: spec.values,
            having: spec.having,
            max_pivot_values: spec.max_pivot_values,
            group_pagination: spec.group_pagination,
            row_grouping: spec.row_grouping,
            sort: spec.sort,
            subtotals,
        }
    }
}

fn default_max_pivot_values() -> u64 {
    50
}

/// 앱이 허용한 피벗 표시 속성. 각 값은 문자열, 수, 참거짓 또는 null이다.
pub type DimensionAttributes = serde_json::Map<String, Value>;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DimensionValue {
    pub raw: Value,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DimensionMeta {
    pub source: String,
    pub transform: ColumnTransform,
    pub label: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub values: Vec<DimensionValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ValueMeta {
    pub source: String,
    pub label: String,
    pub available_aggs: Vec<AggFunc>,
}

/// long 꼴 피벗의 칸 하나 — 축 이름 → 값, `열@@함수` → 값.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Fact {
    pub dim_values: IndexMap<String, Value>,
    pub values: IndexMap<String, f64>,
    /// `subtotals` 로 더 실은 fact 에서 접은 축 이름들. 맨 아래 칸은 비어 있고 JSON 에 싣지 않는다.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub rolled_up: Vec<String>,
}

/// `POST {base}/{table}/pivot` 의 응답.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PivotLongResult {
    pub dimensions: Vec<DimensionMeta>,
    pub values_meta: Vec<ValueMeta>,
    pub facts: Vec<Fact>,
    pub total_source_rows: Option<i64>,
    pub total_row_groups: Option<i64>,
}

/// `POST {base}/{table}/pivot` 의 본문.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PivotBody {
    #[serde(default)]
    pub request: Option<SourceRequest>,
    pub spec: PivotSpec,
}

pub(crate) const INVALID_SPEC: &str = "spec: 피벗 스펙이 올바르지 않습니다";

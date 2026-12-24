//! 서버 표 선언 — 클라이언트가 이름 댈 수 있는 열 · 관계 · soft delete · 계산 필드 · 전역 검색 칸.
//!
//! 백엔드는 프론트 열 정의를 믿지 않는다. 여기 적지 않은 열(또는 `hidden_column`)을 요청이 필터 · 정렬 · 묶기 ·
//! 집계 · 가상 열 식 · 피벗 축에 쓰면 400 이다. 선언 오류(없는 열을 가리키는 계산 필드 등)는 요청 때가 아니라
//! 선언할 때 드러나게 패닉한다 — 기동하자마자 보이는 편이 첫 요청의 500 보다 낫다.

use crate::query::expression::{self, ArithExpr};

/// 열 종류 — 필터 연산자 · 값 묶기 · 응답 값 꼴을 정한다.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ColumnType {
    Integer,
    /// 실수(REAL · DOUBLE PRECISION)
    Number,
    Text,
    /// 글자 열이지만 값이 정해져 있다 — 필터 · 정렬은 글자와 같다
    Enum,
    /// SQLite 는 INTEGER 1 · 0, PostgreSQL 은 BOOLEAN
    Boolean,
    /// SQLite 는 TEXT 'YYYY-MM-DD', PostgreSQL 은 DATE
    Date,
    /// 시간대 없는 벽시계 — SQLite 는 TEXT 'YYYY-MM-DD HH:MM:SS', PostgreSQL 은 TIMESTAMP WITHOUT TIME ZONE
    DateTime,
}

impl ColumnType {
    pub fn is_numeric(self) -> bool {
        matches!(self, ColumnType::Integer | ColumnType::Number)
    }

    pub fn is_textual(self) -> bool {
        matches!(self, ColumnType::Text | ColumnType::Enum)
    }

    pub fn is_temporal(self) -> bool {
        matches!(self, ColumnType::Date | ColumnType::DateTime)
    }

    /// 피벗 차원 메타의 `type` 글자.
    pub fn as_str(self) -> &'static str {
        match self {
            ColumnType::Integer | ColumnType::Number => "number",
            ColumnType::Text => "text",
            ColumnType::Enum => "enum",
            ColumnType::Boolean => "boolean",
            ColumnType::Date => "date",
            ColumnType::DateTime => "datetime",
        }
    }
}

#[derive(Debug, Clone)]
pub struct Column {
    pub name: String,
    pub kind: ColumnType,
    /// false 면 DB 에는 있지만 응답에 싣지 않고 요청이 이름 댈 수 없다
    pub exposed: bool,
    pub enum_values: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RelationKind {
    ManyToOne,
    OneToMany,
}

/// 관계 하나 — `customer.name` 처럼 경로로 쓰고, 응답에는 N:1 은 객체, 1:N 은 목록으로 싣는다.
#[derive(Debug, Clone)]
pub struct Relation {
    pub name: String,
    pub kind: RelationKind,
    pub table: String,
    /// 이 표 쪽 열 — N:1 은 외래 키(`customer_idx`), 1:N 은 보통 기본 키(`idx`)
    pub local_key: String,
    /// 대상 표 쪽 열 — N:1 은 대상의 기본 키, 1:N 은 자식의 외래 키(`order_idx`)
    pub remote_key: String,
    /// 경로로 쓸 수 있고 응답에 싣는 대상 열
    pub columns: Vec<(String, ColumnType)>,
    /// 1:N 자식 목록을 세우는 자식의 기본 키. 정하지 않으면 `columns` 의 `idx`, 그것도 없으면 첫 열이다.
    pub primary_key: Option<String>,
    /// 1:N 자식의 soft delete 열 — 경로 필터 · `hasChild` · 응답의 자식 목록이 지운 자식을 세지 않는다
    pub soft_delete: Option<String>,
}

impl Relation {
    /// N:1 — `local_key` 가 대상 표의 `remote_key` 를 가리킨다.
    pub fn many_to_one(name: &str, table: &str, local_key: &str, remote_key: &str) -> Self {
        Self {
            name: name.into(),
            kind: RelationKind::ManyToOne,
            table: table.into(),
            local_key: local_key.into(),
            remote_key: remote_key.into(),
            columns: Vec::new(),
            primary_key: None,
            soft_delete: None,
        }
    }

    /// 1:N — 대상 표의 `remote_key` 가 이 표의 `local_key` 를 가리킨다.
    pub fn one_to_many(name: &str, table: &str, local_key: &str, remote_key: &str) -> Self {
        Self { kind: RelationKind::OneToMany, ..Self::many_to_one(name, table, local_key, remote_key) }
    }

    pub fn column(mut self, name: &str, kind: ColumnType) -> Self {
        self.columns.push((name.into(), kind));
        self
    }

    /// 1:N 자식 목록을 세우는 자식의 기본 키 — `idx` 가 아닐 때 적는다.
    pub fn primary_key(mut self, column: &str) -> Self {
        self.primary_key = Some(column.into());
        self
    }

    pub fn soft_delete(mut self, column: &str) -> Self {
        self.soft_delete = Some(column.into());
        self
    }

    pub(crate) fn order_column(&self) -> Option<&str> {
        let listed = || self.columns.iter().find(|(name, _)| name == "idx").or(self.columns.first());
        self.primary_key.as_deref().or_else(|| listed().map(|(name, _)| name.as_str()))
    }

    pub fn column_type(&self, name: &str) -> Option<ColumnType> {
        self.columns.iter().find(|(n, _)| n == name).map(|(_, k)| *k)
    }
}

/// 계산 필드 — DB 에 없는 열을 서버가 식으로 계산해 응답에 싣고, 필터 · 정렬 · 묶기 · 집계에 같은 값으로 쓴다.
#[derive(Debug, Clone)]
pub struct Computed {
    pub name: String,
    pub kind: ColumnType,
    pub source: String,
    pub(crate) expr: ArithExpr,
}

/// 요청 하나가 시킬 수 있는 일의 상한 — 넘으면 400. 기본값은 프론트가 보내는 요청을 모두 받는다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TableLimits {
    /// `pagination.pageSize` 상한. None 이면 `PAGE_SIZE_ALL`(전체)도 받는다 — 공개 끝점은 값을 주기를 권한다
    pub max_page_size: Option<u64>,
    /// `groupExpansion.limit` 상한. None 이면 `max_page_size` 를 따른다
    pub max_group_expansion_limit: Option<u64>,
    pub max_in_list: usize,
    pub max_text_length: usize,
}

impl Default for TableLimits {
    fn default() -> Self {
        Self { max_page_size: None, max_group_expansion_limit: None, max_in_list: 10_000, max_text_length: 1_000 }
    }
}

#[derive(Debug, Clone)]
pub(crate) struct Aggregation {
    pub applies: fn(ColumnType) -> bool,
    pub compute: fn(&[serde_json::Value]) -> serde_json::Value,
}

/// 표 하나의 선언.
///
/// ```
/// use koko_table_server::{ColumnType, Relation, Table};
///
/// let items = Table::new("order_items")
///     .column("idx", ColumnType::Integer)
///     .column("sku", ColumnType::Text)
///     .column("unit_price", ColumnType::Integer)
///     .column("qty", ColumnType::Integer)
///     .hidden_column("deleted", ColumnType::Boolean)
///     .soft_delete("deleted")
///     .computed("line_total", ColumnType::Integer, "unit_price * qty")
///     .global_search(["sku"]);
/// ```
#[derive(Debug, Clone)]
pub struct Table {
    pub name: String,
    pub primary_key: String,
    pub columns: Vec<Column>,
    pub relations: Vec<Relation>,
    filter_relations: Vec<String>,
    pub computed: Vec<Computed>,
    pub soft_delete: Option<String>,
    /// None 이면 드러낸 글자 열을 모두 찾는다
    pub global_search: Option<Vec<String>>,
    pub limits: TableLimits,
    /// 상대 기간 필터의 기준일. None 이면 서버의 오늘을 쓴다.
    pub period_date: Option<chrono::NaiveDate>,
    pub(crate) aggregations: indexmap::IndexMap<String, Aggregation>,
}

impl Table {
    pub fn new(name: &str) -> Self {
        Self {
            name: name.into(),
            primary_key: "idx".into(),
            columns: Vec::new(),
            relations: Vec::new(),
            filter_relations: Vec::new(),
            computed: Vec::new(),
            soft_delete: None,
            global_search: None,
            limits: TableLimits::default(),
            period_date: None,
            aggregations: indexmap::IndexMap::new(),
        }
    }

    /// 기본 키 — 기본값 `idx`. 정렬이 없을 때 이 열 내림차순. 1:N 자식 목록의 순서는 [`Relation::primary_key`] 가 정한다.
    pub fn primary_key(mut self, column: &str) -> Self {
        self.primary_key = column.into();
        self
    }

    /// 클라이언트가 이름 댈 수 있고 응답에 싣는 열.
    pub fn column(mut self, name: &str, kind: ColumnType) -> Self {
        self.columns.push(Column { name: name.into(), kind, exposed: true, enum_values: Vec::new() });
        self
    }

    /// 값이 정해진 글자 열.
    pub fn enum_column<I, S>(mut self, name: &str, values: I) -> Self
    where
        I: IntoIterator<Item = S>,
        S: Into<String>,
    {
        let enum_values = values.into_iter().map(Into::into).collect();
        self.columns.push(Column { name: name.into(), kind: ColumnType::Enum, exposed: true, enum_values });
        self
    }

    /// DB 에는 있지만 클라이언트가 볼 수 없는 열 — 외래 키 · 비밀 · soft delete 플래그.
    pub fn hidden_column(mut self, name: &str, kind: ColumnType) -> Self {
        self.columns.push(Column { name: name.into(), kind, exposed: false, enum_values: Vec::new() });
        self
    }

    /// 자식 행은 조건을 검사하는 데만 쓰고 응답에는 싣지 않는다.
    pub fn filter_relation(mut self, relation: Relation) -> Self {
        assert!(relation.kind == RelationKind::OneToMany);
        self.filter_relations.push(relation.name.clone());
        self.relation(relation)
    }

    /// `items.product` 처럼 1:N 자식의 N:1 관계를 붙일 때는 자식과 그 외래 키를 먼저 선언한다.
    pub fn relation(mut self, relation: Relation) -> Self {
        let valid = match relation.name.split_once('.') {
            Some((parent, field)) => {
                !field.is_empty()
                    && !field.contains('.')
                    && relation.kind == RelationKind::ManyToOne
                    && self.find_relation(parent).is_some_and(|child| {
                        child.kind == RelationKind::OneToMany && child.column_type(&relation.local_key).is_some()
                    })
            }
            None => self.find_column(&relation.local_key).is_some(),
        };
        assert!(
            valid,
            "{}: 관계 '{}' 의 local_key '{}' 가 선언된 열이 아니다",
            self.name, relation.name, relation.local_key
        );
        self.relations.push(relation);
        self
    }

    /// 참인 행은 목록 · 총 건수 · 그룹 · 집계 · 피벗에서 빠진다.
    pub fn soft_delete(mut self, column: &str) -> Self {
        assert!(self.find_column(column).is_some(), "{}: soft delete 열 '{}' 가 선언된 열이 아니다", self.name, column);
        self.soft_delete = Some(column.into());
        self
    }

    /// 계산 필드 — `expr` 은 이 표의 열 이름과 사칙연산 · 괄호 · 숫자(`unit_price * qty`).
    pub fn computed(mut self, name: &str, kind: ColumnType, expr: &str) -> Self {
        let parsed = expression::parse_arith(expr)
            .unwrap_or_else(|error| panic!("{}: 계산 필드 '{}' 의 식을 읽지 못했다: {}", self.name, name, error));
        for identifier in parsed.identifiers() {
            assert!(
                self.find_column(identifier).is_some(),
                "{}: 계산 필드 '{}' 가 선언되지 않은 열 '{}' 를 쓴다",
                self.name,
                name,
                identifier
            );
        }
        self.computed.push(Computed { name: name.into(), kind, source: expr.into(), expr: parsed });
        self
    }

    /// 전역 검색 칸 — 적은 칸만 찾는다(공백을 지운 대소문자 무시 부분 일치). `customer.name` 처럼 관계 경로도 된다.
    /// 적은 열과 관계는 먼저 선언한다. 부르지 않으면 드러낸 글자 열을 모두 찾는다.
    pub fn global_search<I, S>(mut self, columns: I) -> Self
    where
        I: IntoIterator<Item = S>,
        S: Into<String>,
    {
        let columns: Vec<String> = columns.into_iter().map(Into::into).collect();
        for path in &columns {
            let declared = self.exposed_column(path).is_some()
                || self.find_computed(path).is_some()
                || path.rsplit_once('.').is_some_and(|(relation, column)| {
                    self.find_relation(relation).is_some_and(|relation| relation.column_type(column).is_some())
                });
            assert!(declared, "{}: 전역 검색 칸 '{}' 가 드러낸 열이 아니다", self.name, path);
        }
        self.global_search = Some(columns);
        self
    }

    pub(crate) fn search_columns(&self) -> Vec<String> {
        self.global_search.clone().unwrap_or_else(|| {
            let textual = self.columns.iter().filter(|column| column.exposed && column.kind.is_textual());
            textual.map(|column| column.name.clone()).collect()
        })
    }

    /// 이 표의 그룹 집계 함수를 등록한다. 빈 이름과 내장·기등록 이름은 선언 오류다.
    /// `applies` 가 허용한 열의 그룹 전체 값(NULL 포함)을 순서 보장 없이 전달한다.
    /// 큰 그룹은 그룹 크기에 비례해 메모리를 쓴다.
    pub fn aggregation(
        mut self,
        id: &str,
        applies: fn(ColumnType) -> bool,
        compute: fn(&[serde_json::Value]) -> serde_json::Value,
    ) -> Self {
        assert!(
            id.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
                && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
                && !id.contains("__"),
            "집계 이름을 확인하세요"
        );
        assert!(
            !crate::query::grouping::aggregate::AGG_FUNCTIONS.contains(&id) && !self.aggregations.contains_key(id),
            "{}: 이미 등록된 집계 '{}'",
            self.name,
            id
        );
        self.aggregations.insert(id.to_owned(), Aggregation { applies, compute });
        self
    }

    pub fn limits(mut self, limits: TableLimits) -> Self {
        self.limits = limits;
        self
    }

    pub fn find_column(&self, name: &str) -> Option<&Column> {
        self.columns.iter().find(|column| column.name == name)
    }

    pub fn exposed_column(&self, name: &str) -> Option<&Column> {
        self.find_column(name).filter(|column| column.exposed)
    }

    pub fn find_relation(&self, name: &str) -> Option<&Relation> {
        self.relations.iter().find(|relation| relation.name == name)
    }

    pub(crate) fn root_relations(&self) -> impl Iterator<Item = &Relation> {
        self.relations.iter().filter(|r| !r.name.contains('.') && !self.filter_relations.contains(&r.name))
    }

    pub(crate) fn child_relations<'a>(&'a self, parent: &'a str) -> impl Iterator<Item = (&'a str, &'a Relation)> {
        self.relations.iter().filter_map(move |relation| {
            let (name, field) = relation.name.split_once('.')?;
            (name == parent).then_some((field, relation))
        })
    }

    pub fn find_computed(&self, name: &str) -> Option<&Computed> {
        self.computed.iter().find(|computed| computed.name == name)
    }

    /// 열 · 계산 필드 · 관계 이름 — 가상 열 alias 가 이것과 겹치면 alias 로 치지 않는다.
    pub(crate) fn has_attribute(&self, name: &str) -> bool {
        self.find_column(name).is_some() || self.find_computed(name).is_some() || self.find_relation(name).is_some()
    }
}

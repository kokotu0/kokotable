use super::*;

/// 요청이 등록한 가상 열.
#[derive(Debug, Clone)]
pub(crate) struct VirtualColumn {
    pub kind: VirtualColumnType,
    pub expr: Expr,
}

impl VirtualColumn {
    pub fn column_type(&self) -> ColumnType {
        match self.kind {
            VirtualColumnType::Number => ColumnType::Number,
            VirtualColumnType::String => ColumnType::Text,
            VirtualColumnType::Boolean => ColumnType::Boolean,
        }
    }
}

/// 값을 가진 경로 — 열 · 계산 필드 · 가상 열 · 관계 대상 열.
#[derive(Debug, Clone)]
pub(crate) struct Scalar<'a> {
    pub expr: Expr,
    pub kind: ColumnType,
    /// 1:N 관계를 지나는 경로 — 조건을 EXISTS 로 감싼다
    pub child: Option<&'a Relation>,
}

#[derive(Debug, Clone)]
pub(crate) enum Target<'a> {
    Scalar(Scalar<'a>),
    Relation(&'a Relation),
}

/// 요청 하나를 푸는 동안의 상태 — 걸어야 할 조인, 등록한 가상 열, 해석 못 한 경로.
pub(crate) struct Ctx<'a> {
    pub table: &'a Table,
    pub dialect: Dialect,
    pub sqlite_datetime_micros: bool,
    pub vcs: IndexMap<String, VirtualColumn>,
    /// 요청의 조건 · 정렬 · 식 열이 지나는 N:1 관계
    pub joins: Vec<String>,
    pub invalid: Vec<String>,
    /// 요청이 `globalFilterFields` 를 보냈을 때 전역 검색이 실제로 본 칸 — 응답 `meta.globalFilterFields`
    pub global_filter_fields: Option<Vec<String>>,
}

impl<'a> Ctx<'a> {
    pub fn new(table: &'a Table, dialect: Dialect) -> Self {
        Self {
            table,
            dialect,
            sqlite_datetime_micros: false,
            vcs: IndexMap::new(),
            joins: Vec::new(),
            invalid: Vec::new(),
            global_filter_fields: None,
        }
    }

    // ── SQL 조각 ──────────────────────────────

    pub fn col(alias: &str, column: &str) -> Expr {
        Expr::col((Alias::new(alias), Alias::new(column)))
    }

    pub fn root(&self, column: &str) -> Expr {
        Self::col(&self.table.name, column)
    }

    /// 참 · 거짓 값 — SQLite 는 1 · 0 으로 저장한다.
    pub fn sql_bool(&self, value: bool) -> SqlValue {
        match self.dialect {
            Dialect::Sqlite => SqlValue::BigInt(Some(i64::from(value))),
            Dialect::Postgres => SqlValue::Bool(Some(value)),
        }
    }

    pub(super) fn cast_text(&self, expr: Expr, kind: ColumnType) -> Expr {
        if kind.is_textual() { expr } else { custom(self.dialect, "CAST($1 AS TEXT)", [expr]) }
    }

    /// 공백을 지운 소문자 — `fuzzy` · 전역 검색. SQLite 에는 연결마다 등록한 regexp_replace 가 있다.
    pub(super) fn no_space(&self, expr: Expr) -> Expr {
        custom(self.dialect, "LOWER(REGEXP_REPLACE(CAST($1 AS TEXT), '\\s+', '', 'g'))", [expr])
    }

    pub(super) fn float_type(&self) -> &'static str {
        match self.dialect {
            Dialect::Sqlite => "REAL",
            Dialect::Postgres => "DOUBLE PRECISION",
        }
    }

    /// 시각 경계 값 — 날짜(DATE) 열에 거는 자정 경계는 날짜로 묶는다. SQLite 는 DATE 를 'YYYY-MM-DD' 글자로 두어
    /// '2026-02-01' >= '2026-02-01 00:00:00' 이 거짓이 되기 때문이다.
    pub(super) fn time_value(&self, kind: ColumnType, moment: NaiveDateTime) -> SqlValue {
        let as_date = kind == ColumnType::Date && moment.time() == NaiveTime::MIN;
        match (self.dialect, as_date) {
            (Dialect::Sqlite, true) => SqlValue::String(Some(moment.format("%Y-%m-%d").to_string())),
            (Dialect::Sqlite, false) if kind == ColumnType::DateTime && self.sqlite_datetime_micros => {
                SqlValue::String(Some(moment.format("%Y-%m-%d %H:%M:%S%.6f").to_string()))
            }
            (Dialect::Sqlite, false) => SqlValue::String(Some(moment.format("%Y-%m-%d %H:%M:%S").to_string())),
            (Dialect::Postgres, true) => SqlValue::ChronoDate(Some(moment.date())),
            (Dialect::Postgres, false) => SqlValue::ChronoDateTime(Some(moment)),
        }
    }

    /// JSON 값 하나를 열 종류에 맞춰 묶는다. `Ok(None)` 은 값 없음.
    pub fn bind(&self, kind: ColumnType, value: &Value) -> Result<Option<SqlValue>, String> {
        if value.is_null() {
            return Ok(None);
        }
        match kind {
            ColumnType::Integer | ColumnType::Number => Ok(to_number(value)?.map(|n| match n {
                Num::Int(i) => SqlValue::BigInt(Some(i)),
                Num::Float(f) => SqlValue::Double(Some(f)),
            })),
            // 글자 칸의 참거짓은 'true' · 'false' 다 — 파이썬 글자('True')면 대소문자를 가리는 비교가 다른 서버와 갈린다
            ColumnType::Text | ColumnType::Enum => Ok(Some(SqlValue::String(Some(match value {
                Value::Bool(b) => b.to_string(),
                other => py_str(other),
            })))),
            ColumnType::Boolean => Ok(Some(self.sql_bool(to_bool(value)?))),
            ColumnType::Date | ColumnType::DateTime => match value {
                Value::String(text) => {
                    let moment = parse_datetime(text).map_err(|e| format!("날짜 필터 값을 해석할 수 없습니다: {e}"))?;
                    Ok(Some(self.time_value(kind, moment)))
                }
                other => Err(format!("날짜 필터 값을 해석할 수 없습니다: 날짜 글자가 아니다 ({})", py_repr(other))),
            },
        }
    }

    pub(super) fn num_value(num: &Num) -> SqlValue {
        match num {
            Num::Int(i) => SqlValue::BigInt(Some(*i)),
            Num::Float(f) => SqlValue::Double(Some(*f)),
        }
    }

    // ── FROM · 조인 ──────────────────────────────

    pub(super) fn need_join(&mut self, relation: &str) {
        if !self.joins.iter().any(|name| name == relation) {
            self.joins.push(relation.to_string());
        }
    }

    pub(super) fn join(select: &mut SelectStatement, parent: &str, relation: &Relation) {
        select.join_as(
            JoinType::LeftJoin,
            Alias::new(&relation.table),
            Alias::new(&relation.name),
            Self::col(&relation.name, &relation.remote_key)
                .equals((Alias::new(parent), Alias::new(&relation.local_key))),
        );
    }

    /// N:1 조인을 건 FROM — 왼쪽 조인이라 행 수가 바뀌지 않는다(대상이 없으면 그 값만 NULL).
    pub fn select_from(&self, extra_joins: &[&str]) -> SelectStatement {
        let mut select = Query::select();
        select.from(Alias::new(&self.table.name));
        let mut joined: Vec<&str> = Vec::new();
        for name in self.joins.iter().map(String::as_str).chain(extra_joins.iter().copied()) {
            if joined.contains(&name) {
                continue;
            }
            let Some(relation) = self.table.find_relation(name) else { continue };
            Self::join(&mut select, &self.table.name, relation);
            joined.push(name);
        }
        select
    }

    pub fn child_select(&self, relation: &Relation) -> SelectStatement {
        let mut select = Query::select();
        select.from_as(Alias::new(&relation.table), Alias::new(&relation.name));
        for (_, nested) in self.table.child_relations(&relation.name) {
            Self::join(&mut select, &relation.name, nested);
        }
        if relation.kind == RelationKind::OneToMany
            && let Some(deleted) = &relation.soft_delete
        {
            select.and_where(is_live(self.dialect, Self::col(&relation.name, deleted)));
        }
        select
    }

    /// 1:N 자식 중 조건에 맞는 살아 있는 행이 있는가.
    pub(super) fn child_exists(&self, relation: &Relation, condition: Option<Expr>, negate: bool) -> Expr {
        let mut select = self.child_select(relation);
        select.expr(Expr::cust("1")).and_where(
            Self::col(&relation.name, &relation.remote_key)
                .equals((Alias::new(&self.table.name), Alias::new(&relation.local_key))),
        );
        if let Some(condition) = condition {
            select.and_where(condition);
        }
        if negate { Expr::not_exists(select) } else { Expr::exists(select) }
    }

    /// 해석 못 한 경로가 있으면 400 — 조용히 버리면 "걸렀다고 믿고 전량을 보는" 일이 생긴다.
    pub fn reject_invalid(&self) -> Result<(), TableError> {
        if self.invalid.is_empty() {
            return Ok(());
        }
        Err(TableError::bad_request(format!(
            "{}: 해석할 수 없는 컬럼 경로 — {}",
            self.table.name,
            self.invalid.join("; ")
        )))
    }
}

/// 지우지 않은 행 — 참인 행만 빠진다. 빈 값은 지우지 않은 것이다.
fn is_live(dialect: Dialect, column: Expr) -> Expr {
    custom(dialect, "$1 IS NOT TRUE", [column])
}

fn shown(path: &str) -> String {
    if path.chars().count() <= 80 {
        path.to_string()
    } else {
        format!("{}...", path.chars().take(77).collect::<String>())
    }
}

impl<'a> Ctx<'a> {
    /// 서버가 늘 거는 조건 — 요청과 상관없이 볼 수 있는 행의 범위다(지금은 soft delete).
    /// 범위 조건이 더 생기면 여기에만 더한다.
    pub fn server_conditions(&self) -> Vec<Expr> {
        self.table.soft_delete.iter().map(|column| is_live(self.dialect, self.root(column))).collect()
    }

    // ── 경로 ──────────────────────────────

    fn is_client_alias(&self, path: &str) -> bool {
        self.vcs.contains_key(path)
    }

    /// 클라이언트가 이름 댄 경로를 표 선언에 대어 본다 — **해석보다 먼저**. 없는 경로와 숨긴 경로가 같은 문구를 받아야
    /// "그 열이 있는가" 가 새지 않는다.
    pub fn authorize(&self, path: &str, origin: &str) -> Result<(), TableError> {
        if path.is_empty() {
            return Err(TableError::bad_request(format!("{origin}: 컬럼 경로가 비어 있다")));
        }
        if self.allows(path) {
            return Ok(());
        }
        Err(TableError::bad_request(format!("{origin}: 허용되지 않은 컬럼 경로 — '{}'", shown(path))))
    }

    pub fn allows(&self, path: &str) -> bool {
        let table = self.table;
        if self.is_client_alias(path)
            || table.exposed_column(path).is_some()
            || table.find_computed(path).is_some()
            || (!path.contains('.') && table.find_relation(path).is_some())
        {
            return true;
        }
        self.related_column(path).is_some()
    }

    pub(super) fn related_column(&self, path: &str) -> Option<(Expr, ColumnType)> {
        let (name, column) = path.rsplit_once('.')?;
        let kind = self.table.find_relation(name)?.column_type(column)?;
        Some((Self::col(name, column), kind))
    }

    /// 경로 → SQL 식. N:1 경로는 조인을 등록한다. 허용 검사는 하지 않는다(서버가 이름 댄 경로도 여기로 온다).
    pub fn resolve(&mut self, path: &str) -> Option<Target<'a>> {
        let table = self.table;
        if !path.contains('.') {
            if let Some(column) = table.find_column(path) {
                return Some(Target::Scalar(Scalar { expr: self.root(&column.name), kind: column.kind, child: None }));
            }
            if let Some(computed) = table.find_computed(path) {
                let expr = self.compile_arith(&computed.expr, false, &mut |ctx, name| {
                    ctx.table.find_column(name).map(|c| (ctx.root(&c.name), c.kind))
                });
                return expr.ok().map(|expr| Target::Scalar(Scalar { expr, kind: computed.kind, child: None }));
            }
            if let Some(vc) = self.vcs.get(path) {
                return Some(Target::Scalar(Scalar { expr: vc.expr.clone(), kind: vc.column_type(), child: None }));
            }
            return table.find_relation(path).map(Target::Relation);
        }
        let (name, _) = path.split_once('.')?;
        let relation = table.find_relation(name)?;
        let (expr, kind) = self.related_column(path)?;
        match relation.kind {
            RelationKind::ManyToOne => {
                self.need_join(&relation.name);
                Some(Target::Scalar(Scalar { expr, kind, child: None }))
            }
            RelationKind::OneToMany => Some(Target::Scalar(Scalar { expr, kind, child: Some(relation) })),
        }
    }
}

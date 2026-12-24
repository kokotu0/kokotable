//! DB 연결 · 값 묶기 · 행 읽기 — SQLite 와 PostgreSQL.
//!
//! sea-query 가 만든 SQL 과 값(`Values`)을 sqlx 에 직접 묶는다. sea-query-binder 가 아직 sqlx 0.8 에 묶여 있어
//! sqlx 0.9 와 함께 쓸 수 없고, 이 엔진이 만드는 값 종류는 몇 가지뿐이라 묶기를 손으로 해도 짧다.

use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::{CStr, c_int};
use std::str::FromStr;
use std::time::Duration;

use chrono::{DateTime, NaiveDate, NaiveDateTime, Utc};
use libsqlite3_sys as ffi;
use regex::{NoExpand, Regex};
use sea_query::{PostgresQueryBuilder, QueryStatementWriter, SelectStatement, SqliteQueryBuilder, Value as SqlValue};
use serde_json::Value;
use sqlx::postgres::{PgArguments, PgPool, PgPoolOptions, PgRow};
use sqlx::query::Query;
use sqlx::sqlite::{SqliteArguments, SqliteConnectOptions, SqliteConnection, SqlitePool, SqlitePoolOptions, SqliteRow};
use sqlx::{AssertSqlSafe, Postgres, Row, Sqlite, TypeInfo, ValueRef};

use crate::errors::TableError;
use crate::serialize::format_datetime;

/// SQL 방언 — 값 묶기(SQLite 는 참거짓 · 날짜를 숫자 · 글자로)와 몇몇 식(EXTRACT 등)이 갈린다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Dialect {
    Sqlite,
    Postgres,
}

/// 엔진이 쓰는 연결 풀.
///
/// SQLite 풀은 [`sqlite_pool_options`] 로 만들어야 한다 — `fuzzy` 필터와 전역 검색이 쓰는
/// `regexp_replace` 를 연결마다 등록한다(SQLite 에는 이 함수가 없다).
#[derive(Debug, Clone)]
pub enum Db {
    Sqlite(SqlitePool),
    Postgres(PgPool),
}

impl From<SqlitePool> for Db {
    fn from(pool: SqlitePool) -> Self {
        Db::Sqlite(pool)
    }
}

impl From<PgPool> for Db {
    fn from(pool: PgPool) -> Self {
        Db::Postgres(pool)
    }
}

impl Db {
    pub fn dialect(&self) -> Dialect {
        match self {
            Db::Sqlite(_) => Dialect::Sqlite,
            Db::Postgres(_) => Dialect::Postgres,
        }
    }

    /// 주소로 연다 — `postgres://` · `postgresql://` 면 PostgreSQL, 아니면 SQLite(`sqlite://파일`, `sqlite::memory:`).
    ///
    /// `sqlite::memory:` 는 연결마다 다른 DB 라 연결 하나로 묶고 닫지 않는다.
    pub async fn connect(url: &str) -> Result<Db, sqlx::Error> {
        if url.starts_with("postgres://") || url.starts_with("postgresql://") {
            return Ok(Db::Postgres(PgPoolOptions::new().max_connections(8).connect(url).await?));
        }
        let options = SqliteConnectOptions::from_str(url)?.create_if_missing(true);
        let memory = url.contains(":memory:") || url.contains("mode=memory");
        let pool_options = if memory {
            sqlite_pool_options().max_connections(1).min_connections(1).idle_timeout(None).max_lifetime(None)
        } else {
            sqlite_pool_options().max_connections(8)
        };
        Ok(Db::Sqlite(pool_options.connect_with(options).await?))
    }

    /// 실행만(DDL · INSERT) — 씨앗 넣기 같은 준비용.
    pub async fn execute(&self, sql: &str) -> Result<(), sqlx::Error> {
        match self {
            Db::Sqlite(pool) => sqlx::raw_sql(AssertSqlSafe(sql.to_string())).execute(pool).await.map(|_| ()),
            Db::Postgres(pool) => sqlx::raw_sql(AssertSqlSafe(sql.to_string())).execute(pool).await.map(|_| ()),
        }
    }

    /// sea-query 문장을 값과 함께 실행한다(INSERT 등).
    pub async fn execute_statement<S: QueryStatementWriter>(&self, statement: &S) -> Result<(), sqlx::Error> {
        match self {
            Db::Sqlite(pool) => {
                let (sql, values) = statement.build(SqliteQueryBuilder);
                bind_sqlite(sqlx::query(AssertSqlSafe(sql)), &values.0).execute(pool).await.map(|_| ())
            }
            Db::Postgres(pool) => {
                let (sql, values) = statement.build(PostgresQueryBuilder);
                bind_postgres(sqlx::query(AssertSqlSafe(sql)), &values.0).execute(pool).await.map(|_| ())
            }
        }
    }

    /// SELECT 를 돌려 칸마다 `hints` 대로 JSON 값으로 읽는다.
    pub(crate) async fn fetch(
        &self,
        statement: &SelectStatement,
        hints: &[Hint],
    ) -> Result<Vec<Vec<Value>>, TableError> {
        match self {
            Db::Sqlite(pool) => {
                let (sql, values) = statement.build(SqliteQueryBuilder);
                let rows = bind_sqlite(sqlx::query(AssertSqlSafe(sql)), &values.0).fetch_all(pool).await?;
                rows.into_iter().map(|row| read_sqlite_row(&row, hints)).collect()
            }
            Db::Postgres(pool) => {
                let (sql, values) = statement.build(PostgresQueryBuilder);
                // 같은 SQL 자리표에 정수와 실수, 날짜와 시각이 번갈아 들어온다. 문장만으로 캐시하면
                // 이전 요청의 타입으로 다음 요청의 이진 값을 읽어 상한 1이 0에 가까운 실수가 된다.
                let query = sqlx::query(AssertSqlSafe(sql)).persistent(false);
                let rows = bind_postgres(query, &values.0).fetch_all(pool).await?;
                rows.into_iter().map(|row| read_postgres_row(&row, hints)).collect()
            }
        }
    }
}

/// 읽은 칸을 어떤 꼴로 낼지 — SQLite 는 참거짓을 숫자로, 시각을 글자로 돌려주므로 열 종류로 되돌린다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Hint {
    Auto,
    Integer,
    Float,
    Text,
    Bool,
    Date,
    DateTime,
}

fn bind_sqlite<'q>(
    mut query: Query<'q, Sqlite, SqliteArguments>,
    values: &[SqlValue],
) -> Query<'q, Sqlite, SqliteArguments> {
    for value in values {
        query = match value {
            SqlValue::Bool(v) => query.bind(v.map(i64::from)),
            SqlValue::TinyInt(v) => query.bind(v.map(i64::from)),
            SqlValue::SmallInt(v) => query.bind(v.map(i64::from)),
            SqlValue::Int(v) => query.bind(v.map(i64::from)),
            SqlValue::BigInt(v) => query.bind(*v),
            SqlValue::TinyUnsigned(v) => query.bind(v.map(i64::from)),
            SqlValue::SmallUnsigned(v) => query.bind(v.map(i64::from)),
            SqlValue::Unsigned(v) => query.bind(v.map(i64::from)),
            SqlValue::BigUnsigned(v) => query.bind(v.map(|u| i64::try_from(u).unwrap_or(i64::MAX))),
            SqlValue::Float(v) => query.bind(v.map(f64::from)),
            SqlValue::Double(v) => query.bind(*v),
            SqlValue::String(v) => query.bind(v.clone()),
            SqlValue::Char(v) => query.bind(v.map(|c| c.to_string())),
            SqlValue::ChronoDate(v) => query.bind(v.map(|d| d.format("%Y-%m-%d").to_string())),
            SqlValue::ChronoDateTime(v) => query.bind(v.map(|d| d.format("%Y-%m-%d %H:%M:%S").to_string())),
            other => panic!("koko-table: SQLite 에 묶을 수 없는 값 {other:?}"),
        };
    }
    query
}

fn bind_postgres<'q>(
    mut query: Query<'q, Postgres, PgArguments>,
    values: &[SqlValue],
) -> Query<'q, Postgres, PgArguments> {
    for value in values {
        query = match value {
            SqlValue::Bool(v) => query.bind(*v),
            SqlValue::TinyInt(v) => query.bind(v.map(i16::from)),
            SqlValue::SmallInt(v) => query.bind(*v),
            SqlValue::Int(v) => query.bind(*v),
            SqlValue::BigInt(v) => query.bind(*v),
            SqlValue::TinyUnsigned(v) => query.bind(v.map(i16::from)),
            SqlValue::SmallUnsigned(v) => query.bind(v.map(i32::from)),
            SqlValue::Unsigned(v) => query.bind(v.map(i64::from)),
            SqlValue::BigUnsigned(v) => query.bind(v.map(|u| i64::try_from(u).unwrap_or(i64::MAX))),
            SqlValue::Float(v) => query.bind(*v),
            SqlValue::Double(v) => query.bind(*v),
            SqlValue::String(v) => query.bind(v.clone()),
            SqlValue::Char(v) => query.bind(v.map(|c| c.to_string())),
            SqlValue::ChronoDate(v) => query.bind(*v),
            SqlValue::ChronoDateTime(v) => query.bind(*v),
            other => panic!("koko-table: PostgreSQL 에 묶을 수 없는 값 {other:?}"),
        };
    }
    query
}

pub(crate) fn shape(value: Value, hint: Hint) -> Value {
    match (hint, value) {
        (_, Value::Null) => Value::Null,
        (Hint::Bool, Value::Number(n)) => Value::Bool(n.as_f64().unwrap_or(0.0) != 0.0),
        (Hint::Integer, Value::Number(n)) if n.is_f64() => {
            let f = n.as_f64().unwrap_or(f64::NAN);
            if f.is_finite() && f.fract() == 0.0 && f.abs() < 9.0e15 { Value::from(f as i64) } else { Value::Number(n) }
        }
        (Hint::Float, Value::Number(n)) if !n.is_f64() => {
            serde_json::Number::from_f64(n.as_f64().unwrap_or(0.0)).map(Value::Number).unwrap_or(Value::Null)
        }
        (Hint::DateTime, Value::String(s)) => match NaiveDateTime::parse_from_str(&s, "%Y-%m-%d %H:%M:%S%.f") {
            Ok(parsed) => Value::String(format_datetime(&parsed)),
            Err(_) => Value::String(s),
        },
        (_, other) => other,
    }
}

fn float_value(f: f64) -> Value {
    serde_json::Number::from_f64(f).map(Value::Number).unwrap_or(Value::Null)
}

fn read_sqlite_row(row: &SqliteRow, hints: &[Hint]) -> Result<Vec<Value>, TableError> {
    let mut out = Vec::with_capacity(hints.len());
    for (i, hint) in hints.iter().enumerate() {
        let raw = row.try_get_raw(i)?;
        if raw.is_null() {
            out.push(Value::Null);
            continue;
        }
        let kind = raw.type_info().name().to_string();
        let value = match kind.as_str() {
            "INTEGER" | "BOOLEAN" => Value::from(row.try_get_unchecked::<i64, _>(i)?),
            "REAL" | "NUMERIC" => float_value(row.try_get_unchecked::<f64, _>(i)?),
            "TEXT" | "DATE" | "TIME" | "DATETIME" => Value::String(row.try_get_unchecked::<String, _>(i)?),
            other => {
                return Err(TableError::internal("데이터베이스 오류", format!("읽을 수 없는 SQLite 값 종류 {other}")));
            }
        };
        out.push(shape(value, *hint));
    }
    Ok(out)
}

fn read_postgres_row(row: &PgRow, hints: &[Hint]) -> Result<Vec<Value>, TableError> {
    let mut out = Vec::with_capacity(hints.len());
    for (i, hint) in hints.iter().enumerate() {
        let raw = row.try_get_raw(i)?;
        if raw.is_null() {
            out.push(Value::Null);
            continue;
        }
        let kind = raw.type_info().name().to_string();
        let value = match kind.as_str() {
            "BOOL" => Value::Bool(row.try_get::<bool, _>(i)?),
            "INT2" => Value::from(row.try_get::<i16, _>(i)?),
            "INT4" => Value::from(row.try_get::<i32, _>(i)?),
            "INT8" => Value::from(row.try_get::<i64, _>(i)?),
            "FLOAT4" => float_value(f64::from(row.try_get::<f32, _>(i)?)),
            "FLOAT8" => float_value(row.try_get::<f64, _>(i)?),
            "TEXT" | "VARCHAR" | "BPCHAR" | "CHAR" | "NAME" => Value::String(row.try_get::<String, _>(i)?),
            "DATE" => Value::String(row.try_get::<NaiveDate, _>(i)?.format("%Y-%m-%d").to_string()),
            "TIMESTAMP" => Value::String(format_datetime(&row.try_get::<NaiveDateTime, _>(i)?)),
            "TIMESTAMPTZ" => Value::String(row.try_get::<DateTime<Utc>, _>(i)?.to_rfc3339()),
            other => {
                return Err(TableError::internal(
                    "데이터베이스 오류",
                    format!("읽을 수 없는 PostgreSQL 값 종류 {other}"),
                ));
            }
        };
        out.push(shape(value, *hint));
    }
    Ok(out)
}

// ── SQLite regexp_replace ──────────────────────────────

thread_local! {
    static REGEX_CACHE: RefCell<HashMap<String, Regex>> = RefCell::new(HashMap::new());
}

unsafe fn text_arg<'a>(value: *mut ffi::sqlite3_value) -> Option<&'a str> {
    unsafe {
        if ffi::sqlite3_value_type(value) == ffi::SQLITE_NULL {
            return None;
        }
        let ptr = ffi::sqlite3_value_text(value);
        if ptr.is_null() {
            return Some("");
        }
        let len = ffi::sqlite3_value_bytes(value) as usize;
        std::str::from_utf8(std::slice::from_raw_parts(ptr, len)).ok()
    }
}

unsafe fn result_error(ctx: *mut ffi::sqlite3_context, message: &CStr) {
    unsafe { ffi::sqlite3_result_error(ctx, message.as_ptr(), -1) };
}

/// `regexp_replace(text, pattern, replacement[, flags])` — PostgreSQL 과 같은 뜻(`g` 면 전부, `i` 면 대소문자 무시).
unsafe extern "C" fn regexp_replace_fn(
    ctx: *mut ffi::sqlite3_context,
    n_arg: c_int,
    args: *mut *mut ffi::sqlite3_value,
) {
    unsafe {
        let args = std::slice::from_raw_parts(args, n_arg as usize);
        let Some(text) = text_arg(args[0]) else {
            ffi::sqlite3_result_null(ctx);
            return;
        };
        let (Some(pattern), Some(replacement)) = (text_arg(args[1]), text_arg(args[2])) else {
            ffi::sqlite3_result_null(ctx);
            return;
        };
        let flags = if n_arg > 3 { text_arg(args[3]).unwrap_or("") } else { "" };
        let key = if flags.contains('i') { format!("(?i){pattern}") } else { pattern.to_string() };
        let replaced = REGEX_CACHE.with(|cache| {
            let mut cache = cache.borrow_mut();
            if !cache.contains_key(&key) {
                let compiled = Regex::new(&key).ok()?;
                cache.insert(key.clone(), compiled);
            }
            let regex = cache.get(&key)?;
            Some(if flags.contains('g') {
                regex.replace_all(text, NoExpand(replacement)).into_owned()
            } else {
                regex.replace(text, NoExpand(replacement)).into_owned()
            })
        });
        match replaced {
            Some(result) => {
                ffi::sqlite3_result_text(ctx, result.as_ptr().cast(), result.len() as c_int, ffi::SQLITE_TRANSIENT());
            }
            None => result_error(ctx, c"regexp_replace: 정규식을 읽지 못했다"),
        }
    }
}

/// SQLite 연결 하나에 `regexp_replace` 를 등록한다 — 직접 연 연결을 쓸 때.
pub async fn register_sqlite_functions(conn: &mut SqliteConnection) -> Result<(), sqlx::Error> {
    let mut handle = conn.lock_handle().await?;
    let raw = handle.as_raw_handle().as_ptr();
    for n_arg in [3, 4] {
        // SAFETY: 잠근 연결의 핸들이고, 함수는 인자만 읽고 결과를 SQLite 가 복사(TRANSIENT)하게 넘긴다
        let code = unsafe {
            ffi::sqlite3_create_function_v2(
                raw,
                c"regexp_replace".as_ptr(),
                n_arg,
                ffi::SQLITE_UTF8 | ffi::SQLITE_DETERMINISTIC,
                std::ptr::null_mut(),
                Some(regexp_replace_fn),
                None,
                None,
                None,
            )
        };
        if code != ffi::SQLITE_OK {
            return Err(sqlx::Error::Protocol(format!("regexp_replace 등록 실패 (SQLite 코드 {code})")));
        }
    }
    Ok(())
}

/// SQLite 풀 옵션 — 연결마다 `regexp_replace` 를 등록한다. 이 엔진에 줄 SQLite 풀은 이것으로 만든다.
pub fn sqlite_pool_options() -> SqlitePoolOptions {
    SqlitePoolOptions::new()
        .acquire_timeout(Duration::from_secs(30))
        .after_connect(|conn, _meta| Box::pin(async move { register_sqlite_functions(conn).await }))
}

//! `cargo run --features axum --example demo_shop -- --db PATH --port 8767`

mod models;
mod tablequery;
#[cfg(test)]
mod tests;

use std::collections::{BTreeMap, HashMap};
use std::io::Write;
use std::path::Path;
use std::sync::{Arc, LazyLock};
use std::time::Instant;

use axum::body::Bytes;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path as Route, RawQuery, Request, State};
use axum::http::{HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use kokotable_server::{
    ColumnType, Db, PAGE_SIZE_ALL, Pagination, PivotBody, PivotLongResult, Relation, RelationKind, Sorting, Table,
    TableError, TableRequest, run_table_request, sqlite_pool_options,
};
use regex::Regex;
use serde_json::{Value, json};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePool};
use tokio::sync::OnceCell;

const CACHE: &str = "public, max-age=3600";

static PRACTICE: LazyLock<BTreeMap<String, BTreeMap<String, String>>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../../scripts/real-data/tables.json")).expect("실습 표 정의 오류")
});

fn practice_type(kind: &str) -> ColumnType {
    match kind {
        "integer" => ColumnType::Integer,
        "number" => ColumnType::Number,
        "date" => ColumnType::Date,
        "boolean" => ColumnType::Boolean,
        "text" => ColumnType::Text,
        _ => panic!("지원하지 않는 실습 자료형: {kind}"),
    }
}

fn practice_tables() -> impl Iterator<Item = Table> {
    PRACTICE.iter().filter(|(name, _)| name.as_str() != "artist_tracks").map(|(name, fields)| {
        let mut table = Table::new(name);
        let mut search = Vec::new();
        for (field, kind) in fields {
            if kind == "text" {
                search.push(field.as_str());
            }
            table = table.column(field, practice_type(kind));
        }
        let child = match name.as_str() {
            "seoul" => Some(("estate", "complexes", "complex")),
            "complexes" => Some(("transactions", "seoul", "complex")),
            "performers" => Some(("tracks", "artist_tracks", "artistId")),
            "hits" => Some(("entries", "spotify", "song")),
            "weekly_hits" => Some(("entries", "gaon", "song")),
            _ => None,
        };
        if let Some((path, target, key)) = child {
            let mut relation = Relation::one_to_many(path, target, key, key);
            for (field, kind) in &PRACTICE[target] {
                relation = relation.column(field, practice_type(kind));
            }
            table = table.filter_relation(relation);
        }
        table
            .global_search(search)
            .limits(kokotable_server::TableLimits { max_page_size: Some(PAGE_SIZE_ALL), ..Default::default() })
    })
}

struct Resource {
    table: Table,
    all: OnceCell<Bytes>,
}

struct Shop {
    db: Db,
    resources: HashMap<String, Resource>,
    schema: Value,
}

fn not_found() -> TableError {
    TableError { status: 404, detail: "Not Found".into(), cause: None }
}

// 연산자 오류만 공통 응답으로 바꾸고 나머지는 axum의 경로와 줄 번호를 보존한다.
fn invalid_request(error: JsonRejection) -> TableError {
    let detail = error.body_text();
    let reason = detail.rsplit(": ").next().unwrap_or_default();
    if reason.starts_with(kokotable_server::INVALID_OPERATOR) {
        return TableError::bad_request(kokotable_server::INVALID_OPERATOR);
    }
    TableError::unprocessable(detail)
}

/// 읽기 전에 `check` 로 계약을 본다 — 읽고 나면 모르는 칸이 남지 않는다.
fn read<T: serde::de::DeserializeOwned>(
    body: Result<Json<Box<serde_json::value::RawValue>>, JsonRejection>,
    check: impl Fn(&Value) -> Result<(), TableError>,
) -> Result<T, TableError> {
    let Json(body) = body.map_err(|err| TableError::unprocessable(err.body_text()))?;
    let bytes = body.get().as_bytes();
    let Json(value) = Json::from_bytes(bytes).map_err(|err| TableError::unprocessable(err.body_text()))?;
    check(&value)?;
    let Json(request) = Json::from_bytes(bytes).map_err(invalid_request)?;
    Ok(request)
}

async fn query(
    State(shop): State<Arc<Shop>>,
    Route(name): Route<String>,
    body: Result<Json<Box<serde_json::value::RawValue>>, JsonRejection>,
) -> Result<Json<Value>, TableError> {
    let resource = shop.resources.get(&name).ok_or_else(not_found)?;
    let request: TableRequest = read(body, |value| {
        kokotable_server::axum::validate_sorting(value)?;
        kokotable_server::axum::validate_keys(value)
    })?;
    let start = Instant::now();
    let (mut result, statements) = tablequery::OPTIONS.run_with_sql(&shop.db, &resource.table, &request).await?;
    let data = std::mem::take(&mut result.data);
    let mut payload = serde_json::to_value(result).map_err(|err| TableError::internal("응답 변환 오류", err))?;
    payload["data"] = Value::Array(data.into_iter().map(Value::Object).collect());
    payload["meta"]["debug"] = json!({
        "sql": statements.join(";\n\n") + ";",
        "statements": statements.len(),
        "ms": start.elapsed().as_secs_f64() * 1000.0,
    });
    Ok(Json(payload))
}

async fn pivot(
    State(shop): State<Arc<Shop>>,
    Route(name): Route<String>,
    body: Result<Json<Box<serde_json::value::RawValue>>, JsonRejection>,
) -> Result<Json<PivotLongResult>, TableError> {
    if name != "orders" && !PRACTICE.contains_key(&name) {
        return Err(not_found());
    }
    let resource = shop.resources.get(&name).ok_or_else(not_found)?;
    let payload: PivotBody = read(body, |value| kokotable_server::axum::validate_keys(&value["request"]))?;
    let result =
        tablequery::OPTIONS.run_pivot(&shop.db, &resource.table, &payload.spec, payload.request.as_ref()).await?;
    Ok(Json(result))
}

async fn all(State(shop): State<Arc<Shop>>, Route(name): Route<String>) -> Result<Response, TableError> {
    let resource = shop.resources.get(&name).ok_or_else(not_found)?;
    if PRACTICE.contains_key(&name) {
        return Err(not_found());
    }
    let data = resource
        .all
        .get_or_try_init(|| async {
            let request = TableRequest {
                pagination: Pagination { page_index: 0, page_size: PAGE_SIZE_ALL },
                ..Default::default()
            };
            let result = run_table_request(&shop.db, &resource.table, &request).await?;
            serde_json::to_vec(&result.data).map(Bytes::from).map_err(|err| TableError::internal("응답 변환 오류", err))
        })
        .await?;
    Ok(([(header::CONTENT_TYPE, "application/json"), (header::CACHE_CONTROL, CACHE)], data.clone()).into_response())
}

async fn lookup(
    State(shop): State<Arc<Shop>>,
    Route(name): Route<String>,
    RawQuery(raw): RawQuery,
) -> Result<Response, TableError> {
    let Db::Sqlite(pool) = &shop.db else { unreachable!() };
    let params: HashMap<_, _> = form_urlencoded::parse(raw.as_deref().unwrap_or_default().as_bytes()).collect();
    let param = |key: &str| params.get(key).map(|v| v.as_ref()).unwrap_or("");
    let data = match name.as_str() {
        "regions" => {
            json!(
                sqlx::query_scalar::<_, String>("SELECT DISTINCT region FROM customers ORDER BY region")
                    .fetch_all(pool)
                    .await?
            )
        }
        "categories" => {
            json!(
                sqlx::query_scalar::<_, String>("SELECT DISTINCT category FROM products ORDER BY category")
                    .fetch_all(pool)
                    .await?
            )
        }
        "products" => {
            let rows = sqlx::query_as::<_, (i64, String, String)>(
                "SELECT idx, name, category FROM products WHERE (?1 = '' OR category = ?1) ORDER BY name, idx",
            )
            .bind(param("category"))
            .fetch_all(pool)
            .await?;
            rows.into_iter()
                .map(|(idx, name, category)| json!({ "idx": idx, "name": name, "category": category }))
                .collect()
        }
        "customers" => {
            let limit = match params.get("limit") {
                None => 2000,
                Some(text) => text
                    .parse::<i64>()
                    .ok()
                    .filter(|n| (1..=2000).contains(n))
                    .ok_or_else(|| TableError::unprocessable("limit 은 1 이상 2000 이하인 정수여야 합니다"))?,
            };
            let rows = sqlx::query_as::<_, (i64, String, String, String, String)>(
                "SELECT idx, name, grade, region, city FROM customers
                 WHERE (?1 = '' OR region = ?1) AND instr(lower(name), lower(?2)) > 0
                 ORDER BY name, idx LIMIT ?3",
            )
            .bind(param("region"))
            .bind(param("q"))
            .bind(limit)
            .fetch_all(pool)
            .await?;
            rows.into_iter()
                .map(|(idx, name, grade, region, city)| json!({ "idx": idx, "name": name, "grade": grade, "region": region, "city": city }))
                .collect()
        }
        _ => return Err(not_found()),
    };
    Ok(([(header::CACHE_CONTROL, CACHE)], Json(data)).into_response())
}

fn er_diagram(tables: &[Table]) -> String {
    let mut lines = vec!["erDiagram".to_owned()];
    let mut foreign_keys = Vec::new();
    for table in tables {
        for relation in table.relations.iter().filter(|r| !r.name.contains('.')) {
            let (parent, child, field) = match relation.kind {
                RelationKind::ManyToOne => (&relation.table, &table.name, &relation.local_key),
                RelationKind::OneToMany => (&table.name, &relation.table, &relation.remote_key),
            };
            lines.push(format!("    {parent} ||--o{{ {child} : \"{field}\""));
            foreign_keys.push((child, field));
        }
    }
    for table in tables {
        lines.push(format!("    {} {{", table.name));
        for column in &table.columns {
            let kind = match column.kind {
                ColumnType::Integer => "int",
                ColumnType::Boolean => "bool",
                ColumnType::DateTime => "datetime",
                _ => "string",
            };
            let tag = if column.name == table.primary_key {
                " PK"
            } else if foreign_keys.contains(&(&table.name, &column.name)) {
                " FK"
            } else {
                match column.name.as_str() {
                    "order_no" => " UK",
                    "memo" => " \"nullable\"",
                    _ => "",
                }
            };
            lines.push(format!("        {kind} {}{tag}", column.name));
        }
        lines.push("    }".into());
    }
    lines.join("\n")
}

async fn schema_payload(db: &Db, tables: &[Table]) -> Result<Value, TableError> {
    let request = TableRequest {
        pagination: Pagination { page_index: 0, page_size: 5 },
        sorting: vec![Sorting { id: "idx".into(), ..Default::default() }],
        ..Default::default()
    };
    let mut counts = json!({});
    let mut samples = json!({});
    for table in tables {
        // 스키마 표본은 응답 모델이 아니라 외래 키까지 포함한 원래 테이블의 앞 다섯 행이다.
        let mut physical = Table::new(&table.name);
        for column in &table.columns {
            physical = physical.column(&column.name, column.kind);
        }
        let result = run_table_request(db, &physical, &request).await?;
        counts[&table.name] = result.meta.total_count.into();
        samples[&table.name] = Value::Array(result.data.into_iter().map(Value::Object).collect());
    }
    Ok(json!({
        "modelsSource": include_str!("models.rs"),
        "tableQuerySource": include_str!("tablequery.rs"),
        "erDiagram": er_diagram(tables),
        "counts": counts,
        "samples": samples,
    }))
}

async fn cors(request: Request, next: Next) -> Response {
    static LOOPBACK: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$").unwrap());
    let origin =
        request.headers().get(header::ORIGIN).filter(|v| v.to_str().is_ok_and(|s| LOOPBACK.is_match(s))).cloned();
    let mut response = if request.method() == Method::OPTIONS && origin.is_some() {
        StatusCode::NO_CONTENT.into_response()
    } else {
        next.run(request).await
    };
    let headers = response.headers_mut();
    headers.append(header::VARY, HeaderValue::from_static("Origin"));
    if let Some(origin) = origin {
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
        headers.insert(header::ACCESS_CONTROL_ALLOW_METHODS, HeaderValue::from_static("GET, POST"));
        headers.insert(header::ACCESS_CONTROL_ALLOW_HEADERS, HeaderValue::from_static("Content-Type"));
    }
    response
}

async fn router(pool: SqlitePool) -> Result<Router, TableError> {
    let db = Db::from(pool);
    let tables = tablequery::tables();
    let schema = schema_payload(&db, &tables).await?;
    let package: Value = serde_json::from_str(include_str!("../../../../package.json")).expect("package.json 오류");
    let health = json!({ "ok": true, "contractVersion": package["koko"]["contractVersion"] });
    let resources = tables
        .into_iter()
        .chain(practice_tables())
        .map(|table| (table.name.clone(), Resource { table, all: OnceCell::new() }))
        .collect();
    Ok(Router::new()
        .route("/health", get(|| async { Json(health) }))
        .route("/schema", get(|State(shop): State<Arc<Shop>>| async move { Json(shop.schema.clone()) }))
        .route("/lookups/{name}", get(lookup))
        .route("/{name}/pivot", post(pivot))
        .route("/{name}/query", post(query))
        .route("/{name}/all", get(all))
        .layer(middleware::from_fn(cors))
        .with_state(Arc::new(Shop { db, resources, schema })))
}

async fn open(path: &Path) -> Result<SqlitePool, sqlx::Error> {
    let options = SqliteConnectOptions::new().filename(path).read_only(true).immutable(true).pragma("query_only", "ON");
    sqlite_pool_options().connect_with(options).await
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args_os().skip(1);
    let mut path = None;
    let mut port = 8767;
    while let Some(flag) = args.next() {
        let value = args.next().ok_or("사용법: --db PATH [--port PORT]")?;
        match flag.to_str() {
            Some("--db") => path = Some(value),
            Some("--port") => port = value.to_str().ok_or("포트 번호가 필요합니다")?.parse::<u16>()?,
            _ => return Err("사용법: --db PATH [--port PORT]".into()),
        }
    }
    let pool = open(Path::new(&path.ok_or("--db PATH 가 필요합니다")?)).await?;
    let app = router(pool).await?;
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    println!("listening http://{}", listener.local_addr()?);
    std::io::stdout().flush()?;
    axum::serve(listener, app).await?;
    Ok(())
}

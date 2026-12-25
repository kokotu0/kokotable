//! axum 도우미 — `POST /{table}/query` 와 `POST /{table}/pivot`(tests/conformance/README.md 'HTTP 약속').
//!
//! 오류는 `{"detail": "..."}` 와 그 상태(400 · 422 · 404 · 500)로 낸다. 쪽 번호·크기, 정렬과 피벗 스펙 오류는 400, 그 밖의 조회 본문 형식 오류는 422다.

use std::collections::HashMap;
use std::sync::Arc;

use ::axum::Json;
use ::axum::Router;
use ::axum::body::Bytes;
use ::axum::extract::{FromRequest, Path, Request, State};
use ::axum::http::StatusCode;
use ::axum::http::header::CONTENT_TYPE;
use ::axum::response::{IntoResponse, Response};
use ::axum::routing::post;
use serde_json::{Value, json};

use crate::{Db, PivotBody, Table, TableError, TableRequest, run_pivot, run_table_request};

impl IntoResponse for TableError {
    fn into_response(self) -> Response {
        let status = StatusCode::from_u16(self.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        let mut response = (status, Json(json!({ "detail": self.detail }))).into_response();
        if status == StatusCode::UNPROCESSABLE_ENTITY {
            response.extensions_mut().insert(self);
        }
        response
    }
}

struct Tables {
    db: Db,
    tables: HashMap<String, Arc<Table>>,
}

fn find(state: &Tables, name: &str) -> Result<Arc<Table>, TableError> {
    state.tables.get(name).cloned().ok_or_else(|| TableError { status: 404, detail: "Not Found".into(), cause: None })
}

/// JSON 본문 — 맨 앞 UTF-8 BOM 은 지운다(Windows 도구 · 일부 클라이언트가 붙여 보낸다). 머리 · 문법 오류 문구는 axum `Json` 과 같다.
struct JsonBody(Result<Value, String>);

impl<S: Send + Sync> FromRequest<S> for JsonBody {
    type Rejection = std::convert::Infallible;

    async fn from_request(request: Request, state: &S) -> Result<Self, Self::Rejection> {
        let json = request.headers().get(CONTENT_TYPE).and_then(|value| value.to_str().ok()).is_some_and(|value| {
            let mime = value.split(';').next().unwrap_or_default().trim();
            mime == "application/json" || mime.ends_with("+json")
        });
        if !json {
            return Ok(Self(Err("Expected request with `Content-Type: application/json`".into())));
        }
        let bytes = match Bytes::from_request(request, state).await {
            Ok(bytes) => bytes,
            Err(rejection) => return Ok(Self(Err(rejection.body_text()))),
        };
        let body = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(&bytes);
        Ok(Self(serde_json::from_slice(body).map_err(|err| format!("Failed to parse the request body as JSON: {err}"))))
    }
}

fn query_body(payload: JsonBody) -> Result<TableRequest, TableError> {
    let body = payload.0.map_err(TableError::unprocessable)?;
    let contract = "request: 계약(table-request.schema.json)에 맞지 않는다 —";
    for (path, fields) in [("pagination", ["pageIndex", "pageSize"]), ("groupExpansion", ["offset", "limit"])] {
        let Some(object) = body.get(path) else { continue };
        if path == "groupExpansion" && object.is_null() {
            continue;
        }
        if !object.is_object() {
            return Err(TableError::unprocessable(format!("{contract} /{path} must be object")));
        }
        for key in fields {
            let Some(value) = object.get(key) else { continue };
            if let Err(rule) = crate::request::nonnegative_integer(value) {
                let detail = format!("{contract} /{path}/{key} {rule}");
                return Err(if path == "pagination" {
                    TableError::bad_request(detail)
                } else {
                    TableError::unprocessable(detail)
                });
            }
        }
    }
    validate_sorting(&body)?;
    validate_keys(&body)?;
    serde_json::from_value(body).map_err(|err| {
        let message = err.to_string();
        if message == crate::request::INVALID_OPERATOR || message.starts_with("groupingTransforms:") {
            TableError::bad_request(message)
        } else {
            TableError::unprocessable(message)
        }
    })
}

/// 별도 조회 라우트에서도 정렬 형식 오류를 같은 경로와 상태로 돌려준다.
pub fn validate_sorting(body: &Value) -> Result<(), TableError> {
    if let Some(sorting) = body.get("sorting") {
        let invalid = |path: &str, expected: &str| {
            TableError::bad_request(format!(
                "request: 계약(table-request.schema.json)에 맞지 않는다 — /sorting{path} must be {expected}"
            ))
        };
        let items = sorting.as_array().ok_or_else(|| invalid("", "array"))?;
        for (index, item) in items.iter().enumerate() {
            if !item.is_object() {
                return Err(invalid(&format!("/{index}"), "object"));
            }
            if !item["id"].is_string() {
                return Err(invalid(&format!("/{index}/id"), "string"));
            }
            if item.get("desc").is_some_and(|desc| !desc.is_boolean()) {
                return Err(invalid(&format!("/{index}/desc"), "boolean"));
            }
            if !item["key"].is_null() && !item["key"].is_string() {
                return Err(invalid(&format!("/{index}/key"), "string or null"));
            }
        }
    }
    Ok(())
}

/// 계약에 없는 칸이면 400. 읽을 때는 모르는 칸이 버려지므로, 별도 조회 라우트에서는 읽기 전에 부른다.
/// 피벗 본문에서는 `request` 를 넘긴다.
pub fn validate_keys(body: &Value) -> Result<(), TableError> {
    fn known(path: &str, value: &Value, keys: &[&str]) -> Result<(), TableError> {
        let rule = if value.is_array() {
            "must be object".to_string() // serde 는 이름 없는 목록도 차례대로 칸에 넣는다
        } else {
            let mut names = value.as_object().into_iter().flat_map(|object| object.keys());
            let Some(key) = names.find(|key| !keys.contains(&key.as_str())) else { return Ok(()) };
            format!("must NOT have additional properties ('{key}')")
        };
        Err(TableError::bad_request(format!("request: 계약(table-request.schema.json)에 맞지 않는다 — {path} {rule}")))
    }
    fn each(path: &str, value: &Value, keys: &[&str]) -> Result<(), TableError> {
        let mut items = value.as_array().into_iter().flatten().enumerate();
        items.try_for_each(|(index, item)| known(&format!("{path}/{index}"), item, keys))
    }
    const FILTER: [&str; 2] = ["id", "value"];

    known(
        "/",
        body,
        &[
            "columnFilterFns",
            "columnFilters",
            "filterStages",
            "globalFilter",
            "globalfilterFns",
            "globalFilterFields",
            "virtualColumns",
            "pagination",
            "sorting",
            "grouping",
            "groupExpansion",
            "aggregation",
            "groupingTransforms",
        ],
    )?;
    known("/pagination", &body["pagination"], &["pageIndex", "pageSize"])?;
    known("/groupExpansion", &body["groupExpansion"], &["path", "offset", "limit"])?;
    each("/groupExpansion/path", &body["groupExpansion"]["path"], &["key", "value"])?;
    each("/sorting", &body["sorting"], &["id", "desc", "key"])?;
    each("/columnFilters", &body["columnFilters"], &FILTER)?;
    each("/filterStages", &body["filterStages"], &["columnFilters", "columnFilterFns"])?;
    for (index, stage) in body["filterStages"].as_array().into_iter().flatten().enumerate() {
        each(&format!("/filterStages/{index}/columnFilters"), &stage["columnFilters"], &FILTER)?;
    }
    for (name, column) in body["virtualColumns"].as_object().into_iter().flatten() {
        known(&format!("/virtualColumns/{name}"), column, &["expr", "type"])?;
    }
    Ok(())
}

async fn query(
    State(state): State<Arc<Tables>>,
    Path(name): Path<String>,
    payload: JsonBody,
) -> Result<Response, TableError> {
    let table = find(&state, &name)?;
    let request = query_body(payload)?;
    Ok(Json(run_table_request(&state.db, &table, &request).await?).into_response())
}

async fn pivot(
    State(state): State<Arc<Tables>>,
    Path(name): Path<String>,
    payload: JsonBody,
) -> Result<Response, TableError> {
    let table = find(&state, &name)?;
    let body = payload.0.ok().filter(Value::is_object);
    let body = body.ok_or_else(|| TableError::bad_request(crate::pivot::INVALID_SPEC))?;
    validate_keys(&body["request"])?;
    let payload: PivotBody = serde_json::from_value(body).map_err(|err| {
        TableError::bad_request(if err.to_string() == crate::request::INVALID_OPERATOR {
            crate::request::INVALID_OPERATOR
        } else {
            crate::pivot::INVALID_SPEC
        })
    })?;
    Ok(Json(run_pivot(&state.db, &table, &payload.spec, payload.request.as_ref()).await?).into_response())
}

/// 표 여럿을 `POST /{table}/query` · `POST /{table}/pivot` 으로 연다.
///
/// ```no_run
/// # async fn demo(db: kokotable_server::Db, orders: kokotable_server::Table) {
/// let app = axum::Router::new().nest("/api", kokotable_server::axum::router(db, [orders]));
/// let listener = tokio::net::TcpListener::bind("127.0.0.1:8080").await.unwrap();
/// axum::serve(listener, app).await.unwrap();
/// # }
/// ```
pub fn router<I>(db: Db, tables: I) -> Router
where
    I: IntoIterator<Item = Table>,
{
    let tables = tables.into_iter().map(|table| (table.name.clone(), Arc::new(table))).collect();
    Router::new()
        .route("/{table}/query", post(query))
        .route("/{table}/pivot", post(pivot))
        .with_state(Arc::new(Tables { db, tables }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use ::axum::body::{Body, to_bytes};
    use tower::ServiceExt;

    #[test]
    fn 계약의_칸은_모두_받고_모르는_칸은_400() {
        let schema: Value =
            serde_json::from_str(include_str!("../../../contract/table-request.schema.json")).expect("계약 스키마");
        let keys = |object: &Value| object["properties"].as_object().unwrap().keys().cloned().collect::<Vec<_>>();
        let filled = |object: &Value| Value::Object(keys(object).into_iter().map(|key| (key, Value::Null)).collect());
        let defs = &schema["$defs"];
        let mut group = filled(&defs["StrictGroupExpansion"]);
        group["path"] = json!([filled(&defs["StrictGroupPathItem"])]);
        let mut stage = filled(&defs["FilterStage"]);
        stage["columnFilters"] = json!([filled(&defs["ColumnFilter"])]);
        let mut body = filled(&schema);
        body["pagination"] = filled(&defs["Pagination"]);
        body["groupExpansion"] = group;
        body["sorting"] = json!([filled(&defs["Sorting"])]);
        body["columnFilters"] = json!([filled(&defs["ColumnFilter"])]);
        body["filterStages"] = json!([stage]);
        body["virtualColumns"] = json!({ "v": filled(&defs["StrictVirtualColumnDef"]) });
        validate_keys(&body).unwrap();

        for path in [
            "",
            "/pagination",
            "/groupExpansion",
            "/groupExpansion/path/0",
            "/sorting/0",
            "/columnFilters/0",
            "/filterStages/0",
            "/filterStages/0/columnFilters/0",
            "/virtualColumns/v",
        ] {
            let mut wrong = body.clone();
            wrong.pointer_mut(path).unwrap()["oops"] = json!(1);
            let error = validate_keys(&wrong).unwrap_err();
            assert_eq!(error.status, 400);
            let shown = if path.is_empty() { "/" } else { path };
            assert!(
                error.detail.ends_with(&format!("— {shown} must NOT have additional properties ('oops')")),
                "{}",
                error.detail
            );
            *wrong.pointer_mut(path).unwrap() = json!(["idx", 1]);
            let error = validate_keys(&wrong).unwrap_err();
            assert!(error.detail.ends_with(&format!("— {shown} must be object")), "{}", error.detail);
        }
    }

    #[tokio::test]
    async fn 라우터도_모르는_칸을_400_으로_거절한다() {
        let db = Db::connect("sqlite::memory:").await.unwrap();
        let app = router(db, [Table::new("orders").column("idx", crate::ColumnType::Integer)]);
        let spec = json!({ "axes": [[], []], "values": [{ "agg": "COUNT", "source": "idx" }] });
        for (path, body) in [
            ("/orders/query", json!({ "reducedColumns": {} })),
            ("/orders/pivot", json!({ "request": { "reducedColumns": {} }, "spec": spec })),
            ("/orders/pivot", json!([{ "reducedColumns": {} }, spec])),
        ] {
            let request =
                Request::post(path).header(CONTENT_TYPE, "application/json").body(Body::from(body.to_string()));
            let response = app.clone().oneshot(request.unwrap()).await.unwrap();
            assert_eq!(response.status(), 400, "{path}");
            let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
            let named = String::from_utf8_lossy(&bytes).contains("reducedColumns");
            assert_eq!(named, body.is_object(), "{path}");
        }
    }
}

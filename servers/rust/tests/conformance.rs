//! 공통 시험 묶음(tests/conformance/) — Rust 실행기.
//!
//! `modes` 에 "server" 가 든 케이스를 씨앗 DB 위의 표 선언(examples/conformance)으로 돌려 기대값과 견준다.
//! SQLite(메모리)는 늘, PostgreSQL 은 `KOKO_CONFORMANCE_PG_URL` 이 있을 때 돈다(tests/conformance/conformance-pg.sh 가 띄워 넘긴다).
//! 비교 규칙은 tests/conformance/compare.mjs 와 같다(README '비교'). 오류 케이스는 행이 없는 표에서도 한 번 더 돌려
//! 400 이 행과 상관없이 요청만 보고 나는지 본다.

#[path = "../examples/conformance/support.rs"]
mod support;

use std::collections::BTreeMap;

use kokotable_server::{Db, PivotSpec, SourceRequest, Table, TableError, TableRequest, run_pivot, run_table_request};
use serde_json::{Value, json};

const UNKNOWN_KEY: &str = "must NOT have additional properties";

struct Case {
    area: String,
    name: String,
    table: String,
    request: Value,
    pivot: Option<Value>,
    expect: Value,
}

fn load_cases() -> Vec<Case> {
    let dir = support::conformance_dir().join("cases");
    let mut files: Vec<_> =
        std::fs::read_dir(&dir).expect("케이스 폴더").filter_map(Result::ok).map(|e| e.path()).collect();
    files.retain(|path| path.extension().is_some_and(|ext| ext == "json"));
    files.sort();
    let mut out = Vec::new();
    for path in files {
        let area = path.file_stem().unwrap().to_string_lossy().to_string();
        let doc: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        for case in doc["cases"].as_array().unwrap() {
            let modes = case["modes"].as_array().unwrap();
            if !modes.iter().any(|m| m == "server") {
                continue;
            }
            let request = match case.get("requestRef").and_then(Value::as_str) {
                Some(reference) => {
                    let file: Value =
                        serde_json::from_str(&std::fs::read_to_string(support::repo_root().join(reference)).unwrap())
                            .unwrap();
                    file["request"].clone()
                }
                None => case.get("request").cloned().unwrap_or(json!({})),
            };
            let request = if request.is_null() { json!({}) } else { request };
            // 모르는 칸은 axum 기능에 든 validate_keys 가 막는다 — 그 기능 없이는 물을 곳이 없다
            let unknown_key = case["expect"]["error"]["detail"].as_str().is_some_and(|text| text.contains(UNKNOWN_KEY));
            if unknown_key && cfg!(not(feature = "axum")) {
                continue;
            }
            out.push(Case {
                area: area.clone(),
                name: case["case"].as_str().unwrap().to_string(),
                table: case["table"].as_str().unwrap().to_string(),
                request,
                pivot: case.get("pivot").cloned(),
                // 이 서버는 목록 안의 목록과 줄인 열을 아직 답하지 못한다 — 그 케이스는 400 이어야 한다
                expect: if case["needs"] == "lists" {
                    json!({"error": {"status": 400}})
                } else {
                    case["expect"].clone()
                },
            });
        }
    }
    out
}

// ── 비교 (compare.mjs 와 같은 규칙) ──────────────────────────────

/// 숫자는 상대 오차 1e-9 까지 같다. 정수 1500 과 실수 1500.0 은 같고, 참 · 거짓은 숫자와 다르다.
fn same_value(expected: &Value, actual: &Value) -> bool {
    match (expected, actual) {
        (Value::Number(a), Value::Number(b)) => {
            let (a, b) = (a.as_f64().unwrap(), b.as_f64().unwrap());
            (a - b).abs() <= 1e-9 * 1f64.max(a.abs()).max(b.abs())
        }
        (Value::Array(a), Value::Array(b)) => a.len() == b.len() && a.iter().zip(b).all(|(x, y)| same_value(x, y)),
        (Value::Object(a), Value::Object(b)) => {
            a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| same_value(v, w)))
        }
        (a, b) => a == b,
    }
}

fn is_ordered(case: &Case) -> bool {
    if let Some(ordered) = case.expect.get("ordered").and_then(Value::as_bool) {
        return ordered;
    }
    case.request.get("sorting").and_then(Value::as_array).is_some_and(|s| !s.is_empty())
}

/// 실행기가 맞춘 모양 — 표 응답 또는 피벗 응답 또는 오류.
enum Actual {
    Table(Value),
    Pivot(Value),
    Error(TableError),
}

fn sorted_ids(ids: &[Value]) -> Vec<Value> {
    let mut list = ids.to_vec();
    list.sort_by(|a, b| a.as_f64().partial_cmp(&b.as_f64()).unwrap());
    list
}

/// 피벗 축의 이름 — README 'HTTP 약속' 의 규칙.
fn axis_name(axis: &Value) -> String {
    let text = |key: &str| axis.get(key).and_then(Value::as_str);
    // 빈 별칭과 `none` 변환은 적지 않은 것과 같다
    match (text("alias").filter(|alias| !alias.is_empty()), text("transform").filter(|transform| *transform != "none"))
    {
        (Some(alias), _) => alias.into(),
        (None, Some(transform)) => format!("{}_{transform}", text("source").unwrap_or_default()),
        (None, None) => text("source").unwrap_or_default().into(),
    }
}

fn compare(case: &Case, actual: &Actual) -> Vec<String> {
    let expect = &case.expect;
    let mut problems = Vec::new();
    if let Some(error) = expect.get("error") {
        let Actual::Error(got) = actual else {
            return vec![format!("오류 {} 를 기대했는데 성공했다", error["status"])];
        };
        if error["status"].as_u64() != Some(u64::from(got.status)) {
            problems.push(format!("오류 상태: 기대 {} · 받음 {}", error["status"], got.status));
        }
        if let Some(whole) = error.get("detail").and_then(Value::as_str)
            && got.detail != whole
        {
            problems.push(format!("오류 문구: 기대 {whole:?} · 받음 {:?}", got.detail));
        }
        if let Some(prefix) = error.get("detailPrefix").and_then(Value::as_str)
            && !got.detail.starts_with(prefix)
        {
            problems.push(format!("오류 문구: 기대 앞부분 {prefix:?} · 받음 {:?}", got.detail));
        }
        if let Some(part) = error.get("detailContains").and_then(Value::as_str)
            && !got.detail.contains(part)
        {
            problems.push(format!("오류 문구: 기대 포함 {part:?} · 받음 {:?}", got.detail));
        }
        return problems;
    }
    match actual {
        Actual::Error(error) => vec![format!("오류가 났다: {error}")],
        Actual::Table(body) => {
            let data = body["data"].as_array().cloned().unwrap_or_default();
            let ids: Vec<Value> = data.iter().map(|row| row["idx"].clone()).collect();
            if let Some(want) = expect.get("ids").and_then(Value::as_array) {
                if is_ordered(case) {
                    if !same_value(&Value::Array(want.clone()), &Value::Array(ids.clone())) {
                        problems.push(format!("ids (순서까지): 기대 {want:?} · 받음 {ids:?}"));
                    }
                } else if !same_value(&Value::Array(sorted_ids(want)), &Value::Array(sorted_ids(&ids))) {
                    problems.push(format!("ids (집합): 기대 {:?} · 받음 {:?}", sorted_ids(want), sorted_ids(&ids)));
                }
            }
            if let Some(want) = expect.get("rowCount")
                && want != &body["meta"]["total_count"]
            {
                problems.push(format!("rowCount: 기대 {want} · 받음 {}", body["meta"]["total_count"]));
            }
            if let Some(want) = expect.get("globalFilterFields").and_then(Value::as_array) {
                // 전역 검색이 실제로 본 열 — 차례는 뜻이 없어 집합으로 본다
                let names = |list: &Vec<Value>| {
                    let mut names: Vec<String> = list.iter().filter_map(|v| v.as_str().map(String::from)).collect();
                    names.sort();
                    names
                };
                let got = body["meta"]["globalFilterFields"].as_array().map(names);
                if got.as_ref() != Some(&names(want)) {
                    problems.push(format!(
                        "globalFilterFields: 기대 {want:?} · 받음 {}",
                        body["meta"]["globalFilterFields"]
                    ));
                }
            }
            for want in expect.get("rows").and_then(Value::as_array).into_iter().flatten() {
                let Some(got) = data.iter().find(|row| row["idx"] == want["idx"]) else {
                    problems.push(format!("rows: idx={} 행이 없다", want["idx"]));
                    continue;
                };
                for (key, value) in want.as_object().unwrap() {
                    let got_value = got.get(key).cloned().unwrap_or(Value::Null);
                    if !same_value(value, &got_value) {
                        problems.push(format!("rows[idx={}].{key}: 기대 {value} · 받음 {got_value}", want["idx"]));
                    }
                }
            }
            if let Some(want) = expect.get("groups").and_then(Value::as_array) {
                match body["groups"]["nodes"].as_array() {
                    None => problems.push(format!("groups: 그룹 노드가 없다 (받은 값 {})", body["groups"])),
                    Some(got) if got.len() != want.len() => {
                        let values: Vec<&Value> = got.iter().map(|g| &g["group_value"]).collect();
                        problems.push(format!("groups: 기대 {}개 · 받음 {}개 {values:?}", want.len(), got.len()));
                    }
                    Some(got) => {
                        for (i, (w, g)) in want.iter().zip(got).enumerate() {
                            if !same_value(&w["value"], &g["group_value"]) {
                                problems.push(format!(
                                    "groups[{i}].value: 기대 {} · 받음 {}",
                                    w["value"], g["group_value"]
                                ));
                            }
                            if w["count"] != g["count"] {
                                problems.push(format!("groups[{i}].count: 기대 {} · 받음 {}", w["count"], g["count"]));
                            }
                            if let Some(aggregates) = w.get("aggregates") {
                                let got_aggregates =
                                    if g["aggregates"].is_null() { json!({}) } else { g["aggregates"].clone() };
                                if !same_value(aggregates, &got_aggregates) {
                                    problems.push(format!(
                                        "groups[{i}].aggregates: 기대 {aggregates} · 받음 {got_aggregates}"
                                    ));
                                }
                            }
                        }
                    }
                }
            }
            problems
        }
        Actual::Pivot(body) => {
            if let Some(want) = expect.get("pivot").and_then(Value::as_array) {
                let key = |dims: &Value| -> String {
                    let sorted: BTreeMap<String, Value> =
                        dims.as_object().unwrap().iter().map(|(k, v)| (k.clone(), v.clone())).collect();
                    serde_json::to_string(&sorted).unwrap()
                };
                let facts = body["facts"].as_array().cloned().unwrap_or_default();
                if facts.len() != want.len() {
                    let dims: Vec<&Value> = facts.iter().map(|f| &f["dim_values"]).collect();
                    problems.push(format!(
                        "pivot: 칸 수 기대 {} · 받음 {} (받은 칸 {dims:?})",
                        want.len(),
                        facts.len()
                    ));
                }
                for w in want {
                    let Some(got) = facts.iter().find(|f| key(&f["dim_values"]) == key(&w["dims"])) else {
                        problems.push(format!("pivot: 칸 {} 이 없다", w["dims"]));
                        continue;
                    };
                    for (k, v) in w["values"].as_object().unwrap() {
                        let got_value = got["values"].get(k).cloned().unwrap_or(Value::Null);
                        if !same_value(v, &got_value) {
                            problems.push(format!("pivot {} {k}: 기대 {v} · 받음 {got_value}", w["dims"]));
                        }
                    }
                }
                if expect.get("ordered") == Some(&Value::Bool(true)) {
                    let spec = case.pivot.as_ref().expect("피벗 스펙");
                    let axes: Vec<String> = spec["axes"][0].as_array().expect("행 축").iter().map(axis_name).collect();
                    let order = |facts: &[Value], dims: &str| {
                        let mut rows: Vec<Vec<Value>> = Vec::new();
                        for fact in facts {
                            let row = axes.iter().map(|name| fact[dims][name].clone()).collect();
                            if !rows.contains(&row) {
                                rows.push(row);
                            }
                        }
                        rows
                    };
                    let (want, got) = (order(want, "dims"), order(&facts, "dim_values"));
                    if want != got {
                        problems.push(format!("피벗 행 순서: 기대 {want:?} · 받음 {got:?}"));
                    }
                }
            }
            problems
        }
    }
}

// ── 실행 ──────────────────────────────

async fn run_case(db: &Db, tables: &[Table], case: &Case) -> Actual {
    let table = tables.iter().find(|t| t.name == case.table).expect("선언된 표");
    // 라우터처럼 읽기 전에 모르는 칸을 본다
    #[cfg(feature = "axum")]
    if let Err(error) = kokotable_server::axum::validate_keys(&case.request) {
        return Actual::Error(error);
    }
    let result = match &case.pivot {
        Some(spec) => {
            let spec: PivotSpec = serde_json::from_value(spec.clone()).expect("피벗 스펙");
            let source: Option<SourceRequest> = if case.request.as_object().is_some_and(|o| o.is_empty()) {
                None
            } else {
                Some(serde_json::from_value(case.request.clone()).expect("소스 요청"))
            };
            run_pivot(db, table, &spec, source.as_ref()).await.map(|r| Actual::Pivot(serde_json::to_value(r).unwrap()))
        }
        None => {
            let request: TableRequest = match serde_json::from_value(case.request.clone()) {
                Ok(request) => request,
                Err(error) if error.to_string().starts_with("groupingTransforms:") => {
                    return Actual::Error(TableError::bad_request(error.to_string()));
                }
                Err(error) => panic!("표 요청: {error}"),
            };
            run_table_request(db, table, &request).await.map(|r| Actual::Table(serde_json::to_value(r).unwrap()))
        }
    };
    result.unwrap_or_else(Actual::Error)
}

async fn run_all(label: &str, seeded: Db, empty: Db) {
    let tables = support::tables();
    let cases = load_cases();
    assert!(cases.len() >= 200, "서버 케이스가 너무 적다: {}", cases.len());
    let mut failures = Vec::new();
    let mut by_area: BTreeMap<String, (usize, usize)> = BTreeMap::new();
    for case in &cases {
        let mut problems = compare(case, &run_case(&seeded, &tables, case).await);
        if case.expect.get("error").is_some() {
            // 400 은 요청만 보고 낸다 — 행이 없는 표에서도 같은 오류
            for problem in compare(case, &run_case(&empty, &tables, case).await) {
                problems.push(format!("(행이 없는 표) {problem}"));
            }
        }
        let tally = by_area.entry(case.area.clone()).or_default();
        if problems.is_empty() {
            tally.0 += 1;
        } else {
            tally.1 += 1;
            failures.push(format!(
                "✗ [{}] {} ({})\n    {}\n    요청: {}{}",
                case.area,
                case.name,
                case.table,
                problems.join("\n    "),
                case.request,
                case.pivot.as_ref().map(|p| format!(" 피벗: {p}")).unwrap_or_default()
            ));
        }
    }
    for (area, (pass, fail)) in &by_area {
        println!(
            "{} {area}: {pass} 통과{}",
            if *fail > 0 { "✗" } else { "✓" },
            if *fail > 0 { format!(" · {fail} 실패") } else { String::new() }
        );
    }
    println!("공통 시험 묶음 ({label}): {}/{} 통과", cases.len() - failures.len(), cases.len());
    assert!(failures.is_empty(), "{} 케이스 실패:\n{}", failures.len(), failures.join("\n"));
}

#[tokio::test(flavor = "multi_thread")]
async fn conformance_sqlite() {
    let seeded = Db::connect("sqlite::memory:").await.unwrap();
    support::load_seed(&seeded, true).await;
    let empty = Db::connect("sqlite::memory:").await.unwrap();
    support::load_seed(&empty, false).await;
    run_all("SQLite", seeded, empty).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn conformance_postgres() {
    let Ok(url) = std::env::var("KOKO_CONFORMANCE_PG_URL") else {
        eprintln!("KOKO_CONFORMANCE_PG_URL 이 없어 PostgreSQL 은 건너뛴다");
        return;
    };
    // 소수와 정수 상한을 바꿔 보낼 때 같은 SQL 문의 인자 타입이 연결에 남는지도 검사한다.
    let seeded = Db::Postgres(sqlx::postgres::PgPoolOptions::new().max_connections(1).connect(&url).await.unwrap());
    support::reset_postgres(&seeded).await;
    support::load_seed(&seeded, true).await;
    // 행이 없는 표는 같은 DB 의 다른 스키마에 — search_path 로 가른다
    seeded.execute("DROP SCHEMA IF EXISTS koko_empty CASCADE").await.unwrap();
    seeded.execute("CREATE SCHEMA koko_empty").await.unwrap();
    let separator = if url.contains('?') { '&' } else { '?' };
    let empty_url = format!("{url}{separator}options=-c%20search_path%3Dkoko_empty");
    let empty = Db::connect(&empty_url).await.expect("PostgreSQL 연결(빈 스키마)");
    support::load_seed(&empty, false).await;
    run_all("PostgreSQL", seeded, empty).await;
}

#[test]
fn reversed_pivot_rows_are_a_problem() {
    for (axis, name) in [
        (json!({"source":"a"}), "a"),
        (json!({"source":"a", "transform":"none"}), "a"),
        (json!({"source":"a", "transform":"none", "alias":""}), "a"),
        (json!({"source":"a", "transform":"month"}), "a_month"),
    ] {
        let facts = |key: &str, values: [i32; 2]| values.map(|v| json!({key: {name: v}, "values": {}})).to_vec();
        let case = Case {
            area: String::new(),
            name: String::new(),
            table: String::new(),
            request: json!({}),
            pivot: Some(json!({"axes": [[axis], []]})),
            expect: json!({"pivot": facts("dims", [1, 2]), "ordered": true}),
        };
        let answer = |values| Actual::Pivot(json!({"facts": facts("dim_values", values)}));
        assert_eq!(compare(&case, &answer([1, 2])), Vec::<String>::new());
        assert_eq!(compare(&case, &answer([2, 1])).len(), 1, "{axis}", axis = case.pivot.as_ref().unwrap());
    }
}

#[test]
fn strict_filter_stages() {
    let stage = json!({"columnFilters":[{"id":"score","value":50}]});
    for stages in [
        Value::Null,
        json!([]),
        json!(vec![stage; 9]),
        json!([{"columnFilters":[]}]),
        json!([{"columnFilters":[{"id":" ","value":1}]}]),
        json!([{"columnFilters":[{"id":"score"}]}]),
        json!([{"columnFilters":[{"id":"score","value":1,"extra":1}]}]),
        json!([{"columnFilters":[{"id":"score","value":1}],"extra":1}]),
        json!([{"columnFilters":[{"id":"score","value":1}],"columnFilterFns":{"score":"bad"}}]),
        json!([{"columnFilters":[{"id":"score","value":1},{"id":"score","value":2}]}]),
    ] {
        assert!(serde_json::from_value::<TableRequest>(json!({"filterStages":stages})).is_err(), "{stages}");
    }
    assert!(serde_json::to_value(TableRequest::default()).unwrap().get("filterStages").is_none());
}

#[tokio::test]
async fn unsupported_operator_in_constructed_request() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    let table = support::tables().into_iter().find(|table| table.name == "stage_rows").unwrap();
    let mut request: TableRequest = serde_json::from_value(json!({
        "filterStages":[{"columnFilters":[{"id":"score","value":50}]}]
    }))
    .unwrap();
    for operator in ["topPercent", "bottomPercent", "unknownOperator"] {
        request.source.filter_stages[0].column_filter_fns.insert("score".into(), operator.into());
        let err = run_table_request(&db, &table, &request).await.err().unwrap();
        assert_eq!(err.status, 400);
        assert_eq!(err.detail, kokotable_server::INVALID_OPERATOR);
    }
}

#[tokio::test]
async fn eight_stages_sqlite() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    support::load_seed(&db, true).await;
    let table = support::tables().into_iter().find(|table| table.name == "stage_rows").unwrap();
    let stage = json!({"columnFilters":[{"id":"score","value":80}],"columnFilterFns":{"score":"greaterThanOrEqualTo"}});
    let request = serde_json::from_value(json!({"filterStages":vec![stage;8]})).unwrap();
    let response = run_table_request(&db, &table, &request).await.unwrap();
    assert_eq!(response.data.len(), 1);
}

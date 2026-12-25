//! 공통 시험 묶음의 씨앗과 표 선언 — 시험(`tests/conformance.rs`)과 HTTP 본보기(`examples/server.rs`)가 함께 쓴다.
//!
//! 표 선언은 `tests/conformance/seed/tables.json` 을 이 crate 의 선언 API 로 옮긴 것이다. 씨앗은 DDL(`schema.<방언>.sql`)을
//! 돌리고 `rows.json` 을 README '씨앗' 의 저장 꼴로 넣는다 — 다른 언어의 백엔드와 같은 바이트가 되게.
#![allow(dead_code)]

use std::path::PathBuf;

use kokotable_server::{ColumnType, Db, Dialect, Relation, Table};
use sea_query::{Alias, Query, Value as SqlValue};
use serde_json::Value;

/// 저장소 루트 — `KOKO_FRONTEND_ROOT` 가 있으면 그것.
pub fn repo_root() -> PathBuf {
    match std::env::var_os("KOKO_FRONTEND_ROOT") {
        Some(root) => PathBuf::from(root),
        None => PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.."),
    }
}

pub fn conformance_dir() -> PathBuf {
    repo_root().join("tests/conformance")
}

#[path = "../p90.rs"]
pub mod percentile;

/// `tests/conformance/seed/tables.json` 과 같은 뜻의 표 선언.
pub fn tables() -> Vec<Table> {
    let mut tables = vec![
        Table::new("customers")
            .column("idx", ColumnType::Integer)
            .column("name", ColumnType::Text)
            .enum_column("grade", ["VIP", "GOLD", "NORMAL"])
            .column("region", ColumnType::Text)
            .global_search(["name", "grade", "region"]),
        Table::new("orders")
            .aggregation("p90", ColumnType::is_numeric, percentile::p90)
            .column("idx", ColumnType::Integer)
            .column("order_no", ColumnType::Text)
            .column("name", ColumnType::Text)
            .enum_column("status", ["대기", "진행", "완료", "취소"])
            .column("amount", ColumnType::Integer)
            .column("rate", ColumnType::Number)
            .column("region", ColumnType::Text)
            .column("memo", ColumnType::Text)
            .column("paid", ColumnType::Boolean)
            .column("created_at", ColumnType::DateTime)
            .column("due_date", ColumnType::Date)
            .column("planned_process_date", ColumnType::DateTime)
            .hidden_column("customer_idx", ColumnType::Integer)
            .hidden_column("secret", ColumnType::Text)
            .hidden_column("deleted", ColumnType::Boolean)
            .relation(
                Relation::many_to_one("customer", "customers", "customer_idx", "idx")
                    .column("idx", ColumnType::Integer)
                    .column("name", ColumnType::Text)
                    .column("grade", ColumnType::Enum)
                    .column("region", ColumnType::Text),
            )
            .relation(
                Relation::one_to_many("items", "order_items", "idx", "order_idx")
                    .column("idx", ColumnType::Integer)
                    .column("sku", ColumnType::Text)
                    .column("unit_price", ColumnType::Integer)
                    .column("qty", ColumnType::Integer)
                    .soft_delete("deleted"),
            )
            .soft_delete("deleted")
            .global_search(["order_no", "name", "status", "region", "memo", "customer.name"]),
        Table::new("order_items")
            .column("idx", ColumnType::Integer)
            .column("order_idx", ColumnType::Integer)
            .column("sku", ColumnType::Text)
            .column("unit_price", ColumnType::Integer)
            .column("qty", ColumnType::Integer)
            .hidden_column("deleted", ColumnType::Boolean)
            .computed("line_total", ColumnType::Integer, "unit_price * qty")
            .soft_delete("deleted")
            .global_search(["sku"]),
        Table::new("percentile_rows")
            .aggregation("p90", ColumnType::is_numeric, percentile::p90)
            .column("idx", ColumnType::Integer)
            .column("name", ColumnType::Text)
            .column("amount", ColumnType::Integer)
            .global_search(["name"]),
        Table::new("parity_rows")
            .column("idx", ColumnType::Integer)
            .column("name", ColumnType::Text)
            .column("amount", ColumnType::Integer)
            .global_search(["name"]),
        Table::new("stage_rows")
            .column("idx", ColumnType::Integer)
            .column("name", ColumnType::Text)
            .column("region", ColumnType::Text)
            .column("score", ColumnType::Integer)
            .column("amount", ColumnType::Number)
            .global_search(["name", "region"]),
        Table::new("period_rows")
            .column("idx", ColumnType::Integer)
            .column("name", ColumnType::Text)
            .column("created_at", ColumnType::DateTime)
            .global_search(["name"]),
        Table::new("shipments")
            .column("idx", ColumnType::Integer)
            .column("no", ColumnType::Text)
            .enum_column("status", ["대기", "완료"])
            .column("amount", ColumnType::Integer)
            .hidden_column("customer_idx", ColumnType::Integer)
            .relation(
                Relation::many_to_one("customer", "customers", "customer_idx", "idx")
                    .column("idx", ColumnType::Integer)
                    .column("name", ColumnType::Text)
                    .column("grade", ColumnType::Enum)
                    .column("region", ColumnType::Text),
            )
            .relation(
                Relation::one_to_many("lines", "shipment_lines", "idx", "shipment_idx")
                    .column("idx", ColumnType::Integer)
                    .column("product", ColumnType::Text)
                    .column("qty", ColumnType::Integer)
                    .soft_delete("deleted"),
            )
            .global_search(["no", "status"]),
        Table::new("shipment_lines")
            .column("idx", ColumnType::Integer)
            .column("shipment_idx", ColumnType::Integer)
            .column("product", ColumnType::Text)
            .column("qty", ColumnType::Integer)
            .hidden_column("deleted", ColumnType::Boolean)
            .relation(
                Relation::one_to_many("parts", "shipment_parts", "idx", "line_idx")
                    .column("idx", ColumnType::Integer)
                    .column("part", ColumnType::Text)
                    .column("qty", ColumnType::Integer)
                    .soft_delete("deleted"),
            )
            .soft_delete("deleted")
            .global_search(["product"]),
        Table::new("shipment_parts")
            .column("idx", ColumnType::Integer)
            .column("line_idx", ColumnType::Integer)
            .column("part", ColumnType::Text)
            .column("qty", ColumnType::Integer)
            .hidden_column("deleted", ColumnType::Boolean)
            .soft_delete("deleted")
            .global_search(["part"]),
    ];
    for table in &mut tables {
        table.period_date = chrono::NaiveDate::from_ymd_opt(2026, 2, 15);
    }
    tables
}

fn statements(sql: &str) -> Vec<String> {
    let body: Vec<&str> = sql.lines().filter(|line| !line.trim_start().starts_with("--")).collect();
    body.join("\n").split(';').map(str::trim).filter(|s| !s.is_empty()).map(String::from).collect()
}

/// rows.json 의 값 → README '씨앗' 의 저장 꼴.
fn stored(dialect: Dialect, kind: ColumnType, value: &Value) -> SqlValue {
    let sqlite = dialect == Dialect::Sqlite;
    match (kind, value) {
        (ColumnType::Integer, Value::Null) => SqlValue::BigInt(None),
        (ColumnType::Number, Value::Null) => SqlValue::Double(None),
        (ColumnType::Boolean, Value::Null) if sqlite => SqlValue::BigInt(None),
        (ColumnType::Boolean, Value::Null) => SqlValue::Bool(None),
        (ColumnType::Date, Value::Null) if sqlite => SqlValue::String(None),
        (ColumnType::Date, Value::Null) => SqlValue::ChronoDate(None),
        (ColumnType::DateTime, Value::Null) if sqlite => SqlValue::String(None),
        (ColumnType::DateTime, Value::Null) => SqlValue::ChronoDateTime(None),
        (_, Value::Null) => SqlValue::String(None),
        (ColumnType::Integer, v) => SqlValue::BigInt(v.as_i64()),
        (ColumnType::Number, v) => SqlValue::Double(v.as_f64()),
        (ColumnType::Boolean, v) if sqlite => SqlValue::BigInt(v.as_bool().map(i64::from)),
        (ColumnType::Boolean, v) => SqlValue::Bool(v.as_bool()),
        (ColumnType::Date, v) if sqlite => SqlValue::String(v.as_str().map(String::from)),
        (ColumnType::Date, v) => SqlValue::ChronoDate(
            v.as_str().map(|s| chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d").expect("씨앗 날짜")),
        ),
        (ColumnType::DateTime, v) => {
            let moment =
                v.as_str().map(|s| chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S").expect("씨앗 시각"));
            if sqlite {
                SqlValue::String(moment.map(|m| m.format("%Y-%m-%d %H:%M:%S").to_string()))
            } else {
                SqlValue::ChronoDateTime(moment)
            }
        }
        (_, v) => SqlValue::String(v.as_str().map(String::from)),
    }
}

/// DDL 을 돌리고 `with_rows` 면 rows.json 을 넣는다.
pub async fn load_seed(db: &Db, with_rows: bool) {
    let dialect = db.dialect();
    let file = match dialect {
        Dialect::Sqlite => "seed/schema.sqlite.sql",
        Dialect::Postgres => "seed/schema.postgres.sql",
    };
    let ddl = std::fs::read_to_string(conformance_dir().join(file)).expect("씨앗 DDL");
    for statement in statements(&ddl) {
        db.execute(&statement).await.expect("씨앗 DDL 실행");
    }
    if !with_rows {
        return;
    }
    let rows: Value =
        serde_json::from_str(&std::fs::read_to_string(conformance_dir().join("seed/rows.json")).unwrap()).unwrap();
    let declared = tables();
    for (name, list) in rows.as_object().unwrap() {
        if name.starts_with('$') {
            continue;
        }
        let list = list.as_array().unwrap();
        let Some(first) = list.first() else { continue };
        let table = declared.iter().find(|t| &t.name == name).expect("선언된 씨앗 표");
        let columns: Vec<&String> = first.as_object().unwrap().keys().collect();
        let mut insert = Query::insert();
        insert.into_table(Alias::new(name)).columns(columns.iter().map(|c| Alias::new(c.as_str())));
        for row in list {
            let values = columns.iter().map(|column| {
                let kind = table.find_column(column).map(|c| c.kind).expect("선언된 씨앗 열");
                stored(dialect, kind, row.get(column.as_str()).unwrap_or(&Value::Null)).into()
            });
            insert.values_panic(values);
        }
        db.execute_statement(&insert).await.expect("씨앗 행 넣기");
    }
}

/// 시험 DB 의 public 스키마를 비운다 — 같은 DB 로 여러 번 돌려도 씨앗이 겹치지 않는다.
pub async fn reset_postgres(db: &Db) {
    db.execute("DROP SCHEMA IF EXISTS public CASCADE").await.expect("스키마 지우기");
    db.execute("CREATE SCHEMA public").await.expect("스키마 만들기");
}

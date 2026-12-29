//! 응답 모양 — 공통 시험 묶음이 견주지 않는 칸(N:1 객체 · 1:N 목록 · 시각 꼴 · 숨긴 열)이 Python 서버의 응답과 같은 꼴인지.

#[path = "../examples/conformance/support.rs"]
mod support;

use kokotable_server::{
    ColumnType, Db, PivotBody, Relation, Table, TableRequest, run_pivot, run_table_request, run_table_request_with_sql,
};
use serde_json::json;

async fn seeded() -> Db {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    support::load_seed(&db, true).await;
    db
}

#[tokio::test]
async fn order_rows_carry_relations_and_wall_clock_times() {
    let db = seeded().await;
    let tables = support::tables();
    let orders = tables.iter().find(|t| t.name == "orders").unwrap();
    let request: TableRequest = serde_json::from_value(json!({
        "sorting": [{ "id": "idx" }],
        "pagination": { "pageIndex": 0, "pageSize": 1 },
        "virtualColumns": { "vc": { "expr": "{amount} / 4", "type": "number" } }
    }))
    .unwrap();
    let response = serde_json::to_value(run_table_request(&db, orders, &request).await.unwrap()).unwrap();
    assert_eq!(response["meta"]["total_count"], 14);
    assert_eq!(response["groups"], serde_json::Value::Null);
    let row = &response["data"][0];
    assert_eq!(row["created_at"], "2026-01-10T09:00:00");
    assert_eq!(row["due_date"], "2026-01-15");
    assert_eq!(row["paid"], true);
    assert_eq!(row["rate"], 0.1);
    assert_eq!(row["vc"], 375.0);
    assert_eq!(row["customer"], json!({ "idx": 1, "name": "김하늘", "grade": "VIP", "region": "서울" }));
    assert_eq!(
        row["items"],
        json!([
            { "idx": 1, "sku": "A", "unit_price": 500, "qty": 2 },
            { "idx": 2, "sku": "B", "unit_price": 250, "qty": 2 }
        ])
    );
    for hidden in ["secret", "customer_idx", "deleted"] {
        assert!(row.get(hidden).is_none(), "숨긴 열 {hidden} 이 응답에 실렸다");
    }
}

#[tokio::test]
async fn deleted_children_are_not_listed() {
    let db = seeded().await;
    let tables = support::tables();
    let orders = tables.iter().find(|t| t.name == "orders").unwrap();
    let request: TableRequest = serde_json::from_value(json!({
        "columnFilters": [{ "id": "idx", "value": 5 }],
        "columnFilterFns": { "idx": "equals" },
        "pagination": { "pageIndex": 0, "pageSize": 10 }
    }))
    .unwrap();
    let response = serde_json::to_value(run_table_request(&db, orders, &request).await.unwrap()).unwrap();
    assert_eq!(response["data"][0]["items"], json!([]));
}

#[tokio::test]
async fn pivot_month_axis_and_metadata() {
    let db = seeded().await;
    let tables = support::tables();
    let orders = tables.iter().find(|t| t.name == "orders").unwrap();
    let body: PivotBody = serde_json::from_value(json!({
        "spec": {
            "axes": [[{ "source": "created_at", "transform": "month" }], [{ "source": "paid" }]],
            "values": [{ "agg": "SUM", "source": "amount" }]
        }
    }))
    .unwrap();
    let result =
        serde_json::to_value(run_pivot(&db, orders, &body.spec, body.request.as_ref()).await.unwrap()).unwrap();
    assert_eq!(result["total_source_rows"], 14);
    assert_eq!(result["dimensions"][0]["source"], "created_at_month");
    let labels: Vec<&str> =
        result["dimensions"][0]["values"].as_array().unwrap().iter().map(|v| v["label"].as_str().unwrap()).collect();
    assert!(labels.contains(&"1월"));
    assert_eq!(
        result["values_meta"][0]["available_aggs"],
        json!(["SUM", "COUNT", "AVG", "MIN", "MAX", "COUNT_DISTINCT"])
    );
}

#[tokio::test]
async fn pivot_attributes_use_page_keys_not_aliases_and_preserve_facts() {
    use kokotable_server::{ColumnTransform, TableQueryOptions};
    use std::collections::HashMap;

    let db = seeded().await;
    let orders = support::tables().into_iter().find(|t| t.name == "orders").unwrap();
    let mut body: PivotBody = serde_json::from_value(json!({"spec": {
        "axes": [[{"source":"idx"}], [{"source":"created_at","transform":"month","alias":"period"}]],
        "values": [{"agg":"SUM","source":"amount"}], "subtotals":true,
        "group_pagination":{"enabled":true,"page_size":2,"page":1}
    }}))
    .unwrap();
    let plain = serde_json::to_value(run_pivot(&db, &orders, &body.spec, None).await.unwrap()).unwrap();
    assert_eq!(plain["dimensions"][0]["values"][0], json!({"raw":1,"label":"1"}));
    let mut calls = Vec::new();
    let mut wire = TableQueryOptions::default()
        .run_pivot_with_attributes(&db, &orders, &body.spec, None, async |source, transform, keys| {
            calls.push((source.to_owned(), transform, keys.to_vec()));
            let fields = json!({"code":source,"active":true,"rank":0.5,"note":null});
            Ok(HashMap::from([(json!(1), fields.as_object().unwrap().clone()), (json!(99), Default::default())]))
        })
        .await
        .unwrap();
    assert_eq!(
        calls,
        vec![
            ("idx".into(), ColumnTransform::None, vec![json!(1), json!(2)]),
            ("created_at".into(), ColumnTransform::Month, vec![json!(1)])
        ]
    );
    for (i, source) in ["idx", "created_at"].iter().enumerate() {
        let fields = wire["dimensions"][i]["values"][0].as_object_mut().unwrap().remove("attributes");
        assert_eq!(fields, Some(json!({"code":source,"active":true,"rank":0.5,"note":null})));
    }
    assert_eq!(wire, plain);

    let invalid = TableQueryOptions::default()
        .run_pivot_with_attributes(&db, &orders, &body.spec, None, async |_, _, _| {
            Ok(HashMap::from([(json!(1), serde_json::from_value(json!({"bad":[]})).unwrap())]))
        })
        .await
        .unwrap_err();
    assert_eq!(invalid.status, 500);
    body.spec.axes.0[0].alias = Some("period".into());
    TableQueryOptions::default()
        .run_pivot_with_attributes(&db, &orders, &body.spec, None, async |_, _, _| panic!("겹친 이름"))
        .await
        .unwrap();
}

#[tokio::test]
async fn pivot_conditional_subtotals_skip_only_scalar_additive_axes() {
    let db = seeded().await;
    let orders = support::tables().into_iter().find(|t| t.name == "orders").unwrap();
    let axis = |key: &str, n| {
        (0..n).map(|i| json!({"source":"customer.region", "alias":format!("{key}{i}")})).collect::<Vec<_>>()
    };
    let spec = |conditional, agg| -> PivotBody {
        serde_json::from_value(json!({"spec": {
            "axes": [axis("r", 6), axis("c", 5)], "values": [{"source":"amount", "agg":agg}],
            "subtotals":true, "subtotals_if_many":conditional
        }}))
        .unwrap()
    };
    let mut body = spec(true, "SUM");
    use serde::Deserialize;
    let mut wire = serde_json::to_value(&spec(false, "SUM").spec).unwrap();
    wire["subtotals_if_many"] = json!(true);
    assert_eq!(kokotable_server::PivotSpec::deserialize(wire.clone()).unwrap(), body.spec);
    wire["values"][0] = json!({"source":"amount", "agg":"AVG", "aggs":["AVG"]});
    assert!(kokotable_server::PivotSpec::deserialize(wire.clone()).unwrap().subtotals);
    wire["values"][0]["aggs"] = json!(["AVG", "SUM", "COUNT"]);
    assert!(!kokotable_server::PivotSpec::deserialize(wire).unwrap().subtotals);
    let result = run_pivot(&db, &orders, &body.spec, None).await.unwrap();
    assert!(!result.facts.is_empty() && result.facts.iter().all(|f| f.rolled_up.is_empty()));
    for strict in [spec(false, "SUM"), spec(true, "COUNT_DISTINCT")] {
        assert!(run_pivot(&db, &orders, &strict.spec, None).await.unwrap_err().detail.contains("41개, 최대 35"));
    }
    body.spec.axes.0[0].source = "items.qty".into();
    assert!(run_pivot(&db, &orders, &body.spec, None).await.unwrap_err().detail.contains("items.qty"));
}

#[tokio::test]
async fn pivot_counts_what_every_declaration_of_one_source_needs() {
    let db = seeded().await;
    let orders = support::tables().into_iter().find(|t| t.name == "orders").unwrap();
    let run = async |body: serde_json::Value| {
        let body: PivotBody = serde_json::from_value(body).unwrap();
        serde_json::to_value(run_pivot(&db, &orders, &body.spec, body.request.as_ref()).await.unwrap()).unwrap()
    };
    let axes = json!([[{ "source": "region" }], []]);
    let sum = json!({ "source": "amount", "agg": "SUM", "aggs": ["SUM"] });
    let merged = run(json!({ "spec": { "axes": axes, "values": [
        { "source": "amount", "agg": "SUM", "aggs": ["SUM", "AVG"], "alias": "금액" },
        { "source": "amount", "agg": "AVG", "aggs": ["AVG"] }
    ] } }))
    .await;
    assert_eq!(
        merged["values_meta"],
        json!([{ "source": "amount", "label": "금액", "available_aggs": ["SUM", "AVG", "COUNT"] }])
    );
    assert_eq!(merged["facts"][0]["values"].as_object().unwrap().len(), 3);
    let open = run(json!({ "spec": { "axes": axes, "values": [sum, { "source": "amount", "agg": "MAX" }] } })).await;
    assert_eq!(open["values_meta"][0]["available_aggs"].as_array().unwrap().len(), 6);
    let having = run(json!({ "spec": { "axes": axes, "values": [sum], "having": [
        { "source": "amount", "agg": "MIN", "operator": "gt", "value": 0 },
        { "source": "idx", "agg": "MAX", "operator": "gt", "value": 0 }
    ] } }))
    .await;
    assert_eq!(having["values_meta"].as_array().unwrap().len(), 1);
    assert_eq!(having["values_meta"][0]["available_aggs"], json!(["SUM", "MIN"]));
    // 정렬이 쓰는 집계가 칸에 없으면 모든 행이 0 으로 같아져 축 값 순서가 됐다
    let sorted = run(json!({ "spec": { "axes": axes, "values": [sum],
        "sort": { "value": "amount", "agg": "MIN", "direction": "asc" } } }))
    .await;
    let regions: Vec<_> = sorted["facts"].as_array().unwrap().iter().map(|f| &f["dim_values"]["region"]).collect();
    assert_eq!(regions, [&json!(null), &json!("서울"), &json!("부산"), &json!("대구")]);
    // 7번은 금액이 NULL, 11번은 실제 0
    let average = run(json!({
        "request": { "columnFilters": [{ "id": "idx", "value": [7, 11] }], "columnFilterFns": { "idx": "inArray" } },
        "spec": { "axes": [[{ "source": "idx" }], []], "values": [{ "source": "amount", "agg": "AVG", "aggs": ["AVG"] }] }
    }))
    .await;
    for (i, count) in [0.0, 1.0].into_iter().enumerate() {
        assert_eq!(average["facts"][i]["values"], json!({ "amount@@AVG": 0.0, "amount@@COUNT": count }));
    }
}

/// 문자열 "None"과 SQL NULL은 정렬 순위와 동점 처리에서 다른 행이다.
#[tokio::test]
async fn pivot_sorts_literal_none_separately_from_null() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    db.execute("CREATE TABLE scores (idx INTEGER PRIMARY KEY, region TEXT, amount INTEGER)").await.unwrap();
    db.execute("INSERT INTO scores VALUES (1,'None',10),(2,NULL,90)").await.unwrap();
    let table = Table::new("scores")
        .column("idx", ColumnType::Integer)
        .column("region", ColumnType::Text)
        .column("amount", ColumnType::Integer);
    for agg in ["AVG", "SUM"] {
        for (direction, expected) in [("desc", json!([null, "None"])), ("asc", json!(["None", null]))] {
            for paged in [false, true] {
                let spec = json!({
                    "axes": [[{"source":"region"}], []], "values": [{"source":"amount", "agg":agg}],
                    "sort": {"value":"amount", "agg":agg, "direction":direction},
                    "group_pagination": {"enabled":paged, "page":1, "page_size":2}
                });
                let result = run_pivot(&db, &table, &serde_json::from_value(spec).unwrap(), None).await.unwrap();
                let order: Vec<_> = result.facts.iter().map(|f| &f.dim_values["region"]).collect();
                assert_eq!(json!(order), expected, "{agg} {direction} paged={paged}");
            }
        }
    }
}

/// 평균 · 최소 · 최대 · 고유 개수의 정렬은 칸을 더하지 않고 원본에서 다시 센 행의 값을 따른다.
#[tokio::test]
async fn pivot_sorts_rows_by_metrics_that_cells_cannot_add_up_to() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    // 평균은 A 80 · B 52.5 · C 10 인데 B 의 칸을 더하면 160 이다
    for sql in [
        "CREATE TABLE scores (idx INTEGER PRIMARY KEY, region TEXT, name TEXT, status TEXT, amount INTEGER)",
        "INSERT INTO scores VALUES (1,'A','a','x',70),(2,'A','a','x',80),(3,'A','a','x',90),(4,'B','p','x',50),
         (5,'B','p','y',50),(6,'B','q','z',60),(7,'B','r','x',50),(8,'C','c','y',10)",
    ] {
        db.execute(sql).await.unwrap();
    }
    let table = ["region", "name", "status"]
        .into_iter()
        .fold(Table::new("scores").column("idx", ColumnType::Integer), |t, name| t.column(name, ColumnType::Text))
        .column("amount", ColumnType::Integer);
    let order = async |agg: &str, direction: &str, rows: &[&str], more: serde_json::Value| {
        let axis: Vec<_> = rows.iter().map(|source| json!({ "source": source })).collect();
        let spec = json!({
            "axes": [axis, [{ "source": "status" }]],
            "values": [{ "source": "amount", "agg": "SUM", "aggs": ["SUM"] }],
            "sort": { "value": "amount", "agg": agg, "direction": direction, "column": more["column"] },
            "group_pagination": { "enabled": more["page"].is_u64(), "page": more["page"].as_u64().unwrap_or(1), "page_size": 1 }
        });
        let result = run_pivot(&db, &table, &serde_json::from_value(spec).unwrap(), None).await.unwrap();
        let mut seen = String::new();
        for fact in result.facts {
            let name = fact.dim_values[*rows.last().unwrap()].as_str().unwrap();
            if !seen.contains(name) {
                seen.push_str(name);
            }
        }
        seen
    };
    let paged = async |agg: &str, direction: &str, rows: &[&str], column: serde_json::Value| {
        let mut pages = String::new();
        for page in 1..=5 {
            pages += &order(agg, direction, rows, json!({ "page": page, "column": column })).await;
        }
        pages
    };
    let nested = ["region", "name"];
    let x = json!({ "status": "x" });
    for agg in ["AVG", "MIN", "MAX", "COUNT_DISTINCT"] {
        let tied = agg == "COUNT_DISTINCT"; // p · q · r 이 모두 1 이면 이름 차례다
        for (direction, regions, names, chosen) in [
            ("desc", "ABC", if tied { "apqrc" } else { "aqprc" }, "aprqc"),
            ("asc", "CBA", if tied { "cpqra" } else { "cprqa" }, "prqac"),
        ] {
            assert_eq!(order(agg, direction, &["region"], json!({})).await, regions, "{agg} {direction}");
            assert_eq!(order(agg, direction, &nested, json!({})).await, names, "{agg} {direction}");
            // 쪽을 나눠도 같은 차례다
            assert_eq!(paged(agg, direction, &nested, json!(null)).await, names, "{agg} {direction}");
            // 고른 열에 칸이 없는 행(q · c)은 방향과 관계없이 뒤다
            assert_eq!(order(agg, direction, &nested, json!({ "column": x })).await, chosen, "{agg} {direction}");
            assert_eq!(paged(agg, direction, &nested, x.clone()).await, chosen, "{agg} {direction}");
        }
    }
    assert_eq!(order("SUM", "desc", &nested, json!({})).await, "apqrc");
    let region = ["region"];
    assert_eq!(order("COUNT", "desc", &region, json!({})).await, "BAC");
    // 합과 건수도 쪽을 나눈 오름차순에서 칸이 없는 C 를 0 으로 치지 않는다
    for agg in ["SUM", "COUNT"] {
        for (direction, regions) in [("desc", "ABC"), ("asc", "BAC")] {
            assert_eq!(order(agg, direction, &region, json!({ "column": x })).await, regions, "{agg} {direction}");
            assert_eq!(paged(agg, direction, &region, x.clone()).await, regions, "{agg} {direction}");
        }
    }
    // 값이 모두 NULL 인 평균(N)은 실제 0(Z)과 달리 뒤에 선다. 칸에 싣는 값은 둘 다 0 이다
    db.execute("INSERT INTO scores VALUES (9,'N','n','x',NULL),(10,'N','n','y',NULL),(11,'Z','z','x',0)")
        .await
        .unwrap();
    for (direction, regions, chosen) in [("desc", "ABCZN", "ABZCN"), ("asc", "ZCBAN", "ZBACN")] {
        assert_eq!(order("AVG", direction, &region, json!({})).await, regions, "{direction}");
        assert_eq!(paged("AVG", direction, &region, json!(null)).await, regions, "{direction}");
        assert_eq!(order("AVG", direction, &region, json!({ "column": x })).await, chosen, "{direction}");
        assert_eq!(paged("AVG", direction, &region, x.clone()).await, chosen, "{direction}");
    }
    // 합도 평균도 S 와 T 가 같다. 말단 행의 값(l 20 · k 10)이 갈래의 차례를 바꾸거나 섞지 않는다
    db.execute("DELETE FROM scores").await.unwrap();
    db.execute(
        "INSERT INTO scores VALUES (12,'S','g','x',15),(13,'S','h','x',15),(14,'T','k','x',10),(15,'T','l','x',20)",
    )
    .await
    .unwrap();
    for (direction, names) in [("desc", "ghlk"), ("asc", "ghkl")] {
        for agg in ["SUM", "AVG"] {
            assert_eq!(order(agg, direction, &nested, json!({})).await, names, "{agg} {direction}");
            assert_eq!(paged(agg, direction, &nested, json!(null)).await, names, "{agg} {direction}");
        }
    }
}

#[test]
fn conditional_subtotals_use_the_weights_of_the_whole_source() {
    let subtotals = |values: serde_json::Value, having: serde_json::Value| {
        let spec: kokotable_server::PivotSpec = serde_json::from_value(json!({
            "axes": [[{ "source": "region" }], []], "values": values, "having": having,
            "subtotals": true, "subtotals_if_many": true
        }))
        .unwrap();
        spec.subtotals
    };
    let open = json!({ "source": "amount", "agg": "SUM" });
    let only = |agg: &str, listed: &str| json!({ "source": "amount", "agg": agg, "aggs": [listed] });
    let having = json!([{ "source": "amount", "agg": "AVG", "operator": "gt", "value": 0 }]);
    assert!(!subtotals(json!([open, only("AVG", "AVG")]), json!([])));
    assert!(!subtotals(json!([only("AVG", "AVG"), only("SUM", "SUM")]), json!([])));
    assert!(!subtotals(json!([only("SUM", "SUM")]), having.clone()));
    assert!(subtotals(json!([only("AVG", "AVG"), only("MAX", "MAX")]), json!([])));
    assert!(subtotals(json!([only("MAX", "MAX")]), having));
    assert!(subtotals(json!([open, only("SUM", "COUNT_DISTINCT")]), json!([])));
}

#[tokio::test]
async fn pivot_subtotals_add_exact_vertex_facts() {
    let db = seeded().await;
    let tables = support::tables();
    let orders = tables.iter().find(|t| t.name == "orders").unwrap();
    let spec = |subtotals: bool| -> PivotBody {
        serde_json::from_value(json!({
            "spec": {
                "axes": [[{ "source": "region" }], [{ "source": "status" }]],
                "values": [{ "agg": "COUNT_DISTINCT", "source": "status", "aggs": ["COUNT_DISTINCT"] }],
                "subtotals": subtotals
            }
        }))
        .unwrap()
    };
    let plain = serde_json::to_value(run_pivot(&db, orders, &spec(false).spec, None).await.unwrap()).unwrap();
    let result = serde_json::to_value(run_pivot(&db, orders, &spec(true).spec, None).await.unwrap()).unwrap();
    let facts = result["facts"].as_array().unwrap();
    let leaf: Vec<_> = facts.iter().filter(|f| f.get("rolled_up").is_none()).cloned().collect();
    let rolled: Vec<_> = facts.iter().filter(|f| f.get("rolled_up").is_some()).collect();
    assert_eq!(serde_json::Value::Array(leaf.clone()), plain["facts"]);
    assert_eq!(result["dimensions"], plain["dimensions"]);
    let mut regions: Vec<_> = leaf.iter().map(|f| f["dim_values"]["region"].clone()).collect();
    regions.dedup();
    let mut statuses: Vec<_> = leaf.iter().map(|f| f["dim_values"]["status"].to_string()).collect();
    statuses.sort();
    statuses.dedup();
    // 차례: (1,0) 행 합계 → (0,1) 열 합계 → (0,0) 총계
    assert_eq!(rolled.len(), regions.len() + statuses.len() + 1);
    for fact in &rolled[..regions.len()] {
        assert_eq!(fact["rolled_up"], json!(["status"]));
        // 상태의 고유 개수 = 그 지역의 상태 칸 수 — 칸끼리 더한 값이 아니다
        let cells = leaf.iter().filter(|f| f["dim_values"]["region"] == fact["dim_values"]["region"]).count();
        assert_eq!(fact["values"]["status@@COUNT_DISTINCT"], json!(cells as f64));
    }
    assert_eq!(
        *rolled.last().unwrap(),
        &json!({ "dim_values": {}, "values": { "status@@COUNT_DISTINCT": statuses.len() as f64 }, "rolled_up": ["region", "status"] })
    );
}

#[tokio::test]
async fn values_that_cannot_be_read_are_bad_requests() {
    let db = seeded().await;
    let table = support::tables().into_iter().find(|table| table.name == "orders").unwrap();
    let huge = json!({"virtualColumns":{"v":{"expr":"9".repeat(309),"type":"number"}}});
    let err = run_table_request(&db, &table, &serde_json::from_value(huge).unwrap()).await.err().unwrap();
    assert_eq!(err.status, 400, "{}", err.detail);
    // 쪽을 나누지 않는 피벗도 정렬 열의 값을 읽는다
    let body = json!({
        "axes": [[{"source":"region"}], [{"source":"created_at"}]],
        "values": [{"source":"amount", "agg":"SUM"}],
        "sort": {"value":"amount", "column":{"created_at":"abc"}}
    });
    let err = run_pivot(&db, &table, &serde_json::from_value(body).unwrap(), None).await.err().unwrap();
    assert_eq!(err.status, 400, "{}", err.detail);
}

#[tokio::test]
async fn unknown_relation_operator_is_a_bad_request() {
    let db = seeded().await;
    let tables = support::tables();
    let orders = tables.iter().find(|t| t.name == "orders").unwrap();
    let request: TableRequest = serde_json::from_value(json!({
        "columnFilters": [{ "id": "items", "value": "x" }],
        "columnFilterFns": { "items": "contains" },
        "pagination": { "pageIndex": 0, "pageSize": 10 }
    }))
    .unwrap();
    let error = run_table_request(&db, orders, &request).await.unwrap_err();
    assert_eq!(error.status, 400);
    assert!(
        error.detail.starts_with("orders: 해석할 수 없는 컬럼 경로 — items: 관계 경로에는 관계 연산자"),
        "{}",
        error.detail
    );
}

#[test]
fn duplicate_and_builtin_aggregation_names_are_rejected() {
    use kokotable_server::{ColumnType, Table};
    let table = Table::new("test").aggregation("p90", ColumnType::is_numeric, support::percentile::p90);
    for name in ["p90", "sum", "", "bad__id", "1abc"] {
        assert!(
            std::panic::catch_unwind(|| {
                table.clone().aggregation(name, ColumnType::is_numeric, support::percentile::p90)
            })
            .is_err()
        );
    }
}

#[tokio::test]
async fn group_registration_is_local_and_preserves_column_permissions_and_types() {
    use kokotable_server::ColumnType;
    let db = seeded().await;
    let table = support::tables().into_iter().find(|t| t.name == "orders").unwrap();
    let other = table.clone().aggregation("double", ColumnType::is_numeric, |values| json!(values.len() * 2));
    let request: TableRequest = serde_json::from_value(json!({
        "grouping": ["status"], "aggregation": {"amount": ["double", "p90", "sum", "p90"], "memo": ["p90"]},
        "pagination": {"pageIndex": 0, "pageSize": 1}
    }))
    .unwrap();
    for (target, expected) in [
        (&table, json!({"amount": {"p90": 3000, "sum": 7000}})),
        (&other, json!({"amount": {"p90": 3000, "sum": 7000, "double": 6}})),
    ] {
        let result = run_table_request(&db, target, &request).await.unwrap();
        let nodes = result.groups.unwrap().nodes.unwrap();
        assert_eq!(nodes.len(), 1);
        assert_eq!(nodes[0].group_value, "대기");
        let names: Vec<_> = nodes[0].aggregates["amount"].keys().map(String::as_str).collect();
        assert!(names.ends_with(&["p90", "sum"]));
        assert_eq!(serde_json::to_value(&nodes[0].aggregates).unwrap(), expected);
    }
    let hidden = serde_json::from_value(json!({
        "grouping": ["status"], "aggregation": {"customer_idx": ["p90"]}
    }))
    .unwrap();
    assert_eq!(run_table_request(&db, &table, &hidden).await.unwrap_err().status, 400);
}

#[tokio::test]
async fn iso_week_starts_before_new_year() {
    let db = seeded().await;
    let table = support::tables().into_iter().find(|t| t.name == "orders").unwrap();
    let body: PivotBody = serde_json::from_value(json!({
        "request": { "columnFilters": [{"id": "idx", "value": 5}], "columnFilterFns": {"idx": "equals"} },
        "spec": {
            "axes": [[{"source": "created_at", "transform": "week"}], [{"source": "status"}]],
            "values": [{"agg": "SUM", "source": "amount"}]
        }
    }))
    .unwrap();
    let result =
        serde_json::to_value(run_pivot(&db, &table, &body.spec, body.request.as_ref()).await.unwrap()).unwrap();
    assert_eq!(result["facts"].as_array().unwrap().len(), 1);
    assert_eq!(result["facts"][0]["dim_values"]["created_at_week"], 1);
}

#[tokio::test]
async fn year_month_and_year_quarter_carry_the_year() {
    let db = seeded().await;
    let table = support::tables().into_iter().find(|t| t.name == "orders").unwrap();
    let body: PivotBody = serde_json::from_value(json!({
        "spec": {
            "axes": [
                [{"source": "created_at", "transform": "year_month"}],
                [{"source": "created_at", "transform": "year_quarter"}]
            ],
            "values": [{"agg": "SUM", "source": "amount"}]
        }
    }))
    .unwrap();
    let result =
        serde_json::to_value(run_pivot(&db, &table, &body.spec, body.request.as_ref()).await.unwrap()).unwrap();
    // 행 묶기와 같은 값 — 연*100+월, 연*10+분기
    let mut cells: Vec<(i64, i64, f64)> = result["facts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|f| {
            (
                f["dim_values"]["created_at_year_month"].as_i64().unwrap(),
                f["dim_values"]["created_at_year_quarter"].as_i64().unwrap(),
                f["values"]["amount@@SUM"].as_f64().unwrap(),
            )
        })
        .collect();
    cells.sort_by_key(|c| c.0);
    assert_eq!(
        cells,
        vec![(202512, 20254, 500.0), (202601, 20261, 26300.0), (202602, 20261, 8500.0), (202603, 20261, 4900.0)]
    );
    let labels = |i: usize| -> Vec<(i64, String)> {
        let mut out: Vec<(i64, String)> = result["dimensions"][i]["values"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| (v["raw"].as_i64().unwrap(), v["label"].as_str().unwrap().to_string()))
            .collect();
        out.sort();
        out
    };
    assert_eq!(
        labels(0),
        vec![
            (202512, "2025년 12월".into()),
            (202601, "2026년 1월".into()),
            (202602, "2026년 2월".into()),
            (202603, "2026년 3월".into())
        ]
    );
    assert_eq!(labels(1), vec![(20254, "2025년 4분기".into()), (20261, "2026년 1분기".into())]);
}

/// 부모가 바인드 상한(SQLite 32,766)보다 많아도 읽고, 자식은 적은 순서와 상관없이 기본 키 순서다.
#[tokio::test]
async fn children_of_many_parents_come_in_primary_key_order() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    for sql in [
        "CREATE TABLE big_orders (idx INTEGER PRIMARY KEY)",
        "CREATE TABLE big_items (idx INTEGER PRIMARY KEY, order_idx INTEGER, sku TEXT)",
        "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 33000) INSERT INTO big_orders SELECT i FROM n",
        "INSERT INTO big_items SELECT idx + 100000, idx, 'a' FROM big_orders UNION ALL SELECT idx, idx, 'b' FROM big_orders",
    ] {
        db.execute(sql).await.unwrap();
    }
    let request: TableRequest = serde_json::from_value(json!({
        "columnFilters": [{ "id": "idx", "value": 0 }],
        "columnFilterFns": { "idx": "greaterThan" },
        "pagination": { "pageIndex": 0, "pageSize": 999_999 }
    }))
    .unwrap();
    let items = || Relation::one_to_many("items", "big_items", "idx", "order_idx").column("sku", ColumnType::Text);
    // `idx` 를 싣지 않으면 기본 키를 적고, 실으면 적지 않아도 그 순서다
    for relation in [items().primary_key("idx"), items().column("idx", ColumnType::Integer)] {
        let table = Table::new("big_orders").column("idx", ColumnType::Integer).relation(relation);
        let response = serde_json::to_value(run_table_request(&db, &table, &request).await.unwrap()).unwrap();
        let rows = response["data"].as_array().unwrap();
        assert_eq!(rows.len(), 33000);
        assert!(rows.iter().all(|row| row["items"][0]["sku"] == "b" && row["items"][1]["sku"] == "a"));
    }
}

/// 1:N 의 `local_key` 가 기본 키가 아니면 여러 부모가 같은 자식을 갖는다 — 모두에게 실린다.
#[tokio::test]
async fn parents_with_the_same_key_all_carry_the_children() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    for sql in [
        "CREATE TABLE visits (idx INTEGER PRIMARY KEY, room INTEGER)",
        "CREATE TABLE beds (idx INTEGER PRIMARY KEY, room INTEGER)",
        "INSERT INTO visits VALUES (1, 7), (2, 7), (3, 8), (4, NULL)",
        "INSERT INTO beds VALUES (1, 7), (2, 7), (3, 8)",
    ] {
        db.execute(sql).await.unwrap();
    }
    let beds = || Relation::one_to_many("beds", "beds", "room", "room").column("idx", ColumnType::Integer);
    let table =
        Table::new("visits").column("idx", ColumnType::Integer).column("room", ColumnType::Integer).relation(beds());
    for page_size in [10, 999_999] {
        let request: TableRequest = serde_json::from_value(json!({
            "sorting": [{ "id": "idx" }],
            "pagination": { "pageIndex": 0, "pageSize": page_size }
        }))
        .unwrap();
        let response = serde_json::to_value(run_table_request(&db, &table, &request).await.unwrap()).unwrap();
        let beds: Vec<_> = response["data"].as_array().unwrap().iter().map(|row| row["beds"].clone()).collect();
        assert_eq!(
            beds,
            [
                json!([{ "idx": 1 }, { "idx": 2 }]),
                json!([{ "idx": 1 }, { "idx": 2 }]),
                json!([{ "idx": 3 }]),
                json!([])
            ]
        );
    }
    // 같은 관계를 두 번 적어도 자식이 비지 않는다
    let request = json!({ "columnFilters": [{ "id": "idx", "value": 3 }], "columnFilterFns": { "idx": "equals" } });
    let request = serde_json::from_value(request).unwrap();
    let response = run_table_request(&db, &table.relation(beds()), &request).await.unwrap();
    assert_eq!(response.data[0]["beds"], json!([{ "idx": 3 }]));
}

/// 조건과 정렬이 N:1 을 보지 않으면 쪽을 자른 뒤에 붙인다. 볼 때는 먼저 붙인다. 동점의 차례는 둘 다 기본 키 내림차순이다.
#[tokio::test]
async fn the_page_is_cut_before_unused_relations_are_joined() {
    let db = seeded().await;
    let orders = support::tables().into_iter().find(|t| t.name == "orders").unwrap();
    for (sort, cut_first) in [("status", true), ("vc", true), ("customer.name", false), ("vc_customer", false)] {
        let mut request = json!({
            "sorting": [{ "id": sort }],
            "virtualColumns": { "vc": { "expr": "{amount} / 4", "type": "number" } },
            "pagination": { "pageIndex": 0, "pageSize": 999_999 }
        });
        if sort == "vc_customer" {
            request["virtualColumns"] = json!({ "vc_customer": { "expr": "{customer.name}", "type": "string" } });
        }
        let whole = run_table_request(&db, &orders, &serde_json::from_value(request.clone()).unwrap()).await.unwrap();
        let mut rows = Vec::new();
        for index in 0..5 {
            request["pagination"] = json!({ "pageIndex": index, "pageSize": 3 });
            let parsed = serde_json::from_value(request.clone()).unwrap();
            let (page, sql) = run_table_request_with_sql(&db, &orders, &parsed).await.unwrap();
            rows.extend(page.data);
            let list = &sql[1];
            assert_eq!(list.contains(r#""orders"."idx" IN (SELECT"#), cut_first, "{list}");
        }
        assert_eq!(rows, whole.data, "{sort}");
    }
}

/// 쪽을 먼저 자르는 쿼리도 `true` 라는 열을 읽고, 식 정렬이 묶는 값을 늘려 SQLite 의 끝(32,766개)을 넘지 않는다.
#[tokio::test]
async fn a_page_cut_first_reads_any_column_and_binds_no_more_values() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    for sql in [
        "CREATE TABLE owners (idx INTEGER PRIMARY KEY, name TEXT)",
        "CREATE TABLE votes (idx INTEGER PRIMARY KEY, \"true\" INTEGER, owner_idx INTEGER)",
        "INSERT INTO owners VALUES (1, 'a')",
        "INSERT INTO votes VALUES (1, 5, 1), (2, 6, 1), (3, 7, NULL)",
    ] {
        db.execute(sql).await.unwrap();
    }
    let votes = Table::new("votes")
        .column("idx", ColumnType::Integer)
        .column("true", ColumnType::Integer)
        .column("owner_idx", ColumnType::Integer)
        .relation(Relation::many_to_one("owner", "owners", "owner_idx", "idx").column("name", ColumnType::Text));
    let many: Vec<u32> = (1..=10_000).collect();
    let terms: Vec<String> = (1..=10).map(|i| format!("v{i}")).collect();
    let columns = ["idx", "true", "owner_idx"];
    let request = json!({
        "columnFilters": columns.map(|id| json!({ "id": id, "value": many })),
        "columnFilterFns": { "idx": "inArray", "true": "inArray", "owner_idx": "inArray" },
        "virtualColumns": terms.iter().enumerate().map(|(i, v)| {
            (v.clone(), json!({ "expr": format!("{{true}}{}", format!("+{i}").repeat(99)), "type": "number" }))
        }).collect::<serde_json::Map<_, _>>(),
        "sorting": terms.iter().map(|v| json!({ "id": v })).collect::<Vec<_>>(),
        "pagination": { "pageIndex": 0, "pageSize": 50 }
    });
    let response = run_table_request(&db, &votes, &serde_json::from_value(request).unwrap()).await.unwrap();
    let rows: Vec<_> = response.data.iter().map(|row| (&row["true"], &row["owner"]["name"])).collect();
    assert_eq!(rows, [(&json!(5), &json!("a")), (&json!(6), &json!("a"))]);
}

#[tokio::test]
async fn search_covers_text_columns_when_none_is_declared() {
    let db = seeded().await;
    let request: TableRequest = serde_json::from_value(json!({ "globalFilter": "김" })).unwrap();
    let base = || Table::new("customers").column("idx", ColumnType::Integer);
    let found = run_table_request(&db, &base().column("name", ColumnType::Text), &request).await.unwrap();
    assert_eq!(found.meta.total_count, 1);
    // 볼 칸이 없으면 모든 행이 아니라 0건이다
    let hidden = base().hidden_column("name", ColumnType::Text);
    let empty = base().column("name", ColumnType::Text).global_search(Vec::<String>::new());
    for table in [base(), hidden, empty] {
        assert_eq!(run_table_request(&db, &table, &request).await.unwrap().meta.total_count, 0);
    }
}

#[test]
fn undeclared_search_column_is_a_declaration_error() {
    let customers =
        || Table::new("customers").column("idx", ColumnType::Integer).hidden_column("note", ColumnType::Text);
    for path in ["nope", "note", "customer.name"] {
        assert!(std::panic::catch_unwind(|| customers().global_search([path])).is_err(), "{path}");
    }
}

#[tokio::test]
async fn null_in_a_relation_condition_is_rejected() {
    let db = seeded().await;
    let tables = support::tables();
    let orders = tables.iter().find(|t| t.name == "orders").unwrap();
    let request = |condition: serde_json::Value| -> TableRequest {
        serde_json::from_value(json!({
            "columnFilters": [{ "id": "items", "value": { "groups": [{ "conditions": [condition] }] } }],
            "columnFilterFns": { "items": "hasAny" }
        }))
        .unwrap()
    };
    for operator in ["equals", "notEquals", "greaterThan", "contains", "notContains"] {
        let condition = json!({ "column": "sku", "operator": operator, "value": null });
        let error = run_table_request(&db, orders, &request(condition)).await.unwrap_err();
        assert_eq!(error.status, 400);
        assert!(error.detail.contains("items: 비교 값이 비어 있다"), "{}", error.detail);
    }
    let hidden = request(json!({ "column": "deleted", "operator": "equals", "value": 1 }));
    let error = run_table_request(&db, orders, &hidden).await.unwrap_err();
    assert_eq!(error.detail, "columnFilters: 허용되지 않은 컬럼 경로 — 'items.deleted'");
    // 숫자 칸의 빈 글자는 다른 서버처럼 0건이다
    let blank = request(json!({ "column": "qty", "operator": "notEquals", "value": "" }));
    assert_eq!(run_table_request(&db, orders, &blank).await.unwrap().meta.total_count, 0);
}

#[tokio::test]
async fn aggregation_through_a_relation_is_rejected() {
    let db = seeded().await;
    let tables = support::tables();
    let orders = tables.iter().find(|t| t.name == "orders").unwrap();
    for column in ["items.qty", "items", "customer.name", "customer"] {
        for grouping in [json!(["status"]), json!([])] {
            let request: TableRequest =
                serde_json::from_value(json!({ "grouping": grouping, "aggregation": { column: ["count"] } })).unwrap();
            let error = run_table_request(&db, orders, &request).await.unwrap_err();
            assert_eq!((error.status, error.detail), (400, format!("집계할 수 없는 열 — '{column}'")));
        }
    }
}

#[test]
fn a_group_path_item_needs_a_value() {
    let read = |item: serde_json::Value| {
        serde_json::from_value::<TableRequest>(json!({ "grouping": ["status"], "groupExpansion": { "path": [item] } }))
    };
    assert!(read(json!({ "key": "status" })).is_err());
    assert!(read(json!({ "key": "status", "value": null })).is_ok());
}

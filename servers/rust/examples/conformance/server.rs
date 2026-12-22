#[path = "support.rs"]
mod support;

use axum::{http::StatusCode, middleware::map_response, response::Response};
use koko_table_server::{Db, TableError};

fn argument(name: &str) -> Option<String> {
    let args: Vec<String> = std::env::args().collect();
    args.iter().position(|arg| arg == name).and_then(|i| args.get(i + 1).cloned())
}

pub async fn run() {
    let port: u16 = argument("--port").and_then(|p| p.parse().ok()).expect("--port <번호> 가 필요하다");
    let db = match argument("--url") {
        Some(url) => {
            let db = Db::connect(&url).await.expect("DB 연결");
            if db.dialect() == koko_table_server::Dialect::Postgres {
                support::reset_postgres(&db).await;
            }
            db
        }
        None => {
            // 씨앗을 넣은 임시 SQLite 파일 — 연결 여럿이 같은 DB 를 보게 메모리 대신 파일
            let path = std::env::temp_dir().join(format!("koko-conformance-rs-{}.db", std::process::id()));
            let _ = std::fs::remove_file(&path);
            Db::connect(&format!("sqlite://{}", path.display())).await.expect("SQLite 열기")
        }
    };
    support::load_seed(&db, true).await;
    // 공통 계약 검사에서 분류한 오류만 400으로 내고 일반 역직렬화 오류는 422를 유지한다.
    let app =
        koko_table_server::axum::router(db, support::tables()).layer(map_response(async |mut response: Response| {
            if let Some(error) = response.extensions().get::<TableError>()
                && (error.detail.starts_with("request: 계약(table-request.schema.json)에 맞지 않는다 — /")
                    || error.detail.starts_with("filterStages:"))
            {
                *response.status_mut() = StatusCode::BAD_REQUEST;
            }
            response
        }));
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port)).await.expect("포트 열기");
    eprintln!("koko-table-server-rs 본보기: http://127.0.0.1:{port}");
    axum::serve(listener, app).await.expect("서버");
}

use kokotable_server::{Db, sqlite_pool_options};

/// 예: `sqlite://shop.db`. 검색이 쓰는 함수가 SQLite 에는 없어 연결마다 등록하는 풀을 쓴다
pub async fn open(url: &str) -> Result<Db, sqlx::Error> {
    Ok(Db::from(sqlite_pool_options().connect(url).await?))
}

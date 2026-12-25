use kokotable_server::Db;
use sqlx::postgres::PgPoolOptions;

/// 예: `postgresql://app:비밀번호@localhost/shop`
pub async fn open(url: &str) -> Result<Db, sqlx::Error> {
    Ok(Db::from(PgPoolOptions::new().connect(url).await?))
}

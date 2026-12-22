use std::fmt;

/// 요청을 풀다 난 오류 — HTTP 상태와 사용자에게 보일 문구.
///
/// 틀린 요청(허용되지 않은 경로, 해석할 수 없는 값, 잘못된 논리식)은 400 이다. 프론트가 `detail` 을 그대로
/// 보여 주므로 문구는 Python 서버 · 클라이언트 모드와 같게 둔다(tests/conformance/README.md '비교').
/// DB 오류는 500 이고, 드라이버 문구는 `detail` 이 아니라 `cause` 에만 담는다 — 표 구조가 밖으로 새지 않게.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TableError {
    pub status: u16,
    pub detail: String,
    pub cause: Option<String>,
}

impl TableError {
    pub fn bad_request(detail: impl Into<String>) -> Self {
        Self { status: 400, detail: detail.into(), cause: None }
    }

    pub fn unprocessable(detail: impl Into<String>) -> Self {
        Self { status: 422, detail: detail.into(), cause: None }
    }

    pub fn internal(detail: impl Into<String>, cause: impl fmt::Display) -> Self {
        Self { status: 500, detail: detail.into(), cause: Some(cause.to_string()) }
    }
}

impl fmt::Display for TableError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.cause {
            Some(cause) => write!(f, "{} {} ({})", self.status, self.detail, cause),
            None => write!(f, "{} {}", self.status, self.detail),
        }
    }
}

impl std::error::Error for TableError {}

impl From<sqlx::Error> for TableError {
    fn from(error: sqlx::Error) -> Self {
        // PostgreSQL 정수 넘침(22003) — 가상 열 식 `9223372036854775807 + 1` 처럼 요청이 만든 값이라 400 이다
        if let sqlx::Error::Database(db) = &error
            && db.code().as_deref() == Some("22003")
        {
            return TableError::bad_request("수식 결과가 숫자 범위를 넘는다");
        }
        TableError::internal("데이터베이스 오류", error)
    }
}

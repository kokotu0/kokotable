//! 요청 JSON 값 읽기 — 숫자 · 참거짓 · 날짜를 Python 서버와 같은 규칙으로 읽고, 오류 문구에 되돌려 줄 값을
//! 파이썬 `repr` 꼴로 적는다(프론트 · Python 과 문구를 맞추려고).

use super::text::py_repr_str;
use super::*;

/// 값을 읽지 않는 연산자 — 값 칸이 `""` · `true` 여도 건다.
pub(super) const VALUELESS_OPERATORS: [&str; 5] = ["empty", "notEmpty", "isEmpty", "hasChild", "hasNotChild"];

/// 프론트 select 필터의 "전체" 선택 값 — 조건 없음.
pub(super) const ALL_SELECTED: &str = "_ALL_SELECTED";
/// 목록 필터의 "(비어 있음)" 선택 값 — NULL(글자 열이면 빈 글자도).
pub(super) const EMPTY_VALUE: &str = "EMPTY";
/// 필터 하나를 풀다 난 일.
pub(super) enum FilterError {
    /// 값이 열에 맞지 않는다 — 모아 두었다가 `{표}: 해석할 수 없는 컬럼 경로 — …` 400 으로
    Invalid(String),
    /// 텍스트 논리식 문법 위반 — 경로를 붙여 바로 400
    TextLogic(String),
    /// 바로 끊는 오류(날짜를 해석할 수 없음 등)
    Fatal(TableError),
}

pub(crate) const TEXT_OPERATORS: [&str; 9] =
    ["equals", "notEquals", "contains", "notContains", "startsWith", "endsWith", "fuzzy", "empty", "notEmpty"];
/// 크기 비교는 숫자와 날짜 열에서만 뜻이 있다. 이름은 열 필터(`…OrEqualTo`)와 관계 조건(`…OrEqual`)이 다르다.
/// 경로는 맞으므로 그 말 없이 까닭만 적은 400 이다.
pub(super) fn reject_size_operator(path: &str, kind: ColumnType, op: &str) -> Result<(), TableError> {
    let size = op.starts_with("lessThan") || op.starts_with("greaterThan");
    if size && !kind.is_numeric() && !kind.is_temporal() {
        return Err(TableError::bad_request(format!("{path}: 크기 비교({op})는 숫자 · 날짜 열에만 쓸 수 있다")));
    }
    Ok(())
}
pub(crate) const NUMBER_OPERATORS: [&str; 10] = [
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "between",
    "betweenInclusive",
    "outsideRange",
    "isEmpty",
];
pub(crate) const DATE_OPERATORS: [&str; 10] = [
    "equals",
    "notEquals",
    "lessThan",
    "lessThanOrEqualTo",
    "greaterThan",
    "greaterThanOrEqualTo",
    "between",
    "betweenInclusive",
    "dateBetween",
    "inPeriod",
];
pub(crate) const LIST_OPERATORS: [&str; 6] = ["in", "notIn", "between", "inArray", "inArrayFilter", "notInArray"];
/// 한 칸이 여러 열을 보는 필터의 경로 구분자 — `name|memo`.
pub(crate) const ANY_OF: char = '|';

/// 파이썬 `str.isspace()` 가 공백으로 보는 글자 — 유니코드 공백에 정보 구분자(U+001C~U+001F)까지.
fn is_py_space(c: char) -> bool {
    c.is_whitespace() || ('\u{1C}'..='\u{1F}').contains(&c)
}

/// 검색어 정규화 — 공백을 모두 지우고 소문자로(`fuzzy` · 전역 검색 공통).
pub(crate) fn normalize_search_text(text: &str) -> String {
    text.chars().filter(|c| !is_py_space(*c)).collect::<String>().to_lowercase()
}

/// LIKE 패턴의 글자 그대로 — `%` · `_` · `\` 를 이스케이프한다. 와일드카드가 되면 클라이언트 모드와 답이 갈린다.
pub(crate) fn escape_like(text: &str) -> String {
    text.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_")
}

pub(in crate::query) fn like(expr: Expr, pattern: String) -> Expr {
    expr.like(LikeExpr::new(pattern).escape('\\'))
}

pub(in crate::query) fn lower(expr: Expr) -> Expr {
    Func::lower(expr).into()
}

pub(in crate::query) fn always_true() -> Expr {
    Expr::cust("1 = 1")
}

pub(in crate::query) fn always_false() -> Expr {
    Expr::cust("1 = 0")
}

pub(in crate::query) fn any_of(conditions: Vec<Expr>) -> Expr {
    if conditions.is_empty() { always_false() } else { balanced(conditions, false) }
}

pub(in crate::query) fn all_of(conditions: Vec<Expr>) -> Expr {
    if conditions.is_empty() { always_true() } else { balanced(conditions, true) }
}

/// 조건을 반씩 나눠 묶는다 — SeaQuery 의 AND · OR 사슬은 조건 수만큼 깊어져 큰 요청에서 스택이 넘친다.
/// 반씩 묶으면 깊이가 log₂(조건 수)라 조건이 수천 개여도 서버가 죽지 않는다. 비어 있지 않아야 한다.
pub(crate) fn balanced(mut conditions: Vec<Expr>, and: bool) -> Expr {
    if conditions.len() == 1 {
        return conditions.pop().unwrap();
    }
    let right = conditions.split_off(conditions.len() / 2);
    let (left, right) = (balanced(conditions, and), balanced(right, and));
    if and { left.and(right) } else { left.or(right) }
}

fn py_float(value: f64) -> String {
    if value.is_nan() {
        return "nan".into();
    }
    if value.is_infinite() {
        return if value > 0.0 { "inf".into() } else { "-inf".into() };
    }
    if value.fract() == 0.0 && value.abs() < 1e16 { format!("{:.1}", value) } else { format!("{}", value) }
}

/// 파이썬 `str(value)` — 텍스트 필터가 글자가 아닌 값을 글자로 바꿀 때.
pub(crate) fn py_str(value: &Value) -> String {
    match value {
        Value::Null => "None".into(),
        Value::Bool(true) => "True".into(),
        Value::Bool(false) => "False".into(),
        Value::Number(n) => match n.as_i64() {
            Some(i) => i.to_string(),
            None => match n.as_u64() {
                Some(u) => u.to_string(),
                None => py_float(n.as_f64().unwrap_or(0.0)),
            },
        },
        Value::String(s) => s.clone(),
        Value::Array(items) => format!("[{}]", items.iter().map(py_repr).collect::<Vec<_>>().join(", ")),
        Value::Object(map) => format!(
            "{{{}}}",
            map.iter().map(|(k, v)| format!("{}: {}", py_repr_str(k), py_repr(v))).collect::<Vec<_>>().join(", ")
        ),
    }
}

/// 파이썬 `repr(value)`.
pub(crate) fn py_repr(value: &Value) -> String {
    match value {
        Value::String(s) => py_repr_str(s),
        other => py_str(other),
    }
}

/// 숫자 필터의 값 — 글자 숫자도 숫자로 읽는다. 빈 글자는 값 없음.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Num {
    Int(i64),
    Float(f64),
}

/// 숫자로 읽을 수 없는 값이면 `Err(문구)`. `Ok(None)` 은 값 없음(null · 빈 글자).
pub(crate) fn to_number(value: &Value) -> Result<Option<Num>, String> {
    match value {
        Value::Null => Ok(None),
        Value::Bool(b) => Ok(Some(Num::Int(i64::from(*b)))),
        Value::Number(n) => Ok(Some(match n.as_i64() {
            Some(i) => Num::Int(i),
            None => Num::Float(n.as_f64().unwrap_or(f64::NAN)),
        })),
        Value::String(s) => {
            let text = s.trim();
            if text.is_empty() {
                return Ok(None);
            }
            if !text.contains('.')
                && let Ok(i) = text.parse::<i64>()
            {
                return Ok(Some(Num::Int(i)));
            }
            // "NaN" · "Infinity" 는 f64 로 읽히지만 숫자 열에 넣을 수 없다(JSON 에도 없다)
            match text.parse::<f64>() {
                Ok(f) if f.is_finite() => Ok(Some(Num::Float(f))),
                _ => {
                    Err(format!("숫자 컬럼에 '{}' 를 넣을 수 없다 (코드 컬럼이면 라벨이 아니라 idx 를 보내야 한다)", s))
                }
            }
        }
        Value::Array(_) => Err("숫자 컬럼에 넣을 수 없는 값 타입: list".into()),
        Value::Object(_) => Err("숫자 컬럼에 넣을 수 없는 값 타입: dict".into()),
    }
}

/// 참 · 거짓 필터의 값 — `true` · `false` · `1` · `0` · `"true"` · `"false"` · `"1"` · `"0"`.
pub(crate) fn to_bool(value: &Value) -> Result<bool, String> {
    match value {
        Value::Bool(b) => return Ok(*b),
        Value::Number(n) => match n.as_i64() {
            Some(0) if !n.is_f64() => return Ok(false),
            Some(1) if !n.is_f64() => return Ok(true),
            _ => {}
        },
        Value::String(s) => match s.trim().to_lowercase().as_str() {
            "true" | "1" => return Ok(true),
            "false" | "0" => return Ok(false),
            _ => {}
        },
        _ => {}
    }
    Err(format!("불리언 필터 값이 아니다: {}", py_repr(value)))
}

/// 날짜 값 — 시각 표기(`T` · 공백 · `:`)가 없으면 사용자는 **그 날 전체**를 뜻한다.
pub(crate) fn is_date_only(text: &str) -> bool {
    !text.contains(['T', ' ', ':'])
}

fn parse_date_part(text: &str) -> Option<NaiveDate> {
    // chrono 는 자리마다 부호와 앞 공백도 받는다('+2026-1-15')
    let shaped = text.bytes().enumerate().all(|(i, b)| if i == 4 || i == 7 { b == b'-' } else { b.is_ascii_digit() });
    NaiveDate::parse_from_str(text, "%Y-%m-%d").ok().filter(|day| shaped && day.year() > 0)
}

fn parse_time_part(text: &str) -> Option<NaiveTime> {
    // 시간대 표기(Z · ±HH:MM)는 벽시계 값만 남기고 버린다 — 씨앗 · 열이 모두 시간대 없는 값이다. 없는 시차(+25:00)는 틀린 값이다
    let body = match text.find(['Z', '+', '-']) {
        Some(at) => {
            let digits = text[at + 1..].replace(':', "");
            let offset = matches!(digits.len(), 2 | 4 | 6)
                && digits.bytes().all(|b| b.is_ascii_digit())
                && digits.as_str() < "24";
            if !offset && &text[at..] != "Z" {
                return None;
            }
            &text[..at]
        }
        None => text,
    };
    let (main, fraction) = match body.split_once(['.', ',']) {
        Some((main, fraction)) => (main, Some(fraction)),
        None => (body, None),
    };
    let parts: Vec<&str> = if main.contains(':') {
        main.split(':').collect()
    } else {
        main.as_bytes().chunks(2).map(|c| std::str::from_utf8(c).unwrap_or("")).collect()
    };
    if parts.is_empty()
        || parts.len() > 3
        || parts.iter().any(|p| p.len() != 2 || !p.chars().all(|c| c.is_ascii_digit()))
    {
        return None;
    }
    let hour: u32 = parts[0].parse().ok()?;
    let minute: u32 = parts.get(1).map_or(Some(0), |p| p.parse().ok())?;
    let second: u32 = parts.get(2).map_or(Some(0), |p| p.parse().ok())?;
    let micros: u32 = match fraction {
        Some(f) if !f.is_empty() && f.chars().all(|c| c.is_ascii_digit()) => {
            let padded: String = f.chars().chain(std::iter::repeat('0')).take(6).collect();
            padded.parse().ok()?
        }
        Some(_) => return None,
        None => 0,
    };
    NaiveTime::from_hms_micro_opt(hour, minute, second, micros)
}

/// ISO 글자 → 벽시계 시각. 파이썬 `datetime.fromisoformat` 이 받는 흔한 꼴(날짜만 · `T`/공백 · 초 · 소수 초 · 시간대).
pub(crate) fn parse_datetime(text: &str) -> Result<NaiveDateTime, String> {
    let invalid = || format!("Invalid isoformat string: {}", py_repr_str(text));
    let (day, rest) = text.split_at_checked(10).ok_or_else(invalid)?;
    let date = parse_date_part(day).ok_or_else(invalid)?;
    if rest.is_empty() {
        return Ok(date.and_time(NaiveTime::MIN));
    }
    let time = rest.strip_prefix(['T', ' ']).and_then(parse_time_part).ok_or_else(invalid)?;
    Ok(date.and_time(time))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reads_iso_strings_like_python() {
        assert_eq!(parse_datetime("2026-01-31").unwrap().to_string(), "2026-01-31 00:00:00");
        assert_eq!(parse_datetime("2026-02-01T00:00:01").unwrap().to_string(), "2026-02-01 00:00:01");
        assert_eq!(parse_datetime("2026-02-01 09:30").unwrap().to_string(), "2026-02-01 09:30:00");
        assert_eq!(parse_datetime("2026-02-01T09:30:00Z").unwrap().to_string(), "2026-02-01 09:30:00");
        assert_eq!(parse_datetime("2026-02-01T09:30:00+09:00").unwrap().to_string(), "2026-02-01 09:30:00");
        assert!(parse_datetime("2026-02-01T09:30:00+25:00").is_err());
        for text in ["0000-01-01", "20260131", "2026-W05-6", " 2026-01-31", "+2026-1-31", "2026-01-31X09:30"] {
            assert!(parse_datetime(text).is_err(), "{text}");
        }
        assert_eq!(parse_datetime("abc").unwrap_err(), "Invalid isoformat string: 'abc'");
        assert!(is_date_only("2026-01-31"));
        assert!(!is_date_only("2026-01-31T00:00:00"));
    }

    #[test]
    fn booleans_and_numbers() {
        assert_eq!(to_bool(&json!("TRUE")), Ok(true));
        assert_eq!(to_bool(&json!(0)), Ok(false));
        assert_eq!(to_bool(&json!("yes")).unwrap_err(), "불리언 필터 값이 아니다: 'yes'");
        assert_eq!(to_number(&json!("1500")), Ok(Some(Num::Int(1500))));
        assert_eq!(to_number(&json!(" ")), Ok(None));
        assert!(to_number(&json!("쿠팡")).is_err());
    }

    #[test]
    fn python_str() {
        assert_eq!(py_str(&json!(1500.0)), "1500.0");
        assert_eq!(py_str(&json!(true)), "True");
        assert_eq!(py_repr(&json!(["a", 1])), "['a', 1]");
    }
}

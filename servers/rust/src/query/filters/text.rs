//! 텍스트 논리식 — `배추 ∨ ¬김치` 처럼 글리프로 항을 잇는 값.
//!
//! 글리프는 코드 포인트로 대조한다(∨ U+2228 · ∧ U+2227 · ¬ U+00AC) — V · ^ · - 와 헷갈리기 쉽다.
//! 문법과 오류 문구는 프론트 `packages/core/src/filters/text.ts` · Python `TextLogicValue.parse` 와 같다.

use super::*;

pub const OR: char = '\u{2228}';
pub const AND: char = '\u{2227}';
pub const NOT: char = '\u{00AC}';

/// 항 상한 — 항마다 LIKE · regexp_replace 가 걸리므로 요청 하나가 시킬 일을 묶는다.
pub const MAX_TERMS: usize = 20;

/// 항 다듬기 집합 — 언어마다 기본 trim 이 달라(JS 는 U+FEFF 를 지우고 U+0085 를 남긴다, 파이썬은 반대)
/// 프론트와 같은 목록을 쓴다. 안 그러면 BOM 이 붙은 ¬ 항이 한쪽에서만 항상 참이 된다.
const TRIM: [char; 30] = [
    '\u{09}', '\u{0A}', '\u{0B}', '\u{0C}', '\u{0D}', '\u{20}', '\u{1C}', '\u{1D}', '\u{1E}', '\u{1F}', '\u{85}',
    '\u{A0}', '\u{1680}', '\u{2000}', '\u{2001}', '\u{2002}', '\u{2003}', '\u{2004}', '\u{2005}', '\u{2006}',
    '\u{2007}', '\u{2008}', '\u{2009}', '\u{200A}', '\u{2028}', '\u{2029}', '\u{202F}', '\u{205F}', '\u{3000}',
    '\u{FEFF}',
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogicOp {
    Or,
    And,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Term {
    pub text: String,
    pub negated: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TextLogic {
    pub op: LogicOp,
    pub terms: Vec<Term>,
}

fn trim(text: &str) -> &str {
    text.trim_matches(|c| TRIM.contains(&c))
}

/// 파이썬 `repr(str)` 과 같은 꼴 — 오류 문구에 받은 항을 되돌려 줄 때.
pub(crate) fn py_repr_str(text: &str) -> String {
    let quote = if text.contains('\'') && !text.contains('"') { '"' } else { '\'' };
    let mut out = String::new();
    out.push(quote);
    for c in text.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c == quote => {
                out.push('\\');
                out.push(c);
            }
            c => out.push(c),
        }
    }
    out.push(quote);
    out
}

/// 글리프가 없으면 `Ok(None)`(평문). 있으면 항으로 읽고, 문법 위반은 사유 문구를 `Err` 로.
pub fn parse(value: &str) -> Result<Option<TextLogic>, String> {
    if !value.contains([OR, AND, NOT]) {
        return Ok(None);
    }
    let has_or = value.contains(OR);
    let has_and = value.contains(AND);
    if has_or && has_and {
        return Err(format!("논리식에 '{OR}' 와 '{AND}' 를 섞을 수 없다 — 한 필터에서 하나만 쓴다"));
    }
    let (op, chain) = if has_and { (LogicOp::And, AND) } else { (LogicOp::Or, OR) };
    let raw_terms: Vec<&str> = value.split(chain).collect();
    if raw_terms.len() > MAX_TERMS {
        return Err(format!("논리식의 항은 최대 {MAX_TERMS} 개까지 허용한다 (받은 항 수: {})", raw_terms.len()));
    }
    let mut terms = Vec::with_capacity(raw_terms.len());
    for raw in raw_terms {
        let mut term = trim(raw);
        if term.is_empty() {
            return Err(format!("논리식에 빈 항이 있다 — '{chain}' 를 선두·말단·연속으로 쓸 수 없다"));
        }
        let negated = term.starts_with(NOT);
        if negated {
            term = trim(&term[NOT.len_utf8()..]);
            if term.is_empty() {
                return Err(format!("'{NOT}' 뒤에 검색어가 없다"));
            }
        }
        if term.contains([OR, AND, NOT]) {
            return Err(format!(
                "항 중간에는 논리 글리프를 쓸 수 없다 — '{NOT}' 는 항 선두에만 온다 (항: {})",
                py_repr_str(term)
            ));
        }
        terms.push(Term { text: term.to_string(), negated });
    }
    Ok(Some(TextLogic { op, terms }))
}

impl Ctx<'_> {
    pub(super) fn text_condition(&self, scalar: &Scalar, op: &str, value: &Value) -> Result<Expr, FilterError> {
        let op = if TEXT_OPERATORS.contains(&op) { op } else { "contains" };
        if let Value::String(text) = value
            && op != "empty"
            && op != "notEmpty"
            && let Some(logic) = parse(text).map_err(FilterError::TextLogic)?
        {
            let conditions: Vec<Expr> = logic
                .terms
                .iter()
                .map(|term| {
                    let condition = self.text_term(scalar, op, &term.text);
                    if term.negated { condition.not() } else { condition }
                })
                .collect();
            return Ok(match logic.op {
                LogicOp::Or => any_of(conditions),
                LogicOp::And => all_of(conditions),
            });
        }
        let text = match value {
            Value::Null => String::new(),
            other => py_str(other),
        };
        Ok(self.text_term(scalar, op, &text))
    }

    pub(super) fn text_term(&self, scalar: &Scalar, op: &str, text: &str) -> Expr {
        let column = scalar.expr.clone();
        let as_text = self.cast_text(column.clone(), scalar.kind);
        let trimmed = || custom(self.dialect, "TRIM($1)", [as_text.clone()]);
        let lowered = || lower(as_text.clone());
        let needle = escape_like(&text.to_lowercase());
        let empty_means_not = matches!(text, "False" | "false" | "0");
        match op {
            "equals" => as_text.eq(text),
            "notEquals" => as_text.ne(text),
            // NULL · 빈 글자 · 공백만
            "empty" if !empty_means_not => any_of(vec![column.is_null(), as_text.clone().eq(""), trimmed().eq("")]),
            "empty" | "notEmpty" => all_of(vec![column.is_not_null(), as_text.clone().ne(""), trimmed().ne("")]),
            "notContains" => like(lowered(), format!("%{needle}%")).not(),
            "startsWith" => like(lowered(), format!("{needle}%")),
            "endsWith" => like(lowered(), format!("%{needle}")),
            "fuzzy" => {
                let normalized = normalize_search_text(text);
                if normalized.is_empty() {
                    like(lowered(), format!("%{}%", escape_like(text)))
                } else {
                    like(self.no_space(column), format!("%{}%", escape_like(&normalized)))
                }
            }
            _ => like(lowered(), format!("%{needle}%")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_text_is_not_logic() {
        assert_eq!(parse("김치").unwrap(), None);
    }

    #[test]
    fn or_with_negation() {
        let logic = parse("배추 ∨ ¬김치").unwrap().unwrap();
        assert_eq!(logic.op, LogicOp::Or);
        assert_eq!(
            logic.terms,
            vec![Term { text: "배추".into(), negated: false }, Term { text: "김치".into(), negated: true }]
        );
    }

    #[test]
    fn errors_match_frontend_wording() {
        assert!(parse("a ∨ b ∧ c").unwrap_err().starts_with("논리식에 '∨' 와 '∧' 를 섞을 수 없다"));
        assert_eq!(parse("a ∨ ").unwrap_err(), "논리식에 빈 항이 있다 — '∨' 를 선두·말단·연속으로 쓸 수 없다");
        assert_eq!(parse("¬").unwrap_err(), "'¬' 뒤에 검색어가 없다");
        assert!(parse("배¬추 ∨ 김치").unwrap_err().starts_with("항 중간에는 논리 글리프를 쓸 수 없다"));
    }
}

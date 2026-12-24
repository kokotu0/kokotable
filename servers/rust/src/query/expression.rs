//! 가상 열 · 계산 필드의 식 — 사칙연산 · 괄호 · 숫자 · 열 이름(`{amount}` 또는 `amount`) · 함수 둘(DATE_TRUNC · EXTRACT),
//! 그리고 글자 틀(`[{order_no}]{name}`).
//!
//! 문법과 오류 문구는 Python 서버(`query/expression.py`)와 같다 — 클라이언트가 보낸 식을
//! SQL 로 옮기기 전에 여기서 거르므로, 비교 연산자 · 임의 함수 · 따옴표 장난은 토큰 단계에서 막힌다.

/// 허용 함수 — 인자 둘(첫째는 따옴표 글자).
pub(crate) const FUNCTIONS: [&str; 2] = ["DATE_TRUNC", "EXTRACT"];

pub(crate) const DATE_PRECISIONS: [&str; 8] = ["day", "hour", "minute", "month", "quarter", "second", "week", "year"];
pub(crate) const EXTRACT_FIELDS: [&str; 11] =
    ["day", "dow", "doy", "epoch", "hour", "minute", "month", "quarter", "second", "week", "year"];

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Token {
    Ident(String),
    Number(String),
    Op(char),
    LParen,
    RParen,
    Comma,
    Func(&'static str),
    Str(String),
}

/// 읽은 산술식 — 토큰과 후위식.
#[derive(Debug, Clone)]
pub(crate) struct ArithExpr {
    pub tokens: Vec<Token>,
    pub postfix: Vec<Token>,
}

impl ArithExpr {
    pub fn identifiers(&self) -> Vec<&str> {
        let mut out: Vec<&str> = Vec::new();
        for token in &self.tokens {
            if let Token::Ident(name) = token
                && !out.contains(&name.as_str())
            {
                out.push(name);
            }
        }
        out
    }
}

fn is_word(c: char) -> bool {
    c == '_' || c.is_alphanumeric()
}

/// `{필드}` 를 찾는다 — 점이 든 관계 경로(`{customer.name}`)까지.
pub(crate) fn template_fields(text: &str) -> Vec<(usize, usize, String)> {
    let mut out = Vec::new();
    let chars: Vec<(usize, char)> = text.char_indices().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i].1 == '{' {
            let mut j = i + 1;
            while j < chars.len() && (is_word(chars[j].1) || chars[j].1 == '.') {
                j += 1;
            }
            if j > i + 1 && j < chars.len() && chars[j].1 == '}' {
                let start = chars[i].0;
                let end = chars[j].0 + 1;
                let name: String = chars[i + 1..j].iter().map(|(_, c)| *c).collect();
                out.push((start, end, name));
                i = j + 1;
                continue;
            }
        }
        i += 1;
    }
    out
}

/// 산술식의 `{field}` → `field` (프론트는 두 꼴을 다 보낸다).
fn normalize(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut last = 0;
    for (start, end, name) in template_fields(text) {
        out.push_str(&text[last..start]);
        out.push_str(&name);
        last = end;
    }
    out.push_str(&text[last..]);
    out
}

fn tokenize(text: &str) -> Result<Vec<Token>, String> {
    let chars: Vec<char> = text.chars().collect();
    let mut tokens = Vec::new();
    let mut pos = 0;
    while pos < chars.len() {
        let c = chars[pos];
        if c == '\'' {
            if let Some(close) = chars[pos + 1..].iter().position(|&ch| ch == '\'') {
                tokens.push(Token::Str(chars[pos + 1..pos + 1 + close].iter().collect()));
                pos += close + 2;
                continue;
            }
        } else if c.is_ascii_digit() {
            let start = pos;
            while pos < chars.len() && chars[pos].is_ascii_digit() {
                pos += 1;
            }
            if pos < chars.len() && chars[pos] == '.' {
                pos += 1;
                while pos < chars.len() && chars[pos].is_ascii_digit() {
                    pos += 1;
                }
            }
            tokens.push(Token::Number(chars[start..pos].iter().collect()));
            continue;
        } else if c.is_ascii_alphabetic() || c == '_' {
            let start = pos;
            pos += 1;
            while pos < chars.len() && is_word(chars[pos]) {
                pos += 1;
            }
            while pos + 1 < chars.len() && chars[pos] == '.' && is_word(chars[pos + 1]) {
                pos += 1;
                while pos < chars.len() && is_word(chars[pos]) {
                    pos += 1;
                }
            }
            let name: String = chars[start..pos].iter().collect();
            let upper = name.to_uppercase();
            let function = FUNCTIONS.iter().find(|f| **f == upper);
            let next = chars[pos..].iter().find(|ch| !ch.is_whitespace());
            match (function, next) {
                (Some(f), Some('(')) => tokens.push(Token::Func(f)),
                _ => tokens.push(Token::Ident(name)),
            }
            continue;
        } else if matches!(c, '+' | '-' | '*' | '/') {
            tokens.push(Token::Op(c));
            pos += 1;
            continue;
        } else if c == ',' {
            tokens.push(Token::Comma);
            pos += 1;
            continue;
        } else if c == '(' {
            tokens.push(Token::LParen);
            pos += 1;
            continue;
        } else if c == ')' {
            tokens.push(Token::RParen);
            pos += 1;
            continue;
        } else if c.is_whitespace() {
            pos += 1;
            continue;
        }
        return Err(format!("수식에서 인식할 수 없는 문자: '{}' (위치 {})", c, pos));
    }
    if tokens.is_empty() {
        return Err("빈 수식입니다.".into());
    }
    Ok(tokens)
}

fn precedence(op: char) -> u8 {
    match op {
        '*' | '/' => 2,
        _ => 1,
    }
}

fn to_postfix(tokens: &[Token]) -> Result<Vec<Token>, String> {
    let mut output = Vec::new();
    let mut stack: Vec<Token> = Vec::new();
    for token in tokens {
        match token {
            Token::Number(_) | Token::Ident(_) | Token::Str(_) => output.push(token.clone()),
            Token::Func(_) => stack.push(token.clone()),
            Token::Comma => {
                while matches!(stack.last(), Some(top) if *top != Token::LParen) {
                    output.push(stack.pop().unwrap());
                }
                if stack.is_empty() {
                    return Err("쉼표 위치가 올바르지 않습니다.".into());
                }
            }
            Token::Op(op) => {
                while let Some(Token::Op(top)) = stack.last() {
                    if precedence(*top) >= precedence(*op) {
                        output.push(stack.pop().unwrap());
                    } else {
                        break;
                    }
                }
                stack.push(token.clone());
            }
            Token::LParen => stack.push(Token::LParen),
            Token::RParen => {
                while matches!(stack.last(), Some(top) if *top != Token::LParen) {
                    output.push(stack.pop().unwrap());
                }
                if stack.pop().is_none() {
                    return Err("괄호 짝이 맞지 않습니다.".into());
                }
                if matches!(stack.last(), Some(Token::Func(_))) {
                    output.push(stack.pop().unwrap());
                }
            }
        }
    }
    while let Some(top) = stack.pop() {
        if top == Token::LParen {
            return Err("괄호 짝이 맞지 않습니다.".into());
        }
        output.push(top);
    }
    Ok(output)
}

/// 산술식을 토큰 · 후위식으로 읽는다(식별자가 무엇을 가리키는지는 보지 않는다).
pub(crate) fn parse_arith(text: &str) -> Result<ArithExpr, String> {
    let tokens = tokenize(&normalize(text))?;
    let postfix = to_postfix(&tokens)?;
    Ok(ArithExpr { tokens, postfix })
}

/// 식이 이름 대는 식별자 — 경로 허용 검사가 해석보다 먼저 본다(검사와 해석이 같은 토크나이저를 쓴다).
pub(crate) fn referenced_identifiers(text: &str, template: bool) -> Result<Vec<String>, String> {
    if template {
        let mut out: Vec<String> = Vec::new();
        for (_, _, name) in template_fields(text) {
            if !out.contains(&name) {
                out.push(name);
            }
        }
        return Ok(out);
    }
    let tokens = tokenize(&normalize(text))?;
    let mut out: Vec<String> = Vec::new();
    for token in tokens {
        if let Token::Ident(name) = token
            && !out.contains(&name)
        {
            out.push(name);
        }
    }
    Ok(out)
}

fn py_list(items: &[&str]) -> String {
    let inner: Vec<String> = items.iter().map(|item| format!("'{}'", item)).collect();
    format!("[{}]", inner.join(", "))
}

/// 식별자가 무엇인지 — `resolve` 가 None 이면 허용되지 않은 식별자다.
/// 사칙연산은 숫자(`Value`)끼리만, EXTRACT · DATE_TRUNC 는 날짜 · 시각에만 쓴다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum IdentKind {
    /// 날짜(DATE) — 시 · 분 · 초가 없다
    Date,
    DateTime,
    /// 숫자
    Value,
    Text,
    Bool,
}

impl IdentKind {
    pub(crate) fn of(kind: ColumnType) -> Self {
        match kind {
            ColumnType::Integer | ColumnType::Number => Self::Value,
            ColumnType::Date => Self::Date,
            ColumnType::DateTime => Self::DateTime,
            ColumnType::Boolean => Self::Bool,
            ColumnType::Text | ColumnType::Enum => Self::Text,
        }
    }

    fn is_temporal(self) -> bool {
        matches!(self, Self::Date | Self::DateTime)
    }
}

/// 피연산자 타입이 맞지 않는 식 — 네 백엔드가 같은 문구로 400 을 낸다.
const INVALID_OPERAND: &str = "수식이 올바르지 않습니다.";

/// 산술식 검증 — 식별자 · 함수 인자 · 괄호, 그리고 후위식이 값 하나(날짜가 아닌)로 닫히는지.
pub(crate) fn validate_arith(
    expr: &ArithExpr,
    resolve: &mut dyn FnMut(&str) -> Option<IdentKind>,
) -> Result<(), String> {
    let mut depth: i64 = 0;
    let mut functions: Vec<&'static str> = Vec::new();
    let mut kinds_by_ident: Vec<(String, IdentKind)> = Vec::new();
    for (i, token) in expr.tokens.iter().enumerate() {
        match token {
            Token::Ident(name) => {
                if name.split('.').any(|part| part.is_empty() || part.starts_with('_')) {
                    return Err(format!("허용되지 않는 식별자: '{}'", name));
                }
                match resolve(name) {
                    Some(kind) => kinds_by_ident.push((name.clone(), kind)),
                    None => return Err(format!("허용되지 않는 식별자: '{}'", name)),
                }
            }
            Token::Str(value) => {
                let Some(current) = functions.last() else {
                    return Err(format!("문자열 리터럴 '{}'은(는) 함수 인자로만 사용할 수 있습니다.", value));
                };
                let lowered = value.to_lowercase();
                if *current == "DATE_TRUNC" && !DATE_PRECISIONS.contains(&lowered.as_str()) {
                    return Err(format!(
                        "DATE_TRUNC의 유효하지 않은 precision: '{}'. 허용값: {}",
                        value,
                        py_list(&DATE_PRECISIONS)
                    ));
                }
                if *current == "EXTRACT" && !EXTRACT_FIELDS.contains(&lowered.as_str()) {
                    return Err(format!(
                        "EXTRACT의 유효하지 않은 field: '{}'. 허용값: {}",
                        value,
                        py_list(&EXTRACT_FIELDS)
                    ));
                }
            }
            Token::LParen => {
                depth += 1;
                if i > 0
                    && let Token::Func(name) = expr.tokens[i - 1]
                {
                    functions.push(name);
                }
            }
            Token::RParen => {
                depth -= 1;
                if depth < 0 {
                    return Err("괄호 짝이 맞지 않습니다: 닫는 괄호 초과".into());
                }
                functions.pop();
            }
            _ => {}
        }
    }
    if depth != 0 {
        return Err("괄호 짝이 맞지 않습니다: 여는 괄호 초과".into());
    }
    // 후위식을 타입으로 따라간다 — 글자 리터럴은 함수의 첫 인자(field · precision)다
    let mut stack: Vec<(IdentKind, Option<&str>)> = Vec::new();
    for token in &expr.postfix {
        match token {
            Token::Op(op) => {
                if stack.len() < 2 {
                    return Err(format!("연산자 '{}'에 대한 피연산자가 부족합니다.", op));
                }
                let operands = stack.split_off(stack.len() - 2);
                if operands.iter().any(|(kind, _)| *kind != IdentKind::Value) {
                    return Err(format!("{INVALID_OPERAND} 연산자 '{op}'에는 숫자만 쓸 수 있습니다."));
                }
                stack.push((IdentKind::Value, None));
            }
            Token::Func(name) => {
                if stack.len() < 2 {
                    return Err(format!("{} 는 인자 2개가 필요합니다.", name));
                }
                let args = stack.split_off(stack.len() - 2);
                let (field, (arg, _)) = (args[0].1.unwrap_or_default().to_lowercase(), args[1]);
                if !arg.is_temporal() {
                    return Err(format!("{INVALID_OPERAND} {name} 에는 날짜 · 시각만 쓸 수 있습니다."));
                }
                // 빈 괄호 `()` 가 끼면 앞의 검사는 바깥 함수의 이름으로 본다 — 짝이 정해진 여기서 다시 본다
                let allowed: &[&str] = if *name == "DATE_TRUNC" { &DATE_PRECISIONS } else { &EXTRACT_FIELDS };
                if !allowed.contains(&field.as_str()) {
                    return Err(format!("{INVALID_OPERAND} {name} 의 첫 인자가 올바르지 않습니다."));
                }
                if arg == IdentKind::Date && matches!(field.as_str(), "hour" | "minute" | "second") {
                    return Err(format!("{INVALID_OPERAND} 날짜 열에는 시각 단위 '{field}' 가 없습니다."));
                }
                stack.push((if *name == "DATE_TRUNC" { arg } else { IdentKind::Value }, None));
            }
            Token::Ident(name) => {
                let kind = kinds_by_ident.iter().find(|(n, _)| n == name).map(|(_, k)| *k).unwrap_or(IdentKind::Value);
                stack.push((kind, None));
            }
            Token::Str(text) => stack.push((IdentKind::Text, Some(text.as_str()))),
            _ => stack.push((IdentKind::Value, None)),
        }
    }
    if stack.len() != 1 {
        return Err("수식이 올바르지 않습니다: 최종 결과가 하나가 아닙니다.".into());
    }
    if stack[0].0.is_temporal() {
        return Err("날짜 결과는 아직 지원하지 않습니다 — 가상 컬럼 결과는 숫자·글자·참/거짓만 됩니다.".into());
    }
    if stack[0].0 != IdentKind::Value {
        return Err(format!("{INVALID_OPERAND} 숫자 식의 결과가 숫자가 아닙니다."));
    }
    Ok(())
}

/// 글자 틀의 조각.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum TemplatePart {
    Literal(String),
    Field(String),
}

pub(crate) fn parse_template(text: &str) -> Vec<TemplatePart> {
    let mut parts = Vec::new();
    let mut last = 0;
    for (start, end, name) in template_fields(text) {
        if start > last {
            parts.push(TemplatePart::Literal(text[last..start].to_string()));
        }
        parts.push(TemplatePart::Field(name));
        last = end;
    }
    if last < text.len() {
        parts.push(TemplatePart::Literal(text[last..].to_string()));
    }
    parts
}

use super::*;
/// 식의 식별자 → (SQL 식, 열 종류). 가상 열과 계산 필드가 받는 식별자가 달라 부르는 쪽이 고른다.
type Resolver<'a> = dyn FnMut(&mut Ctx<'a>, &str) -> Option<(Expr, ColumnType)>;

impl<'a> Ctx<'a> {
    /// 식(가상 열 · 계산 필드)의 식별자 → 이 행의 값. 1:N 경로는 행마다 값이 여럿이라 받지 않는다.
    fn identifier(&mut self, name: &str) -> Option<(Expr, ColumnType)> {
        if name.split('.').any(|part| part.is_empty() || part.starts_with('_')) {
            return None;
        }
        if !name.contains('.') && self.vcs.contains_key(name) && !self.table.has_attribute(name) {
            return None;
        }
        match self.resolve(name)? {
            Target::Scalar(Scalar { expr, kind, child: None }) => Some((expr, kind)),
            _ => None,
        }
    }

    // ── 식 ──────────────────────────────

    /// 산술식 → SQL. 가상 열은 NULL 을 0 으로 본다(클라이언트 · Python 과 같다). 0 으로 나누면 NULL.
    pub(super) fn compile_arith(
        &mut self,
        expr: &ArithExpr,
        coalesce: bool,
        resolve: &mut Resolver<'a>,
    ) -> Result<Expr, String> {
        enum Item {
            Sql(Expr),
            Text(String),
        }
        let mut stack: Vec<Item> = Vec::new();
        for token in &expr.postfix {
            match token {
                Token::Ident(name) => {
                    let (column, kind) =
                        resolve(self, name).ok_or_else(|| format!("해석할 수 없는 식별자: '{name}'"))?;
                    let is_date = kind.is_temporal();
                    let value = if coalesce && !is_date {
                        let inner = if kind == ColumnType::Number && self.dialect == Dialect::Postgres {
                            custom(self.dialect, "NULLIF($1, 'NaN'::float8)", [column])
                        } else {
                            column
                        };
                        Func::coalesce([inner, Expr::val(0i64)]).into()
                    } else {
                        column
                    };
                    stack.push(Item::Sql(value));
                }
                Token::Number(text) => {
                    // 소수와 64비트를 넘는 정수는 실수로
                    let value = match text.parse::<i64>() {
                        Ok(integer) => Expr::val(integer),
                        Err(_) => {
                            let number = text.parse::<f64>().ok().filter(|n| n.is_finite());
                            Expr::val(number.ok_or("수식의 숫자가 너무 크다")?)
                        }
                    };
                    stack.push(Item::Sql(value));
                }
                Token::Str(text) => stack.push(Item::Text(text.clone())),
                Token::Func(name) => {
                    let (Some(Item::Sql(arg)), Some(Item::Text(field))) = (stack.pop(), stack.pop()) else {
                        return Err(format!("{name} 는 인자 2개가 필요합니다."));
                    };
                    let field = field.to_lowercase();
                    let value =
                        if *name == "DATE_TRUNC" { self.date_trunc(&field, arg)? } else { self.extract(&field, arg)? };
                    stack.push(Item::Sql(value));
                }
                Token::Op(op) => {
                    let (Some(Item::Sql(right)), Some(Item::Sql(left))) = (stack.pop(), stack.pop()) else {
                        return Err(format!("연산자 '{op}'에 대한 피연산자가 부족합니다."));
                    };
                    let value = match op {
                        '+' => left.add(right),
                        '-' => left.sub(right),
                        '*' => left.mul(right),
                        _ => {
                            // 정수끼리도 참 나눗셈 — 클라이언트(JS)와 같은 값. 0 으로 나누면 두 DB 모두 NULL
                            let divisor =
                                custom(self.dialect, format!("CAST(NULLIF($1, 0) AS {})", self.float_type()), [right]);
                            left.div(divisor)
                        }
                    };
                    stack.push(Item::Sql(value));
                }
                Token::LParen | Token::RParen | Token::Comma => {}
            }
        }
        match (stack.pop(), stack.is_empty()) {
            (Some(Item::Sql(value)), true) => Ok(value),
            _ => Err("수식이 올바르지 않습니다: 최종 결과가 하나가 아닙니다.".into()),
        }
    }

    fn extract(&self, field: &str, arg: Expr) -> Result<Expr, String> {
        Ok(match self.dialect {
            Dialect::Postgres => custom(
                self.dialect,
                format!("CAST(EXTRACT({} FROM $1) AS DOUBLE PRECISION)", field.to_uppercase()),
                [arg],
            ),
            Dialect::Sqlite => {
                let format = match field {
                    "year" => "%Y",
                    "month" => "%m",
                    "day" => "%d",
                    "hour" => "%H",
                    "minute" => "%M",
                    "second" => "%S",
                    "dow" => "%w",
                    "doy" => "%j",
                    "epoch" => "%s",
                    "quarter" => {
                        return Ok(custom(self.dialect, "((CAST(STRFTIME('%m', $1) AS INTEGER) + 2) / 3)", [arg]));
                    }
                    // ISO 주(PostgreSQL 과 같다) — 그 주 목요일이 든 해의 몇째 주. `%W` 는 1월 첫 월요일 앞을 0주로 센다
                    "week" => {
                        return Ok(custom(
                            self.dialect,
                            "((CAST(STRFTIME('%j', DATE($1, '-3 days', 'weekday 4')) AS INTEGER) - 1) / 7 + 1)",
                            [arg],
                        ));
                    }
                    other => return Err(format!("EXTRACT의 유효하지 않은 field: '{other}'")),
                };
                custom(self.dialect, format!("CAST(STRFTIME('{format}', $1) AS INTEGER)"), [arg])
            }
        })
    }

    fn date_trunc(&self, precision: &str, arg: Expr) -> Result<Expr, String> {
        Ok(match self.dialect {
            Dialect::Postgres => custom(self.dialect, format!("DATE_TRUNC('{precision}', $1)"), [arg]),
            Dialect::Sqlite => {
                let format = match precision {
                    "year" => "%Y-01-01 00:00:00",
                    "month" => "%Y-%m-01 00:00:00",
                    "day" => "%Y-%m-%d 00:00:00",
                    "hour" => "%Y-%m-%d %H:00:00",
                    "minute" => "%Y-%m-%d %H:%M:00",
                    "second" => "%Y-%m-%d %H:%M:%S",
                    // 분기 첫 달 1일 — 달 첫날로 옮긴 뒤 빼야 31일이 다음 달로 넘어가지 않는다
                    "quarter" => {
                        return Ok(custom(
                            self.dialect,
                            "STRFTIME('%Y-%m-%d 00:00:00', $1, 'start of month', \
                             '-' || ((CAST(STRFTIME('%m', $1) AS INTEGER) - 1) % 3) || ' months')",
                            [arg],
                        ));
                    }
                    // 그 주 월요일(ISO) — 다가오는(또는 그날인) 일요일에서 엿새 앞
                    "week" => {
                        return Ok(custom(
                            self.dialect,
                            "STRFTIME('%Y-%m-%d 00:00:00', $1, 'weekday 0', '-6 days')",
                            [arg],
                        ));
                    }
                    other => return Err(format!("DATE_TRUNC('{other}')는 SQLite 에서 아직 지원하지 않는다")),
                };
                custom(self.dialect, format!("STRFTIME('{format}', $1)"), [arg])
            }
        })
    }

    fn compile_template(&mut self, text: &str) -> Result<Expr, String> {
        let mut parts: Vec<Expr> = Vec::new();
        for part in parse_template(text) {
            match part {
                TemplatePart::Literal(literal) => parts.push(Expr::val(literal)),
                TemplatePart::Field(name) => {
                    let (column, kind) =
                        self.identifier(&name).ok_or_else(|| format!("허용되지 않는 필드: '{name}'"))?;
                    parts.push(Func::coalesce([self.cast_text(column, kind), Expr::val("")]).into());
                }
            }
        }
        Ok(match parts.len() {
            0 => Expr::val(text.to_string()),
            1 => parts.pop().unwrap(),
            n => {
                let template = (1..=n).map(|i| format!("${i}")).collect::<Vec<_>>().join(" || ");
                custom(self.dialect, format!("({template})"), parts)
            }
        })
    }

    /// 요청의 가상 열을 등록한다 — 식별자 허용 검사 → 검증 → SQL. 식 오류는 400 `virtualColumns: '<alias>': <사유>`.
    pub fn register_virtual_columns(&mut self, source: &SourceRequest) -> Result<(), TableError> {
        for (alias, def) in &source.virtual_columns {
            let template = def.kind == VirtualColumnType::String;
            let short: String = alias.chars().take(60).collect();
            let wrap = |message: String| TableError::bad_request(format!("virtualColumns: '{short}': {message}"));
            // 표의 열(숨긴 열 · 기본 키 · soft delete 열) · 관계와 같은 이름은 400 — 조용히 무시하면 클라이언트가
            // 자기 식으로 거른다고 믿는 사이 표의 열로 걸린다
            if self.table.has_attribute(alias) || *alias == self.table.primary_key {
                return Err(wrap("표의 열 이름과 겹친다".into()));
            }
            let identifiers = referenced_identifiers(&def.expr, template).map_err(wrap)?;
            for identifier in &identifiers {
                self.authorize(identifier, "virtualColumns")?;
            }
            let expr = if template {
                if identifiers.is_empty() {
                    return Err(wrap("템플릿에 {field} 참조가 없습니다.".into()));
                }
                self.compile_template(&def.expr).map_err(wrap)?
            } else {
                let parsed = parse_arith(&def.expr).map_err(wrap)?;
                validate_arith(&parsed, &mut |name| self.identifier(name).map(|(_, kind)| IdentKind::of(kind)))
                    .map_err(wrap)?;
                let compiled =
                    self.compile_arith(&parsed, true, &mut |ctx, name| ctx.identifier(name)).map_err(wrap)?;
                if def.kind == VirtualColumnType::Boolean {
                    // 산술 결과는 숫자다 — '0 이 아니면 참'(클라이언트 · Python 과 같다)
                    compiled.ne(Expr::val(0i64))
                } else {
                    compiled
                }
            };
            if !alias.starts_with('_') && !alias.contains('.') {
                self.vcs.insert(alias.clone(), VirtualColumn { kind: def.kind, expr });
            }
        }
        Ok(())
    }
}
/// 사용자 정의 SQL 조각 — 틀은 `$1` · `$2` 로 식을 가리킨다. sea-query 는 PostgreSQL 에서만 번호 자리표를 풀고
/// SQLite 에서는 `?` 를 차례로 채우므로, SQLite 면 `$N` 을 등장 순서의 `?` 로 바꾸고 식을 그 순서로 다시 늘어놓는다.
pub(crate) fn custom<I>(dialect: Dialect, template: impl AsRef<str>, exprs: I) -> Expr
where
    I: IntoIterator<Item = Expr>,
{
    let template = template.as_ref();
    let exprs: Vec<Expr> = exprs.into_iter().collect();
    if dialect == Dialect::Postgres {
        return Expr::cust_with_exprs(template.to_string(), exprs);
    }
    let mut out = String::with_capacity(template.len());
    let mut ordered = Vec::new();
    let mut chars = template.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '$' && chars.peek().is_some_and(char::is_ascii_digit) {
            let mut digits = String::new();
            while let Some(d) = chars.peek().copied().filter(char::is_ascii_digit) {
                digits.push(d);
                chars.next();
            }
            let index: usize = digits.parse().expect("자리표 번호");
            ordered.push(exprs[index - 1].clone());
            out.push('?');
        } else {
            out.push(c);
        }
    }
    Expr::cust_with_exprs(out, ordered)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arith_postfix_and_identifiers() {
        let expr = parse_arith("{amount} * 2 + (rate - 1) / 3").unwrap();
        assert_eq!(expr.identifiers(), vec!["amount", "rate"]);
        assert_eq!(expr.postfix.len(), 9);
    }

    #[test]
    fn rejects_unknown_characters() {
        assert_eq!(parse_arith("amount > 1").unwrap_err(), "수식에서 인식할 수 없는 문자: '>' (위치 7)");
    }

    #[test]
    fn template_parts() {
        assert_eq!(
            parse_template("[{order_no}]{customer.name}"),
            vec![
                TemplatePart::Literal("[".into()),
                TemplatePart::Field("order_no".into()),
                TemplatePart::Literal("]".into()),
                TemplatePart::Field("customer.name".into()),
            ]
        );
    }

    #[test]
    fn dangling_operator_is_rejected() {
        let expr = parse_arith("amount *").unwrap();
        let error = validate_arith(&expr, &mut |_| Some(IdentKind::Value)).unwrap_err();
        assert_eq!(error, "연산자 '*'에 대한 피연산자가 부족합니다.");
    }
}

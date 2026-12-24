use super::*;
impl Ctx<'_> {
    pub fn apply_column_filters(&mut self, source: &SourceRequest, base: &mut Vec<Expr>) -> Result<(), TableError> {
        self.apply_filters(&source.column_filters, &source.column_filter_fns, base)?;
        for stage in &source.filter_stages {
            self.apply_filters(&stage.column_filters, &stage.column_filter_fns, base)?;
        }
        Ok(())
    }

    fn apply_filters(
        &mut self,
        filters: &[ColumnFilter],
        operators: &IndexMap<String, String>,
        base: &mut Vec<Expr>,
    ) -> Result<(), TableError> {
        for filter in filters {
            let op = operators.get(&filter.id).map(String::as_str).unwrap_or("fuzzy");
            // custom 은 화면이 직접 거르는 필터다 — 서버는 경로 · 값을 보지 않고 조건을 걸지 않는다(`a|b` 도)
            if op == "custom" {
                continue;
            }
            if is_all_selected(&filter.value) {
                continue;
            }
            // 값 없는 연산자는 값이 비어도 건다(`null` 이면 `true` 로 본다), 그 밖은 값이 비면 조건 없음
            let valueless = VALUELESS_OPERATORS.contains(&op);
            if !valueless && is_blank(&filter.value) {
                continue;
            }
            let truthy = Value::Bool(true);
            let value = if valueless && filter.value.is_null() { &truthy } else { &filter.value };
            // 선형결합 필터는 관계를 값의 `relation` 에서 읽는다 — 필터 id 는 화면의 칸 이름일 뿐이다
            let path = if op.starts_with("linear") {
                let relation = value.get("relation").and_then(Value::as_str).filter(|name| !name.is_empty());
                let (Some(relation), Some(terms)) = (relation, value.get("terms").and_then(Value::as_array)) else {
                    return Err(TableError::bad_request("선형결합 필터에는 relation 과 terms 가 필요하다"));
                };
                let known = ["exact", "contains", "exists"];
                if value.get("mode").is_some_and(|mode| !mode.as_str().is_some_and(|mode| known.contains(&mode)))
                    || value.get("match_all").is_some_and(|all| !all.is_boolean())
                {
                    return Err(TableError::bad_request(
                        "선형결합 필터의 mode 는 exact · contains · exists, match_all 은 참거짓이어야 한다",
                    ));
                }
                if terms.is_empty() {
                    continue;
                }
                relation
            } else {
                filter.id.as_str()
            };
            if path.contains(ANY_OF) {
                let parts: Vec<&str> = path.split(ANY_OF).map(str::trim).filter(|p| !p.is_empty()).collect();
                if parts.len() > 1 {
                    if let Some(condition) = self.any_of_filter(&parts, op, value)? {
                        base.push(condition);
                    }
                    continue;
                }
            }
            if let Some(condition) = self.single_filter(path, op, value)? {
                base.push(condition);
            }
        }
        Ok(())
    }

    fn single_filter(&mut self, path: &str, op: &str, value: &Value) -> Result<Option<Expr>, TableError> {
        self.authorize(path, "columnFilters")?;
        let Some(target) = self.resolve(path) else {
            self.invalid.push(format!("{path}: 속성 {path}가 {}에 존재하지 않습니다.", self.table.name));
            return Ok(None);
        };
        let result = match target {
            Target::Relation(relation) => self.relation_condition(relation, op, value),
            Target::Scalar(scalar) => self.scalar_condition(&scalar, op, value),
        };
        self.settle(path, result)
    }

    fn any_of_filter(&mut self, paths: &[&str], op: &str, value: &Value) -> Result<Option<Expr>, TableError> {
        for path in paths {
            self.authorize(path, "columnFilters")?;
        }
        let mut conditions = Vec::new();
        for path in paths {
            let result = match self.resolve(path) {
                Some(Target::Scalar(scalar)) => self.scalar_condition(&scalar, op, value),
                Some(Target::Relation(_)) => {
                    Err(FilterError::Invalid("관계 경로는 여러 컬럼 필터(`a|b`)에 쓸 수 없다".into()))
                }
                None => Err(FilterError::Invalid(format!("속성 {path}가 {}에 존재하지 않습니다.", self.table.name))),
            };
            if let Some(condition) = self.settle(path, result)? {
                conditions.push(condition);
            }
        }
        Ok((!conditions.is_empty()).then(|| any_of(conditions)))
    }

    fn settle(&mut self, path: &str, result: Result<Expr, FilterError>) -> Result<Option<Expr>, TableError> {
        match result {
            Ok(condition) => Ok(Some(condition)),
            Err(FilterError::Invalid(message)) => {
                self.invalid.push(format!("{path}: {message}"));
                Ok(None)
            }
            Err(FilterError::TextLogic(reason)) => {
                Err(TableError::bad_request(format!("{path}: 텍스트 논리식이 올바르지 않습니다 — {reason}")))
            }
            Err(FilterError::Fatal(error)) => Err(error),
        }
    }

    fn scalar_condition(&self, scalar: &Scalar, op: &str, value: &Value) -> Result<Expr, FilterError> {
        let kind = scalar.kind;
        let non_scalar = match value {
            Value::Object(_) => true,
            Value::Array(items) => items.iter().any(|item| item.is_array() || item.is_object()),
            _ => false,
        };
        if non_scalar {
            return Err(FilterError::Invalid(
                "필터 값 형식이 올바르지 않다 (스칼라 또는 스칼라 목록이어야 한다)".into(),
            ));
        }
        if op == "isEmpty" {
            // 모든 타입에서 NULL 만 빈 칸이다(빈 글자 · 공백은 값). `false` 는 반대
            let column = scalar.expr.clone();
            let condition = if *value == Value::Bool(false) { column.is_not_null() } else { column.is_null() };
            return Ok(match scalar.child {
                Some(relation) => self.child_exists(relation, Some(condition), false),
                None => condition,
            });
        }
        if kind.is_numeric() {
            // 숫자 열에 숫자로 읽을 수 없는 값 — DB 까지 보내지 않는다(PostgreSQL 은 캐스팅에서 500)
            let items: Vec<&Value> = match value {
                Value::Array(items) => items.iter().collect(),
                other => vec![other],
            };
            // 목록 필터의 EMPTY 는 빈 칸 선택이다 — 숫자가 아니어도 된다
            let list = LIST_OPERATORS.contains(&op);
            for item in items {
                if !item.is_object() && !(list && item.as_str() == Some(EMPTY_VALUE)) {
                    let number = to_number(item).map_err(FilterError::Invalid)?;
                    // 목록의 공백뿐인 글자는 빈 값도 수도 아니다 — 버리면 조건 없이 모든 행이 나갔다
                    if let (None, Some(text)) = (number, item.as_str())
                        && list
                        && op != "between"
                        && !text.is_empty()
                    {
                        return Err(FilterError::Invalid(format!("숫자 컬럼에 '{text}' 를 넣을 수 없다")));
                    }
                }
            }
        }
        let condition = if kind.is_numeric() && NUMBER_OPERATORS.contains(&op) {
            self.number_condition(scalar, op, value)?
        } else if kind.is_temporal() && DATE_OPERATORS.contains(&op) {
            self.date_condition(scalar, op, value)?
        } else if SIZE_OPERATORS.contains(&op) {
            return Err(FilterError::Invalid(format!("크기 비교({op})는 숫자 · 날짜 열에만 쓸 수 있다")));
        } else if kind == ColumnType::Boolean && op == "equals" {
            self.boolean_condition(scalar, value)?
        } else if kind == ColumnType::Boolean && op == "notEquals" {
            // 글자 비교로 떨어지면 저장 꼴(1 · true)과 견줘 값이 있는 행이 모두 남았다 — NULL 은 어느 쪽에도 걸리지 않는다
            self.boolean_condition(scalar, value)?.not()
        } else if LIST_OPERATORS.contains(&op) {
            self.list_condition(scalar, op, value)?
        } else if TEXT_OPERATORS.contains(&op) {
            self.text_condition(scalar, op, value)?
        } else {
            self.text_condition(scalar, "fuzzy", value)?
        };
        Ok(match scalar.child {
            Some(relation) => self.child_exists(relation, Some(condition), false),
            None => condition,
        })
    }
}
fn is_all_selected(value: &Value) -> bool {
    match value {
        Value::String(s) => s == ALL_SELECTED,
        Value::Array(items) => items.iter().any(|item| item.as_str() == Some(ALL_SELECTED)),
        _ => false,
    }
}

/// 값이 비었는가 — `""` · `[]`. 값을 읽지 않는 연산자가 아니면 조건 없음.
/// 필터 값이 비었나 — `null` · `""` · 빈 칸(`null` · `""`)뿐인 배열. 프론트 `isUnsetFilterValue` 와 같다.
fn is_blank(value: &Value) -> bool {
    match value {
        Value::Null => true,
        Value::String(s) => s.is_empty(),
        Value::Array(items) => items.iter().all(|item| item.is_null() || item.as_str() == Some("")),
        _ => false,
    }
}

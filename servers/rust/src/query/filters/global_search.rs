use super::*;
impl Ctx<'_> {
    /// 표 선언의 전역 검색 칸 중 하나라도 공백을 지운 검색어를 담고 있는가. 볼 칸이 하나도 없으면 맞는 행도 없다.
    ///
    /// `fields`(요청의 `globalFilterFields`)를 주면 선언 칸과 겹치는 것만 본다 — 허용 밖 이름은 오류 없이
    /// 버린다(숨은 열을 검색어로 떠보는 길을 막는다). 실제로 본 칸을 `self.global_filter_fields` 에 남긴다.
    pub fn global_condition(&mut self, source: &SourceRequest) -> Result<Option<Expr>, TableError> {
        let needle = normalize_search_text(&source.global_filter);
        let fields = source.global_filter_fields.as_deref();
        if needle.is_empty() {
            return Ok(None);
        }
        let op = source.global_filter_fns.as_deref().unwrap_or("contains");
        reject_size_operator("globalfilterFns", ColumnType::Text, op)?;
        let pattern = format!("%{}%", escape_like(&needle));
        let allowed = self.table.search_columns();
        let paths: Vec<String> = match fields {
            Some(fields) => {
                let mut seen = std::collections::HashSet::new();
                fields.iter().filter(|path| allowed.contains(path) && seen.insert(path.as_str())).cloned().collect()
            }
            None => allowed,
        };
        let mut conditions = Vec::new();
        for path in &paths {
            let Some(Target::Scalar(scalar)) = self.resolve(path) else {
                return Err(TableError::internal("전역 검색 칸 선언 오류", path));
            };
            let condition = like(self.no_space(scalar.expr), pattern.clone());
            conditions.push(match scalar.child {
                Some(relation) => self.child_exists(relation, Some(condition), false),
                None => condition,
            });
        }
        if fields.is_some() {
            self.global_filter_fields = Some(paths);
        }
        Ok(Some(if conditions.is_empty() { Expr::cust("1 = 0") } else { any_of(conditions) }))
    }
}

use super::*;
impl Ctx<'_> {
    /// 표 선언의 전역 검색 칸 중 하나라도 공백을 지운 검색어를 담고 있는가.
    ///
    /// `fields`(요청의 `globalFilterFields`)를 주면 선언 칸과 겹치는 것만 본다 — 허용 밖 이름은 오류 없이
    /// 버린다(숨은 열을 검색어로 떠보는 길을 막는다). 실제로 본 칸을 `self.global_filter_fields` 에 남긴다.
    pub fn global_condition(&mut self, text: &str, fields: Option<&[String]>) -> Option<Expr> {
        let needle = normalize_search_text(text);
        if needle.is_empty() {
            return None;
        }
        let pattern = format!("%{}%", escape_like(&needle));
        let paths: Vec<String> = match fields {
            Some(fields) => {
                let mut seen = std::collections::HashSet::new();
                fields
                    .iter()
                    .filter(|path| self.table.global_search.contains(path) && seen.insert(path.as_str()))
                    .cloned()
                    .collect()
            }
            None => self.table.global_search.clone(),
        };
        let mut conditions = Vec::new();
        let mut searched = Vec::new();
        for path in paths {
            match self.resolve(&path) {
                Some(Target::Scalar(scalar)) => {
                    let condition = like(self.no_space(scalar.expr), pattern.clone());
                    conditions.push(match scalar.child {
                        Some(relation) => self.child_exists(relation, Some(condition), false),
                        None => condition,
                    });
                    searched.push(path);
                }
                _ => continue,
            }
        }
        if fields.is_some() {
            self.global_filter_fields = Some(searched);
        }
        (!conditions.is_empty()).then(|| any_of(conditions))
    }
}

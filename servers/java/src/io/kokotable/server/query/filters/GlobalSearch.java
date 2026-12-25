package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.Scope.Field;

final class GlobalSearch {
    // 요청의 globalFilterFields 는 표의 globalSearch 와 겹치는 칸만 본다 — 허용 밖 이름은 오류 없이 버린다
    // (숨은 열을 검색어로 떠보는 길을 막는다). 실제로 본 칸을 s.globalFilterFields 에 남긴다.
    static void apply(Scope s, JsonNode request) {
        String needle = Text.normalize(request.path("globalFilter").asText(""));
        if (!needle.isEmpty()) {
            Common.rejectSizeOperator("globalfilterFns", "text", request.path("globalfilterFns").asText(""));
            JsonNode requested = request.path("globalFilterFields");
            List<String> paths = s.table.globalSearch();
            if (requested.isArray()) {
                Set<String> names = new LinkedHashSet<>();
                for (JsonNode name : requested) if (paths.contains(name.asText())) names.add(name.asText());
                paths = new ArrayList<>(names);
            }
            List<String> parts = new ArrayList<>();
            for (String path : paths) {
                Field f = s.field(path);
                parts.add(s.wrap(f, Text.term(s, f.sql(), "fuzzy", needle)));
            }
            if (requested.isArray()) s.globalFilterFields = paths;
            // 볼 칸이 하나도 없으면 맞는 행도 없다 — 조건 없이 두면 찾지 못한 검색어에 모든 행이 나간다
            s.where(parts.isEmpty() ? "1=0" : Common.join(parts, false));
        }
    }
}

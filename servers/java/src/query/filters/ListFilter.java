package koko.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import koko.query.Scope;
import koko.query.Scope.Field;

final class ListFilter {
    static final Set<String> OPERATORS = Set.of("in", "notIn", "between", "inArray", "inArrayFilter", "notInArray");

    static String condition(Scope s, Field f, String path, String op, JsonNode v) {
        boolean negate = op.equals("notIn") || op.equals("notInArray");
        boolean empty = false;
        List<String> values = new ArrayList<>();
        String x = f.sql();
        // 글자 between 의 빈 경계(null · '')는 열린 경계다
        if (op.equals("between") && v.isArray() && v.size() == 2
                && !"EMPTY".equals(v.get(0).textValue()) && !"EMPTY".equals(v.get(1).textValue())) {
            List<String> bounds = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                JsonNode item = v.get(i);
                if (!item.isNull() && !"".equals(item.textValue()))
                    bounds.add(x + (i == 0 ? " >= " : " <= ") + Common.bind(s, f, path, item));
            }
            return Common.join(bounds, true);
        }
        for (JsonNode item : Common.items(v)) {
            // 목록의 null 은 값이 아니다 — NOT IN 에 NULL 이 섞이면 모든 행이 빠진다
            if (item.isNull()) continue;
            if ("EMPTY".equals(item.textValue())) empty = true;
            else if (!"".equals(item.textValue())) values.add(Common.bind(s, f, path, item));
        }
        if (op.equals("between") && values.size() == 2) return x + " BETWEEN " + values.get(0) + " AND " + values.get(1);
        List<String> parts = new ArrayList<>();
        if (empty) {
            String blank = Set.of("text", "enum").contains(f.type()) ? " OR " + x + " = ''" : "";
            parts.add((negate ? "NOT " : "") + "(" + x + " IS NULL" + blank + ")");
        }
        if (!values.isEmpty()) parts.add(x + (negate ? " NOT IN (" : " IN (") + String.join(", ", values) + ")");
        return Common.join(parts, negate);
    }
}

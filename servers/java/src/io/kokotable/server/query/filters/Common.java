package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.Scope.Field;

public final class Common {
    public static String bind(Scope s, Field f, String path, JsonNode v) {
        if (v.isContainerNode()) throw new IllegalArgumentException(path + ": 값 형식이 올바르지 않다");
        if (v.isNull()) return "NULL";
        if (NumberFilter.numeric(f)) return s.bind(NumberFilter.number(v));
        if (f.type().equals("boolean")) return s.bind(BooleanFilter.bool(s, path, v));
        if (Set.of("date", "datetime").contains(f.type())) return DateFilter.parameter(s, f, v);
        return s.bind(v.asText());
    }

    static final Map<String, String> COMPARISON = Map.of(
        "equals", " = ", "notEquals", " <> ", "lessThan", " < ", "lessThanOrEqualTo", " <= ",
        "greaterThan", " > ", "greaterThanOrEqualTo", " >= ");

    /** 크기 비교는 숫자와 날짜 열에서만 뜻이 있다. 이름은 열 필터(…OrEqualTo)와 관계 조건(…OrEqual)이 다르다. */
    static void rejectSizeOperator(String path, String type, String op) {
        if (op.matches("(less|greater)Than.*") && !Set.of("integer", "number", "date", "datetime").contains(type))
            throw new IllegalArgumentException(path + ": 크기 비교(" + op + ")는 숫자 · 날짜 열에만 쓸 수 있다");
    }

    static String join(List<String> parts, boolean and) {
        return parts.isEmpty() ? "1=1" : "(" + String.join(and ? " AND " : " OR ", parts) + ")";
    }

    // 텍스트 조건에 전달된 목록은 Python 서버처럼 각 원소를 따옴표가 있는 값으로 표시한다.
    static String repr(JsonNode v) {
        if (v.isArray()) {
            StringJoiner items = new StringJoiner(", ", "[", "]");
            v.forEach(item -> items.add(repr(item)));
            return items.toString();
        }
        if (v.isNull()) return "None";
        if (v.isBoolean()) return v.asBoolean() ? "True" : "False";
        if (!v.isTextual()) return v.asText();
        String text = v.asText();
        String quote = text.contains("'") && !text.contains("\"") ? "\"" : "'";
        return quote + text.replace("\\", "\\\\").replace(quote, "\\" + quote)
            .replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t") + quote;
    }

    static Iterable<JsonNode> items(JsonNode v) {
        return v.isArray() ? v : List.of(v);
    }
}

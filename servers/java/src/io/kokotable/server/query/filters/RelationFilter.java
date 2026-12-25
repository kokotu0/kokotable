package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.BooleanNode;
import java.util.*;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.Scope.Field;
import io.kokotable.server.Table.Relation;

final class RelationFilter {
    static String condition(Scope s, Relation relation, String path, String op, JsonNode v) {
        String any = s.exists(relation, "1=1");
        if (op.equals("hasChild")) return any;
        if (op.equals("hasNotChild")) return "NOT (" + any + ")";
        if (!op.equals("hasAny") && !op.equals("hasAll"))
            throw new IllegalArgumentException(path + ": 관계 경로에는 관계 연산자만 쓸 수 있다");
        // 틀린 모양을 조건 없음으로 읽으면 자식이 있는 모든 행이 나간다
        if (!v.path("groups").isArray())
            throw new IllegalArgumentException(path + ": 관계 필터 값은 groups 목록이 있는 객체여야 합니다");
        List<String> groups = new ArrayList<>();
        for (JsonNode group : v.path("groups")) {
            if (!group.path("conditions").isArray())
                throw new IllegalArgumentException("관계 필터 그룹 형식이 올바르지 않습니다 (conditions 목록 필요)");
            List<String> parts = new ArrayList<>();
            for (JsonNode c : group.path("conditions")) {
                if (!c.has("value") || !c.path("column").isTextual() || !c.path("operator").isTextual())
                    throw new IllegalArgumentException("관계 필터 조건 형식이 올바르지 않습니다: column · operator · value 가 필요하다");
                parts.add(compare(s, path + "." + c.path("column").asText(), c.path("operator").asText(), c.get("value")));
            }
            if (parts.isEmpty()) continue;
            String sql = Common.join(parts, true);
            groups.add(relation.many() ? s.exists(relation, sql) : sql);
        }
        if (groups.isEmpty()) return any;
        String matched = Common.join(groups, op.equals("hasAll"));
        // 하나만 연결된 행은 LEFT JOIN 이라, 연결된 행이 없어도 빈 값 조건에 맞는다
        return op.equals("hasAll") || !relation.many() ? Common.join(List.of(any, matched), true) : matched;
    }

    private static String compare(Scope s, String path, String op, JsonNode v) {
        Field f = s.field(path);
        if (f.relation() != null) throw new IllegalArgumentException("관계 필터 조건의 컬럼을 찾을 수 없습니다: " + path);
        if (v.isContainerNode()) throw new IllegalArgumentException(path + ": 관계 필터 조건의 값은 목록이나 객체일 수 없습니다");
        if (op.equals("isNull")) return f.sql() + (v.equals(BooleanNode.TRUE) ? " IS NULL" : " IS NOT NULL");
        boolean valueless = op.equals("empty") || op.equals("notEmpty");
        if (v.isNull() && !valueless) throw new IllegalArgumentException(path + ": 비교 값이 비어 있다");
        Common.rejectSizeOperator(path, f.type(), op);
        // 글자 열의 필터와 같다 — 숫자 칸도 글자로 보고 대소문자를 가리지 않는다
        if (valueless || Set.of("contains", "notContains", "startsWith", "endsWith").contains(op)) return Text.term(s, f.sql(), op, v.asText());
        // 관계 조건의 연산자는 Python · Node · Rust 와 같은 목록만 받는다
        String symbol = switch (op) {
            case "equals" -> " = ";
            case "notEquals" -> " <> ";
            case "greaterThan" -> " > ";
            case "lessThan" -> " < ";
            case "greaterThanOrEqual" -> " >= ";
            case "lessThanOrEqual" -> " <= ";
            default -> null;
        };
        if (symbol == null) throw new IllegalArgumentException("Unsupported operator: " + op);
        return f.sql() + symbol + Common.bind(s, f, path, v);
    }
}

package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.BooleanNode;
import java.util.*;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.Scope.Field;
import io.kokotable.server.Table.Relation;

final class Linear {
    private static String child(Scope s, Relation relation, String name) {
        if (name.contains(".")) throw new IllegalArgumentException("선형결합 필터의 열은 자식의 값 칸이어야 한다");
        Field f = s.field(relation.name() + "." + name);
        if (f.relation() != null) throw new IllegalArgumentException("선형결합 필터의 열이 아니다: " + name);
        // 대상 · 수량은 정수와 견주므로 숫자 칸만 — 글자 칸이면 PostgreSQL 이 text = bigint 로 500
        if (!Set.of("integer", "number").contains(f.type())) throw new IllegalArgumentException("선형결합 필터의 열은 숫자 칸이어야 한다: " + name);
        return f.sql();
    }

    private static long integer(JsonNode n) {
        if (!n.isIntegralNumber() || !n.canConvertToLong() || Math.abs(n.doubleValue()) > 9007199254740991L)
            throw new IllegalArgumentException("선형결합 필터의 대상과 수량은 정수여야 한다");
        return n.longValue();
    }

    /** 하나만 이어진 관계는 이미 이어 붙인 그 행을 본다(관계 조건과 같다). */
    private static String linked(Scope s, Relation r, String condition) {
        return r.many() ? s.exists(r, condition) : "(" + condition + ")";
    }

    static String condition(Scope s, String op, JsonNode v) {
        if (!v.path("terms").isArray() || Objects.requireNonNullElse(v.path("relation").textValue(), "").isEmpty())
            throw new IllegalArgumentException("선형결합 필터에는 relation 과 terms 가 필요하다");
        if (v.has("mode") && !Set.of("exact", "contains", "exists").contains(v.get("mode").asText(""))
                || v.has("match_all") && !v.get("match_all").isBoolean())
            throw new IllegalArgumentException("선형결합 필터의 mode 는 exact · contains · exists, match_all 은 참거짓이어야 한다");
        if (v.path("terms").isEmpty()) return "1=1";
        Relation r = s.field(v.path("relation").asText()).relation();
        if (r == null) throw new IllegalArgumentException("선형결합 필터에는 관계가 필요하다");
        String id = child(s, r, v.path("target_fk").asText("idx"));
        boolean exists = op.equals("linearExists") || v.path("mode").asText().equals("exists");
        boolean exact = !exists && (op.equals("linearExact") || v.path("mode").asText().equals("exact"));
        // 요청이 적은 수량 칸은 늘 확인하고, 안 적은 수량 칸은 수량을 보는 항이 있을 때만 찾는다
        if (v.hasNonNull("quantity_field")) child(s, r, v.path("quantity_field").asText());
        List<String> ids = new ArrayList<>();
        List<String> parts = new ArrayList<>();
        for (JsonNode term : v.path("terms")) {
            String target = s.bind(integer(term.path("target_idx")));
            ids.add(target);
            String symbol = switch (term.has("quantity_op") ? term.get("quantity_op").asText("") : "gte") {
                case "eq" -> "=";
                case "gte" -> ">=";
                case "lte" -> "<=";
                case "gt" -> ">";
                case "lt" -> "<";
                default -> throw new IllegalArgumentException("선형결합 필터의 수량 연산자가 올바르지 않다");
            };
            String part = id + " = " + target;
            if (term.hasNonNull("quantity")) {
                long count = integer(term.get("quantity"));
                if (!exists) part += " AND " + child(s, r, v.path("quantity_field").asText("quantity")) + (exact ? "=" : symbol) + s.bind(count);
            }
            parts.add(linked(s, r, part));
        }
        if (exact) parts.add("NOT (" + linked(s, r, id + " NOT IN (" + String.join(", ", ids) + ")") + ")");
        return Common.join(parts, exact || !v.path("match_all").equals(BooleanNode.FALSE));
    }
}

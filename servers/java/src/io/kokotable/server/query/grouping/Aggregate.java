package io.kokotable.server.query.grouping;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.kokotable.server.Table;
import io.kokotable.server.query.Scope;

import java.sql.SQLException;
import java.util.*;

record Aggregate(String column, String function, String type, String sql, Table.Aggregation custom) {
    private static final ObjectMapper JSON = new ObjectMapper();

    static List<Aggregate> plan(Scope scope, JsonNode aggregation, String group) {
        List<Aggregate> result = new ArrayList<>();
        aggregation.fields().forEachRemaining(entry -> {
            String column = entry.getKey();
            if (Group.SKIPPED.contains(column) || column.equals(group) || column.contains(".")) return;
            Scope.Field field = scope.field(column);
            if (field.relation() != null) return;
            Set<String> seen = new HashSet<>();
            for (JsonNode name : entry.getValue()) {
                String fn = name.asText();
                if (!seen.add(fn)) continue;
                String sql = builtin(fn, field);
                Table.Aggregation custom = null;
                if (sql == null) {
                    custom = scope.table.aggregations().get(fn);
                    if (custom == null || !custom.applies().test(field.type())) continue;
                    // 쪽을 자르기 전 그룹 전체의 값을 앱 집계 함수에 전달한다.
                    sql = (scope.pg ? "json_agg(" : "json_group_array(") + field.sql() + ")";
                }
                result.add(new Aggregate(column, fn, field.type(), sql, custom));
            }
        });
        return result;
    }

    private static String builtin(String fn, Scope.Field field) {
        String value = field.sql();
        boolean bool = field.type().equals("boolean");
        return switch (fn) {
            case "count" -> "COUNT(" + value + ")";
            case "count_distinct" -> "COUNT(DISTINCT " + value + ")";
            case "count_true" -> bool ? "COALESCE(SUM(CAST(" + value + " AS INTEGER)),0)" : null;
            case "min", "max" -> bool ? null : fn + "(" + value + ")";
            case "sum", "avg" -> Set.of("integer", "number").contains(field.type()) ? fn + "(" + value + ")" : null;
            default -> null;
        };
    }

    Object read(Object raw) throws SQLException {
        if (custom == null) {
            if (function.equals("avg")) return Scope.average(raw, type);
            return function.equals("min") || function.equals("max") ? Scope.convert(raw, type) : raw;
        }
        try {
            Object[] values = JSON.readValue(raw.toString(), Object[].class);
            return custom.compute().apply(Arrays.stream(values).map(v -> Scope.convert(v, type)).toList());
        } catch (JsonProcessingException e) {
            throw new SQLException("그룹 집계 값이 배열이 아닙니다.", e);
        }
    }
}

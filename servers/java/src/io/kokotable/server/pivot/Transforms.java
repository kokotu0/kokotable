package io.kokotable.server.pivot;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import java.sql.SQLException;
import io.kokotable.server.query.Scope;

import java.util.*;

record Transforms(String source, String name, String label, String transform, String type, String sql) {
    static boolean supports(String name) {
        return name.equals("none") || DateTransform.supports(name) || NumberTransform.supports(name);
    }

    static Transforms resolve(Scope s, JsonNode axis) {
        String source = axis.path("source").asText();
        Scope.Field field = Builder.source(s, source);
        String alias = axis.path("alias").asText("");
        String transform = axis.path("transform").asText("none");
        String suffix = transform.equals("none") ? "" : "_" + transform;
        String sql = transform(source, field, transform, s.pg);
        return new Transforms(source, alias.isEmpty() ? source + suffix : alias, alias.isEmpty() ? source : alias,
            transform, field.type(), sql);
    }

    private static String transform(String source, Scope.Field field, String transform, boolean pg) {
        String x = field.sql();
        if (transform.equals("none")) return x;
        if (NumberTransform.supports(transform) && Builder.numeric(field))
            return NumberTransform.sql(transform, x, pg);
        if (DateTransform.supports(transform) && Set.of("datetime", "date").contains(field.type()))
            return DateTransform.sql(transform, x, pg);
        throw new IllegalArgumentException("pivot: '" + source + "' 에는 " + transform + " 변환을 쓸 수 없다");
    }

    Object read(Object value) {
        if (value == null) return null;
        return switch (transform) {
            case "none" -> Scope.convert(value, type);
            case "date" -> Scope.convert(value, "date");
            default -> ((Number) value).longValue();
        };
    }

    private String display(Object value) {
        if (value == null) return "NULL";
        if (value instanceof Boolean bool) return bool ? "True" : "False";
        if (!(value instanceof Number number)) return value.toString();
        long n = number.longValue();
        if (NumberTransform.supports(transform)) return NumberTransform.label(transform, n);
        if (DateTransform.supports(transform)) return DateTransform.label(transform, n);
        return number.doubleValue() == n ? Long.toString(n) : number.toString();
    }

    private record Value(Object raw, String label,
            @JsonInclude(JsonInclude.Include.NON_NULL) Map<String, ?> attributes) {}

    private static Map<String, ?> checkedAttributes(Map<String, ?> fields) {
        if (fields == null) return null;
        var copy = new LinkedHashMap<>(fields);
        copy.forEach((key, value) -> {
            if (key == null || !(value == null || value instanceof String || value instanceof Boolean
                    || value instanceof Number n && Double.isFinite(n.doubleValue())))
                throw new IllegalStateException("attributes는 문자열 키와 JSON 스칼라 값만 받습니다");
        });
        return copy;
    }

    Object metadata(List<Types.Fact> facts, Builder.DimensionAttributesLoader loader) throws SQLException {
        Set<Object> seen = new LinkedHashSet<>();
        for (var fact : facts) seen.add(fact.dim_values().get(name));
        // Map.of의 get(null)은 예외이므로 null 축 값도 조회할 수 있는 맵으로 받는다.
        Map<?, ? extends Map<String, ?>> attributes = loader == null || seen.isEmpty() ? Collections.emptyMap()
            : new HashMap<>(loader.load(source, transform, seen.stream().toList()));
        return Map.of("source", name, "transform", transform, "label", label,
            "type", type.equals("integer") ? "number" : type,
            "values", seen.stream().map(raw -> new Value(raw, display(raw), checkedAttributes(attributes.get(raw)))).toList());
    }
}

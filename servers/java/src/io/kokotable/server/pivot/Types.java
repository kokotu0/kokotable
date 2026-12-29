package io.kokotable.server.pivot;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import io.kokotable.server.query.Scope;

import java.util.*;

final class Types {
    static final List<String> NUMERIC = List.of("SUM", "COUNT", "AVG", "MIN", "MAX", "COUNT_DISTINCT");
    static final List<String> COUNTS = List.of("COUNT", "COUNT_DISTINCT");
    private static final Set<String> OPERATORS = Set.of("eq", "ne", "gt", "gte", "lt", "lte");

    /** `rolled_up` 은 subtotals 로 더 실은 fact 에서 접은 축 이름들 — 맨 아래 칸은 null 이고 JSON 에 싣지 않는다. */
    record Fact(Map<String, Object> dim_values, Map<String, Number> values,
                @JsonInclude(JsonInclude.Include.NON_NULL) List<String> rolled_up) {}
    record Result(List<Object> dimensions, List<Object> values_meta, List<Fact> facts,
                          Object total_source_rows, Object total_row_groups) {}

    static void require(boolean valid) {
        if (!valid) throw new IllegalArgumentException("spec: 피벗 스펙이 올바르지 않습니다");
    }

    static String column(JsonNode node) {
        require(node.path("source").isTextual() && (!node.hasNonNull("alias") || node.get("alias").isTextual()));
        return node.get("source").asText();
    }

    private static void validateGrouping(JsonNode grouping, JsonNode rows) {
        require(grouping.isObject());
        for (String flag : List.of("enabled", "expanded"))
            require(!grouping.has(flag) || grouping.get(flag).isBoolean());
        require(!grouping.has("group_columns") || grouping.get("group_columns").isArray());
        require(!grouping.has("aggregations") || grouping.get("aggregations").isObject());
        for (JsonNode agg : grouping.path("aggregations")) require(NUMERIC.contains(agg.asText()));
        Set<String> sources = new HashSet<>();
        for (JsonNode row : rows) sources.add(column(row));
        for (JsonNode key : grouping.path("group_columns")) {
            require(key.isTextual());
            if (grouping.path("enabled").asBoolean() && !sources.contains(key.asText()))
                throw new IllegalArgumentException("spec: group_column '" + key.asText() + "' 이 axes[0] 에 없습니다");
        }
    }

    static void validate(Scope s, JsonNode spec) {
        require(spec != null && spec.isObject());
        JsonNode axes = spec.path("axes"), values = spec.path("values"), sort = spec.path("sort");
        require(axes.isArray() && axes.size() == 2 && values.isArray() && !values.isEmpty());
        require(!spec.has("having") || spec.get("having").isArray());
        require(!spec.has("subtotals") || spec.get("subtotals").isBoolean());
        require(!spec.has("subtotals_if_many") || spec.get("subtotals_if_many").isBoolean());
        JsonNode max = spec.path("max_pivot_values");
        require(max.isMissingNode() || (max.isNumber() && Double.isFinite(max.asDouble())
            && max.decimalValue().signum() >= 0 && max.decimalValue().stripTrailingZeros().scale() <= 0));
        if (spec.hasNonNull("row_grouping")) validateGrouping(spec.get("row_grouping"), axes.get(0));
        Set<String> paths = new TreeSet<>();
        for (JsonNode axis : axes) {
            require(axis.isArray());
            for (JsonNode dim : axis) {
                require(!dim.has("transform") || Transforms.supports(dim.get("transform").asText()));
                paths.add(column(dim));
            }
        }
        Set<String> measures = new HashSet<>();
        for (JsonNode value : values) {
            measures.add(column(value));
            require(NUMERIC.contains(value.path("agg").asText()) && (!value.hasNonNull("aggs") || value.get("aggs").isArray()));
            for (JsonNode agg : value.path("aggs")) require(NUMERIC.contains(agg.asText()));
        }
        paths.addAll(measures);
        Set<String> sources = new TreeSet<>(paths);
        // 화면이 소계와 총계를 만든 뒤 HAVING을 적용하므로 여기서는 경로 권한과 형식만 확인한다.
        for (JsonNode h : spec.path("having")) {
            paths.add(column(h));
            require(NUMERIC.contains(h.path("agg").asText()) && OPERATORS.contains(h.path("operator").asText())
                && h.path("value").isNumber() && Double.isFinite(h.path("value").doubleValue()));
        }
        if (spec.hasNonNull("sort")) {
            require(sort.path("value").isTextual() && (!sort.hasNonNull("column") || sort.get("column").isObject())
                && (!sort.has("agg") || NUMERIC.contains(sort.get("agg").asText()))
                && (!sort.has("direction") || Set.of("asc", "desc").contains(sort.get("direction").asText())));
            String key = sort.get("value").asText();
            if (!measures.contains(key)) throw new IllegalArgumentException("spec: sort.value '" + key + "' 이 values 에 없습니다");
        }
        for (String path : paths) s.authorize(path, "pivot");
        List<String> missing = new ArrayList<>();
        for (String path : sources) {
            var field = s.field(path);
            if (field.relation() != null || field.child() != null) missing.add("'" + path + "'");
        }
        if (!missing.isEmpty())
            throw new IllegalArgumentException("피벗 스펙이 없는 컬럼을 참조합니다: " + missing);
    }

}

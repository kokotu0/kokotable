package io.kokotable.server.pivot;

import com.fasterxml.jackson.databind.JsonNode;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.filters.Common;

import java.sql.SQLException;
import java.util.*;

import static io.kokotable.server.pivot.Types.*;

public final class Builder {
    /**
     * 원본 열과 변환별로 이번 쪽의 고유 값에 붙일 표시 속성을 읽는다.
     * 키는 rawValues의 값(null 포함), 속성 값은 문자열, 수, 참거짓 또는 null이다.
     * 별도 조회에는 표의 권한 조건이 자동 적용되지 않으므로 앱이 허용한 속성만 돌려준다.
     */
    @FunctionalInterface
    public interface DimensionAttributesLoader {
        Map<?, ? extends Map<String, ?>> load(String source, String transform, List<Object> rawValues) throws SQLException;
    }

    // 응답의 칸 수 상한 — 소계까지 더한 줄 수 × (행 · 열 단계 + 값마다의 집계)
    private static final int MAX_CELLS = 5_000_000;

    private record Metric(String key, String sql, String averageType) {}

    static Scope.Field source(Scope s, String path) {
        Scope.Field field = s.field(path);
        if (field.relation() != null || field.child() != null)
            throw new IllegalArgumentException("피벗 스펙이 없는 컬럼을 참조합니다: ['" + path + "']");
        return field;
    }

    static boolean numeric(Scope.Field field) {
        return field.type().equals("integer") || field.type().equals("number");
    }

    static String metric(String source, Scope.Field field, String fn, String expr) {
        if (!(numeric(field) ? NUMERIC : COUNTS).contains(fn))
            throw new IllegalArgumentException("pivot: '" + source + "' 에는 " + fn + " 집계를 쓸 수 없다");
        return switch (fn) {
            case "SUM", "AVG" -> "COALESCE(" + fn + "(" + expr + "),0)";
            case "COUNT_DISTINCT" -> "COUNT(DISTINCT " + expr + ")";
            default -> fn + "(" + expr + ")";
        };
    }

    /** 원본 열마다 셀 집계. `every` 면 그 열이 받는 집계를 모두 센다. */
    private record Need(JsonNode first, boolean every, Set<String> aggs) {}

    /** 같은 열의 선언 · HAVING · 정렬이 쓰는 집계를 합친다. `aggs` 를 생략한 선언이 하나라도 있으면 모두 센다. */
    private static Map<String, Need> needs(JsonNode spec) {
        Map<String, Need> needs = new LinkedHashMap<>();
        for (var value : spec.path("values")) {
            List<String> aggs = new ArrayList<>();
            for (var agg : value.path("aggs")) aggs.add(agg.asText());
            String primary = value.path("agg").asText();
            if (!aggs.contains(primary)) aggs.add(0, primary);
            var need = new Need(value, !value.hasNonNull("aggs"), new LinkedHashSet<>(aggs));
            needs.merge(value.path("source").asText(), need, (old, more) -> {
                old.aggs.addAll(more.aggs);
                return new Need(old.first, old.every || more.every, old.aggs);
            });
        }
        for (var condition : spec.path("having")) {
            var need = needs.get(condition.path("source").asText());
            if (need != null) need.aggs.add(condition.path("agg").asText());
        }
        if (spec.path("sort").isObject()) {
            var need = needs.get(spec.path("sort").path("value").asText());
            if (need != null) need.aggs.add(spec.path("sort").path("agg").asText("SUM"));
        }
        // 값이 모두 NULL 인 칸도 평균을 0 으로 싣는다. 건수가 있어야 화면이 실제 0 과 구별한다
        for (var need : needs.values()) if (need.aggs.contains("AVG")) need.aggs.add("COUNT");
        return needs;
    }

    /** 목록을 펼치는 축은 validate에서 거절한다. 상한 검사와 집계가 같은 소계 조건을 쓴다. */
    public static boolean needsSubtotals(JsonNode spec) {
        if (!spec.path("subtotals").asBoolean()) return false;
        if (!spec.path("subtotals_if_many").asBoolean()) return true;
        var needs = needs(spec);
        for (String part : List.of("values", "having")) {
            for (var item : spec.path(part)) {
                if (item.path("agg").asText().equals("COUNT_DISTINCT")) return true;
                for (var agg : item.path("aggs")) if (agg.asText().equals("COUNT_DISTINCT")) return true;
                var need = needs.get(item.path("source").asText());
                if (item.path("agg").asText().equals("AVG") && need != null && !need.every && !need.aggs.contains("SUM"))
                    return true;
            }
        }
        return spec.path("sort").path("agg").asText().equals("COUNT_DISTINCT");
    }

    public static Object run(Scope s, JsonNode spec) throws SQLException {
        return run(s, spec, null);
    }

    public static Object run(Scope s, JsonNode spec, DimensionAttributesLoader loader) throws SQLException {
        validate(s, spec);
        List<Transforms> dimensions = new ArrayList<>();
        for (var axis : spec.get("axes")) {
            for (var item : axis) dimensions.add(Transforms.resolve(s, item));
        }
        List<Metric> metrics = new ArrayList<>();
        List<Object> metadata = new ArrayList<>();
        for (var entry : needs(spec).entrySet()) {
            String name = entry.getKey();
            Scope.Field field = source(s, name);
            Set<String> functions = new LinkedHashSet<>();
            if (entry.getValue().every) functions.addAll(numeric(field) ? NUMERIC : COUNTS);
            functions.addAll(entry.getValue().aggs);
            for (String fn : functions)
                metrics.add(new Metric(name + "@@" + fn, metric(name, field, fn, field.sql()),
                        fn.equals("AVG") ? field.type() : null));
            String label = entry.getValue().first.path("alias").asText("");
            metadata.add(Map.of("source", name, "label", label.isEmpty() ? name : label, "available_aggs", functions));
        }
        var order = new PivotOrder(s, dimensions, spec);
        Object total = s.select("COUNT(*) AS n", "").get(0).get("n");
        Object groups = order.page(s, spec.path("group_pagination"));

        int maxRows = MAX_CELLS / (dimensions.size() + metrics.size());
        List<Fact> facts = group(s, dimensions, metrics, null, 0, maxRows);
        order.sort(s, facts);
        // 소계 · 총계 꼭짓점 — 쪽 조건은 이미 s 에 걸려 있다. HAVING 은 화면이 말단 행에만 건다
        List<Fact> all = new ArrayList<>(facts);
        if (needsSubtotals(spec) && !facts.isEmpty()) {
            int nRows = spec.get("axes").get(0).size(), nCols = dimensions.size() - nRows;
            for (int r = nRows; r >= 0; r--) {
                for (int c = nCols; c >= 0; c--) {
                    if (r == nRows && c == nCols) continue;
                    List<Transforms> kept = new ArrayList<>(dimensions.subList(0, r));
                    kept.addAll(dimensions.subList(nRows, nRows + c));
                    List<String> folded = new ArrayList<>();
                    for (int i = 0; i < dimensions.size(); i++)
                        if (i >= r && (i < nRows || i >= nRows + c)) folded.add(dimensions.get(i).name());
                    all.addAll(group(s, kept, metrics, folded, all.size(), maxRows));
                }
            }
        }
        List<Object> meta = new ArrayList<>();
        for (var dim : dimensions) {
            // 요청이 만든 가상 열이나 결과 이름이 겹친 축은 조회 키로 쓰지 않는다.
            boolean load = loader != null && !s.virtuals().containsKey(dim.source())
                && dimensions.stream().noneMatch(other -> other != dim && other.name().equals(dim.name()));
            meta.add(dim.metadata(facts, load ? loader : null));
        }
        return new Result(meta, metadata, all, total, groups);
    }

    /** 축 `dims` 로 묶어 값마다 집계한 fact 들 — 축이 없으면 전체 한 줄. 값은 수(없으면 0)로 싣는다.
     *  앞서 받은 줄(`used`)까지 더해 `maxRows` 를 넘으면 다 받기 전에 끊는다 — 값이 수만 가지인 축에 소계를 겹치면 원본의 수십 배다. */
    private static List<Fact> group(Scope s, List<Transforms> dims, List<Metric> metrics, List<String> rolledUp,
            int used, int maxRows) throws SQLException {
        List<String> projection = new ArrayList<>(), positions = new ArrayList<>(), sorting = new ArrayList<>();
        for (int i = 0; i < dims.size(); i++) {
            projection.add(dims.get(i).sql() + " AS d" + i);
            positions.add(Integer.toString(i + 1));
            sorting.add((i + 1) + " ASC NULLS LAST");
        }
        for (int i = 0; i < metrics.size(); i++) projection.add(metrics.get(i).sql + " AS v" + i);
        var rows = s.select(String.join(", ", projection), (dims.isEmpty() ? ""
            : "GROUP BY " + String.join(", ", positions) + " ORDER BY " + String.join(", ", sorting))
            + " LIMIT " + (maxRows - used + 1));
        if (rows.size() > maxRows - used)
            throw new IllegalArgumentException("pivot: 결과가 너무 크다 (최대 " + maxRows + "줄). 필터로 줄이거나 행이나 열의 단계를 줄이세요");
        List<Fact> facts = new ArrayList<>();
        for (var row : rows) {
            Map<String, Object> coords = new LinkedHashMap<>();
            for (int i = 0; i < dims.size(); i++) {
                var dim = dims.get(i);
                coords.put(dim.name(), dim.read(row.get("d" + i)));
            }
            Map<String, Number> values = new LinkedHashMap<>();
            for (int i = 0; i < metrics.size(); i++) {
                var raw = Scope.average(row.get("v" + i), metrics.get(i).averageType);
                values.put(metrics.get(i).key, raw instanceof Number n && Double.isFinite(n.doubleValue()) ? n : 0);
            }
            facts.add(new Fact(coords, values, rolledUp));
        }
        return facts;
    }
}

final class PivotOrder {
    private final List<Transforms> rows;
    private final Map<String, JsonNode> wanted = new LinkedHashMap<>();
    private final String metric, function, key;
    private final boolean descending;
    private final Map<Object, Double> rank = new HashMap<>();
    private boolean paged;
    private int groupIndex;

    PivotOrder(Scope s, List<Transforms> dimensions, JsonNode spec) {
        int n = spec.path("axes").get(0).size();
        rows = dimensions.subList(0, n);
        JsonNode sort = spec.path("sort");
        descending = sort.path("direction").asText("desc").equals("desc");
        if (!sort.isObject()) {
            metric = function = key = null;
            return;
        }
        String source = sort.path("value").asText();
        function = sort.path("agg").asText("SUM");
        key = source + "@@" + function;
        Scope.Field field = Builder.source(s, source);
        List<String> conditions = new ArrayList<>();
        Set<String> unknown = new TreeSet<>();
        sort.path("column").fieldNames().forEachRemaining(unknown::add);
        for (var d : dimensions.subList(n, dimensions.size())) {
            JsonNode value = sort.path("column").get(d.name());
            if (value == null) continue;
            require(value.isValueNode());
            unknown.remove(d.name());
            wanted.put(d.name(), value);
            conditions.add(condition(s, d, value));
        }
        if (!unknown.isEmpty()) {
            var keys = unknown.stream().map(PivotOrder::quoted).toList();
            throw new IllegalArgumentException("spec: sort.column 의 " + keys + " 이 axes[1] 에 없습니다");
        }
        String chosen = String.join(" AND ", conditions);
        String expr = chosen.isEmpty() ? field.sql() : "CASE WHEN " + chosen + " THEN " + field.sql() + " END";
        String present = function.equals("AVG") ? expr : chosen.isEmpty() ? "1" : "CASE WHEN " + chosen + " THEN 1 END";
        // 고른 열에 칸이 없는 행과 값이 모두 NULL 인 평균은 0 이 아니라 NULL 이다 — 쪽을 나누든 아니든 맨 뒤에 선다
        metric = "CASE WHEN COUNT(" + present + ") > 0 THEN " + Builder.metric(source, field, function, expr) + " END";
    }

    private static String quoted(String key) {
        String quote = key.contains("'") && !key.contains("\"") ? "\"" : "'";
        return quote + key.replace("\\", "\\\\").replace("\n", "\\n").replace(quote, "\\" + quote) + quote;
    }

    private static String condition(Scope s, Transforms dim, JsonNode value) {
        if (value.isNull()) return dim.sql() + " IS NULL";
        String type = switch (dim.transform()) {
            case "none" -> dim.type();
            case "date" -> "date";
            default -> "integer";
        };
        return dim.sql() + " = " + Common.bind(s, new Scope.Field(dim.sql(), type, null, null), dim.name(), value);
    }

    Object page(Scope s, JsonNode paging) throws SQLException {
        if (paging.isNull() || paging.isMissingNode()) return null;
        require(paging.isObject() && (!paging.has("enabled") || paging.get("enabled").isBoolean())
            && (!paging.hasNonNull("group_column") || paging.get("group_column").isTextual()));
        long page = positive(paging, "page", 1), size = positive(paging, "page_size", 10);
        require(size <= 100);
        if (!paging.path("enabled").asBoolean()) return null;
        String column = paging.path("group_column").asText("");
        if (column.isEmpty() && rows.isEmpty()) return null;
        // 표의 쪽 위치와 같은 상한이다
        require(page - 1 <= (1L << 53) / size);
        paged = true;
        Transforms group = column.isEmpty() ? rows.get(0) : rows.stream()
            .filter(d -> d.source().equals(column)).findFirst().orElseThrow(() ->
                new IllegalArgumentException("spec: group_column '" + column + "' 이 axes[0] 에 없습니다"));
        groupIndex = rows.indexOf(group);
        String order = metric == null ? "" : metric + (descending ? " DESC" : " ASC") + " NULLS LAST, ";
        String expr = group.sql();
        var keys = s.select(expr + " AS k, COUNT(*) OVER () AS total", "GROUP BY 1 ORDER BY " + order
            + "1 ASC NULLS LAST LIMIT " + s.bind(size) + " OFFSET " + s.bind((page - 1) * size));
        Object total = keys.isEmpty()
            ? s.query("SELECT COUNT(*) AS n FROM (" + s.base(expr + " AS k") + " GROUP BY 1) AS groups_").get(0).get("n")
            : keys.get(0).get("total");
        List<String> params = new ArrayList<>();
        for (var row : keys) {
            Object raw = row.get("k");
            rank.put(group.read(raw), (double)rank.size());
            if (raw != null) params.add(s.bind(raw));
        }
        List<String> conditions = new ArrayList<>();
        if (!params.isEmpty()) conditions.add(expr + " IN (" + String.join(", ", params) + ")");
        if (rank.containsKey(null)) conditions.add(expr + " IS NULL");
        s.where(conditions.isEmpty() ? "1 = 0" : "(" + String.join(" OR ", conditions) + ")");
        return total;
    }

    private static long positive(JsonNode paging, String key, int fallback) {
        if (!paging.has(key)) return fallback;
        var value = paging.get(key);
        require(value.isIntegralNumber() && value.canConvertToLong() && value.longValue() > 0);
        return value.longValue();
    }

    private List<Object> coordinates(Fact fact) {
        return rows.stream().map(d -> fact.dim_values().get(d.name())).toList();
    }

    private boolean matches(Fact fact) {
        for (var entry : wanted.entrySet()) {
            Object actual = fact.dim_values().get(entry.getKey());
            JsonNode expected = entry.getValue();
            if (actual instanceof Number n && expected.isNumber()) {
                if (n.doubleValue() != expected.doubleValue()) return false;
            } else if (!Objects.equals(Objects.toString(actual, null), expected.asText(null))) return false;
        }
        return true;
    }

    /** 행 축 앞 `depth` 단계만 묶어 원본에서 다시 센 정렬 지표. 값이 없는 행은 싣지 않는다.
     *  쪽 조건은 이미 s 에 걸려 있고, 줄 수는 상한을 지난 말단 칸보다 많을 수 없다. */
    private Map<List<Object>, Double> measure(Scope s, int depth) throws SQLException {
        List<String> projection = new ArrayList<>(), positions = new ArrayList<>();
        for (int i = 0; i < depth; i++) {
            projection.add(rows.get(i).sql() + " AS d" + i);
            positions.add(Integer.toString(i + 1));
        }
        projection.add(metric + " AS m");
        Map<List<Object>, Double> measured = new LinkedHashMap<>();
        for (var row : s.select(String.join(", ", projection), "GROUP BY " + String.join(", ", positions))) {
            List<Object> coords = new ArrayList<>();
            for (int i = 0; i < depth; i++) coords.add(rows.get(i).read(row.get("d" + i)));
            if (row.get("m") instanceof Number n && Double.isFinite(n.doubleValue())) measured.put(coords, n.doubleValue());
        }
        return measured;
    }

    void sort(Scope s, List<Fact> facts) throws SQLException {
        if (rows.isEmpty() || metric == null || facts.isEmpty()) return;
        int sign = descending ? -1 : 1;
        Map<List<Object>, Double> totals;
        // 페이지를 고른 SQL의 순서를 유지하고, 같은 행 축 안에서만 말단 행 지표를 비교한다.
        if (Set.of("SUM", "COUNT").contains(function)) {
            totals = new LinkedHashMap<>();
            for (var fact : facts) {
                if (matches(fact))
                    totals.merge(coordinates(fact), fact.values().getOrDefault(key, 0).doubleValue(), Double::sum);
            }
            if (!paged) totals.forEach((coords, value) -> rank.merge(coords.get(0), sign * value, Double::sum));
        } else {
            // 합과 건수가 아니면 칸을 더할 수 없다 — 평균 50 인 칸 둘을 더하면 평균 80 인 행을 앞선다
            Map<List<Object>, Double> groups = paged ? Map.of() : measure(s, 1);
            groups.forEach((coords, value) -> rank.put(coords.get(0), sign * value));
            totals = rows.size() == 1 ? groups : measure(s, rows.size());
        }
        double fallback = paged ? rank.size() : Double.POSITIVE_INFINITY;
        // 지표가 같은 갈래는 쪽을 고르는 SQL 처럼 축 값 차례다(facts 는 그 차례로 온다). 말단 행의 값으로 섞지 않는다
        Map<Object, Integer> ties = new HashMap<>();
        if (!paged) for (var fact : facts) ties.putIfAbsent(coordinates(fact).get(0), ties.size());
        Comparator<List<Object>> byRow = Comparator
            .<List<Object>>comparingDouble(coords -> rank.getOrDefault(coords.get(groupIndex), fallback) + 0.0)
            .thenComparingInt(coords -> ties.getOrDefault(coords.get(0), 0))
            .thenComparing(coords -> !totals.containsKey(coords))
            .thenComparingDouble(coords -> sign * totals.getOrDefault(coords, 0.0) + 0.0);
        facts.sort(Comparator.comparing(this::coordinates, byRow));
    }
}

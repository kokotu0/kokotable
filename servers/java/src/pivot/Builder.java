package koko.pivot;

import com.fasterxml.jackson.databind.JsonNode;
import koko.query.Scope;

import java.sql.SQLException;
import java.util.*;

import static koko.pivot.Types.*;

public final class Builder {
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

    public static Object run(Scope s, JsonNode spec) throws SQLException {
        validate(s, spec);
        List<Transforms> dimensions = new ArrayList<>();
        for (var axis : spec.get("axes")) {
            for (var item : axis) dimensions.add(Transforms.resolve(s, item));
        }
        List<Metric> metrics = new ArrayList<>();
        List<Object> metadata = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (JsonNode value : spec.get("values")) {
            String name = column(value);
            if (!seen.add(name)) continue;
            Scope.Field field = source(s, name);
            List<String> functions = new ArrayList<>();
            if (value.hasNonNull("aggs")) {
                for (JsonNode fn : value.get("aggs")) functions.add(fn.asText());
            } else functions.addAll(numeric(field) ? NUMERIC : COUNTS);
            String primary = value.get("agg").asText();
            if (!functions.contains(primary)) functions.add(0, primary);
            for (String fn : functions)
                metrics.add(new Metric(name + "@@" + fn, metric(name, field, fn, field.sql()),
                        fn.equals("AVG") ? field.type() : null));
            String label = value.path("alias").asText("");
            metadata.add(Map.of("source", name, "label", label.isEmpty() ? name : label, "available_aggs", functions));
        }
        var order = new PivotOrder(s, dimensions, spec);
        Object total = s.select("COUNT(*) AS n", "").get(0).get("n");
        Object groups = order.page(s, spec.path("group_pagination"));

        List<Fact> facts = group(s, dimensions, metrics, null);
        order.sort(facts);
        var meta = dimensions.stream().map(d -> d.metadata(facts)).toList();
        // 소계 · 총계 꼭짓점 — 쪽 조건은 이미 s 에 걸려 있다. HAVING 은 화면이 말단 행에만 건다
        List<Fact> all = new ArrayList<>(facts);
        if (spec.path("subtotals").asBoolean() && !facts.isEmpty()) {
            int nRows = spec.get("axes").get(0).size(), nCols = dimensions.size() - nRows;
            for (int r = nRows; r >= 0; r--) {
                for (int c = nCols; c >= 0; c--) {
                    if (r == nRows && c == nCols) continue;
                    List<Transforms> kept = new ArrayList<>(dimensions.subList(0, r));
                    kept.addAll(dimensions.subList(nRows, nRows + c));
                    List<String> folded = new ArrayList<>();
                    for (int i = 0; i < dimensions.size(); i++)
                        if (i >= r && (i < nRows || i >= nRows + c)) folded.add(dimensions.get(i).name());
                    all.addAll(group(s, kept, metrics, folded));
                }
            }
        }
        return new Result(meta, metadata, all, total, groups);
    }

    /** 축 `dims` 로 묶어 값마다 집계한 fact 들 — 축이 없으면 전체 한 줄. 값은 수(없으면 0)로 싣는다. */
    private static List<Fact> group(Scope s, List<Transforms> dims, List<Metric> metrics, List<String> rolledUp) throws SQLException {
        List<String> projection = new ArrayList<>(), positions = new ArrayList<>(), sorting = new ArrayList<>();
        for (int i = 0; i < dims.size(); i++) {
            projection.add(dims.get(i).sql() + " AS d" + i);
            positions.add(Integer.toString(i + 1));
            sorting.add((i + 1) + " ASC NULLS LAST");
        }
        for (int i = 0; i < metrics.size(); i++) projection.add(metrics.get(i).sql + " AS v" + i);
        var rows = s.select(String.join(", ", projection), dims.isEmpty() ? ""
            : "GROUP BY " + String.join(", ", positions) + " ORDER BY " + String.join(", ", sorting));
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
    private final String metric, key;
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
            metric = key = null;
            return;
        }
        String source = sort.path("value").asText();
        String function = sort.path("agg").asText("SUM");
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
        String expr = conditions.isEmpty() ? field.sql()
            : "CASE WHEN " + String.join(" AND ", conditions) + " THEN " + field.sql() + " END";
        metric = Builder.metric(source, field, function, expr);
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
        Object parameter = switch (type) {
            case "date", "datetime" -> value.asText().replace('T', ' ');
            case "integer", "number" -> {
                if (value.isIntegralNumber() && value.canConvertToLong()) yield value.longValue();
                double numeric = value.asDouble(Double.NaN);
                require(Double.isFinite(numeric));
                yield numeric;
            }
            case "boolean" -> value.asBoolean();
            default -> value.asText();
        };
        String sql = s.bind(parameter);
        if (s.pg && type.equals("date")) sql = "CAST(" + sql + " AS DATE)";
        if (s.pg && type.equals("datetime")) sql = "CAST(" + sql + " AS TIMESTAMP)";
        return dim.sql() + " = " + sql;
    }

    Object page(Scope s, JsonNode paging) throws SQLException {
        if (paging.isNull() || paging.isMissingNode()) return null;
        require(paging.isObject() && (!paging.has("enabled") || paging.get("enabled").isBoolean())
            && (!paging.hasNonNull("group_column") || paging.get("group_column").isTextual()));
        long page = positive(paging, "page", 1), size = positive(paging, "page_size", 10);
        require(size <= 100 && page - 1 <= Long.MAX_VALUE / size);
        if (!paging.path("enabled").asBoolean()) return null;
        String column = paging.path("group_column").asText("");
        if (column.isEmpty() && rows.isEmpty()) return null;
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

    void sort(List<Fact> facts) {
        if (rows.isEmpty() || metric == null) return;
        Map<List<Object>, Double> totals = new LinkedHashMap<>();
        for (var fact : facts) {
            if (matches(fact))
                totals.merge(coordinates(fact), fact.values().getOrDefault(key, 0).doubleValue(), Double::sum);
        }
        int sign = descending ? -1 : 1;
        // 페이지를 고른 SQL의 순서를 유지하고, 같은 행 축 안에서만 말단 행 지표를 비교한다.
        if (!paged) totals.forEach((coords, value) -> rank.merge(coords.get(0), sign * value, Double::sum));
        double fallback = paged ? rank.size() : Double.POSITIVE_INFINITY;
        Comparator<List<Object>> byRow = Comparator
            .<List<Object>>comparingDouble(coords -> rank.getOrDefault(coords.get(groupIndex), fallback) + 0.0)
            .thenComparing(coords -> !totals.containsKey(coords))
            .thenComparingDouble(coords -> sign * totals.getOrDefault(coords, 0.0) + 0.0);
        facts.sort(Comparator.comparing(this::coordinates, byRow));
    }
}

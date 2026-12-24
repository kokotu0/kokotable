package io.kokotable.server.query.grouping;

import com.fasterxml.jackson.databind.JsonNode;
import io.kokotable.server.pivot.NumberTransform;
import io.kokotable.server.query.Pagination;
import io.kokotable.server.query.filters.Common;
import io.kokotable.server.query.Scope;

import java.sql.SQLException;
import java.util.*;

public final class Group {
    public static final Set<String> SKIPPED = Set.of("idx", "deleted");
    // 그룹 값이 글자인 묶는 단위 — 나머지는 정수
    private static final Set<String> TEXT = Set.of("date", "hour", "minute", "second");
    private static final Map<String, Integer> CLOCK = Map.of("hour", 13, "minute", 16, "second", 19);
    // 글자 전체가 맞아야 한다 — 스키마 검사기의 '$' 는 끝 줄바꿈도 통과시킨다
    private static final java.util.regex.Pattern RANGE = java.util.regex.Pattern.compile("range:([1-9][0-9]{0,12})");

    private static final String RELATION_KEY = ": 관계 자체로는 그룹할 수 없다 — 관계 대상의 컬럼을 고른다";

    // transform 은 없으면 null
    private record Label(String path, Scope.Field field, String transform) {}
    private record Step(String key, Scope.Field field, JsonNode value, String transform) {}
    private record Node(String group_key, Object group_value, Object count,
                        Map<String, Map<String, Object>> aggregates) {}

    public static Object run(Scope s, JsonNode request) throws SQLException {
        JsonNode transforms = request.path("groupingTransforms");
        Set<String> grouped = new HashSet<>();
        for (JsonNode key : request.path("grouping")) grouped.add(key.asText());
        transforms.fieldNames().forEachRemaining(key -> {
            if (!grouped.contains(key)) throw new IllegalArgumentException("groupingTransforms: 묶지 않는 열 — '" + key + "'");
        });
        List<Label> labels = new ArrayList<>();
        for (JsonNode key : request.path("grouping")) {
            String path = key.asText();
            if (path.isBlank()) continue;
            s.authorize(path, "grouping");
            var field = s.field(path);
            String transform = transforms.path(path).isTextual() ? transforms.get(path).asText() : null;
            if (field.relation() != null) {
                if (transform != null) throw new IllegalArgumentException("groupingTransforms: 열 타입에 맞지 않는 단위 — '" + path + "'");
                throw new IllegalArgumentException(path + RELATION_KEY);
            }
            if (field.child() != null)
                throw new IllegalArgumentException("grouping 경로 오류 - " + path + ": 1:N 관계의 열로는 묶을 수 없다 — 부모 행이 자식 수만큼 겹친다");
            if (transform != null) transform(path, field, transform, s.pg);
            labels.add(new Label(path, field, transform));
        }
        if (labels.isEmpty()) return Pagination.run(s, request, false);

        JsonNode expansion = request.path("groupExpansion");
        JsonNode path = expansion.path("path");
        List<Step> steps = new ArrayList<>();
        for (JsonNode step : path) {
            String key = step.path("key").asText();
            s.authorize(key, "groupExpansion.path");
            var field = s.field(key);
            JsonNode value = step.path("value");
            if (value.isContainerNode()) throw new IllegalArgumentException("groupExpansion.path: 그룹 값은 스칼라여야 한다");
            if (field.child() != null) throw new IllegalArgumentException("groupExpansion.path: 1:N 관계의 열로는 묶을 수 없다");
            // 건너뛰면 펼치지 않은 그룹의 행까지 나간다
            if (field.relation() != null) throw new IllegalArgumentException(key + RELATION_KEY);
            String transform = transforms.path(key).isTextual() ? transforms.get(key).asText() : null;
            if (transform != null && !value.isNull() && !value.isMissingNode() && !fits(transform, value))
                throw new IllegalArgumentException("groupExpansion: 묶는 단위에 맞지 않는 경로 값 — '" + key + "'");
            steps.add(new Step(key, field, value, transform));
        }
        Label next = path.size() < labels.size() ? labels.get(path.size()) : null;

        Map<String, String> sqls = new HashMap<>();
        for (Label label : labels) {
            boolean used = label == next || steps.stream().anyMatch(step -> step.key().equals(label.path()));
            if (label.transform() == null || !used) continue;
            sqls.put(label.path(), transform(label.path(), label.field(), label.transform(), s.pg));
        }
        for (Step step : steps) {
            JsonNode value = step.value();
            boolean empty = value.isNull() || value.isMissingNode();
            if (step.transform() != null) {
                // 묶는 단위가 있으면 그 단위의 값으로 펼친다 — 빈 그룹은 원래 열이 NULL 인 행이다
                s.where(empty ? step.field().sql() + " IS NULL"
                    : sqls.get(step.key()) + " = " + s.bind(value.isTextual() ? value.asText()
                        : value.isIntegralNumber() ? (Object) value.asLong() : (Object) value.asDouble()));
                continue;
            }
            if (empty) {
                s.where(step.field().sql() + " IS NULL");
                continue;
            }
            try {
                s.where(step.field().sql() + " = " + Common.bind(s, step.field(), step.key(), value));
            } catch (IllegalArgumentException ex) {
                // 그 열에 들어갈 수 없는 값의 그룹은 없다 — 필터와 달리 400 이 아니다
                s.where("1=0");
            }
        }
        if (next == null) return Pagination.run(s, request, true);
        boolean descending = false;
        for (JsonNode sort : request.path("sorting")) {
            if (sort.path("id").asText().equals(next.path()) && sort.path("desc").asBoolean()) descending = true;
        }
        JsonNode pagination = request.path("pagination");
        long size = pagination.path("pageSize").asLong(10);
        long limit = expansion.isObject() ? expansion.path("limit").asLong(250) : size;
        long offset = expansion.isObject() ? expansion.path("offset").asLong() : pagination.path("pageIndex").asLong() * size;
        var plan = Aggregate.plan(s, request.path("aggregation"), next.path());
        String key = next.transform() == null ? next.field().sql() : sqls.get(next.path());
        StringBuilder select = new StringBuilder(key + " AS k, COUNT(*) AS n, COUNT(*) OVER () AS total");
        for (int i = 0; i < plan.size(); i++) select.append(", ").append(plan.get(i).sql()).append(" AS a").append(i);
        var rows = s.select(select.toString(), "GROUP BY 1 ORDER BY 1 " + (descending ? "DESC" : "ASC")
            + " NULLS LAST LIMIT " + s.bind(limit) + " OFFSET " + s.bind(offset));
        // 빈 쪽에는 창 함수의 결과가 없으며 NULL 그룹도 한 건으로 센다.
        Object total = rows.isEmpty()
            ? s.select("COUNT(DISTINCT " + key + ") + CASE WHEN COUNT(*) > COUNT(" + key + ") THEN 1 ELSE 0 END AS n", "").get(0).get("n")
            : rows.get(0).get("total");
        List<Node> nodes = new ArrayList<>();
        for (var row : rows) {
            Map<String, Map<String, Object>> aggregates = new LinkedHashMap<>();
            for (int i = 0; i < plan.size(); i++) {
                var item = plan.get(i);
                aggregates.computeIfAbsent(item.column(), ignored -> new LinkedHashMap<>())
                    .put(item.function(), item.read(row.get("a" + i)));
            }
            Object k = row.get("k");
            Object value = next.transform() == null ? Scope.convert(k, next.field().type())
                : k == null ? null : TEXT.contains(next.transform()) ? k.toString() : ((Number) k).longValue();
            nodes.add(new Node(next.path(), value, row.get("n"), aggregates));
        }
        Map<String, Object> groups = new LinkedHashMap<>();
        groups.put("headers", null);
        groups.put("nodes", nodes);
        return Map.of("success", true, "message", "Success", "data", List.of(), "groups", groups,
            "meta", s.meta(total));
    }

    // 그룹 묶는 단위 — 날짜는 'YYYY-MM-DD' · 연*100+월 · 연*10+분기 · 연, 숫자는 floor(값/단위)*단위
    private static String transform(String key, Scope.Field field, String transform, boolean pg) {
        String x = field.sql();
        boolean date = Set.of("date", "datetime").contains(field.type());
        if (date) switch (transform) {
            // 시각 · 날짜 모두 앞 10자가 날짜다
            case "date": return "SUBSTR(CAST(" + x + " AS " + (pg ? "VARCHAR" : "TEXT") + "), 1, 10)";
            case "year": return pg ? "CAST(EXTRACT(YEAR FROM " + x + ") AS INTEGER)" : "CAST(strftime('%Y', " + x + ") AS INTEGER)";
            case "year_month": return pg ? "CAST(EXTRACT(YEAR FROM " + x + ") * 100 + EXTRACT(MONTH FROM " + x + ") AS INTEGER)"
                : "CAST(strftime('%Y%m', " + x + ") AS INTEGER)";
            case "year_quarter": return pg ? "CAST(EXTRACT(YEAR FROM " + x + ") * 10 + EXTRACT(QUARTER FROM " + x + ") AS INTEGER)"
                : "(CAST(strftime('%Y', " + x + ") AS INTEGER) * 10 + (CAST(strftime('%m', " + x + ") AS INTEGER) + 2) / 3)";
            default: break;
        }
        // 시 · 분 · 초는 시각 열만 — 'T' 를 빈칸으로 바꾼 앞 13 · 16 · 19자
        if (CLOCK.containsKey(transform) && field.type().equals("datetime"))
            return "SUBSTR(REPLACE(CAST(" + x + " AS " + (pg ? "VARCHAR" : "TEXT") + "), 'T', ' '), 1, " + CLOCK.get(transform) + ")";
        if (Set.of("integer", "number").contains(field.type())) {
            if (NumberTransform.supports(transform)) return NumberTransform.sql(transform, x, pg);
            var range = RANGE.matcher(transform);
            if (range.matches()) return NumberTransform.sql(Long.parseLong(range.group(1)), x, pg);
        }
        throw new IllegalArgumentException("groupingTransforms: 열 타입에 맞지 않는 단위 — '" + key + "'");
    }

    // 펼친 경로 값이 묶는 단위의 그룹 값 꼴인지 — 금액 구간은 수, 연 · 연월 · 연분기는 정수, 날짜 · 시각은 글자
    private static boolean fits(String transform, JsonNode value) {
        if (TEXT.contains(transform)) return value.isTextual();
        if (transform.startsWith("range")) return value.isNumber();
        return value.isIntegralNumber();
    }
}

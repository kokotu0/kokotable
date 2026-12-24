package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.BooleanNode;
import java.util.*;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.Scope.Field;

public final class Column {
    public static void apply(Scope s, JsonNode request) {
        // Builder와 Column을 직접 부르면 TableQuery의 계약 검사를 거치지 않는다.
        checkOperators(request);
        for (JsonNode next : request.path("filterStages")) checkOperators(next);
        GlobalSearch.apply(s, request);
        stage(s, request);
        for (JsonNode next : request.path("filterStages")) stage(s, next);
    }

    private static final Set<String> VALUELESS = Set.of("empty", "notEmpty", "isEmpty", "hasChild", "hasNotChild");

    private static final Set<String> OTHER_OPERATORS = Set.of(
        "contains", "notContains", "startsWith", "endsWith", "fuzzy", "betweenInclusive", "outsideRange",
        "dateBetween", "inPeriod", "hasAny", "hasAll", "linearContains", "linearExact", "linearExists", "auto", "custom");

    private static void checkOperators(JsonNode batch) {
        var operators = batch.path("columnFilterFns");
        if (operators.isMissingNode()) return;
        if (!operators.isObject()) throw new IllegalArgumentException("지원하지 않는 필터 연산자입니다");
        for (JsonNode value : operators) {
            String op = value.asText("");
            if (!Common.COMPARISON.containsKey(op) && !ListFilter.OPERATORS.contains(op)
                    && !VALUELESS.contains(op) && !OTHER_OPERATORS.contains(op))
                throw new IllegalArgumentException("지원하지 않는 필터 연산자입니다");
        }
    }

    private static boolean skip(String op, JsonNode v) {
        boolean unset = true;
        for (JsonNode item : Common.items(v)) {
            if ("_ALL_SELECTED".equals(item.textValue())) return true;
            if (!item.isMissingNode() && !item.isNull() && !"".equals(item.textValue())) unset = false;
        }
        return unset && !VALUELESS.contains(op);
    }

    private static void stage(Scope s, JsonNode stage) {
        for (JsonNode filter : stage.path("columnFilters")) {
            String path = filter.path("id").asText();
            String op = stage.path("columnFilterFns").path(path).asText("fuzzy");
            JsonNode v = filter.path("value");
            // custom 은 앱이 따로 거르는 자리다 — 서버에 없는 열이어도 된다
            if (op.equals("custom") || skip(op, v)) continue;
            if (v.isNull() || v.isMissingNode()) v = BooleanNode.TRUE;
            String condition;
            if (Set.of("linearContains", "linearExact", "linearExists").contains(op)) {
                condition = Linear.condition(s, op, v);
            } else {
                var paths = Arrays.stream(path.split("\\|")).map(String::strip).filter(p -> !p.isEmpty()).toList();
                if (paths.size() <= 1) paths = List.of(path);
                List<String> parts = new ArrayList<>();
                for (String p : paths) {
                    Field f = s.field(p);
                    if (f.relation() != null) {
                        if (paths.size() > 1) throw new IllegalArgumentException("관계 경로는 여러 컬럼 필터에 쓸 수 없다");
                        parts.add(RelationFilter.condition(s, f.relation(), p, op, v));
                    } else {
                        parts.add(s.wrap(f, scalar(s, f, p, op, v)));
                    }
                }
                condition = Common.join(parts, false);
            }
            s.where(condition);
        }
    }

    private static String scalar(Scope s, Field f, String path, String op, JsonNode v) {
        boolean list = ListFilter.OPERATORS.contains(op) && !op.equals("between");
        for (JsonNode item : Common.items(v)) {
            if (item.isContainerNode()) throw new IllegalArgumentException(path + ": 필터 값 형식이 올바르지 않다");
            // 목록의 공백뿐인 글자는 빈 값도 수도 아니다 — NULL 로 묶이면 NOT IN 이 모든 행을 뺐다
            if (NumberFilter.numeric(f) && list && item.isTextual() && !item.textValue().isEmpty() && item.textValue().isBlank())
                throw new IllegalArgumentException("숫자 컬럼에 '" + item.textValue() + "' 를 넣을 수 없다");
            if (NumberFilter.numeric(f) && !op.equals("isEmpty") && !("EMPTY".equals(item.textValue()) && ListFilter.OPERATORS.contains(op))) NumberFilter.number(item);
        }
        String x = f.sql();
        if (op.equals("isEmpty")) return x + (v.equals(BooleanNode.FALSE) ? " IS NOT NULL" : " IS NULL");
        if (NumberFilter.numeric(f) && (Common.COMPARISON.containsKey(op) || Set.of("between", "betweenInclusive", "outsideRange").contains(op)))
            return NumberFilter.condition(s, x, op, v);
        if (Set.of("date", "datetime").contains(f.type())
                && (Common.COMPARISON.containsKey(op) || Set.of("between", "betweenInclusive", "dateBetween", "inPeriod").contains(op)))
            return DateFilter.condition(s, f, op, v);
        if (Common.COMPARISON.containsKey(op) && !op.equals("equals") && !op.equals("notEquals"))
            throw new IllegalArgumentException(path + ": 크기 비교(" + op + ")는 숫자 · 날짜 열에만 쓸 수 있다");
        if (f.type().equals("boolean") && op.equals("equals"))
            return BooleanFilter.condition(s, x, path, v);
        // 글자 비교로 떨어지면 저장 꼴(1 · true)과 견줘 값이 있는 행이 모두 남았다 — NULL 은 어느 쪽에도 걸리지 않는다
        if (f.type().equals("boolean") && op.equals("notEquals"))
            return "NOT " + BooleanFilter.condition(s, x, path, v);
        if (ListFilter.OPERATORS.contains(op)) return ListFilter.condition(s, f, path, op, v);
        if (!Common.COMPARISON.containsKey(op) && !Set.of("empty", "notEmpty", "startsWith", "endsWith", "contains", "notContains").contains(op))
            op = "fuzzy";
        return v.isTextual() ? Text.condition(s, path, x, op, v.asText()) : Text.term(s, x, op, Common.repr(v));
    }
}

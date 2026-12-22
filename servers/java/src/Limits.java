package koko;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.math.BigInteger;
import java.util.HashSet;

final class Limits {
    private static final long MAX_OFFSET = 1L << 53;

    private static long size(JsonNode node, long fallback, String label) {
        if (node.isMissingNode()) return fallback;
        BigInteger value = node.bigIntegerValue();
        if (value.signum() < 0 || value.bitLength() > 64)
            throw new IllegalArgumentException(label + " 값이 범위를 벗어났습니다");
        // long보다 크면 어떤 양수와 곱해도 위치 한도를 넘는다. 0을 곱하는 경우만 SQL까지 간다.
        return value.min(BigInteger.valueOf(Long.MAX_VALUE)).longValueExact();
    }

    private static int length(JsonNode node) {
        String text = node.asText("");
        return text.codePointCount(0, text.length());
    }

    private static String label(String key) {
        return key.substring(0, key.offsetByCodePoints(0, Math.min(60, key.codePointCount(0,key.length()))));
    }

    // 항목 수 한도 — 큰 목록은 SQL 이 감당하지 못한다(SQLite 는 식 깊이 · 변수 수에서 500)
    private static void count(JsonNode list, String where, int max) {
        if (list.isArray() && list.size() > max)
            throw new IllegalArgumentException(where + ": 항목이 너무 많다 (" + list.size() + "개, 최대 " + max + ")");
    }

    // 관계 조건은 그룹 20개, 그룹마다 조건 50개까지
    private static void relation(JsonNode v, String where) {
        count(v.path("groups"), where, 20);
        for (var group : v.path("groups")) count(group.path("conditions"), where, 50);
    }

    // NUL 은 PostgreSQL 이 글자에 받지 못한다 — 어느 칸이든 미리 400
    private static void nul(JsonNode v, String where) {
        if (v.isTextual() && v.asText().indexOf('\0') >= 0)
            throw new IllegalArgumentException(where + ": 문자열에 NUL 문자를 넣을 수 없다");
        v.fieldNames().forEachRemaining(key -> {
            if (key.indexOf('\0') >= 0) throw new IllegalArgumentException(where + ": 문자열에 NUL 문자를 넣을 수 없다");
        });
        for (var item : v) nul(item, where);
    }

    private static void value(JsonNode v, Options options, String where, int depth) {
        if (depth > 8) throw new IllegalArgumentException(where + ": 필터 값이 너무 깊게 중첩돼 있다");
        int cap = options.maxInList();
        if (v.isArray() && v.size() > cap)
            throw new IllegalArgumentException(where + ": 값 목록이 너무 길다 (" + v.size() + "개, 최대 " + cap + ")");
        if (v.isObject() && v.size() > cap)
            throw new IllegalArgumentException(where + ": 값이 너무 크다 (" + v.size() + "개 키, 최대 " + cap + ")");
        if (v.isTextual() && v.asText().indexOf('\0') >= 0)
            throw new IllegalArgumentException(where + ": 문자열에 NUL 문자를 넣을 수 없다");
        if (v.isTextual() && length(v) > options.maxTextLength())
            throw new IllegalArgumentException(where + ": 문자열이 너무 길다 (" + length(v) + "자, 최대 " + options.maxTextLength() + ")");
        if (v.isNumber() && !Double.isFinite(v.asDouble())) throw new IllegalArgumentException("잘못된 숫자입니다");
        for (var item : v) value(item, options, where, depth + 1);
    }

    static JsonNode check(JsonNode request, Options options, boolean pivot) {
        Integer cap = options.maxPageSize();
        if (!pivot) {
            var page = request.path("pagination");
            var expansion = request.path("groupExpansion");
            long index = size(page.path("pageIndex"),0,"pageIndex");
            long length = size(page.path("pageSize"),10,"pageSize");
            if (cap != null && length > cap)
                throw new IllegalArgumentException("pageSize 가 너무 크다 (" + length + ", 최대 " + cap + ")");
            if (index > 0 && length > MAX_OFFSET / index)
                throw new IllegalArgumentException("페이지 위치(pageIndex × pageSize)가 너무 크다");
            if (index == Long.MAX_VALUE || length == Long.MAX_VALUE) {
                ObjectNode normalized = request.deepCopy();
                ((ObjectNode) normalized.get("pagination")).put("pageIndex", index).put("pageSize", length);
                request = normalized;
            }
            if (expansion.isObject()) {
                long offset = size(expansion.path("offset"),0,"groupExpansion.offset");
                long limit = size(expansion.path("limit"),250,"groupExpansion.limit");
                if (options.maxGroupExpansionLimit() != null) cap = options.maxGroupExpansionLimit();
                if (cap != null && limit > cap)
                    throw new IllegalArgumentException("groupExpansion.limit 이 너무 크다 (" + limit + ", 최대 " + cap + ")");
                if (offset > MAX_OFFSET || limit > MAX_OFFSET)
                    throw new IllegalArgumentException("groupExpansion 의 offset/limit 이 너무 크다");
            }
        }
        count(request.path("columnFilters"), "columnFilters", 100);
        for (var stage : request.path("filterStages")) count(stage.path("columnFilters"), "filterStages", 100);
        count(request.path("sorting"), "sorting", 20);
        count(request.path("grouping"), "grouping", 10);
        nul(request.path("globalFilter"), "globalFilter");
        int size = length(request.path("globalFilter"));
        if (size > options.maxTextLength())
            throw new IllegalArgumentException("globalFilter 가 너무 길다 (" + size + "자, 최대 " + options.maxTextLength() + ")");
        for (var filter : request.path("columnFilters")) {
            String where = "columnFilters[" + label(filter.path("id").asText()) + "]";
            relation(filter.path("value"), where);
            value(filter.path("value"), options, where, 0);
        }
        for (var stage : request.path("filterStages")) {
            var seen = new HashSet<String>();
            for (var filter : stage.path("columnFilters")) {
                String key = filter.path("id").asText();
                if (key.isBlank() || !seen.add(key))
                    throw new IllegalArgumentException("filterStages: 같은 단계에 빈 열 ID나 중복된 열 ID가 있다");
                relation(filter.path("value"), "filterStages.columnFilters[" + label(key) + "]");
                value(filter.path("value"), options, "filterStages.columnFilters[" + label(key) + "]", 0);
            }
        }
        request.path("virtualColumns").fields().forEachRemaining(entry -> {
            nul(entry.getValue(), "virtualColumns[" + label(entry.getKey()) + "]");
            if (length(entry.getValue().path("expr")) > options.maxTextLength())
                throw new IllegalArgumentException("virtualColumns[" + label(entry.getKey()) + "]: 수식이 너무 길다 (최대 " + options.maxTextLength() + "자)");
        });
        // 위에서 이름을 붙이지 못한 나머지 칸(정렬 · 묶기 · 경로 등)
        request.fields().forEachRemaining(entry -> nul(entry.getValue(), entry.getKey()));
        return request;
    }
}

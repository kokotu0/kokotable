package io.kokotable.server;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.BooleanNode;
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
        if (list.isArray()) count(list.size(), where, max);
    }

    private static void count(int size, String where, int max) {
        if (size > max)
            throw new IllegalArgumentException(where + ": 항목이 너무 많다 (" + size + "개, 최대 " + max + ")");
    }

    // `name|memo` 처럼 필터 하나가 함께 보는 열은 20개까지. 그 수를 돌려준다
    private static int columns(String id, String where) {
        int columns = id.split("\\|", -1).length;
        count(columns, where, 20);
        return columns;
    }

    /** 피벗 스펙의 크기 — 소계는 단계 조합마다 조건에 맞는 행 전체를 다시 묶는다. */
    static void pivot(JsonNode spec) {
        JsonNode rows = spec.path("axes").path(0), columns = spec.path("axes").path(1), values = spec.path("values");
        count(rows, "spec.axes[0]", 20);
        count(columns, "spec.axes[1]", 20);
        // 같은 열은 한 번만 집계하므로 열로 센다
        var sources = new HashSet<String>();
        for (var value : values) sources.add(value.path("source").asText());
        count(sources.size(), "spec.values", 20);
        for (int i = 0; i < values.size(); i++) count(values.path(i).path("aggs"), "spec.values[" + i + "].aggs", 6);
        int combinations = (rows.size() + 1) * (columns.size() + 1) - 1;
        if (combinations > 35 && io.kokotable.server.pivot.Builder.needsSubtotals(spec))
            throw new IllegalArgumentException("spec.subtotals: 소계 조합이 너무 많다 (" + combinations
                + "개, 최대 35). 행이나 열의 단계를 줄이세요");
    }

    // 관계 조건은 그룹 20개, 그룹마다 조건 50개, 선형 필터는 항목 100개까지. 이 필터가 그리고(AND)로 거는 EXISTS 수를 돌려준다 —
    // PostgreSQL 은 이것을 모두 조인으로 펴서, 50개면 행이 몇 없어도 계획을 세우는 데만 십수 초가 걸린다
    private static int relation(String id, String op, JsonNode v, String where) {
        count(v.path("groups"), where, 20);
        count(v.path("terms"), where, 100);
        for (var group : v.path("groups")) count(group.path("conditions"), where, 50);
        // `a|b` 와 hasAny 의 그룹, 하나만 맞아도 되는 항목은 또는(OR)이라 조인으로 펴지지 않는다
        if (!op.startsWith("has") && !op.startsWith("linear") && (!id.contains(".") || id.contains("|"))) return 0;
        if (op.equals("hasAll")) return 1 + v.path("groups").size();
        // 필터가 고르는 순서 그대로 — linearExists 는 저장된 값에 mode "exact" 가 남아 있어도 이긴다
        String mode = v.path("mode").asText();
        boolean exists = op.equals("linearExists") || mode.equals("exists");
        boolean exact = !exists && (op.equals("linearExact") || mode.equals("exact"));
        return !exact && v.path("match_all").equals(BooleanNode.FALSE) ? 1 : 1 + v.path("terms").size();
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

    // 목록 길이의 합을 돌려준다 — SQLite 는 SQL 하나에 변수 32,766개까지라 요청 전체에서도 센다
    private static int value(JsonNode v, Options options, String where, int depth) {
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
        int sum = v.isArray() ? v.size() : 0;
        for (var item : v) sum += value(item, options, where, depth + 1);
        return sum;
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
                count(expansion.path("path"), "groupExpansion.path", 10);
            }
        }
        count(request.path("columnFilters"), "columnFilters", 100);
        for (var stage : request.path("filterStages")) count(stage.path("columnFilters"), "filterStages", 100);
        count(request.path("sorting"), "sorting", 20);
        count(request.path("grouping"), "grouping", 10);
        count(request.path("virtualColumns").size(), "virtualColumns", 100);
        nul(request.path("globalFilter"), "globalFilter");
        int size = length(request.path("globalFilter"));
        if (size > options.maxTextLength())
            throw new IllegalArgumentException("globalFilter 가 너무 길다 (" + size + "자, 최대 " + options.maxTextLength() + ")");
        // 여러 열을 함께 보면 같은 목록이 열마다 SQL 에 실린다 — 열 수를 곱한다
        int lookups = 0, values = 0;
        for (var filter : request.path("columnFilters")) {
            String key = filter.path("id").asText();
            String where = "columnFilters[" + label(key) + "]";
            int columns = columns(key, where);
            lookups += relation(key, request.path("columnFilterFns").path(key).asText(), filter.path("value"), where);
            values += value(filter.path("value"), options, where, 0) * columns;
            count(values, "columnFilters 의 목록 값", Math.max(options.maxInList(), 30_000));
        }
        for (var stage : request.path("filterStages")) {
            var seen = new HashSet<String>();
            for (var filter : stage.path("columnFilters")) {
                String key = filter.path("id").asText();
                if (key.isBlank() || !seen.add(key))
                    throw new IllegalArgumentException("filterStages: 같은 단계에 빈 열 ID나 중복된 열 ID가 있다");
                String where = "filterStages.columnFilters[" + label(key) + "]";
                int columns = columns(key, where);
                lookups += relation(key, stage.path("columnFilterFns").path(key).asText(), filter.path("value"), where);
                values += value(filter.path("value"), options, where, 0) * columns;
                count(values, "columnFilters 의 목록 값", Math.max(options.maxInList(), 30_000));
            }
        }
        count(lookups, "columnFilters 의 연결된 행 조건", 30);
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

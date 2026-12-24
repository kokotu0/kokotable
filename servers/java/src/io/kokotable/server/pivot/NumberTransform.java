package io.kokotable.server.pivot;

import java.util.Map;

public final class NumberTransform {
    private static final Map<String, Integer> UNITS = Map.of(
        "range_10k", 10_000, "range_100k", 100_000, "range_1m", 1_000_000,
        "range_10m", 10_000_000, "range_100m", 100_000_000);

    public static boolean supports(String transform) {
        return UNITS.containsKey(transform);
    }

    public static String sql(String transform, String x, boolean pg) {
        return sql(UNITS.get(transform), x, pg);
    }

    // 그룹의 'range:<N>' 도 같은 식을 쓴다
    public static String sql(long unit, String x, boolean pg) {
        String ratio = "(CAST(" + x + " AS DOUBLE PRECISION) / " + unit + ")";
        if (pg) return "CAST(FLOOR(" + ratio + ") * " + unit + " AS BIGINT)";
        // SQLite는 수학 확장 없이도 음수의 소수 부분을 아래 구간으로 내린다.
        String truncated = "CAST(" + ratio + " AS INTEGER)";
        return "((" + truncated + " - (" + ratio + " < " + truncated + ")) * " + unit + ")";
    }

    static String label(String transform, long n) {
        return amount(n) + "~" + amount(n + UNITS.get(transform));
    }

    private static String amount(long value) {
        long eok = value / 100_000_000;
        long man = (value % 100_000_000) / 10_000;
        String result = (eok > 0 ? eok + "억" : "") + (man > 0 ? man + "만" : "");
        return result.isEmpty() ? Long.toString(value) : result;
    }
}

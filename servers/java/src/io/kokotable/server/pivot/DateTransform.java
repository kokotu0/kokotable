package io.kokotable.server.pivot;

import java.util.Map;

final class DateTransform {
    private static final Map<String, String> PARTS = Map.of(
        "year", "%Y", "month", "%m", "quarter", "%m", "week", "%V", "day_of_week", "%w");

    static boolean supports(String transform) {
        return transform.equals("date") || transform.equals("year_month") || transform.equals("year_quarter")
            || PARTS.containsKey(transform);
    }

    static String sql(String transform, String x, boolean pg) {
        if (transform.equals("date")) return pg ? "CAST(" + x + " AS DATE)" : "DATE(" + x + ")";
        // 해를 담은 달 · 분기 — 행 묶기 year_month · year_quarter 와 같은 값(연*100+월, 연*10+분기)
        if (transform.equals("year_month")) return "(" + sql("year", x, pg) + " * 100 + " + sql("month", x, pg) + ")";
        if (transform.equals("year_quarter")) return "(" + sql("year", x, pg) + " * 10 + " + sql("quarter", x, pg) + ")";
        String part = transform.equals("day_of_week") ? "dow" : transform;
        if (pg) return "CAST(EXTRACT(" + part + " FROM " + x + ") AS INTEGER)";
        String result = "CAST(strftime('" + PARTS.get(transform) + "', " + x + ") AS INTEGER)";
        return transform.equals("quarter") ? "((" + result + " + 2) / 3)" : result;
    }

    static String label(String transform, long n) {
        return switch (transform) {
            case "month" -> n + "월";
            case "quarter" -> "Q" + n;
            case "year" -> n + "년";
            case "year_month" -> Math.floorDiv(n, 100) + "년 " + Math.floorMod(n, 100) + "월";
            case "year_quarter" -> Math.floorDiv(n, 10) + "년 " + Math.floorMod(n, 10) + "분기";
            case "week" -> n + "주차";
            case "day_of_week" -> String.valueOf("일월화수목금토".charAt((int)n));
            default -> Long.toString(n);
        };
    }
}

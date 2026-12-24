package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.Scope.Field;

final class NumberFilter {
    static boolean numeric(Field f) {
        return f.type().equals("integer") || f.type().equals("number");
    }

    static Number number(JsonNode v) {
        if (v.isBoolean()) return v.asBoolean() ? 1 : 0;
        String text = Text.trim(v.asText(""));
        if (text.isEmpty()) return null;
        try {
            // 64비트를 넘는 정수는 실수로 견준다
            if (text.matches("[+-]?[0-9]+") && new java.math.BigInteger(text).bitLength() < 64) return Long.valueOf(text);
            if (!text.matches("[+-]?(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)(?:[eE][+-]?[0-9]+)?"))
                throw new NumberFormatException();
            double n = Double.parseDouble(text);
            if (Double.isFinite(n)) return n;
        } catch (NumberFormatException ignored) {
            // 숫자 형식과 범위 오류를 같은 요청 오류로 돌려준다.
        }
        throw new IllegalArgumentException("숫자 컬럼에 '" + text + "' 를 넣을 수 없다");
    }

    static String condition(Scope s, String x, String op, JsonNode v) {
        Number lo = number(v.isArray() ? v.path(0) : v);
        if (!Common.COMPARISON.containsKey(op) && v.isArray() && v.size() == 2) {
            Number hi = number(v.path(1));
            if (lo == null && hi == null) return "1=1";
            boolean outside = op.equals("outsideRange");
            if (hi == null) return x + (outside ? " < " : " >= ") + s.bind(lo);
            if (lo == null) return x + (outside ? " > " : " <= ") + s.bind(hi);
            boolean open = op.equals("between");
            return "(" + x + (outside ? " < " : open ? " > " : " >= ") + s.bind(lo)
                + (outside ? " OR " : " AND ") + x + (outside ? " > " : open ? " < " : " <= ") + s.bind(hi) + ")";
        }
        if (lo == null) return switch (op) {
            case "notEquals" -> x + " IS NOT NULL";
            case "lessThan", "lessThanOrEqualTo", "greaterThan", "greaterThanOrEqualTo" -> "1=1";
            default -> x + " IS NULL";
        };
        return x + Common.COMPARISON.getOrDefault(op, " = ") + s.bind(lo);
    }
}

package io.kokotable.server.query.filters;

import java.util.*;
import io.kokotable.server.query.Scope;

final class Text {
    static String escape(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    // normalize 가 지우는 글자 전부 — SQLite 에는 정규식이 없어 칸에서는 하나씩 지운다
    private static final int[] SPACES = {9, 10, 11, 12, 13, 32, 0x85, 0xA0, 0x1680,
        0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200A,
        0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF};

    static String normalize(String text) {
        return text.toLowerCase(Locale.ROOT).replaceAll("(?U)[\\s\\uFEFF]+", "");
    }

    static String term(Scope s, String expr, String op, String text) {
        String x = "CAST(" + expr + " AS VARCHAR)";
        if (op.equals("equals") || op.equals("notEquals")) return x + Common.COMPARISON.get(op) + s.bind(text);
        if (op.equals("empty") || op.equals("notEmpty")) {
            boolean empty = op.equals("empty") && !Set.of("false", "False", "0").contains(text);
            return (empty ? "" : "NOT ") + "(" + x + " IS NULL OR trim(" + x + ") = '')";
        }
        String needle = text.toLowerCase(Locale.ROOT);
        if (op.equals("fuzzy") && !normalize(text).isEmpty()) {
            needle = normalize(text);
            if (s.pg) {
                x = "regexp_replace(" + x + ", '\\s+', '', 'g')";
            } else {
                for (int c : SPACES) x = "replace(" + x + ", char(" + c + "), '')";
            }
        }
        String pattern = (op.equals("startsWith") ? "" : "%") + escape(needle) + (op.equals("endsWith") ? "" : "%");
        return "lower(" + x + ")" + (op.equals("notContains") ? " NOT" : "") + " LIKE " + s.bind(pattern) + " ESCAPE '\\'";
    }

    private static String trim(String text) {
        return text.replaceAll("(?U)^[\\s\\uFEFF\\x1C-\\x1F]+|[\\s\\uFEFF\\x1C-\\x1F]+$", "");
    }

    static String condition(Scope s, String path, String expr, String op, String text) {
        boolean and = text.contains("∧");
        boolean or = text.contains("∨");
        if (op.equals("empty") || op.equals("notEmpty") || (!and && !or && !text.contains("¬")))
            return term(s, expr, op, text);
        String error = path + ": 텍스트 논리식이 올바르지 않습니다 — ";
        if (and && or) throw new IllegalArgumentException(error + "논리식에 '∨' 와 '∧' 를 섞을 수 없다 — 한 필터에서 하나만 쓴다");
        String glyph = and ? "∧" : "∨";
        String[] terms = text.split(glyph, -1);
        if (terms.length > 20) throw new IllegalArgumentException(error + "논리식의 항은 최대 20 개까지 허용한다 (받은 항 수: " + terms.length + ")");
        List<String> parts = new ArrayList<>();
        for (String raw : terms) {
            String value = trim(raw);
            if (value.isEmpty()) throw new IllegalArgumentException(error + "논리식에 빈 항이 있다 — '" + glyph + "' 를 선두·말단·연속으로 쓸 수 없다");
            boolean negate = value.startsWith("¬");
            if (negate) value = trim(value.substring(1));
            if (value.isEmpty()) throw new IllegalArgumentException(error + "'¬' 뒤에 검색어가 없다");
            if (value.contains("¬")) throw new IllegalArgumentException(error + "항 중간에는 논리 글리프를 쓸 수 없다 — '¬' 는 항 선두에만 온다 (항: '" + value + "')");
            String part = term(s, expr, op, value);
            parts.add(negate ? "NOT (" + part + ")" : part);
        }
        return Common.join(parts, and);
    }
}

package io.kokotable.server.query;

import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;

final class Expression {
    private static final Pattern FIELD = Pattern.compile("\\{([\\p{L}\\p{N}_.]+)}");
    private static final Pattern TOKEN = Pattern.compile("\\s+|[0-9]+\\.?[0-9]*|[A-Za-z_][\\p{L}\\p{N}_.]*|'[^']*'|[-+*/(),]");
    private final Scope scope;
    private final boolean virtual;
    private final Function<String,Scope.Field> resolve;
    private final Deque<String> tokens = new ArrayDeque<>();

    static Scope.Field virtual(Scope s, String alias, String source, String type) {
        Function<String,Scope.Field> resolver = path -> {
            var f = s.field(path,"virtualColumns");
            if (f.child() != null || f.relation() != null || s.virtuals.containsKey(path))
                throw new IllegalArgumentException("허용되지 않는 식별자: '" + path + "'");
            return f;
        };
        try {
            if (type.equals("string")) {
                var matcher = FIELD.matcher(source);
                List<String> parts = new ArrayList<>();
                int position = 0;
                while (matcher.find()) {
                    if (matcher.start() > position) parts.add(s.bind(source.substring(position,matcher.start())));
                    parts.add("coalesce(CAST(" + resolver.apply(matcher.group(1)).sql() + " AS TEXT), '')");
                    position = matcher.end();
                }
                if (parts.isEmpty()) throw new IllegalArgumentException("템플릿에 {field} 참조가 없습니다.");
                if (position < source.length()) parts.add(s.bind(source.substring(position)));
                return new Scope.Field("(" + String.join(" || ",parts) + ")","text",null,null);
            }
            String sql = number(s,source,true,resolver);
            if (type.equals("boolean")) sql = "(" + sql + " <> 0)";
            return new Scope.Field(sql,type,null,null);
        } catch (IllegalArgumentException e) {
            if (e.getMessage().startsWith("virtualColumns:")) throw e;
            throw new IllegalArgumentException("virtualColumns: '" + alias + "': " + e.getMessage());
        }
    }

    private Expression(Scope s,String source,boolean virtual,Function<String,Scope.Field> resolve) {
        this.scope = s;
        this.virtual = virtual;
        this.resolve = resolve;
        String formula = FIELD.matcher(source).replaceAll("$1");
        var matcher = TOKEN.matcher(formula);
        int end = 0;
        while (matcher.find()) {
            if (matcher.start() != end) throw invalid();
            if (!matcher.group().isBlank()) tokens.add(matcher.group());
            end = matcher.end();
        }
        if (end != formula.length() || tokens.size() > 256) throw invalid();
    }

    static String number(Scope s,String source,boolean virtual,Function<String,Scope.Field> resolve) {
        Expression parser = new Expression(s,source,virtual,resolve);
        String sql = parser.sum();
        if (!parser.tokens.isEmpty()) throw invalid();
        return sql;
    }

    private static IllegalArgumentException invalid() { return new IllegalArgumentException("수식이 올바르지 않습니다."); }

    private String sum() {
        String sql = product();
        while ("+".equals(tokens.peek()) || "-".equals(tokens.peek()))
            sql = "(" + sql + " " + tokens.remove() + " " + product() + ")";
        return sql;
    }

    private String product() {
        String sql = atom();
        while ("*".equals(tokens.peek()) || "/".equals(tokens.peek())) {
            sql = tokens.remove().equals("*") ? "(" + sql + " * " + atom() + ")"
                : "(CAST(" + sql + " AS DOUBLE PRECISION) / NULLIF(" + atom() + ", 0))";
        }
        return sql;
    }

    private void expect(String token) { if (!token.equals(tokens.poll())) throw invalid(); }

    private String atom() {
        String t = tokens.poll();
        if (t == null) throw invalid();
        if (t.equals("(")) {
            String sql = sum();
            expect(")");
            return sql;
        }
        if (Character.isDigit(t.charAt(0))) {
            double n = Double.parseDouble(t);
            if (!Double.isFinite(n)) throw invalid();
            // SQLite 는 실수 2.0 을 곱하면 정수 열의 값도 '3000.0' 이라는 글자가 된다
            return scope.bind(!scope.pg && t.matches("[0-9]{1,18}") ? (Object) Long.valueOf(t) : (Object) n);
        }
        if (t.equalsIgnoreCase("EXTRACT") && "(".equals(tokens.peek())) return dateFunction(true);
        var f = resolve.apply(t);
        if (!Set.of("integer","number").contains(f.type())) throw invalid();
        if (!virtual) return f.sql();
        String value = "coalesce(" + f.sql() + ",0)";
        return scope.pg ? "CAST(" + value + " AS DOUBLE PRECISION)" : value;
    }

    private String dateFunction(boolean extract) {
        expect("(");
        String arg = tokens.poll();
        if (arg == null || !arg.matches("'[A-Za-z]+'")) throw invalid();
        String part = arg.substring(1,arg.length()-1).toLowerCase(Locale.ROOT);
        expect(",");
        String name = tokens.poll();
        if (name == null) throw invalid();
        String sql;
        if (name.equalsIgnoreCase("DATE_TRUNC") && "(".equals(tokens.peek())) sql = dateFunction(false);
        else {
            var field = resolve.apply(name);
            if (!Set.of("datetime","date").contains(field.type())) throw invalid();
            // 날짜 칸에는 시 · 분 · 초가 없다
            if (field.type().equals("date") && Set.of("'hour'","'minute'","'second'").contains(arg.toLowerCase(Locale.ROOT))) throw invalid();
            sql = field.sql();
        }
        expect(")");
        String fmt = switch (part) {
            case "year" -> extract ? "%Y" : "%Y-01-01 00:00:00";
            case "quarter" -> "";
            case "month" -> extract ? "%m" : "%Y-%m-01 00:00:00";
            case "week" -> extract ? "%V" : "%Y-%m-%d 00:00:00";
            case "day" -> extract ? "%d" : "%Y-%m-%d 00:00:00";
            case "hour" -> extract ? "%H" : "%Y-%m-%d %H:00:00";
            case "minute" -> extract ? "%M" : "%Y-%m-%d %H:%M:00";
            case "second" -> extract ? "%S" : "%Y-%m-%d %H:%M:%S";
            case "dow", "doy", "epoch" -> {
                if (!extract) throw invalid();
                yield part.equals("dow") ? "%w" : part.equals("doy") ? "%j" : "%s";
            }
            default -> throw invalid();
        };
        if (scope.pg) return extract ? "EXTRACT(" + part + " FROM " + sql + ")" : "date_trunc('" + part + "'," + sql + ")";
        if (part.equals("quarter")) {
            String q = "((CAST(strftime('%m'," + sql + ") AS INTEGER)-1)/3)";
            return extract ? "(" + q + "+1)" : "printf('%s-%02d-01 00:00:00',strftime('%Y'," + sql + ")," + q + "*3+1)";
        }
        String mod = !extract && part.equals("week") ? ",'-6 days','weekday 1'" : "";
        String formatted = "strftime('" + fmt + "'," + sql + mod + ")";
        return extract ? "CAST(" + formatted + " AS INTEGER)" : formatted;
    }
}

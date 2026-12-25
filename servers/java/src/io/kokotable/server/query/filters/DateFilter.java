package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;
import io.kokotable.server.query.Scope;
import io.kokotable.server.query.Scope.Field;

final class DateFilter {
    private static final DateTimeFormatter SECOND = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss", Locale.ROOT);

    // DateTimeFormatter 의 ISO 꼴은 '+09' · 'T09' 를 거절하고 '[Asia/Seoul]' 을 받는다 — 네 서버가 같이 받는 꼴이다
    private static final Pattern ISO = Pattern.compile("(\\d{4}-\\d\\d-\\d\\d)(?:[T ](\\d\\d)(?::?(\\d\\d)(?::?(\\d\\d)(?:[.,](\\d+))?)?)?"
        + "(?:Z|[+-](?:[01]\\d|2[0-3])(?::?\\d\\d(?::?\\d\\d(?:\\.\\d+)?)?)?)?)?");

    private record Bound(LocalDateTime time, boolean day) {
        static Bound parse(JsonNode raw) {
            String text = raw.asText("");
            try {
                var iso = ISO.matcher(text);
                if (!iso.matches()) throw new DateTimeException("not ISO");
                boolean day = text.length() == 10;
                // 시차 표기가 있어도 저장된 현지 시각과 그대로 견준다.
                LocalDateTime time = LocalDate.parse(iso.group(1)).atTime(part(iso.group(2)), part(iso.group(3)), part(iso.group(4)),
                    part(((iso.group(5) == null ? "" : iso.group(5)) + "000000000").substring(0, 9)));
                if (time.getYear() < 1) throw new DateTimeException("year 0 is out of range");
                return new Bound(time, day);
            } catch (DateTimeException ex) {
                throw new DateTimeException("Invalid isoformat string: " + Common.repr(raw), ex);
            }
        }

        private static int part(String digits) { return digits == null ? 0 : Integer.parseInt(digits); }

        // 9999-12-31 의 다음 날은 저장할 수 있는 날짜가 아니다 — 위로 열린 경계(null)로 본다
        boolean last() { return time.toLocalDate().plusDays(1).getYear() > 9999; }

        String sql(Scope s, Field f, boolean next) {
            if (next && last()) return null;
            LocalDateTime value = next ? time.plusDays(1) : time;
            if ("date".equals(f.type()) && value.toLocalTime().equals(LocalTime.MIDNIGHT)) {
                String param = s.bind(value.toLocalDate().toString());
                return s.pg ? "CAST(" + param + " AS DATE)" : param;
            }
            String text = SECOND.format(value);
            int micros = value.getNano() / 1000;
            if (micros > 0) text += String.format(Locale.ROOT, ".%06d", micros);
            String param = s.bind(text);
            return s.pg ? "CAST(" + param + " AS TIMESTAMP)" : param;
        }
    }

    private record Period(LocalDate start, LocalDate end) {}

    private static Period period(LocalDate d, String token) {
        LocalDate week = d.minusDays(d.getDayOfWeek().getValue() - 1);
        LocalDate month = d.withDayOfMonth(1);
        LocalDate quarter = month.minusMonths((d.getMonthValue() - 1) % 3);
        LocalDate year = d.withDayOfYear(1);
        return switch (token) {
            case "today" -> new Period(d, d.plusDays(1));
            case "yesterday" -> new Period(d.minusDays(1), d);
            case "thisWeek" -> new Period(week, week.plusWeeks(1));
            case "lastWeek" -> new Period(week.minusWeeks(1), week);
            case "thisMonth" -> new Period(month, month.plusMonths(1));
            case "lastMonth" -> new Period(month.minusMonths(1), month);
            case "thisQuarter" -> new Period(quarter, quarter.plusMonths(3));
            case "lastQuarter" -> new Period(quarter.minusMonths(3), quarter);
            case "thisYear" -> new Period(year, year.plusYears(1));
            case "lastYear" -> new Period(year.minusYears(1), year);
            case "last7days" -> new Period(d.minusDays(6), d.plusDays(1));
            case "last30days" -> new Period(d.minusDays(29), d.plusDays(1));
            case "last90days" -> new Period(d.minusDays(89), d.plusDays(1));
            case "last12months" -> new Period(month.minusMonths(11), month.plusMonths(1));
            default -> throw new DateTimeException("알 수 없는 기간 토큰: '" + token + "'");
        };
    }

    // 다음 날 경계가 없으면(null) 미만은 값이 있는 행 전부, 이상은 없음
    private static String below(String x, String hi) { return hi == null ? x + " IS NOT NULL" : x + " < " + hi; }
    private static String atLeast(String x, String hi) { return hi == null ? "1=0" : x + " >= " + hi; }

    static String parameter(Scope s, Field f, JsonNode v) {
        try {
            return Bound.parse(v).sql(s, f, false);
        } catch (DateTimeException ex) {
            throw new IllegalArgumentException("날짜 필터 값을 해석할 수 없습니다: " + ex.getMessage());
        }
    }

    static String condition(Scope s, Field f, String op, JsonNode v) {
        String x = f.sql();
        try {
            if (op.equals("inPeriod")) {
                Period p = period(s.now.toLocalDate(), v.asText());
                String lo = new Bound(p.start.atStartOfDay(), true).sql(s, f, false);
                String hi = new Bound(p.end.atStartOfDay(), true).sql(s, f, false);
                return "(" + x + " >= " + lo + " AND " + x + " < " + hi + ")";
            }
            if (Set.of("between", "betweenInclusive", "dateBetween").contains(op)) {
                if (!v.isArray() || v.size() != 2) throw new DateTimeException(op + " 는 2원소 배열이 필요합니다");
                boolean open = op.equals("between");
                List<String> parts = new ArrayList<>();
                if (!v.get(0).asText("").isEmpty()) {
                    Bound b = Bound.parse(v.get(0));
                    parts.add(open && b.day ? atLeast(x, b.sql(s, f, true)) : x + (open ? " > " : " >= ") + b.sql(s, f, false));
                }
                if (!v.get(1).asText("").isEmpty()) {
                    Bound b = Bound.parse(v.get(1));
                    parts.add(!open && b.day ? below(x, b.sql(s, f, true)) : x + (open || b.day ? " < " : " <= ") + b.sql(s, f, false));
                }
                return Common.join(parts, true);
            }
            Bound b = Bound.parse(v);
            String lo = b.sql(s, f, false);
            if (!b.day) return x + Common.COMPARISON.get(op) + lo;
            String hi = b.sql(s, f, true);
            return switch (op) {
                case "lessThan" -> x + " < " + lo;
                case "greaterThanOrEqualTo" -> x + " >= " + lo;
                case "lessThanOrEqualTo" -> below(x, hi);
                case "greaterThan" -> atLeast(x, hi);
                case "notEquals" -> "(" + x + " < " + lo + " OR " + atLeast(x, hi) + ")";
                default -> "(" + x + " >= " + lo + " AND " + below(x, hi) + ")";
            };
        } catch (DateTimeException ex) {
            throw new IllegalArgumentException("날짜 필터 값을 해석할 수 없습니다: " + ex.getMessage());
        }
    }
}

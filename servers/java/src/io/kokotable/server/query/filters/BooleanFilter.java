package io.kokotable.server.query.filters;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import io.kokotable.server.query.Scope;

final class BooleanFilter {
    static String condition(Scope s, String x, String path, JsonNode v) {
        List<String> parts = new ArrayList<>();
        for (JsonNode item : Common.items(v))
            parts.add("EMPTY".equals(item.textValue()) ? x + " IS NULL" : x + " = " + s.bind(bool(s, path, item)));
        return Common.join(parts, false);
    }

    static boolean bool(Scope s, String path, JsonNode v) {
        return switch (Text.trim(v.asText()).toLowerCase(Locale.ROOT)) {
            case "true", "1" -> true;
            case "false", "0" -> false;
            default -> throw s.invalidPath(path + ": 불리언 필터 값이 아니다: " + Common.repr(v));
        };
    }
}

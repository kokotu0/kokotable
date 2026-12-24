package io.kokotable.server.query;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import static io.kokotable.server.query.Scope.*;

final class Sorting {
    static String order(Scope s,JsonNode sorts) {
        List<String> terms = new ArrayList<>();
        for (var sort : sorts) {
            String key = sort.path("key").asText("");
            if (!key.isEmpty()) s.authorize(key,"sorting.key");
            String path = sort.path("id").asText();
            if (path.contains("|")) path = Arrays.stream(path.split("\\|"))
                .map(String::trim).filter(k -> !k.isEmpty()).findFirst().orElse("");
            if (s.table.exposed(key) || s.table.relations().containsKey(key)) path = key;
            Field field = s.field(path,"sorting");
            if (field.relation() != null)
                throw s.invalidPath("정렬 경로 오류 - " + path + ": 관계 컬럼 " + path + "는 정렬할 수 없습니다.");
            if (field.child() != null)
                throw s.invalidPath("정렬 경로 오류 - " + path + ": 1:N 관계의 열로는 정렬할 수 없다");
            terms.add(field.sql() + (sort.path("desc").asBoolean() ? " DESC" : " ASC") + " NULLS LAST");
        }
        terms.add(ref("t",s.table.primaryKey()) + " DESC");
        return "ORDER BY " + String.join(",",terms);
    }
}

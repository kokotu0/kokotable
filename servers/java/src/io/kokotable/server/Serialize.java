package io.kokotable.server;

import io.kokotable.server.query.Scope;
import io.kokotable.server.Table.Relation;
import java.sql.SQLException;
import java.util.*;
import java.util.stream.Collectors;

import static io.kokotable.server.query.Scope.*;

public final class Serialize {
    private final Scope scope;
    private final Map<String,Field> fields = new LinkedHashMap<>();
    private final List<Relation> relations = new ArrayList<>();

    private Serialize(Scope s,Table table,Collection<String> keys) {
        scope = s;
        for (String key : keys) {
            if (table.exposed(key)) fields.put(key,s.column(table,"t",key));
            else if (table.relations().containsKey(key)) relations.add(table.relations().get(key));
        }
    }

    public static Serialize root(Scope s) {
        var projection = new Serialize(s,s.table,s.table.columns().keySet());
        projection.fields.putAll(s.virtuals());
        for (var relation : s.table.relations().values()) {
            if (!relation.filterOnly()) projection.relations.add(relation);
        }
        return projection;
    }

    public String sql() {
        List<String> items = new ArrayList<>();
        // 응답 이름은 SQL 별칭과 분리해 긴 이름과 내부 키가 서로 덮어쓰지 않게 한다.
        fields.forEach((key,field) -> items.add(field.sql() + " AS v" + items.size()));
        for (int i = 0; i < relations.size(); i++)
            items.add(ref("t",relations.get(i).localKey()) + " AS r" + i);
        return items.isEmpty() ? "1" : String.join(",",items);
    }

    public List<Map<String,Object>> materialize(List<Map<String,Object>> rows) throws SQLException {
        List<Map<String,Object>> result = new ArrayList<>();
        for (var row : rows) {
            Map<String,Object> record = new LinkedHashMap<>();
            fields.forEach((key,field) -> record.put(key,convert(row.get("v" + record.size()),field.type())));
            result.add(record);
        }
        for (int i = 0; i < relations.size(); i++) {
            var r = relations.get(i);
            String key = "r" + i;
            var keys = rows.stream().map(row -> row.get(key)).filter(Objects::nonNull).distinct().toList();
            var matches = related(r,keys);
            for (int j = 0; j < rows.size(); j++) {
                var found = matches.getOrDefault(rows.get(j).get(key),List.of());
                result.get(j).put(r.name(),r.many() ? found : found.isEmpty() ? null : found.get(0));
            }
        }
        return result;
    }

    private Map<Object,List<Map<String,Object>>> related(Relation r,List<Object> keys) throws SQLException {
        Map<Object,List<Map<String,Object>>> result = new HashMap<>();
        var child = new Serialize(scope,r.table(),r.columns());
        String fk = ref("t",r.remoteKey());
        for (int start = 0; start < keys.size(); start += 500) {
            String ids = keys.subList(start, Math.min(start+500,keys.size())).stream()
                .map(scope::bind).collect(Collectors.joining(","));
            var rows = scope.query("SELECT " + child.sql() + "," + fk + " AS fk FROM " + quote(r.table().name())
                + " t WHERE " + fk + " IN (" + ids + ")" + scope.live(r,"t") + " ORDER BY " + ref("t",r.table().primaryKey()));
            var records = child.materialize(rows);
            for (int i = 0; i < rows.size(); i++)
                result.computeIfAbsent(rows.get(i).get("fk"), k -> new ArrayList<>()).add(records.get(i));
        }
        return result;
    }
}

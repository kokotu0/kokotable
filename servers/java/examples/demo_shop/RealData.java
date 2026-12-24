package examples.demo_shop;

import com.fasterxml.jackson.core.type.TypeReference;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import io.kokotable.server.Table;
import static examples.Http.JSON;

final class RealData {
    static Map<String, Table> define() throws IOException {
        var tables = new HashMap<String, Table>();
        try (var in = RealData.class.getResourceAsStream("/tables.json")) {
            if (in == null) throw new IOException("실습 스키마를 찾을 수 없습니다");
            var schema = JSON.readValue(in, new TypeReference<Map<String, Map<String, String>>>() {});
            var builders = new HashMap<String, Table.Builder>();
            schema.forEach((name, fields) -> {
                var builder = Table.builder(name);
                fields.forEach(builder::column);
                builders.put(name, builder);
            });
            builders.get("seoul").filterRelation("estate", builders.get("complexes").build(),
                    "complex", "complex", schema.get("complexes").keySet().toArray(String[]::new));
            builders.get("complexes").filterRelation("transactions", builders.get("seoul").build(),
                    "complex", "complex", schema.get("seoul").keySet().toArray(String[]::new));
            builders.get("performers").filterRelation("tracks", builders.remove("artist_tracks").build(),
                    "artistId", "artistId", "song", "title", "best", "album");
            builders.get("hits").filterRelation("entries", builders.get("spotify").build(),
                    "song", "song", schema.get("spotify").keySet().toArray(String[]::new));
            builders.get("weekly_hits").filterRelation("entries", builders.get("gaon").build(),
                    "song", "song", schema.get("gaon").keySet().toArray(String[]::new));
            builders.forEach((name, builder) -> tables.put(name, builder.build()));
        }
        return tables;
    }
}

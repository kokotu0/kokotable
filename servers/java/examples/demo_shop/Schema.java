package examples.demo_shop;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import io.kokotable.server.Options;
import io.kokotable.server.TableQuery;
import static examples.Http.JSON;

final class Schema {
    private static String source(String name) throws IOException {
        try (var in = Schema.class.getResourceAsStream("/demo_shop/" + name + ".java")) {
            if (in == null) throw new IOException("예제 소스를 찾을 수 없습니다 " + name);
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    static Object describe(Connection db) throws IOException, SQLException {
        var counts = new LinkedHashMap<String, JsonNode>();
        var samples = new LinkedHashMap<String, JsonNode>();
        var diagram = new ArrayList<>(List.of("erDiagram"));
        var entities = new ArrayList<String>();
        var request = JSON.readTree("""
                {"pagination":{"pageSize":5,"pageIndex":0},"sorting":[{"id":"idx","desc":false}]}
                """);
        for (String name : List.of("customers", "orders", "order_items", "products")) {
            // 스키마 표본에는 관계를 확장하지 않고 외래 키를 포함한 실제 열을 보여 준다.
            JsonNode result = JSON.valueToTree(TableQuery.run(db, Models.model(name).build(), request, new Options()));
            counts.put(name, result.at("/meta/total_count"));
            samples.put(name, result.get("data"));
            entities.add("    " + name + " {");
            for (var column : Models.COLUMNS.get(name)) {
                if (column.reference() != null) {
                    diagram.add("    " + column.reference() + " ||--o{ " + name + " : \"" + column.name() + "\"");
                }
                entities.add(column.diagram());
            }
            entities.add("    }");
        }
        diagram.addAll(entities);
        return Map.of("modelsSource", source("Models"), "tableQuerySource", source("TableQueryDefinitions"),
                "counts", counts, "samples", samples, "erDiagram", String.join("\n", diagram));
    }
}

package examples.demo_shop;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import io.kokotable.server.Options;
import io.kokotable.server.Table;
import io.kokotable.server.TableQuery;
import examples.Http;
import static examples.Http.JSON;

public final class Main {
    private static final int ALL = 999_999;
    private static final String CACHE = "public, max-age=3600";

    private static Object query(Connection db, Table table, JsonNode body) throws Exception {
        var statements = new ArrayList<String>();
        var options = new Options(LocalDateTime.now(), ALL, false, Map.of(), statements);
        long start = System.nanoTime();
        Object result = TableQuery.run(db, table, body, options);
        double ms = Math.round((System.nanoTime() - start) / 100_000.0) / 10.0;
        ObjectNode response = JSON.valueToTree(result);
        if (!statements.isEmpty()) {
            ((ObjectNode) response.get("meta")).putObject("debug")
                    .put("sql", String.join(";\n\n", statements) + ";")
                    .put("statements", statements.size()).put("ms", ms);
        }
        return response;
    }

    private static Http.Cached all(Connection db, Table table) throws Exception {
        ObjectNode request = JSON.createObjectNode();
        request.putObject("pagination").put("pageSize", ALL);
        JsonNode response = JSON.valueToTree(TableQuery.run(db, table, request, new Options()));
        return Http.Cached.encode(response.get("data"));
    }

    public static void main(String[] args) throws Exception {
        var options = Http.options(args, "--db");
        if (!options.containsKey("--db")) throw new IllegalArgumentException("사용법: --db PATH --port 8768");
        var file = Path.of(options.get("--db")).toRealPath();
        var shop = TableQueryDefinitions.define();
        var tables = new HashMap<>(shop);
        tables.putAll(RealData.define());
        var cache = new HashMap<String, Http.Cached>();
        var db = DriverManager.getConnection("jdbc:sqlite:" + file.toUri().toASCIIString() + "?mode=ro");
        try {
            var schema = Schema.describe(db);
            String contract;
            try (var in = Main.class.getResourceAsStream("/package.json")) {
                contract = JSON.readTree(in).at("/koko/contractVersion").asText();
            }
            Http.listen(db, Integer.parseInt(options.getOrDefault("--port", "8768")), (exchange, body) -> {
                var uri = exchange.getRequestURI();
                String method = exchange.getRequestMethod();
                if (method.equals("GET")) {
                    if (uri.getPath().equals("/health")) return Map.of("ok", true, "contractVersion", contract);
                    if (uri.getPath().equals("/schema")) return schema;
                    if (uri.getPath().startsWith("/lookups/")) {
                        Object result = Lookups.get(db, uri);
                        exchange.getResponseHeaders().set("Cache-Control", CACHE);
                        return result;
                    }
                }
                String[] path = uri.getPath().split("/", -1);
                if (path.length == 3 && tables.containsKey(path[1])) {
                    var table = tables.get(path[1]);
                    if (method.equals("POST") && path[2].equals("query")) return query(db, table, body);
                    if (method.equals("POST") && path[2].equals("pivot")) {
                        return TableQuery.pivot(db, table, body, new Options(LocalDateTime.now(), ALL, false, Map.of()));
                    }
                    if (method.equals("GET") && path[2].equals("all") && shop.containsKey(path[1])) {
                        if (!cache.containsKey(path[1])) cache.put(path[1], all(db, table));
                        exchange.getResponseHeaders().set("Cache-Control", CACHE);
                        return cache.get(path[1]);
                    }
                }
                throw new Http.ErrorResponse(404, "잘못된 요청 경로");
            });
        } catch (Exception e) {
            db.close();
            throw e;
        }
    }
}

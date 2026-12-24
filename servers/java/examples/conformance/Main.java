package examples.conformance;

import java.sql.DriverManager;
import java.time.LocalDateTime;
import java.util.Map;
import io.kokotable.server.Options;
import io.kokotable.server.TableQuery;
import examples.Http;

public final class Main {
    public static void main(String[] args) throws Exception {
        var options = Http.options(args, "--pg");
        String url = options.getOrDefault("--pg", "jdbc:sqlite::memory:");
        if (options.containsKey("--pg") && !url.startsWith("jdbc:postgresql://")) {
            throw new IllegalArgumentException("--pg jdbc:postgresql://… 형식이 필요합니다");
        }
        var tables = Tables.define();
        var db = DriverManager.getConnection(url);
        try {
            Seed.load(db, options.containsKey("--pg"));
            Http.listen(db, Integer.parseInt(options.getOrDefault("--port", "8794")), (exchange, body) -> {
                String[] path = exchange.getRequestURI().getPath().split("/", -1);
                if (!exchange.getRequestMethod().equals("POST") || path.length != 3 || !tables.containsKey(path[1])) {
                    throw new Http.ErrorResponse(404, "잘못된 요청 경로");
                }
                var table = tables.get(path[1]);
                var clock = new Options(LocalDateTime.of(2026, 2, 15, 12, 0), null, false, Map.of(), null);
                return switch (path[2]) {
                    case "query" -> TableQuery.run(db, table, body, clock);
                    case "pivot" -> TableQuery.pivot(db, table, body, clock);
                    default -> throw new Http.ErrorResponse(404, "잘못된 요청 경로");
                };
            });
        } catch (Exception e) {
            db.close();
            throw e;
        }
    }
}

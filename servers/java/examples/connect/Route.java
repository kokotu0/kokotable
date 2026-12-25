package examples.connect;

import com.sun.net.httpserver.HttpServer;
import examples.Http;
import examples.demo_shop.TableQueryDefinitions;
import io.kokotable.server.Options;
import io.kokotable.server.TableQuery;
import javax.sql.DataSource;

public final class Route {
    // 앱을 만들 때 한 번 부른다. POST /orders/query 가 열린다
    public static void connect(HttpServer server, DataSource source) {
        var orders = TableQueryDefinitions.define().get("orders");
        // Http.respond 는 본문을 JSON 으로 읽어 넘기고, 잘못된 요청(IllegalArgumentException)에 400 으로 답한다
        server.createContext("/orders/query", exchange -> Http.respond(exchange, (request, body) -> {
            try (var db = source.getConnection()) {
                return TableQuery.run(db, orders, body, new Options());
            }
        }));
    }
}

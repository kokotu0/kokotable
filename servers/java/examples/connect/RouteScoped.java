package examples.connect;

import com.sun.net.httpserver.HttpServer;
import examples.Http;
import examples.demo_shop.TableQueryDefinitions;
import io.kokotable.server.Options;
import io.kokotable.server.TableQuery;
import java.time.LocalDateTime;
import java.util.Map;
import javax.sql.DataSource;

public final class RouteScoped {
    // 앱을 만들 때 한 번 부른다. POST /orders/query 가 열린다
    public static void connect(HttpServer server, DataSource source) {
        var orders = TableQueryDefinitions.define().get("orders");
        // Http.respond 는 본문을 JSON 으로 읽어 넘기고, 잘못된 요청(IllegalArgumentException)에 400 으로 답한다
        server.createContext("/orders/query", exchange -> Http.respond(exchange, (request, body) -> {
            // 머리글은 누구나 적어 보낼 수 있다. 앱에서는 로그인한 사용자에게서 고객 번호를 얻는다
            String customer = request.getRequestHeaders().getFirst("X-Customer");
            if (customer == null) throw new Http.ErrorResponse(401, "로그인이 필요합니다");
            // 이 사람이 볼 수 있는 행의 조건. 행 · 건수 · 그룹 · 집계에 모두 걸린다
            var scope = Map.<String, Object>of("customer_idx", Integer.valueOf(customer));
            try (var db = source.getConnection()) {
                return TableQuery.run(db, orders, body, new Options(LocalDateTime.now(), null, false, scope));
            }
        }));
    }
}

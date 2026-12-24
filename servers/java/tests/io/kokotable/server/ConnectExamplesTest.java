package io.kokotable.server;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import examples.connect.Postgres;
import examples.connect.Route;
import examples.connect.RouteScoped;
import examples.connect.Sqlite;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.StreamSupport;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;

/** 데모의 '서버 코드' 탭이 보여 주는 연결 예시(examples/connect). DB 파일마다 연결 파일을 하나씩 붙여 실제로 묻는다. */
class ConnectExamplesTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test void sqlite(@TempDir Path dir) throws Exception {
        everyConnectionAnswers(Sqlite.open("jdbc:sqlite:" + dir.resolve("shop.db")), "DATETIME");
    }

    @Test @EnabledIfEnvironmentVariable(named = "KOKO_CONFORMANCE_PG_URL", matches = ".+")
    void postgres() throws Exception {
        var url = URI.create(System.getenv("KOKO_CONFORMANCE_PG_URL"));
        var address = "jdbc:postgresql://" + url.getHost() + ":" + url.getPort() + url.getPath() + "?user=" + url.getUserInfo();
        execute(Postgres.open(address), "DROP SCHEMA IF EXISTS koko_connect_java CASCADE", "CREATE SCHEMA koko_connect_java");
        everyConnectionAnswers(Postgres.open(address + "&currentSchema=koko_connect_java"), "TIMESTAMP");
    }

    private static void execute(DataSource source, String... statements) throws Exception {
        try (var db = source.getConnection(); var statement = db.createStatement()) {
            for (String sql : statements) statement.execute(sql);
        }
    }

    private void everyConnectionAnswers(DataSource source, String at) throws Exception {
        execute(source,
                "CREATE TABLE customers(idx INTEGER PRIMARY KEY, name TEXT, grade TEXT, region TEXT, city TEXT, created_at " + at + ")",
                "CREATE TABLE products(idx INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER)",
                "CREATE TABLE orders(idx INTEGER PRIMARY KEY, order_no TEXT, customer_idx INTEGER, status TEXT, channel TEXT, ordered_at "
                        + at + ", amount INTEGER, quantity INTEGER, memo TEXT, paid BOOLEAN)",
                "CREATE TABLE order_items(idx INTEGER PRIMARY KEY, order_idx INTEGER, product_idx INTEGER, quantity INTEGER, unit_price INTEGER)",
                "INSERT INTO customers VALUES (1, '김하늘', 'VIP', '서울', '마포구', '2026-01-01 09:00:00'),"
                        + " (2, '이바다', 'GOLD', '제주', '제주시', '2026-01-01 09:00:00')",
                "INSERT INTO products VALUES (7, '무선 이어폰', '전자', 500)",
                "INSERT INTO orders VALUES (1, 'A', 1, '완료', '매장', '2026-01-02 09:00:00', 500, 1, NULL, TRUE),"
                        + " (2, 'B', 2, '완료', '매장', '2026-01-02 09:00:00', 1000, 2, NULL, FALSE),"
                        + " (3, 'C', 1, '완료', '매장', '2026-01-02 09:00:00', 1500, 3, NULL, FALSE)",
                "INSERT INTO order_items VALUES (1, 1, 7, 1, 500), (2, 2, 7, 2, 500), (3, 3, 7, 3, 500)");
        for (boolean scoped : List.of(false, true)) {
            var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            if (scoped) RouteScoped.connect(server, source);
            else Route.connect(server, source);
            server.start();
            try {
                String customer = scoped ? "1" : null;
                var page = ask(server, customer, "{}", 200);
                assertEquals(scoped ? List.of(3, 1) : List.of(3, 2, 1), ids(page));
                assertEquals(page.get("data").size(), page.at("/meta/total_count").asInt());
                var first = page.get("data").get(page.get("data").size() - 1);
                assertEquals("2026-01-02T09:00:00", first.get("ordered_at").asText());
                assertEquals("김하늘", first.at("/customer/name").asText());
                assertEquals("무선 이어폰", first.at("/items/0/product/name").asText());
                var found = ask(server, customer, "{\"globalFilter\":\"무선이어폰\"}", 200);
                assertEquals(ids(page), ids(found));
                // 조건은 남의 행을 콕 집어 물어도 걸린다
                var other = ask(server, customer, "{\"columnFilters\":[{\"id\":\"customer.name\",\"value\":\"이바다\"}]}", 200);
                assertEquals(scoped ? List.of() : List.of(2), ids(other));
                ask(server, customer, "{\"columnFilters\":[{\"id\":\"customer_idx\",\"value\":1}]}", 400);
                if (scoped) ask(server, null, "{}", 401);
            } finally {
                server.stop(0);
            }
        }
    }

    private static List<Integer> ids(JsonNode page) {
        return StreamSupport.stream(page.get("data").spliterator(), false).map(row -> row.get("idx").asInt()).toList();
    }

    private JsonNode ask(HttpServer server, String customer, String body, int status) throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/orders/query"))
                .POST(HttpRequest.BodyPublishers.ofString(body));
        if (customer != null) request.header("X-Customer", customer);
        var response = HttpClient.newHttpClient().send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(status, response.statusCode(), response.body());
        return json.readTree(response.body());
    }
}

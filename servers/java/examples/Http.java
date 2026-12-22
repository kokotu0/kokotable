package koko.examples;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.GZIPOutputStream;

public final class Http {
    public static final ObjectMapper JSON = new ObjectMapper()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public interface Handler {
        Object handle(HttpExchange exchange, JsonNode body) throws Exception;
    }

    public static class ErrorResponse extends RuntimeException {
        final int status;
        public ErrorResponse(int status, String detail) {
            super(detail);
            this.status = status;
        }
    }

    public static Map<String, String> options(String[] args, String dbOption) {
        var options = new HashMap<String, String>();
        for (int i = 0; i < args.length; i += 2) {
            if (i + 1 == args.length || !(args[i].equals("--port") || args[i].equals(dbOption))) {
                throw new IllegalArgumentException("잘못된 옵션 " + args[i]);
            }
            options.put(args[i], args[i + 1]);
        }
        return options;
    }

    private static void cors(HttpExchange exchange) {
        var headers = exchange.getResponseHeaders();
        headers.add("Vary", "Origin");
        String origin = exchange.getRequestHeaders().getFirst("Origin");
        if (origin != null && origin.matches("https?://(?:localhost|127\\.0\\.0\\.1|\\[::1])(?::[0-9]+)?")) {
            headers.set("Access-Control-Allow-Origin", origin);
            headers.set("Access-Control-Allow-Methods", "GET, POST");
            headers.set("Access-Control-Allow-Headers", "Content-Type");
        }
    }

    private static JsonNode read(HttpExchange exchange) throws IOException {
        if (!exchange.getRequestMethod().equals("POST")) return null;
        byte[] bytes = exchange.getRequestBody().readNBytes(1_048_577);
        if (bytes.length > 1_048_576) throw new ErrorResponse(413, "본문이 너무 큽니다");
        try {
            JsonNode body = JSON.readTree(bytes);
            if (body.isMissingNode()) throw new ErrorResponse(400, "본문이 JSON 이 아니다");
            return body;
        } catch (JsonProcessingException e) {
            throw new ErrorResponse(400, "본문이 JSON 이 아니다");
        }
    }

    public record Cached(byte[] raw, byte[] gzip) {
        public static Cached encode(Object data) throws IOException {
            byte[] raw = JSON.writeValueAsBytes(data);
            var out = new ByteArrayOutputStream();
            try (var gzip = new GZIPOutputStream(out)) {
                gzip.write(raw);
            }
            return new Cached(raw, out.toByteArray());
        }

        byte[] select(HttpExchange exchange) {
            exchange.getResponseHeaders().add("Vary", "Accept-Encoding");
            String accept = exchange.getRequestHeaders().getFirst("Accept-Encoding");
            if (accept != null && accept.matches("(?i)(?:.*,)?\\s*gzip\\s*(?:,.*)?")) {
                exchange.getResponseHeaders().set("Content-Encoding", "gzip");
                return gzip;
            }
            return raw;
        }
    }

    private static void respond(HttpExchange exchange, Handler handler) throws IOException {
        try (exchange) {
            cors(exchange);
            if (exchange.getRequestMethod().equals("OPTIONS")) {
                exchange.sendResponseHeaders(204, -1);
                return;
            }
            int status = 200;
            byte[] bytes;
            try {
                Object result = handler.handle(exchange, read(exchange));
                bytes = result instanceof Cached cached ? cached.select(exchange) : JSON.writeValueAsBytes(result);
            } catch (ErrorResponse | IllegalArgumentException e) {
                status = e instanceof ErrorResponse error ? error.status : 400;
                bytes = JSON.writeValueAsBytes(Map.of("detail", String.valueOf(e.getMessage())));
            } catch (Exception e) {
                e.printStackTrace();
                status = 500;
                bytes = JSON.writeValueAsBytes(Map.of("detail", "서버 오류"));
            }
            exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
        }
    }

    public static void listen(Connection connection, int port, Handler handler) throws IOException {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        // 메모리 DB와 임시 테이블은 연결 하나에 속하므로 기본 실행기에서 요청을 순서대로 처리한다.
        server.createContext("/", exchange -> respond(exchange, handler));
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            server.stop(1);
            try {
                connection.close();
            } catch (SQLException e) {
                e.printStackTrace();
            }
        }));
        server.start();
        System.out.println("Java http://127.0.0.1:" + server.getAddress().getPort());
    }
}

package koko.examples.demo_shop;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import koko.examples.Http;

final class Lookups {
    static Object get(Connection db, URI uri) throws SQLException {
        var query = new HashMap<String, String>();
        if (uri.getRawQuery() != null) {
            for (String pair : uri.getRawQuery().split("&")) {
                String[] parts = pair.split("=", 2);
                String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
                String value = parts.length == 2 ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8) : "";
                query.merge(key, value, (a, b) -> "");
            }
        }
        var params = new ArrayList<Object>();
        String sql;
        switch (uri.getPath()) {
            case "/lookups/regions" -> sql = "SELECT DISTINCT region FROM customers ORDER BY region";
            case "/lookups/categories" -> sql = "SELECT DISTINCT category FROM products ORDER BY category";
            case "/lookups/products" -> {
                sql = "SELECT idx, name, category FROM products";
                if (!query.getOrDefault("category", "").isEmpty()) {
                    sql += " WHERE category = ?";
                    params.add(query.get("category"));
                }
                sql += " ORDER BY name, idx";
            }
            case "/lookups/customers" -> {
                sql = "SELECT idx, name, grade, region, city FROM customers WHERE 1=1";
                if (!query.getOrDefault("region", "").isEmpty()) {
                    sql += " AND region = ?";
                    params.add(query.get("region"));
                }
                if (!query.getOrDefault("q", "").isEmpty()) {
                    sql += " AND name LIKE ? ESCAPE '\\'";
                    params.add("%" + query.get("q").replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
                }
                sql += " ORDER BY name, idx LIMIT ?";
                String limit = query.getOrDefault("limit", "2000");
                try {
                    int n = Integer.parseInt(limit);
                    if (!limit.matches("[0-9]+") || n < 1 || n > 2000) throw new NumberFormatException();
                    params.add(n);
                } catch (NumberFormatException e) {
                    throw new Http.ErrorResponse(422, "limit 은 1 이상 2000 이하의 정수여야 한다");
                }
            }
            default -> throw new Http.ErrorResponse(404, "잘못된 요청 경로");
        }
        try (var statement = db.prepareStatement(sql)) {
            for (int i = 0; i < params.size(); i++) statement.setObject(i + 1, params.get(i));
            try (var rs = statement.executeQuery()) {
                var result = new ArrayList<Object>();
                var metadata = rs.getMetaData();
                while (rs.next()) {
                    if (metadata.getColumnCount() == 1) result.add(rs.getString(1));
                    else {
                        var row = new LinkedHashMap<String, Object>();
                        for (int i = 1; i <= metadata.getColumnCount(); i++) {
                            row.put(metadata.getColumnLabel(i), rs.getObject(i));
                        }
                        result.add(row);
                    }
                }
                return result;
            }
        }
    }
}

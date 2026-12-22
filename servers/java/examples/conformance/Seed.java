package koko.examples.conformance;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.stream.StreamSupport;
import static koko.examples.Http.JSON;

final class Seed {
    private static final Path DIR = Path.of("../../tests/conformance/seed");

    private static Object stored(JsonNode value, String type, boolean postgres) {
        if (value == null || value.isNull()) return null;
        return switch (type) {
            case "datetime" -> postgres ? LocalDateTime.parse(value.asText()) : value.asText().replace('T', ' ');
            case "date" -> postgres ? LocalDate.parse(value.asText()) : value.asText();
            case "boolean" -> postgres ? value.asBoolean() : (value.asBoolean() ? 1 : 0);
            default -> JSON.convertValue(value, Object.class);
        };
    }

    private static void insert(Connection db, boolean postgres, String table, JsonNode columns, JsonNode rows)
            throws SQLException {
        List<String> keys = StreamSupport.stream(((Iterable<String>) columns::fieldNames).spliterator(), false).toList();
        String sql = "INSERT INTO " + table + " (" + String.join(",", keys) + ") VALUES ("
                + String.join(",", Collections.nCopies(keys.size(), "?")) + ")";
        try (var statement = db.prepareStatement(sql)) {
            for (var row : rows) {
                int i = 1;
                for (String key : keys) {
                    statement.setObject(i++, stored(row.get(key), columns.get(key).get("type").asText(), postgres));
                }
                statement.addBatch();
            }
            statement.executeBatch();
        }
    }

    static void load(Connection db, boolean postgres) throws IOException, SQLException {
        String dialect = postgres ? "postgres" : "sqlite";
        String ddl = Files.readString(DIR.resolve("schema." + dialect + ".sql")).replaceAll("(?m)^\\s*--.*$", "");
        // PostgreSQL은 연결이 끊기면 시험 자료가 사라져야 하며 같은 DB의 기존 표를 건드리면 안 된다.
        if (postgres) ddl = ddl.replace("CREATE TABLE ", "CREATE TEMP TABLE ");
        try (var statement = db.createStatement()) {
            for (String part : ddl.split(";")) if (!part.isBlank()) statement.execute(part);
        }
        var tables = JSON.readTree(DIR.resolve("tables.json").toFile()).get("tables");
        var rows = JSON.readTree(DIR.resolve("rows.json").toFile());
        var names = rows.fieldNames();
        while (names.hasNext()) {
            String table = names.next();
            if (tables.has(table)) insert(db, postgres, table, tables.get(table).get("columns"), rows.get(table));
        }
    }
}

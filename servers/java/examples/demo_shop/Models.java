package examples.demo_shop;

import java.util.List;
import java.util.Map;
import io.kokotable.server.Table;

final class Models {
    record Column(String name, String type, String reference) {
        Column(String name, String type) {
            this(name, type, null);
        }

        String diagram() {
            String kind = switch (type) {
                case "integer" -> "int";
                case "boolean" -> "bool";
                case "datetime" -> "datetime";
                default -> "string";
            };
            String suffix = switch (name) {
                case "idx" -> " PK";
                case "order_no" -> " UK";
                case "memo" -> " \"nullable\"";
                default -> reference == null ? "" : " FK";
            };
            return "        " + kind + " " + name + suffix;
        }
    }

    static final Map<String, List<Column>> COLUMNS = Map.of(
            "customers", List.of(
                    new Column("idx", "integer"), new Column("name", "text"),
                    new Column("grade", "enum"), new Column("region", "text"), new Column("city", "text"),
                    new Column("created_at", "datetime")),
            "orders", List.of(
                    new Column("idx", "integer"), new Column("order_no", "text"),
                    new Column("customer_idx", "integer", "customers"), new Column("status", "enum"),
                    new Column("channel", "enum"), new Column("ordered_at", "datetime"),
                    new Column("amount", "integer"), new Column("quantity", "integer"),
                    new Column("memo", "text"), new Column("paid", "boolean")),
            "order_items", List.of(
                    new Column("idx", "integer"), new Column("order_idx", "integer", "orders"),
                    new Column("product_idx", "integer", "products"), new Column("quantity", "integer"),
                    new Column("unit_price", "integer")),
            "products", List.of(
                    new Column("idx", "integer"), new Column("name", "text"),
                    new Column("category", "text"), new Column("price", "integer")));

    static Table.Builder model(String name, String... hidden) {
        var builder = Table.builder(name);
        for (var column : COLUMNS.get(name)) {
            if (List.of(hidden).contains(column.name())) builder.hidden(column.name(), column.type());
            else builder.column(column.name(), column.type());
        }
        return builder;
    }
}

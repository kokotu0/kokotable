package examples.conformance;

import java.util.Map;
import io.kokotable.server.Table;
import examples.P90;

final class Tables {
    static Map<String, Table> define() {
        var customers = Table.builder("customers")
                .column("idx", "integer").column("name", "text")
                .column("grade", "enum").column("region", "text")
                .globalSearch("name", "grade", "region").build();
        var items = Table.builder("order_items")
                .column("idx", "integer").column("order_idx", "integer").column("sku", "text")
                .column("unit_price", "integer").column("qty", "integer")
                .hidden("deleted", "boolean").softDelete("deleted")
                .computed("line_total", "integer", "unit_price * qty")
                .globalSearch("sku").build();
        var orders = Table.builder("orders")
                .column("idx", "integer").column("order_no", "text")
                .column("name", "text").column("status", "enum")
                .column("amount", "integer").column("rate", "number")
                .column("region", "text").column("memo", "text").column("paid", "boolean")
                .column("created_at", "datetime").column("due_date", "date")
                .column("planned_process_date", "datetime")
                .hidden("customer_idx", "integer").hidden("secret", "text")
                .hidden("deleted", "boolean").softDelete("deleted")
                .relation("customer", false, customers, "customer_idx", "idx", "idx", "name", "grade", "region")
                .relation("items", true, items, "idx", "order_idx", "idx", "sku", "unit_price", "qty")
                .aggregation("p90", P90::applies, P90::compute)
                .globalSearch("order_no", "name", "status", "region", "memo", "customer.name").build();
        var parity = Table.builder("parity_rows")
                .column("idx", "integer").column("name", "text").column("amount", "integer")
                .globalSearch("name").build();
        var percentile = Table.builder("percentile_rows")
                .column("idx", "integer").column("name", "text").column("amount", "integer")
                .aggregation("p90", P90::applies, P90::compute).globalSearch("name").build();
        var stage = Table.builder("stage_rows")
                .column("idx", "integer").column("name", "text").column("region", "text")
                .column("score", "integer").column("amount", "number")
                .globalSearch("name", "region").build();
        var period = Table.builder("period_rows")
                .column("idx", "integer").column("name", "text").column("created_at", "datetime")
                .globalSearch("name").build();
        var parts = Table.builder("shipment_parts")
                .column("idx", "integer").column("line_idx", "integer").column("part", "text").column("qty", "integer")
                .hidden("deleted", "boolean").softDelete("deleted").globalSearch("part").build();
        var lines = Table.builder("shipment_lines")
                .column("idx", "integer").column("shipment_idx", "integer").column("product", "text").column("qty", "integer")
                .hidden("deleted", "boolean").softDelete("deleted")
                .relation("parts", true, parts, "idx", "line_idx", "idx", "part", "qty")
                .globalSearch("product").build();
        var shipments = Table.builder("shipments")
                .column("idx", "integer").column("no", "text").column("status", "enum").column("amount", "integer")
                .hidden("customer_idx", "integer")
                .relation("customer", false, customers, "customer_idx", "idx", "idx", "name", "grade", "region")
                .relation("lines", true, lines, "idx", "shipment_idx", "idx", "product", "qty")
                .globalSearch("no", "status").build();
        return Map.of("customers", customers, "order_items", items, "orders", orders,
                "parity_rows", parity, "percentile_rows", percentile, "stage_rows", stage,
                "period_rows", period, "shipments", shipments, "shipment_lines", lines, "shipment_parts", parts);
    }
}

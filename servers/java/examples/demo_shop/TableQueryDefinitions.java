package examples.demo_shop;

import java.util.Map;
import io.kokotable.server.Table;
import examples.P90;
import static examples.demo_shop.Models.model;

public final class TableQueryDefinitions {
    public static Map<String, Table> define() {
        var customers = model("customers").globalSearch("name", "region").build();
        var products = model("products").globalSearch("name", "category").build();
        var items = model("order_items")
                .computed("line_total", "integer", "unit_price * quantity")
                .relation("product", false, products, "product_idx", "idx", "idx", "name", "category")
                .globalSearch("product.name", "product.category").build();
        var orders = model("orders", "customer_idx")
                .aggregation("p90", P90::applies, P90::compute)
                .relation("customer", false, customers, "customer_idx", "idx", "idx", "name", "grade", "region", "city")
                .relation("items", true, items, "idx", "order_idx", "idx", "product_idx",
                        "product", "quantity", "unit_price")
                .globalSearch("order_no", "memo", "customer.name", "items.product.name", "status", "channel").build();
        return Map.of("customers", customers, "products", products, "order_items", items, "orders", orders);
    }
}

use koko_table_server::ColumnType::{Boolean, DateTime, Integer, Text};
use koko_table_server::Table;

pub fn customers() -> Table {
    Table::new("customers")
        .column("idx", Integer)
        .column("name", Text)
        .enum_column("grade", ["VIP", "GOLD", "NORMAL"])
        .column("region", Text)
        .column("city", Text)
        .column("created_at", DateTime)
}

pub fn products() -> Table {
    Table::new("products").column("idx", Integer).column("name", Text).column("category", Text).column("price", Integer)
}

pub fn orders() -> Table {
    Table::new("orders")
        .column("idx", Integer)
        .column("order_no", Text)
        .hidden_column("customer_idx", Integer)
        .enum_column("status", ["대기", "진행", "완료", "취소"])
        .enum_column("channel", ["온라인", "매장", "전화"])
        .column("ordered_at", DateTime)
        .column("amount", Integer)
        .column("quantity", Integer)
        .column("memo", Text)
        .column("paid", Boolean)
}

pub fn order_items() -> Table {
    Table::new("order_items")
        .column("idx", Integer)
        .column("order_idx", Integer)
        .column("product_idx", Integer)
        .column("quantity", Integer)
        .column("unit_price", Integer)
}

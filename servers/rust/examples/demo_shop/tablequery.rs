use koko_table_server::ColumnType::{Enum, Integer, Text};
use koko_table_server::{PAGE_SIZE_ALL, Relation, Table, TableLimits, TableQueryOptions};

use super::models;

#[path = "../p90.rs"]
mod percentile;

// SQLAlchemy 는 ordered_at · created_at 의 소수 초가 0이어도 .000000 을 저장한다.
pub const OPTIONS: TableQueryOptions = TableQueryOptions { sqlite_datetime_micros: true };

fn product(path: &str) -> Relation {
    Relation::many_to_one(path, "products", "product_idx", "idx")
        .column("idx", Integer)
        .column("name", Text)
        .column("category", Text)
}

fn orders() -> Table {
    models::orders()
        .aggregation("p90", koko_table_server::ColumnType::is_numeric, percentile::p90)
        .relation(
            Relation::many_to_one("customer", "customers", "customer_idx", "idx")
                .column("idx", Integer)
                .column("name", Text)
                .column("grade", Enum)
                .column("region", Text)
                .column("city", Text),
        )
        .relation(
            Relation::one_to_many("items", "order_items", "idx", "order_idx")
                .column("idx", Integer)
                .column("product_idx", Integer)
                .column("quantity", Integer)
                .column("unit_price", Integer),
        )
        .relation(product("items.product"))
        .global_search(["order_no", "memo", "customer.name", "items.product.name", "status", "channel"])
}

fn order_items() -> Table {
    models::order_items()
        .relation(product("product"))
        .computed("line_total", Integer, "unit_price * quantity")
        .global_search(["product.name", "product.category"])
}

pub fn tables() -> [Table; 4] {
    let limits = TableLimits { max_page_size: Some(PAGE_SIZE_ALL), ..Default::default() };
    [
        orders(),
        order_items(),
        models::customers().global_search(["name", "region"]),
        models::products().global_search(["name", "category"]),
    ]
    .map(|table| table.limits(limits))
}

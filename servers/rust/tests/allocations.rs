//! 읽은 값을 답으로 옮길 때 다시 복사하지 않는지 — 큰 글자를 담는 할당을 센다. 세는 할당기가 프로세스에 하나라 파일을 따로 둔다.

use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};

use koko_table_server::{ColumnType, Db, Relation, Table, TableRequest, run_table_request};

const BIG: usize = 1 << 20;
static BIG_ALLOCATIONS: AtomicUsize = AtomicUsize::new(0);

struct Counting;

// SAFETY: 세기만 하고 그대로 System 에 넘긴다
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        if layout.size() >= BIG {
            BIG_ALLOCATIONS.fetch_add(1, Relaxed);
        }
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        unsafe { System.dealloc(ptr, layout) }
    }
}

#[global_allocator]
static ALLOCATOR: Counting = Counting;

#[tokio::test]
async fn every_value_is_copied_out_of_the_database_once() {
    let db = Db::connect("sqlite::memory:").await.unwrap();
    for sql in [
        "CREATE TABLE owners (idx INTEGER PRIMARY KEY, name TEXT)",
        "CREATE TABLE notes (idx INTEGER PRIMARY KEY, owner_idx INTEGER, body TEXT)",
        "CREATE TABLE lines (idx INTEGER PRIMARY KEY, note_idx INTEGER, body TEXT)",
        "INSERT INTO owners VALUES (1, printf('%.*c', 1048576, 'o'))",
        "INSERT INTO notes VALUES (1, 1, printf('%.*c', 1048576, 'n'))",
        "INSERT INTO lines VALUES (1, 1, printf('%.*c', 1048576, 'l'))",
        "CREATE TABLE visits (idx INTEGER PRIMARY KEY, room INTEGER)",
        "CREATE TABLE beds (idx INTEGER PRIMARY KEY, room INTEGER, body TEXT)",
        "INSERT INTO visits VALUES (1, 7), (2, 7), (3, 8), (4, NULL)",
        "INSERT INTO beds VALUES (1, 7, printf('%.*c', 1048576, 'b')), (2, 8, printf('%.*c', 1048576, 'b'))",
    ] {
        db.execute(sql).await.unwrap();
    }
    let table = Table::new("notes")
        .column("idx", ColumnType::Integer)
        .hidden_column("owner_idx", ColumnType::Integer)
        .column("body", ColumnType::Text)
        .relation(Relation::many_to_one("owner", "owners", "owner_idx", "idx").column("name", ColumnType::Text))
        .relation(Relation::one_to_many("lines", "lines", "idx", "note_idx").column("body", ColumnType::Text));

    BIG_ALLOCATIONS.store(0, Relaxed);
    let response = run_table_request(&db, &table, &TableRequest::default()).await.unwrap();
    // 행 · N:1 · 1:N 의 글자 하나씩
    assert_eq!(BIG_ALLOCATIONS.load(Relaxed), 3);
    let row = &response.data[0];
    for text in [&row["body"], &row["owner"]["name"], &row["lines"][0]["body"]] {
        assert_eq!(text.as_str().unwrap().len(), BIG);
    }

    // 키가 같은 부모가 있으면 그 자식만, 마지막 부모를 뺀 수만큼 복사한다 — 다른 키와 빈 키는 옮긴다
    let visits = Table::new("visits")
        .column("idx", ColumnType::Integer)
        .column("room", ColumnType::Integer)
        .relation(Relation::one_to_many("beds", "beds", "room", "room").column("body", ColumnType::Text));
    BIG_ALLOCATIONS.store(0, Relaxed);
    run_table_request(&db, &visits, &TableRequest::default()).await.unwrap();
    assert_eq!(BIG_ALLOCATIONS.load(Relaxed), 2 + 1);
}

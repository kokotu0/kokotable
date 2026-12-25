-- 공통 시험 묶음의 씨앗 테이블 (SQLite). 행은 rows.json 에 있고 넣는 꼴은 tests/conformance/README.md '씨앗' 을 따른다.
-- 시각은 TEXT 'YYYY-MM-DD HH:MM:SS'(시간대 없음), 날짜는 TEXT 'YYYY-MM-DD', 참 · 거짓은 INTEGER 1 · 0 —
-- 백엔드마다 같은 바이트로 넣어야 SQLite 의 글자 비교가 같은 답을 낸다.
-- 정규식 함수 regexp_replace(text, pattern, replacement, flags) 는 SQLite 에 없어 백엔드가 연결마다 등록한다(README).

CREATE TABLE customers (
  idx INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  grade TEXT NOT NULL CHECK (grade IN ('VIP', 'GOLD', 'NORMAL')),
  region TEXT
);

CREATE TABLE orders (
  idx INTEGER PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  name TEXT,
  status TEXT NOT NULL CHECK (status IN ('대기', '진행', '완료', '취소')),
  amount INTEGER,
  rate REAL,
  region TEXT,
  memo TEXT,
  paid INTEGER CHECK (paid IN (0, 1)),
  created_at TEXT NOT NULL,
  due_date TEXT,
  planned_process_date TEXT,
  customer_idx INTEGER NOT NULL REFERENCES customers (idx),
  secret TEXT NOT NULL,
  deleted INTEGER DEFAULT 0 CHECK (deleted IN (0, 1))
);

CREATE TABLE order_items (
  idx INTEGER PRIMARY KEY,
  order_idx INTEGER NOT NULL REFERENCES orders (idx),
  sku TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  deleted INTEGER DEFAULT 0 CHECK (deleted IN (0, 1))
);

CREATE TABLE parity_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT,
  amount INTEGER
);

CREATE TABLE stage_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT,
  score INTEGER,
  amount REAL
);

CREATE TABLE percentile_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  amount INTEGER
);

CREATE TABLE period_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE shipments (
  idx INTEGER PRIMARY KEY,
  no TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('대기', '완료')),
  amount INTEGER NOT NULL,
  customer_idx INTEGER REFERENCES customers (idx)
);

CREATE TABLE shipment_lines (
  idx INTEGER PRIMARY KEY,
  shipment_idx INTEGER NOT NULL REFERENCES shipments (idx),
  product TEXT NOT NULL,
  qty INTEGER NOT NULL,
  deleted INTEGER DEFAULT 0 CHECK (deleted IN (0, 1))
);

CREATE TABLE shipment_parts (
  idx INTEGER PRIMARY KEY,
  line_idx INTEGER NOT NULL REFERENCES shipment_lines (idx),
  part TEXT NOT NULL,
  qty INTEGER NOT NULL,
  deleted INTEGER DEFAULT 0 CHECK (deleted IN (0, 1))
);

-- 공통 시험 묶음의 씨앗 테이블 (PostgreSQL). schema.sqlite.sql 과 같은 테이블 · 같은 열이다.
-- 글자 열은 COLLATE "C" 로 못 박는다 — DB 를 만든 로캘에 따라 정렬 · 그룹 순서가 바뀌지 않게(SQLite 의 BINARY 와 같은 코드 포인트 순서).
-- 시각은 시간대 없는 timestamp 다: 씨앗의 벽시계 값(Asia/Seoul)을 그대로 넣고 꺼낸다.

CREATE TABLE customers (
  idx INTEGER PRIMARY KEY,
  name TEXT COLLATE "C" NOT NULL,
  grade TEXT COLLATE "C" NOT NULL CHECK (grade IN ('VIP', 'GOLD', 'NORMAL')),
  region TEXT COLLATE "C"
);

CREATE TABLE orders (
  idx INTEGER PRIMARY KEY,
  order_no TEXT COLLATE "C" NOT NULL UNIQUE,
  name TEXT COLLATE "C",
  status TEXT COLLATE "C" NOT NULL CHECK (status IN ('대기', '진행', '완료', '취소')),
  amount INTEGER,
  rate DOUBLE PRECISION,
  region TEXT COLLATE "C",
  memo TEXT COLLATE "C",
  paid BOOLEAN,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
  due_date DATE,
  planned_process_date TIMESTAMP WITHOUT TIME ZONE,
  customer_idx INTEGER NOT NULL REFERENCES customers (idx),
  secret TEXT COLLATE "C" NOT NULL,
  deleted BOOLEAN DEFAULT FALSE
);

CREATE TABLE order_items (
  idx INTEGER PRIMARY KEY,
  order_idx INTEGER NOT NULL REFERENCES orders (idx),
  sku TEXT COLLATE "C" NOT NULL,
  unit_price INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  deleted BOOLEAN DEFAULT FALSE
);

CREATE TABLE parity_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT COLLATE "C",
  amount INTEGER
);

CREATE TABLE stage_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT COLLATE "C" NOT NULL,
  region TEXT COLLATE "C",
  score INTEGER,
  amount DOUBLE PRECISION
);

CREATE TABLE percentile_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  amount INTEGER
);

CREATE TABLE period_rows (
  idx INTEGER PRIMARY KEY,
  name TEXT COLLATE "C" NOT NULL,
  created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL
);

CREATE TABLE shipments (
  idx INTEGER PRIMARY KEY,
  no TEXT COLLATE "C" NOT NULL,
  status TEXT COLLATE "C" NOT NULL CHECK (status IN ('대기', '완료')),
  amount INTEGER NOT NULL,
  customer_idx INTEGER REFERENCES customers (idx)
);

CREATE TABLE shipment_lines (
  idx INTEGER PRIMARY KEY,
  shipment_idx INTEGER NOT NULL REFERENCES shipments (idx),
  product TEXT COLLATE "C" NOT NULL,
  qty INTEGER NOT NULL,
  deleted BOOLEAN DEFAULT FALSE
);

CREATE TABLE shipment_parts (
  idx INTEGER PRIMARY KEY,
  line_idx INTEGER NOT NULL REFERENCES shipment_lines (idx),
  part TEXT COLLATE "C" NOT NULL,
  qty INTEGER NOT NULL,
  deleted BOOLEAN DEFAULT FALSE
);

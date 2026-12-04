CREATE TABLE orders (
  request_id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  order_date TEXT NOT NULL,
  customer TEXT NOT NULL,
  phone TEXT NOT NULL,
  note TEXT NOT NULL,
  lines TEXT NOT NULL,
  total INTEGER NOT NULL
);

CREATE INDEX orders_by_date ON orders(order_date, created_at);

CREATE TABLE daily_messages (
  order_date TEXT NOT NULL,
  part INTEGER NOT NULL,
  body TEXT NOT NULL,
  sent_at TEXT,
  lease TEXT,
  leased_until TEXT,
  PRIMARY KEY (order_date, part)
);

-- Meja Kerja Toko Mantap: initial schema

CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Lainnya',
  due TEXT,                       -- YYYY-MM-DD or NULL
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_todos_done_due ON todos (done, due);

-- Custom task categories (the built-in ones live in code)
CREATE TABLE IF NOT EXISTS categories (
  name TEXT PRIMARY KEY COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Small key/value settings: jam masuk, batas setengah hari, QR number, etc.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- One row per weekly attendance file that was loaded
CREATE TABLE IF NOT EXISTS recaps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  source TEXT NOT NULL,
  records TEXT NOT NULL,          -- JSON: [[name, "YYYY-MM-DD", ["HH:MM", ...]], ...]
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_recaps_period ON recaps (period_end DESC);

-- Manual day values set by clicking a cell (1, 0.5 or 0)
CREATE TABLE IF NOT EXISTS overrides (
  person_key TEXT NOT NULL,
  date TEXT NOT NULL,
  value REAL NOT NULL,
  PRIMARY KEY (person_key, date)
);

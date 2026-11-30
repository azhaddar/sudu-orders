import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// The service validates input before it gets here. The CHECK rules are a
// backup so a bad row can't be saved even if that validation has a bug.
// IF NOT EXISTS makes this safe to run every time the server starts.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS orders (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    product_name TEXT    NOT NULL,
    quantity     INTEGER NOT NULL CHECK (quantity > 0),
    status       TEXT    NOT NULL DEFAULT 'Pending'
                 CHECK (status IN ('Pending', 'In Progress', 'Completed')),
    due_date     TEXT    NOT NULL,  -- date only, in Malaysia time (2026-12-04)
    created_at   TEXT    NOT NULL,  -- full timestamp in UTC
    updated_at   TEXT    NOT NULL
  );

  -- The main screen asks for "orders with this status, earliest due first".
  -- This index is stored in that same order, so SQLite can read the rows
  -- straight from it instead of scanning and sorting the whole table.
  CREATE INDEX IF NOT EXISTS idx_orders_status_due ON orders (status, due_date);

  -- The "All" tab has no status filter, so the index above can't help it
  -- (it starts with status). This one lets the All tab read orders already
  -- sorted by due date instead of sorting the whole table on every request.
  CREATE INDEX IF NOT EXISTS idx_orders_due ON orders (due_date);
`;

// The server and the seed script both open this file by default.
export const DB_PATH = process.env.DB_PATH ?? './data/orders.db';

// Pass ':memory:' to get a database that only lives in RAM.
// Tests use it so they never touch the real data file.
export function openDb(path) {
  const inMemory = path === ':memory:';

  // SQLite can create the file but not the folder it sits in.
  if (!inMemory) mkdirSync(dirname(path), { recursive: true });

  const db = new DatabaseSync(path);

  // WAL mode lets people keep reading the list while an order is being saved.
  // An in-memory database can't use WAL, so only check it for a real file.
  // Fail at startup rather than run without it and be slow for no clear reason.
  const { journal_mode } = db.prepare('PRAGMA journal_mode = WAL').get();
  if (!inMemory && journal_mode !== 'wal') {
    throw new Error(`Could not enable WAL mode (got "${journal_mode}")`);
  }

  // If two saves happen at the same moment, the second one waits up to
  // 5 seconds for its turn instead of failing straight away.
  db.exec('PRAGMA busy_timeout = 5000');

  db.exec(SCHEMA);
  return db;
}

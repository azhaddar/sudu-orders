import { openDb, DB_PATH } from './db.js';
import { createApp } from './app.js';
import { makeOrderRepo } from './repos/orderRepo.js';
import { seedOrders } from '../seed.js';

const port = Number(process.env.PORT ?? 3000);
const db = openDb(DB_PATH);

// The free hosting plan wipes the database file on every restart. Refill it
// with the demo orders so the live demo never opens on an empty table.
if (process.env.NODE_ENV === 'production' && makeOrderRepo(db).count({}) === 0) {
  console.log(`Empty database: added ${seedOrders(db)} demo orders.`);
}

const server = createApp({ db }).listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

// Hosting platforms send SIGTERM before stopping or replacing the server,
// and Ctrl+C sends SIGINT. Stop taking new requests, let the ones already
// running finish, then close the database cleanly.
function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

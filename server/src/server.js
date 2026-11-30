import { openDb } from './db.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const db = openDb(process.env.DB_PATH ?? './data/orders.db');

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

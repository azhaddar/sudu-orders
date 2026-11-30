import { openDb, DB_PATH } from './db.js';
import { createApp } from './app.js';
import { makeOrderRepo } from './repos/orderRepo.js';
import { seedOrders } from '../seed.js';

const port = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Login settings. Locally there are fixed defaults so the app works straight
// after cloning (they are listed in the README). In production the secret
// and password must come from the environment: refuse to start rather than
// run a public server with a password everyone can read on GitHub.
const auth = {
  secret: process.env.JWT_SECRET ?? (isProduction ? undefined : 'local-development-secret-not-for-production'),
  username: process.env.AUTH_USERNAME ?? 'planner',
  password: process.env.AUTH_PASSWORD ?? (isProduction ? undefined : 'sudu-demo'),
};
if (!auth.secret || !auth.password) {
  console.error('JWT_SECRET and AUTH_PASSWORD must be set when NODE_ENV=production.');
  process.exit(1);
}

const db = openDb(DB_PATH);

// The free hosting plan wipes the database file on every restart. Refill it
// with the demo orders so the live demo never opens on an empty table.
if (isProduction && makeOrderRepo(db).count({}) === 0) {
  console.log(`Empty database: added ${seedOrders(db)} demo orders.`);
}

const server = createApp({ db, auth }).listen(port, () => {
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

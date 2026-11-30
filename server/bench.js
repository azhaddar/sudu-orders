import { mkdtempSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { openDb } from './src/db.js';
import { createApp } from './src/app.js';
import { seedOrders } from './seed.js';

// Measures how fast the list endpoint answers with 10,000 orders in the
// database, so the README can quote real numbers instead of guesses.
// It uses its own temporary database and never touches data/orders.db.

const ORDERS = 10_000;
const REQUESTS = 1_000;
const WARM_UP = 50;

// Each one is a screen a user can actually reach. The deep page and the
// search are here on purpose: they are the known slow spots, and the
// numbers show how slow.
const SCENARIOS = [
  ['Pending tab, page 1', '?status=Pending'],
  ['All tab, page 1', ''],
  ['All tab, offset 9,000', '?offset=9000'],
  ['Sorted by quantity', '?sort=quantity&order=desc'],
  ['Sorted by priority', '?sort=priority&order=desc'],
  ['Search "carton"', '?q=carton'],
];

const dir = mkdtempSync(join(tmpdir(), 'sudu-bench-'));
const db = openDb(join(dir, 'orders.db'));
seedOrders(db, { count: ORDERS });

// Port 0 asks the system for any free port, so this can run while
// `npm run dev` is using 3000.
const auth = { secret: 'bench-secret', username: 'planner', password: 'bench-pass' };
const server = createApp({ db, auth }).listen(0);
await once(server, 'listening');
const origin = `http://localhost:${server.address().port}`;
const base = `${origin}/api/orders`;

// Log in once, like a planner starting a shift; every timed request then
// carries the token, so the token check is part of what is measured.
const login = await fetch(`${origin}/api/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: auth.username, password: auth.password }),
});
const { token } = await login.json();
const headers = { Authorization: `Bearer ${token}` };

async function timeOne(url) {
  const start = performance.now();
  const res = await fetch(url, { headers });
  await res.json();
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return performance.now() - start;
}

console.log(`${ORDERS.toLocaleString()} orders, ${REQUESTS.toLocaleString()} requests per row, one at a time, 20 orders per page`);
console.log(`${cpus()[0].model.trim()} · Node ${process.version} · ${new Date().toISOString().slice(0, 10)}\n`);
console.log('Screen'.padEnd(26), 'p50 (ms)'.padStart(9), 'p95 (ms)'.padStart(9));

try {
  for (const [label, query] of SCENARIOS) {
    // The first requests are slower while Node and SQLite warm their
    // caches; leave them out so the numbers show steady use.
    for (let i = 0; i < WARM_UP; i++) await timeOne(base + query);

    const times = [];
    for (let i = 0; i < REQUESTS; i++) times.push(await timeOne(base + query));
    times.sort((a, b) => a - b);
    // p50: half the requests were faster than this. p95: all but the
    // slowest 5% were faster than this.
    const p50 = times[Math.floor(REQUESTS * 0.5)];
    const p95 = times[Math.floor(REQUESTS * 0.95)];
    console.log(label.padEnd(26), p50.toFixed(2).padStart(9), p95.toFixed(2).padStart(9));
  }
} finally {
  server.close();
  db.close();
  rmSync(dir, { recursive: true, force: true });
}

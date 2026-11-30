import { parseArgs } from 'node:util';
import { openDb, DB_PATH } from './src/db.js';
import { makeOrderRepo } from './src/repos/orderRepo.js';
import { todayIn, STATUSES, DEFAULT_TIME_ZONE } from './src/services/orderService.js';

// Demo data for a small Malaysian packaging manufacturer. Product names use
// SKU codes the way SuDu's own demo does. Due dates are counted in days from
// today, so the demo always has one overdue order and a busy week ahead,
// whatever day it is run.
// [product name, quantity, due in N days, status]
const DEMO_ORDERS = [
  ['PKG-C1208 Corrugated Carton 12x10x8', 5000, 4, 'In Progress'],
  ['LBL-T200 Thermal Shipping Label 100x150', 20000, 2, 'Pending'],
  ['PKG-S450 Shrink Wrap Roll 450mm', 300, 1, 'In Progress'],
  ['PKG-C1612 Corrugated Carton 16x12x12', 3000, -2, 'In Progress'],
  ['PKG-B0610 Bubble Mailer 6x10', 8000, 6, 'Pending'],
  ['TAP-B48 BOPP Packing Tape 48mm Brown', 2400, 3, 'Pending'],
  ['TAP-F48 Fragile Printed Tape 48mm', 1200, -5, 'Completed'],
  ['PKG-P120 Kraft Paper Bag 12x10', 10000, 12, 'Pending'],
  ['LBL-B050 Barcode Label 50x25', 15000, 0, 'In Progress'],
  ['PKG-SF500 Stretch Film 500mm x 300m', 400, -1, 'Completed'],
  ['PKG-E030 Pulp Egg Tray 30-cell', 12000, 20, 'Pending'],
  ['PKG-D300 Die-cut Mailer Box 300x200x80', 2000, 9, 'Pending'],
  ['PKG-AP200 Air Pillow Film Roll 200mm', 500, -3, 'Completed'],
  ['PKG-HC500 Honeycomb Paper Wrap 500mm', 800, 14, 'Pending'],
  ['PKG-K750 Kraft Food Container 750ml', 6000, 5, 'Completed'],
];

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// For load testing: reuses the demo product names with random quantities,
// due dates (30 days ago to 60 days ahead) and statuses.
function randomOrders(count) {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  return Array.from({ length: count }, () => [
    pick(DEMO_ORDERS)[0],
    100 * (1 + Math.floor(Math.random() * 200)),
    Math.floor(Math.random() * 90) - 30,
    pick(STATUSES),
  ]);
}

export function seedOrders(db, { count, now = new Date() } = {}) {
  const repo = makeOrderRepo(db);
  const today = todayIn(process.env.BUSINESS_TZ ?? DEFAULT_TIME_ZONE, now);
  const stamp = now.toISOString();
  const orders = count ? randomOrders(count) : DEMO_ORDERS;

  // One transaction for all rows: either every order is saved or none are.
  // It is also much faster, because SQLite writes to disk once at COMMIT
  // instead of once per row.
  db.exec('BEGIN');
  try {
    for (const [productName, quantity, dueInDays, status] of orders) {
      const { id } = repo.insert({ productName, quantity, dueDate: addDays(today, dueInDays), now: stamp });
      // New orders always start as Pending, so move the others on.
      // This skips the service's step-by-step rules on purpose, since
      // it is setting up history rather than acting as a user.
      if (status !== 'Pending') {
        repo.updateStatus(id, { from: 'Pending', to: status, now: stamp });
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return orders.length;
}

// Runs only when called as a script (npm run seed), not when server.js
// imports seedOrders.
if (import.meta.main) {
  const { values } = parseArgs({ options: { count: { type: 'string' } } });
  const count = values.count === undefined ? undefined : Number(values.count);
  if (count !== undefined && !(Number.isInteger(count) && count > 0)) {
    console.error('--count must be a whole number above 0');
    process.exit(1);
  }

  const db = openDb(DB_PATH);
  // Start from a clean table so order IDs begin at 1 again.
  db.exec("DELETE FROM orders; DELETE FROM sqlite_sequence WHERE name = 'orders';");
  const total = seedOrders(db, { count });
  db.close();
  console.log(`Replaced all orders in ${DB_PATH} with ${total} ${count ? 'random' : 'demo'} orders.`);
}

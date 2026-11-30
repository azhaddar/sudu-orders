import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { makeOrderRepo } from '../src/repos/orderRepo.js';
import { seedOrders } from '../seed.js';

// These tests send real HTTP requests through the whole stack
// (controller -> service -> repository -> SQLite). supertest calls the app
// directly, so no port is opened. Each test gets a fresh in-memory database.

// Frozen at 07:00 on Tue 1 Dec in Kuala Lumpur, which is still 30 Nov in UTC.
const NOW = new Date('2026-11-30T23:00:00Z');

let db;
let app;

beforeEach(() => {
  db = openDb(':memory:');
  app = createApp({ db, now: () => NOW });
});

function addOrder(overrides = {}) {
  return request(app).post('/api/orders').send({
    productName: 'PKG-C1208 Corrugated Carton 12x10x8', quantity: 5000, dueDate: '2026-12-04', ...overrides,
  });
}

describe('POST /api/orders', () => {
  it('creates an order as Pending and returns 201', async () => {
    const res = await addOrder();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, status: 'Pending', quantity: 5000, dueDate: '2026-12-04' });
  });

  it('works out the priority from the Malaysian date and drops it once completed', async () => {
    // Due 4 Dec, today 1 Dec in KL: 3 days left (25) + 5,000 units (20) = 45.
    expect((await addOrder()).body.priority).toEqual({ score: 45, label: 'Medium', points: { dueDate: 25, quantity: 20 } });

    await request(app).patch('/api/orders/1').send({ status: 'In Progress' });
    const done = await request(app).patch('/api/orders/1').send({ status: 'Completed' });
    expect(done.body.priority).toBeNull();
  });

  it('returns 400 with a message per field', async () => {
    const res = await addOrder({ productName: '', quantity: '5', dueDate: '2026-02-30' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields).sort()).toEqual(['dueDate', 'productName', 'quantity']);
  });

  it('judges "the past" by Malaysia time, not the server clock', async () => {
    // 30 Nov is today in UTC but already yesterday in KL.
    expect((await addOrder({ dueDate: '2026-11-30' })).status).toBe(400);
    expect((await addOrder({ dueDate: '2026-12-01' })).status).toBe(201);
  });

  it('returns 400 for broken JSON and 413 for a body over 10 KB', async () => {
    const broken = await request(app).post('/api/orders').set('Content-Type', 'application/json').send('{"productName":');
    expect(broken.status).toBe(400);

    const huge = await addOrder({ productName: 'x'.repeat(20_000) });
    expect(huge.status).toBe(413);
    expect(huge.body).toEqual({ error: 'Request body is too large' });
  });
});

describe('GET /api/orders', () => {
  it('returns one page with the total', async () => {
    await addOrder();
    await addOrder({ productName: 'LBL-T200 Thermal Shipping Label 100x150' });
    const res = await request(app).get('/api/orders?limit=1');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 2, limit: 1, offset: 0 });
    expect(res.body.data).toHaveLength(1);
  });

  it('filters by status', async () => {
    await addOrder();
    await addOrder();
    await request(app).patch('/api/orders/2').send({ status: 'In Progress' });
    const res = await request(app).get('/api/orders?status=In%20Progress');
    expect(res.body.total).toBe(1);
    expect(res.body.data[0].id).toBe(2);
  });

  it('returns a count per status that follows the search but not the status filter', async () => {
    await addOrder({ productName: 'PKG-C1208 Corrugated Carton 12x10x8' });
    await addOrder({ productName: 'PKG-C1612 Corrugated Carton 16x12x12' });
    await addOrder({ productName: 'LBL-T200 Thermal Shipping Label 100x150' });
    await request(app).patch('/api/orders/2').send({ status: 'In Progress' });

    const res = await request(app).get('/api/orders?q=carton&status=Pending');
    expect(res.body.total).toBe(1);
    expect(res.body.counts).toEqual({ 'Pending': 1, 'In Progress': 1, 'Completed': 0 });
  });

  it('refuses a page size over 100', async () => {
    const res = await request(app).get('/api/orders?limit=5000');
    expect(res.status).toBe(400);
    expect(res.body.fields.limit).toBeDefined();
  });

  it('never repeats or skips an order between pages, even with equal due dates', async () => {
    for (let i = 0; i < 5; i++) await addOrder();
    const page1 = (await request(app).get('/api/orders?limit=3&offset=0')).body.data.map((o) => o.id);
    const page2 = (await request(app).get('/api/orders?limit=3&offset=3')).body.data.map((o) => o.id);
    expect([...page1, ...page2]).toEqual([1, 2, 3, 4, 5]);
  });

  it('sorts by a whitelisted column and rejects anything else', async () => {
    await addOrder({ quantity: 300 });
    await addOrder({ quantity: 20_000 });
    await addOrder({ quantity: 5000 });
    const res = await request(app).get('/api/orders?sort=quantity&order=desc');
    expect(res.body.data.map((o) => o.quantity)).toEqual([20_000, 5000, 300]);

    expect((await request(app).get('/api/orders?sort=password')).status).toBe(400);
  });

  it('sorts every page by priority, in the same order as the score shown on each order', async () => {
    // The database sorts with its own copy of the scorecard (SQL); the score
    // on each order comes from priority.js. If the two ever disagree, the
    // scores across pages stop being in order and this test fails.
    // 300 random orders cover every due-date and quantity band.
    seedOrders(db, { count: 300, now: NOW });
    const scores = [];
    for (let offset = 0; offset < 300; offset += 100) {
      const res = await request(app).get(`/api/orders?sort=priority&order=desc&limit=100&offset=${offset}`);
      scores.push(...res.body.data.map((o) => o.priority?.score ?? -1));
    }
    expect(scores).toHaveLength(300);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    // Completed orders (no score) come last.
    expect(scores.at(-1)).toBe(-1);
  });

  it('searches by SKU fragment, by #id, and together with the status filter', async () => {
    await addOrder({ productName: 'PKG-C1208 Corrugated Carton 12x10x8' });
    await addOrder({ productName: 'LBL-T200 Thermal Shipping Label 100x150' });
    await request(app).patch('/api/orders/2').send({ status: 'In Progress' });

    expect((await request(app).get('/api/orders?q=c1208')).body.data.map((o) => o.id)).toEqual([1]);
    expect((await request(app).get('/api/orders?q=%232')).body.data.map((o) => o.id)).toEqual([2]);
    expect((await request(app).get('/api/orders?q=label&status=Pending')).body.total).toBe(0);
  });

  it('treats % in a search as text, not as "match anything"', async () => {
    await addOrder({ productName: 'LBL-P050 Promo Sticker 50% Off' });
    await addOrder({ productName: 'PKG-S450 Shrink Wrap Roll 450mm' });
    const res = await request(app).get('/api/orders?q=%25');
    expect(res.body.data.map((o) => o.id)).toEqual([1]);
  });

  it('refuses a search longer than 50 characters', async () => {
    expect((await request(app).get(`/api/orders?q=${'x'.repeat(51)}`)).status).toBe(400);
  });
});

describe('PATCH /api/orders/:id', () => {
  it('moves Pending to In Progress', async () => {
    await addOrder();
    const res = await request(app).patch('/api/orders/1').send({ status: 'In Progress' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('In Progress');
  });

  it('returns 409 for a move the workflow does not allow', async () => {
    await addOrder();
    const res = await request(app).patch('/api/orders/1').send({ status: 'Completed' });
    expect(res.status).toBe(409);
  });

  it('returns 404 for a missing or non-numeric id, 400 for an unknown status', async () => {
    await addOrder();
    expect((await request(app).patch('/api/orders/99').send({ status: 'Pending' })).status).toBe(404);
    expect((await request(app).patch('/api/orders/0x1').send({ status: 'Pending' })).status).toBe(404);
    expect((await request(app).patch('/api/orders/1').send({ status: 'Shipped' })).status).toBe(400);
  });
});

describe('other routes and errors', () => {
  it('answers the health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('answers unknown API paths with JSON, not an HTML page', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });

  it('hides the details of unexpected errors from the client', async () => {
    // A database that fails on every query stands in for a real bug.
    const brokenDb = { prepare: () => { throw new Error('disk on fire'); } };
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(createApp({ db: brokenDb })).get('/api/orders');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Something went wrong' });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});

describe('index use', () => {
  // Captures the exact SQL the repository runs for a list request, then asks
  // SQLite how it would execute it. "TEMP B-TREE" in the plan would mean
  // SQLite has to sort all matching rows itself on every request.
  function planFor(options, params) {
    const statements = [];
    const spyDb = { prepare: (sql) => { statements.push(sql); return db.prepare(sql); } };
    makeOrderRepo(spyDb).list({ sort: 'dueDate', order: 'asc', limit: 20, offset: 0, ...options });
    return db.prepare(`EXPLAIN QUERY PLAN ${statements[0]}`).all(...params)
      .map((row) => row.detail).join(' | ');
  }

  it('serves a status tab from the (status, due_date) index without a separate sort', () => {
    const plan = planFor({ status: 'Pending' }, ['Pending', 20, 0]);
    expect(plan).toContain('USING INDEX idx_orders_status_due');
    expect(plan).not.toContain('TEMP B-TREE');
  });

  it('serves the All tab from the due_date index without a separate sort', () => {
    const plan = planFor({}, [20, 0]);
    expect(plan).toContain('USING INDEX idx_orders_due');
    expect(plan).not.toContain('TEMP B-TREE');
  });
});

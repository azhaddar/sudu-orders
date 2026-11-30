import { describe, it, expect } from 'vitest';
import {
  validateNewOrder, validateListQuery, makeOrderService, todayIn,
} from '../src/services/orderService.js';
import { priority } from '../src/priority.js';

// These tests check the business rules on their own: no database, no HTTP.
// Where the service needs a repository, a small fake object stands in for it.

const TODAY = '2026-12-01';
const valid = { productName: 'PKG-C1208 Corrugated Carton 12x10x8', quantity: 5000, dueDate: '2026-12-04' };

// Runs fn, which should throw, and hands back the error so the test can
// look at its status code and field messages.
function errorFrom(fn) {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('Expected an error but none was thrown');
}

describe('todayIn', () => {
  it('uses the factory calendar date, not UTC', () => {
    // 23:00 UTC on 30 Nov is already 07:00 on 1 Dec in Kuala Lumpur.
    expect(todayIn('Asia/Kuala_Lumpur', new Date('2026-11-30T23:00:00Z'))).toBe('2026-12-01');
  });
});

describe('validateNewOrder', () => {
  it('accepts a valid order and trims the product name', () => {
    expect(validateNewOrder({ ...valid, productName: '  PKG-S450 Shrink Wrap  ' }, TODAY))
      .toEqual({ ...valid, productName: 'PKG-S450 Shrink Wrap' });
  });

  it.each([0, -5, 2.5, 'abc', '5', null])('rejects quantity %j', (quantity) => {
    const err = errorFrom(() => validateNewOrder({ ...valid, quantity }, TODAY));
    expect(err.status).toBe(400);
    expect(err.fields.quantity).toBe('Must be a whole number above 0');
  });

  it('rejects quantity above 1,000,000', () => {
    const err = errorFrom(() => validateNewOrder({ ...valid, quantity: 1_000_001 }, TODAY));
    expect(err.fields.quantity).toBe('Must be 1,000,000 or less');
  });

  it.each(['2026-02-30', '2026-13-01', '04/12/2026', ''])('rejects due date %j', (dueDate) => {
    const err = errorFrom(() => validateNewOrder({ ...valid, dueDate }, TODAY));
    expect(err.fields.dueDate).toBe('Enter a real date (YYYY-MM-DD)');
  });

  it('rejects a due date before today but accepts today', () => {
    const err = errorFrom(() => validateNewOrder({ ...valid, dueDate: '2026-11-30' }, TODAY));
    expect(err.fields.dueDate).toBe("Can't be in the past");
    expect(validateNewOrder({ ...valid, dueDate: TODAY }, TODAY).dueDate).toBe(TODAY);
  });

  it('rejects a blank or too long product name', () => {
    expect(errorFrom(() => validateNewOrder({ ...valid, productName: '   ' }, TODAY)).fields.productName)
      .toBe('Enter a product name');
    expect(errorFrom(() => validateNewOrder({ ...valid, productName: 'x'.repeat(101) }, TODAY)).fields.productName)
      .toBe('Keep it to 100 characters or fewer');
  });

  it('reports every bad field at once, even with no body', () => {
    const err = errorFrom(() => validateNewOrder(undefined, TODAY));
    expect(Object.keys(err.fields).sort()).toEqual(['dueDate', 'productName', 'quantity']);
  });
});

describe('priority', () => {
  // Today is 1 Dec, so dueIn(3) means 4 Dec.
  const dueIn = (days) => new Date(Date.parse(TODAY) + days * 86_400_000).toISOString().slice(0, 10);
  const open = (days, quantity) => ({ status: 'Pending', dueDate: dueIn(days), quantity });

  it('adds due date points and quantity points, then picks the label', () => {
    expect(priority(open(-2, 3000), TODAY)).toEqual({ score: 80, label: 'High', points: { dueDate: 70, quantity: 10 } });
    expect(priority(open(3, 2400), TODAY)).toEqual({ score: 35, label: 'Medium', points: { dueDate: 25, quantity: 10 } });
    expect(priority(open(20, 12_000), TODAY)).toEqual({ score: 30, label: 'Medium', points: { dueDate: 0, quantity: 30 } });
    expect(priority(open(14, 800), TODAY)).toEqual({ score: 15, label: 'Low', points: { dueDate: 15, quantity: 0 } });
  });

  it('ranks a small order due tomorrow above a big one three weeks away', () => {
    expect(priority(open(1, 300), TODAY).score).toBeGreaterThan(priority(open(20, 12_000), TODAY).score);
  });

  it('changes band exactly at the edges', () => {
    expect(priority(open(0, 0), TODAY).points.dueDate).toBe(60);
    expect(priority(open(7, 0), TODAY).points.dueDate).toBe(25);
    expect(priority(open(8, 0), TODAY).points.dueDate).toBe(15);
    expect(priority(open(15, 0), TODAY).points.dueDate).toBe(0);
    expect(priority(open(30, 9_999), TODAY).points.quantity).toBe(20);
    expect(priority(open(30, 10_000), TODAY).points.quantity).toBe(30);
  });

  it('gives no priority to completed orders', () => {
    expect(priority({ ...open(-2, 20_000), status: 'Completed' }, TODAY)).toBeNull();
  });
});

describe('validateListQuery', () => {
  it('fills in defaults', () => {
    expect(validateListQuery({})).toEqual({
      status: undefined, q: undefined, sort: 'dueDate', order: 'asc', limit: 20, offset: 0,
    });
  });

  it('treats a blank search as no search', () => {
    expect(validateListQuery({ q: '   ' }).q).toBeUndefined();
  });

  it('rejects every bad option in one error', () => {
    const err = errorFrom(() => validateListQuery({
      status: 'Shipped', sort: 'password', order: 'up', limit: '5000', offset: '-1', q: 'x'.repeat(51),
    }));
    expect(err.status).toBe(400);
    expect(Object.keys(err.fields).sort()).toEqual(['limit', 'offset', 'order', 'q', 'sort', 'status']);
  });

  it('only accepts plain digits for limit and a single value per key', () => {
    const err = errorFrom(() => validateListQuery({ limit: '1e3', status: ['Pending', 'Completed'] }));
    expect(Object.keys(err.fields).sort()).toEqual(['limit', 'status']);
  });
});

describe('changeStatus', () => {
  // A fake repository holding one order. updateStatus behaves like the real
  // one: it only updates when the current status matches `from`.
  function serviceWith(status) {
    const order = { id: 1, status };
    const repo = {
      findById: (id) => (id === 1 ? { ...order } : undefined),
      updateStatus: (id, { from, to }) => {
        if (order.status !== from) return undefined;
        order.status = to;
        return { ...order };
      },
    };
    return { service: makeOrderService({ repo, now: () => new Date('2026-12-01T00:00:00Z') }), order };
  }

  it.each([
    ['Pending', 'In Progress'],
    ['In Progress', 'Pending'],
    ['In Progress', 'Completed'],
  ])('allows %s -> %s', (from, to) => {
    expect(serviceWith(from).service.changeStatus(1, to).status).toBe(to);
  });

  it.each([
    ['Pending', 'Completed'],
    ['Pending', 'Pending'],
    ['Completed', 'Pending'],
    ['Completed', 'In Progress'],
  ])('refuses %s -> %s with 409', (from, to) => {
    expect(errorFrom(() => serviceWith(from).service.changeStatus(1, to)).status).toBe(409);
  });

  it('returns 400 for an unknown status and 404 for a missing order', () => {
    const { service } = serviceWith('Pending');
    expect(errorFrom(() => service.changeStatus(1, 'Shipped')).status).toBe(400);
    expect(errorFrom(() => service.changeStatus(99, 'In Progress')).status).toBe(404);
    expect(errorFrom(() => service.changeStatus(NaN, 'In Progress')).status).toBe(404);
  });

  it('returns 409 when someone else changed the order after it was read', () => {
    // The read still sees Pending, but by the time we update, another
    // person's click has already moved it, so the update matches no row.
    const repo = {
      findById: () => ({ id: 1, status: 'Pending' }),
      updateStatus: () => undefined,
    };
    const err = errorFrom(() => makeOrderService({ repo }).changeStatus(1, 'In Progress'));
    expect(err.status).toBe(409);
    expect(err.message).toMatch(/changed by someone else/);
  });
});

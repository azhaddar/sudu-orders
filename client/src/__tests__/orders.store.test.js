import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { listOrders, updateOrderStatus } from '../api.js';
import { useOrdersStore } from '../stores/orders.js';

// Replace the real API with fakes, so these tests check only the store's
// own decisions: sort direction, stale answers, empty pages, errors.
vi.mock('../api.js', () => ({
  listOrders: vi.fn(),
  createOrder: vi.fn(),
  updateOrderStatus: vi.fn(),
}));

const COUNTS = { 'Pending': 1, 'In Progress': 0, 'Completed': 0 };
const page = (data, total = data.length) => ({ data, total, limit: 20, offset: 0, counts: COUNTS });

let store;

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
  store = useOrdersStore();
  listOrders.mockResolvedValue(page([]));
});

describe('orders store', () => {
  it('flips direction on the active column and starts a new column ascending', async () => {
    store.offset = 40;
    await store.setSort('dueDate');
    expect([store.sort, store.order, store.offset]).toEqual(['dueDate', 'desc', 0]);
    await store.setSort('quantity');
    expect([store.sort, store.order]).toEqual(['quantity', 'asc']);
    await store.setSort('quantity', 'desc');
    expect(store.order).toBe('desc');
  });

  it('starts the priority column with the most urgent orders first', async () => {
    await store.setSort('priority');
    expect([store.sort, store.order]).toEqual(['priority', 'desc']);
    await store.setSort('priority');
    expect(store.order).toBe('asc');
  });

  it('ignores an older answer that arrives after a newer one', async () => {
    let answerSlowRequest;
    listOrders
      .mockReturnValueOnce(new Promise((resolve) => { answerSlowRequest = resolve; }))
      .mockResolvedValueOnce(page([{ id: 2 }]));

    const slow = store.setSearch('car');
    await store.setSearch('carton');
    answerSlowRequest(page([{ id: 1 }]));
    await slow;

    expect(store.items).toEqual([{ id: 2 }]);
    expect(store.loading).toBe(false);
  });

  it('steps back to the last page when the current page has become empty', async () => {
    store.offset = 20;
    listOrders
      .mockResolvedValueOnce(page([], 20))
      .mockResolvedValueOnce(page([{ id: 1 }], 20));

    await store.load();
    expect(store.offset).toBe(0);
    expect(store.items).toEqual([{ id: 1 }]);
  });

  it('shows the server message on a status conflict, frees the row and reloads', async () => {
    updateOrderStatus.mockRejectedValue(new Error('Order #1 was changed by someone else. Reload and try again.'));

    await store.changeStatus({ id: 1 }, 'In Progress');
    expect(store.notice).toEqual({ kind: 'error', text: 'Order #1 was changed by someone else. Reload and try again.' });
    expect(store.busyId).toBeNull();
    expect(listOrders).toHaveBeenCalledTimes(1);
  });
});

import { defineStore } from 'pinia';
import { listOrders, createOrder, updateOrderStatus } from '../api.js';
import { formatOrderId } from '../format.js';

// Each load gets a number. If the user types quickly in the search box,
// an older, slower answer can arrive after a newer one; only the answer to
// the latest request is allowed to update the screen.
let latestLoad = 0;

// One place for everything the orders screen shows. Components read from
// here and call the actions; they never call the API directly.
// The store only ever holds one page of orders, never the whole table.
export const useOrdersStore = defineStore('orders', {
  state: () => ({
    items: [],
    total: 0,
    counts: { 'Pending': 0, 'In Progress': 0, 'Completed': 0 },

    // What the user has chosen. An empty status means the All tab.
    status: '',
    q: '',
    sort: 'dueDate',
    order: 'asc',
    limit: 20,
    offset: 0,

    loading: false,
    // Why the list could not be loaded. Shown in place of the table.
    loadError: null,
    // The order whose status button was just pressed, so only that row's
    // buttons are disabled while the request runs.
    busyId: null,
    // The latest success or error message, read out by screen readers
    // through the aria-live region.
    notice: null,
  }),

  getters: {
    allCount: (state) => Object.values(state.counts).reduce((sum, n) => sum + n, 0),
    hasPrev: (state) => state.offset > 0,
    hasNext: (state) => state.offset + state.items.length < state.total,
  },

  actions: {
    async load() {
      const thisLoad = ++latestLoad;
      this.loading = true;
      try {
        const page = await listOrders(this.$state);
        if (thisLoad !== latestLoad) return;

        // If the last order on the last page was just moved to another tab,
        // this page is now empty. Step back to the new last page instead
        // of showing "no orders".
        if (page.data.length === 0 && this.offset > 0 && page.total > 0) {
          this.offset = Math.floor((page.total - 1) / this.limit) * this.limit;
          return this.load();
        }

        this.items = page.data;
        this.total = page.total;
        this.counts = page.counts;
        this.loadError = null;
      } catch (err) {
        if (thisLoad !== latestLoad) return;
        this.loadError = err.message;
      } finally {
        if (thisLoad === latestLoad) this.loading = false;
      }
    },

    // Changing the tab, search or sort always starts again from page 1,
    // because the old page number means nothing in the new list.
    setFilter(status) {
      this.status = status;
      this.offset = 0;
      return this.load();
    },

    setSearch(q) {
      this.q = q.trim();
      this.offset = 0;
      return this.load();
    },

    // Desktop column headers: clicking the active column flips the
    // direction, clicking a new column sorts it ascending, except Priority,
    // where people want the most urgent orders first.
    // The mobile "Sort by" menu passes the direction itself.
    setSort(sort, order) {
      if (order) this.order = order;
      else if (this.sort === sort) this.order = this.order === 'asc' ? 'desc' : 'asc';
      else this.order = sort === 'priority' ? 'desc' : 'asc';
      this.sort = sort;
      this.offset = 0;
      return this.load();
    },

    nextPage() {
      this.offset += this.limit;
      return this.load();
    },

    prevPage() {
      this.offset = Math.max(0, this.offset - this.limit);
      return this.load();
    },

    // Returns { order } on success, or { fields } with the per-field
    // messages for the form to show next to each input.
    // Success has no message-bar text: the confirmation dialog shows it,
    // and screen readers would otherwise hear it twice.
    async create(input) {
      try {
        const order = await createOrder(input);
        this.notice = null;
        await this.load();
        return { order };
      } catch (err) {
        // Field problems are shown next to each field already. The message
        // bar is only for errors that don't belong to a field, like the
        // server being unreachable.
        if (!err.fields) this.notice = { kind: 'error', text: err.message };
        return { fields: err.fields ?? {} };
      }
    },

    async changeStatus(order, status) {
      this.busyId = order.id;
      try {
        const updated = await updateOrderStatus(order.id, status);
        this.notice = { kind: 'success', text: `Order ${formatOrderId(updated.id)} is now ${updated.status}.` };
      } catch (err) {
        // 409 means the screen was out of date, not that something broke,
        // so it gets the softer warning colour.
        this.notice = { kind: err.status === 409 ? 'conflict' : 'error', text: err.message };
      } finally {
        this.busyId = null;
      }
      // Reload either way. On success the order may now belong to another
      // tab; on a 409 the screen is out of date and needs the latest data.
      await this.load();
    },
  },
});

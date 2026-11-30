import { HttpError } from '../errors.js';
import { priority } from '../priority.js';

// The business rules live in this file: what counts as a valid order and
// which status changes are allowed. (The priority scorecard has its own
// file, ../priority.js, because the repository reads it too.) Nothing here
// touches SQL or HTTP, so the rules can be tested directly without a server
// or a database.

export const STATUSES = ['Pending', 'In Progress', 'Completed'];

// Where an order is allowed to go from each status. Pending and In Progress
// can switch back and forth (the task asks for a Pending <-> In Progress
// toggle, and work does get paused). Completed is final.
export const ALLOWED = {
  'Pending': ['In Progress'],
  'In Progress': ['Pending', 'Completed'],
  'Completed': [],
};

export const SORT_KEYS = ['id', 'productName', 'quantity', 'dueDate', 'status', 'priority'];

export const DEFAULT_TIME_ZONE = 'Asia/Kuala_Lumpur';

const MAX_QUANTITY = 1_000_000;
const MAX_NAME_LENGTH = 100;
const MAX_SEARCH_LENGTH = 50;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

// The factory is in Malaysia but servers usually run on UTC. At 7am in KL it
// is still yesterday in UTC, so "is this due date in the past?" must use the
// factory's own calendar date. The en-CA format happens to be YYYY-MM-DD,
// which is the same format we store.
// Creating an Intl.DateTimeFormat is slow compared with using one, so each
// time zone's formatter is made once and kept.
const dateFormatters = new Map();
export function todayIn(timeZone, date) {
  if (!dateFormatters.has(timeZone)) {
    dateFormatters.set(timeZone, new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }));
  }
  return dateFormatters.get(timeZone).format(date);
}

// The regex alone would accept 2026-02-30 and 2026-13-01. JavaScript quietly
// rolls 30 Feb over to 2 March, so we convert it back and check nothing
// moved. Month 13 gives an invalid date, and calling toISOString() on that
// throws, so it is checked first.
function isRealDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// Collects every problem with a new order instead of stopping at the first,
// so the form can mark all the wrong fields in one go.
export function validateNewOrder(input, today) {
  const { productName, quantity, dueDate } = input ?? {};
  const fields = {};

  const name = typeof productName === 'string' ? productName.trim() : '';
  if (!name) fields.productName = 'Enter a product name';
  else if (name.length > MAX_NAME_LENGTH) fields.productName = `Keep it to ${MAX_NAME_LENGTH} characters or fewer`;

  // Must be a real JSON number. A string like "5" is rejected so a client
  // bug that sends the wrong type shows up early instead of being guessed at.
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) {
    fields.quantity = 'Must be a whole number above 0';
  } else if (quantity > MAX_QUANTITY) {
    fields.quantity = 'Must be 1,000,000 or less';
  }

  // Dates in YYYY-MM-DD form sort the same way as text, so a plain
  // string comparison is enough to tell if the date is before today.
  if (!isRealDate(dueDate)) fields.dueDate = 'Enter a real date (YYYY-MM-DD)';
  else if (dueDate < today) fields.dueDate = "Can't be in the past";

  if (Object.keys(fields).length) {
    throw new HttpError(400, 'Please fix the highlighted fields', fields);
  }
  return { productName: name, quantity, dueDate };
}

// Query string values always arrive as text. A value that is not text means
// the key was repeated (?status=a&status=b), which we don't support.
function readText(query, key) {
  const value = query[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return null;
  return value;
}

// Only plain digits. Number() alone would let through "1e3", "5.5" and " 7".
function readWholeNumber(query, key, fallback) {
  const text = readText(query, key);
  if (text === undefined) return fallback;
  return text !== null && /^\d+$/.test(text) ? Number(text) : null;
}

export function validateListQuery(query = {}) {
  const fields = {};

  const status = readText(query, 'status');
  if (status !== undefined && !STATUSES.includes(status)) {
    fields.status = `Must be one of: ${STATUSES.join(', ')}`;
  }

  // An empty search box means "no search", not "match nothing".
  const rawQ = readText(query, 'q');
  const q = typeof rawQ === 'string' ? rawQ.trim() || undefined : rawQ;
  if (q === null || q?.length > MAX_SEARCH_LENGTH) {
    fields.q = `Keep the search to ${MAX_SEARCH_LENGTH} characters or fewer`;
  }

  const sort = readText(query, 'sort') ?? 'dueDate';
  if (!SORT_KEYS.includes(sort)) fields.sort = `Must be one of: ${SORT_KEYS.join(', ')}`;

  const order = readText(query, 'order') ?? 'asc';
  if (order !== 'asc' && order !== 'desc') fields.order = 'Must be asc or desc';

  // A hard cap on page size means one request can never ask for the whole
  // table, however many orders there are.
  const limit = readWholeNumber(query, 'limit', DEFAULT_LIMIT);
  if (limit === null || limit < 1 || limit > MAX_LIMIT) fields.limit = `Must be a whole number from 1 to ${MAX_LIMIT}`;

  const offset = readWholeNumber(query, 'offset', 0);
  if (offset === null) fields.offset = 'Must be a whole number, 0 or more';

  if (Object.keys(fields).length) {
    throw new HttpError(400, 'Invalid list options', fields);
  }
  return { status, q, sort, order, limit, offset };
}

// repo: the order repository. now: returns the current time; tests pass a
// fixed clock so date rules give the same answer every run.
export function makeOrderService({ repo, now = () => new Date(), timeZone = DEFAULT_TIME_ZONE }) {
  // The score depends on today's date, so it is worked out each time an
  // order is sent out, never stored (a stored score would be wrong tomorrow).
  const today = () => todayIn(timeZone, now());
  const withPriority = (order, day = today()) => ({ ...order, priority: priority(order, day) });

  return {
    list(query) {
      const options = validateListQuery(query);
      // One date for the whole request: used for sorting by priority and
      // for every order's score, so they can't disagree around midnight.
      const day = today();
      // Tab counts follow the search box but not the selected tab, so every
      // tab can show its own number at the same time.
      const byStatus = repo.countByStatus({ q: options.q });
      return {
        data: repo.list({ ...options, today: day }).map((order) => withPriority(order, day)),
        total: repo.count(options),
        limit: options.limit,
        offset: options.offset,
        counts: Object.fromEntries(STATUSES.map((status) => [status, byStatus[status] ?? 0])),
      };
    },

    create(input) {
      const time = now();
      const order = validateNewOrder(input, todayIn(timeZone, time));
      // New orders always start as Pending. The database default sets it,
      // and the client has no way to choose a different starting status.
      return withPriority(repo.insert({ ...order, now: time.toISOString() }));
    },

    changeStatus(id, status) {
      if (!STATUSES.includes(status)) {
        throw new HttpError(400, 'Unknown status', { status: `Must be one of: ${STATUSES.join(', ')}` });
      }

      // A non-numeric id like /api/orders/abc can't match any order.
      const order = Number.isInteger(id) && id > 0 ? repo.findById(id) : undefined;
      if (!order) throw new HttpError(404, 'Order not found');

      if (order.status === status) {
        throw new HttpError(409, `Order #${id} is already ${status}`);
      }
      if (!ALLOWED[order.status].includes(status)) {
        throw new HttpError(409, `Order #${id} can't move from ${order.status} to ${status}`);
      }

      const updated = repo.updateStatus(id, { from: order.status, to: status, now: now().toISOString() });
      // Someone else changed this order between our read and our update.
      if (!updated) {
        throw new HttpError(409, `Order #${id} was changed by someone else. Reload and try again.`);
      }
      return withPriority(updated);
    },
  };
}

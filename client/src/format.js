// How orders are shown on screen. The table and the mobile cards both use
// these, so an order always looks the same in either view.

export const FACTORY_TIME_ZONE = 'Asia/Kuala_Lumpur';

// Same rule as the server: "today" means today in Malaysia, whatever time
// zone the viewer's computer is set to.
export function todayInFactory(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: FACTORY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

// 7 -> "#0007". Fixed width so IDs line up in the table.
export function formatOrderId(id) {
  return `#${String(id).padStart(4, '0')}`;
}

// Product names start with a SKU code ("PKG-C1208 Corrugated Carton 12x10x8").
// The design shows the code on its own small line above the name. A name
// typed without a code is shown as it is.
export function splitProduct(productName) {
  const match = /^([A-Z]{2,5}-[A-Z0-9]+)\s+(.+)$/.exec(productName);
  return match ? { sku: match[1], name: match[2] } : { sku: '', name: productName };
}

export function formatQuantity(quantity) {
  return quantity.toLocaleString('en-MY');
}

// "2026-12-04" -> "4 Dec 2026". Read and printed as UTC so the browser's
// own time zone can never move it to the day before.
export function formatDate(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

// The small line under the due date. Only an open order can be overdue;
// a completed order that was due last week is just "7 days ago".
export function dueHint({ dueDate, status }, today) {
  const days = Math.round((Date.parse(dueDate) - Date.parse(today)) / 86_400_000);
  if (days > 0) return { text: `in ${plural(days, 'day')}`, overdue: false };
  if (days === 0) return { text: 'due today', overdue: false };
  if (status === 'Completed') return { text: `${plural(-days, 'day')} ago`, overdue: false };
  return { text: `${plural(-days, 'day')} overdue`, overdue: true };
}

// Shown when hovering a priority badge, so anyone can see how the score
// was made: "Due date 70 + quantity 10 = 80 of 100".
export function priorityExplained({ score, points }) {
  return `Due date ${points.dueDate} + quantity ${points.quantity} = ${score} of 100`;
}

// Badge colours. Priority reuses the status colours on purpose: Medium looks
// like In Progress and Low looks like Pending, as in the design.
export const STATUS_TONE = { 'Pending': 'pending', 'In Progress': 'progress', 'Completed': 'done' };
export const PRIORITY_TONE = { High: 'high', Medium: 'progress', Low: 'pending' };

// Used by the mobile "Sort by" menu and the "sorted by ..." text under the
// table, so both always describe the sort the same way.
export const SORT_OPTIONS = [
  { sort: 'dueDate', order: 'asc', label: 'Due date, earliest first' },
  { sort: 'dueDate', order: 'desc', label: 'Due date, latest first' },
  { sort: 'quantity', order: 'desc', label: 'Quantity, highest first' },
  { sort: 'quantity', order: 'asc', label: 'Quantity, lowest first' },
  { sort: 'id', order: 'desc', label: 'Order ID, newest first' },
  { sort: 'id', order: 'asc', label: 'Order ID, oldest first' },
  { sort: 'productName', order: 'asc', label: 'Product, A–Z' },
  { sort: 'productName', order: 'desc', label: 'Product, Z–A' },
  { sort: 'status', order: 'asc', label: 'Status, Pending first' },
  { sort: 'status', order: 'desc', label: 'Status, Completed first' },
  { sort: 'priority', order: 'desc', label: 'Priority, highest first' },
  { sort: 'priority', order: 'asc', label: 'Priority, lowest first' },
];

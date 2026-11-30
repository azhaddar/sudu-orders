import { DUE_DATE_POINTS, QUANTITY_POINTS } from '../priority.js';

// This is the only file that knows about SQL. The service above it works
// with plain objects, so moving to PostgreSQL later means rewriting this
// file and nothing else.

// The priority scorecard from ../priority.js, written as SQL so the database
// can sort every order by priority, not just the 20 on one page. It is built
// from the same tables, so the score used for sorting always matches the one
// shown on screen (a test checks this). The numbers come from our own code,
// never from the request, so putting them into the SQL text is safe.
// days_left is worked out once per row in list() below. Completed orders
// get -1 so they sort below every open order.
const PRIORITY_SQL = `CASE WHEN status = 'Completed' THEN -1 ELSE
  (CASE ${DUE_DATE_POINTS.map((b) => `WHEN days_left <= ${b.upToDays} THEN ${b.points}`).join(' ')} ELSE 0 END)
  + (CASE ${QUANTITY_POINTS.map((b) => `WHEN quantity >= ${b.atLeast} THEN ${b.points}`).join(' ')} ELSE 0 END)
END`;

// Column names can't be sent as bound parameters (the "?" placeholders),
// so sorting has to put them into the SQL text. To keep that safe, the user
// only ever picks a key from this list. Their own text never reaches the SQL.
const SORT_SQL = {
  id: 'id',
  productName: 'product_name COLLATE NOCASE',
  quantity: 'quantity',
  dueDate: 'due_date',
  // Sort by where the order is in the workflow, not alphabetically
  // (alphabetical would put Completed first).
  status: "CASE status WHEN 'Pending' THEN 0 WHEN 'In Progress' THEN 1 ELSE 2 END",
  priority: PRIORITY_SQL,
};

// The database uses snake_case; the API and the Vue app use camelCase.
function toOrder(row) {
  return {
    id: row.id,
    productName: row.product_name,
    quantity: row.quantity,
    status: row.status,
    dueDate: row.due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// In LIKE, % and _ are wildcards. Put a backslash in front of them (and of
// the backslash itself) so a search for "50%" looks for the text "50%"
// instead of matching every product name.
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

// The list and the count must use exactly the same filter, otherwise the
// pager would show the wrong total. Both get their WHERE clause from here.
function buildWhere({ status, q }) {
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('status = ?');
    params.push(status);
  }

  if (q) {
    // People type order numbers as "12" or "#12". If the search looks like
    // a number, match that order ID as well as product names.
    const idMatch = /^#?(\d+)$/.exec(q);
    if (idMatch) {
      conditions.push("(product_name LIKE ? ESCAPE '\\' OR id = ?)");
      params.push(`%${escapeLike(q)}%`, Number(idMatch[1]));
    } else {
      conditions.push("product_name LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLike(q)}%`);
    }
  }

  const sql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return { sql, params };
}

export function makeOrderRepo(db) {
  return {
    // today (YYYY-MM-DD) is only needed when sorting by priority.
    list({ status, q, sort = 'dueDate', order = 'asc', limit, offset, today }) {
      const column = SORT_SQL[sort];
      // The service already checks these, so reaching this line means a bug
      // in our own code, not bad user input.
      if (!column || !['asc', 'desc'].includes(order)) {
        throw new Error(`Invalid sort: ${sort} ${order}`);
      }

      // Sorting by priority needs each order's days left. Work it out once
      // per row here, with today as a bound parameter. Every other sort reads
      // the table directly, so the due-date indexes keep working for them.
      const byPriority = sort === 'priority';
      const from = byPriority
        ? '(SELECT *, CAST(julianday(due_date) - julianday(?) AS INTEGER) AS days_left FROM orders)'
        : 'orders';

      const where = buildWhere({ status, q });
      // id is added as a tie-breaker. Without it, orders with the same due
      // date can swap places between page 1 and page 2, so one shows twice
      // and another never shows.
      const sql = `SELECT * FROM ${from} ${where.sql}
                   ORDER BY ${column} ${order}, id ${order}
                   LIMIT ? OFFSET ?`;
      const params = [...(byPriority ? [today] : []), ...where.params, limit, offset];
      return db.prepare(sql).all(...params).map(toOrder);
    },

    count({ status, q }) {
      const where = buildWhere({ status, q });
      return db.prepare(`SELECT COUNT(*) AS total FROM orders ${where.sql}`)
        .get(...where.params).total;
    },

    // How many orders each status has, for the numbers on the status tabs.
    // Statuses with no orders are simply missing from the result.
    countByStatus({ q }) {
      const where = buildWhere({ q });
      const rows = db.prepare(`SELECT status, COUNT(*) AS total FROM orders ${where.sql} GROUP BY status`)
        .all(...where.params);
      return Object.fromEntries(rows.map((row) => [row.status, row.total]));
    },

    insert({ productName, quantity, dueDate, now }) {
      const row = db.prepare(`
        INSERT INTO orders (product_name, quantity, due_date, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        RETURNING *
      `).get(productName, quantity, dueDate, now, now);
      return toOrder(row);
    },

    findById(id) {
      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      return row ? toOrder(row) : undefined;
    },

    // The service reads the order first, checks the move is allowed, then
    // calls this with the status it read as `from`. The update only happens
    // if the row still has that status. If two people press a button on the
    // same order at the same time, the second update matches no row and
    // returns undefined, and the service turns that into a 409 "reload"
    // message instead of silently overwriting the first person's change.
    updateStatus(id, { from, to, now }) {
      const row = db.prepare(`
        UPDATE orders SET status = ?, updated_at = ?
        WHERE id = ? AND status = ?
        RETURNING *
      `).get(to, now, id, from);
      return row ? toOrder(row) : undefined;
    },
  };
}

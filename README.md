# Production Orders Dashboard

A production order dashboard for a small packaging manufacturer, built as the SuDu AI full stack pre-task. Planners log in, see every order with its due date and status, create new orders, and move orders through Pending, In Progress and Completed. Each open order gets a priority score so the most urgent work is easy to spot.

- **Live demo:** https://sudu-orders.vercel.app (login below)
- **API:** https://sudu-orders-api.onrender.com
- **Stack:** Vue 3, Pinia, Tailwind CSS 4, Vite · Node 24, Express 5, SQLite (`node:sqlite`) · Vitest, supertest, Vue Test Utils

The live API runs on a free Render instance that sleeps when idle. The first request after a quiet period can take up to a minute; the login screen says so after 3 seconds.

## Contents

1. [Run it locally](#run-it-locally)
2. [What it does](#what-it-does)
3. [For non-technical readers](#for-non-technical-readers)
4. [Tech choices](#tech-choices)
5. [Architecture](#architecture)
6. [API](#api)
7. [Priority score](#priority-score)
8. [Testing](#testing)
9. [Scalability](#scalability)
10. [Known limitations](#known-limitations)
11. [Assumptions](#assumptions)
12. [Deployment](#deployment)
13. [AI Usage Log](#ai-usage-log)

## Run it locally

You need **Node.js 24 or newer** (the server uses the built-in `node:sqlite` module). Nothing else: no database server, no Docker.

```bash
git clone https://github.com/azhaddar/sudu-orders.git
cd sudu-orders
```

Terminal 1, the API on http://localhost:3000:

```bash
cd server
npm install
npm run seed     # creates server/data/orders.db with 15 demo orders
npm run dev      # restarts on file changes
```

Terminal 2, the dashboard on http://localhost:5173:

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173 and log in with:

| | Username | Password |
|---|---|---|
| Local | `planner` | `sudu-demo` |
| Live demo | `planner` | `sudu-demo` |

These are demo accounts on demo data. In production the password and the token signing secret come from environment variables, and the server refuses to start without them. A real deployment would have one account per person.

### Other commands

| Where | Command | What it does |
|---|---|---|
| `server/` | `npm test` | 63 tests: business rules and the full HTTP API |
| `server/` | `npm run bench` | Seeds 10,000 orders in a temporary database and times the list endpoint |
| `server/` | `npm run seed -- --count 10000` | Replaces the local data with 10,000 random orders |
| `client/` | `npm test` | 18 tests: store logic, formatting, table component |
| `client/` | `npm run build` | Production build into `client/dist` |

### Settings

All optional locally. The defaults are shown.

| Variable | Default | Used for |
|---|---|---|
| `PORT` | `3000` | API port |
| `DB_PATH` | `./data/orders.db` | SQLite file |
| `BUSINESS_TZ` | `Asia/Kuala_Lumpur` | What "today" means for due dates and priority |
| `AUTH_USERNAME` | `planner` | Demo account name |
| `AUTH_PASSWORD` | `sudu-demo` (local only) | Demo password. **Required** when `NODE_ENV=production` |
| `JWT_SECRET` | a fixed local value | Signs login tokens. **Required** when `NODE_ENV=production` |
| `CORS_ORIGIN` | not set | The dashboard's address when it is on another domain |
| `VITE_API_URL` (client, build time) | empty | API address; empty locally because Vite forwards `/api` |

## What it does

- **List** orders with order ID, product (SKU code and name), quantity, due date, status and priority. Due dates show "in 3 days" or, in red, "2 days overdue".
- **Filter** by status with a count on each tab, **search** by order ID, SKU or product name, and **sort** by any column including priority. One page of 20 at a time.
- **Create** an order. Field errors appear next to each field; a confirmation dialog shows what was saved.
- **Change status:** Pending can start, In Progress can complete or go back to Pending, Completed is final. If two people press a button on the same order at once, the second one is told to reload instead of overwriting the first.
- **Log in** with a demo account. Every orders request needs a valid token.
- **Responsive:** a table from 1024 px wide (the form sits beside it from 1440 px), cards on smaller screens (two columns on tablets). Sizes are in `rem`, so the layout scales with the browser's font size setting.
- **Accessible:** real `<table>` with `aria-sort` on the sorted column, labelled form fields with `aria-invalid` and linked error messages, a live region for status messages, a native `<dialog>` for the confirmation, visible keyboard focus, and the checkmark animation turns off for people who ask their system to reduce motion.

## For non-technical readers

SuDu AI aims to automate 80% of a factory's routine operations, and keeping track of production orders is mostly routine work. A packaging factory takes in many orders at once, each with its own quantity and deadline. Today someone has to keep checking which orders are late, which are due this week and which are already done, usually in a spreadsheet or a chat group. This dashboard keeps every production order in one place, with its status always up to date, and it does the routine sorting for the planner: every open order gets a High, Medium or Low priority worked out from how soon it is due and how big it is, and the list can be sorted by it. That is one small, repetitive decision the system now makes on its own, and the same rules could later run automatically when SuDu's agent turns a customer request into an order, so the planner only steps in for the exceptions. The priority rules are simple enough for a supervisor to check by hand, so people can trust and adjust them instead of treating them as a black box.

## Tech choices

| Choice | Why |
|---|---|
| **Vue 3 + Pinia** | Requested by the task. Pinia keeps one page of orders plus the filter, search, sort and paging choices in one store; components only display and report clicks. |
| **Tailwind CSS 4 with my own theme** | The design tokens from the Figma file (colours, fonts, radius) live in one `@theme` block. Tailwind's default palette is switched off, so only design colours can be used. No UI kit. |
| **IBM Plex Sans and Mono** | Mono for order IDs, SKUs and quantities so digits line up. Bundled with the app, so the page calls no font service. |
| **Express 5** | Requested by the task. Version 5 passes errors thrown in async handlers to the error handler, so controllers need no `try/catch`. |
| **SQLite through `node:sqlite`** | Recommended by the task, and built into Node 24: a reviewer installs nothing. All SQL sits in one repository file, so moving to PostgreSQL means rewriting that file only. |
| **Vitest** | One test runner for both server and client, with a Jest-style API and native ES modules. |
| **`jose` for JWT, `scrypt` for the password** | A maintained JWT library rather than hand-made signing; `scrypt` is Node's built-in slow password hash. |
| **Smaller tools** | Vite is Vue's official build tool and dev server. `cors` is the standard Express middleware that lets the dashboard's domain call the API; it is only switched on when `CORS_ORIGIN` is set. supertest sends real HTTP requests to the app without opening a port. Vue Test Utils mounts components in tests, and jsdom gives them a browser-like page inside Node. |
| **Render + Vercel** | Free tiers. The API needs a long-running Node process (Render); the dashboard is static files (Vercel). |

## Architecture

```
Browser (Vue 3)                       Server (Node 24 + Express 5)                  SQLite
┌──────────────────────────┐   HTTPS  ┌──────────────────────────────────────┐   ┌──────────┐
│ views / components       │  JSON   │ app.js: JSON body limit, CORS, routes │   │ orders   │
│   OrdersView, OrderTable,│ ──────▶ │ auth.js: login + token check          │   │ indexes: │
│   OrderForm, LoginView   │         │ controllers/  HTTP in, status codes   │   │ (status, │
│ stores/ (Pinia)          │ ◀────── │ services/     rules + validation      │──▶│ due_date)│
│   orders, auth           │         │ priority.js   scorecard tables        │   │ due_date │
│ api.js (only fetch)      │         │ repos/        all SQL                 │   └──────────┘
└──────────────────────────┘         │ middleware/errorHandler.js            │
                                     └──────────────────────────────────────┘
```

Each server layer has one job, close to the MVC split I use in CodeIgniter, with the Vue app as the view:

- **Controller** reads the request and sets the status code. No rules, no SQL.
- **Service** holds the rules: validation, which status moves are allowed, 404 and 409 errors. No SQL, no HTTP, so the rules are tested without a server.
- **Repository** is the only place with SQL. Values always go in as bound parameters.
- **`priority.js`** holds the scorecard tables, read by both the service (score on each order) and the repository (the same tables as SQL for sorting).

`createApp({ db, now, auth })` builds the app without opening a port, so tests pass an in-memory database, a fixed clock and a test login. `server.js` is the only file that listens on a port.

```
server/
  src/  app.js  server.js  db.js  auth.js  priority.js  errors.js
        controllers/  services/  repos/  middleware/
  test/ orderService.test.js  orders.api.test.js
  seed.js  bench.js
client/
  src/  App.vue  main.js  api.js  format.js  style.css
        views/  components/  stores/  __tests__/
```

**Database schema and seed data.** `server/src/db.js` creates one `orders` table when the server starts: `id`, `product_name`, `quantity` (CHECK above 0), `status` (CHECK one of Pending, In Progress, Completed), `due_date`, `created_at` and `updated_at`, plus the indexes `(status, due_date)` and `(due_date)`. The CHECK rules repeat the service's validation so bad data cannot get in even by another route. `server/seed.js` adds the 15 demo orders, with due dates counted from today so the demo always looks current.

## API

All responses are JSON. Errors always look like `{ "error": "message", "fields": { "quantity": "message" } }`, with `fields` only for form errors. Unexpected errors return a plain 500 with no stack trace.

| Method and path | Login | Success | Errors |
|---|---|---|---|
| `GET /api/health` | no | 200 `{ ok: true }` | |
| `POST /api/login` `{ username, password }` | no | 200 `{ token, username, expiresAt }` | 400 missing fields · 401 wrong login |
| `GET /api/orders?status=&q=&sort=&order=&limit=&offset=` | yes | 200 `{ data, total, limit, offset, counts }` | 400 bad option · 401 |
| `POST /api/orders` `{ productName, quantity, dueDate }` | yes | 201 order (status Pending) | 400 with `fields` · 401 · 413 body over 10 KB |
| `PATCH /api/orders/:id` `{ status }` | yes | 200 order | 400 unknown status · 401 · 404 · 409 move not allowed or order changed by someone else |

- `sort`: `dueDate` (default), `id`, `productName`, `quantity`, `status`, `priority`; `order`: `asc` or `desc`. Sort keys map to fixed SQL in the repository, so user text never reaches `ORDER BY`.
- `q`: up to 50 characters; matches product name or SKU (case-insensitive) and order ID (`12` or `#12`). `%` and `_` are escaped, so a search for `50%` looks for that text.
- `limit`: 1 to 100 (default 20). `counts` gives the number of orders per status for the tab labels; it follows the search but not the selected status.
- Every order includes `priority: { score, label, points: { dueDate, quantity } }`, or `null` when Completed.

Validation: product name 1 to 100 characters; quantity a whole JSON number from 1 to 1,000,000 (the string `"5"` is refused); due date a real calendar date in `YYYY-MM-DD`, today or later in Malaysian time.

## Priority score

The task's optional "priority score" is a **points scorecard**: each factor gets points from a fixed band and the points are added up, the same idea as a hospital early-warning score or a bank credit scorecard. It is rule-based, not machine learning.

| Due date | Points | | Quantity | Points |
|---|---|---|---|---|
| Overdue | 70 | | 10,000 or more | 30 |
| Due today | 60 | | 5,000 to 9,999 | 20 |
| In 1 to 2 days | 50 | | 1,000 to 4,999 | 10 |
| In 3 to 7 days | 25 | | Under 1,000 | 0 |
| In 8 to 14 days | 15 | | | |
| Later | 0 | | | |

Score out of 100: **High** 50 or more, **Medium** 25 to 49, **Low** under 25. Completed orders have no priority. Hovering a badge shows how it was made, for example "Due date 70 + quantity 10 = 80 of 100".

Why a scorecard: anyone can check a score by hand, a factory could tune the bands without touching the code, and the same tables turn into a SQL `CASE` so the list can be sorted by priority across pages. I first tried a weighted formula (70% urgency, 30% log-scaled quantity) and dropped it: it needed three constants I could not justify and quantity barely changed the result. The manufacturing standard, the Critical Ratio rule (time left divided by processing time left), needs processing time per product, which this task does not have.

The score depends on today's date, so it is worked out on every request and never stored. A test seeds 300 random orders and checks that sorting by priority across three pages gives exactly the order of the scores shown on screen.

## Testing

**81 tests**: 63 server, 18 client.

| File | What it checks | How |
|---|---|---|
| `server/test/orderService.test.js` | Validation (bad quantities, 30 February, month 13, past dates, long names), every allowed and refused status move, the "changed by someone else" case, the time zone rule, priority bands and their edges | Pure functions and a small fake repository; no database, no HTTP |
| `server/test/orders.api.test.js` | Every endpoint and status code through the real stack; login and token attacks (no token, edited token, unsigned `alg: none` token, another server's secret, expired token); paging never repeats an order; sort whitelist; search escaping; priority sort across pages; query plans use the indexes | supertest against an in-memory SQLite database with the clock frozen at 07:00 in Kuala Lumpur, which is still the previous day in UTC |
| `client/src/__tests__/OrderTable.test.js` | Rows and formatting, buttons emit the right order and status, only the busy row is disabled, `aria-sort` and header sorting | Vue Test Utils in jsdom |
| `client/src/__tests__/*.store.test.js`, `format.test.js` | Sort toggling, stale search answers ignored, an emptied last page steps back, 409 handling, login and logout, expired saved sessions, date and SKU formatting | Fake API module |

Strategy: most rules live in plain functions tested without I/O; one API test file covers the parts that only exist when everything is wired together (status codes, SQL, auth). The tests found real problems during the build: a due date of `2026-13-01` crashed with a 500 instead of a 400, and a query-plan test showed the "All" tab sorting the whole table because it had no index of its own.

## Scalability

### Built in now

| Decision | What it protects | Proof |
|---|---|---|
| Page size capped at 100 (default 20) | Response size and query cost stay fixed however many orders exist | `limit=5000` returns 400 |
| Index `(status, due_date)` and index `(due_date)` | The status tabs and the All tab read rows already in order, with no sort step | Tests run `EXPLAIN QUERY PLAN` on the real SQL |
| Stable sort with `id` as tie-breaker | Paging never shows an order twice or skips one; ready for keyset paging | Test pages through equal due dates |
| WAL mode and `busy_timeout = 5000` | Readers do not block the writer; a second writer waits instead of failing | Server refuses to start if WAL is off |
| Conditional status update (`... WHERE id = ? AND status = ?`) | Two people changing one order at once cannot overwrite each other | 409 test |
| Stateless server; config from environment | Several copies can run behind a load balancer (once the database is PostgreSQL) | Nothing kept in memory between requests |
| `GET /api/health` and graceful shutdown | Hosts can check and replace instances without cutting requests | Render health check uses it |
| 10 KB body limit | One huge request cannot tie up the server | 413 test |
| Client keeps one page only | Browser memory and render cost stay fixed | Store design |

### Measured

`npm run bench`: 10,000 orders, 1,000 requests per row, one at a time, 20 orders per page, logged in. AMD Ryzen 5 5600X, Node 24.11.1, 30 Nov 2026.

| Screen | p50 | p95 |
|---|---|---|
| Pending tab, page 1 | 1.09 ms | 1.48 ms |
| All tab, page 1 | 0.92 ms | 1.16 ms |
| All tab, offset 9,000 | 1.05 ms | 1.32 ms |
| Sorted by quantity | 1.32 ms | 1.68 ms |
| Sorted by priority | 3.41 ms | 4.05 ms |
| Search "carton" | 3.70 ms | 4.26 ms |

### Growth path

In the order each step would be needed:

1. **Many people saving at once:** move to PostgreSQL (rewrite `orderRepo.js` only) with a connection pool.
2. **Very deep pages slow:** keyset paging, `WHERE (due_date, id) > (?, ?)`, using the existing index and tie-breaker.
3. **Many people reading the same list:** cache page 1 per status for a few seconds (for example Redis), cleared when an order is created or changes status.
4. **More traffic than one server:** several API instances behind a load balancer, using the health check.
5. **Other systems need order changes** (inventory, scheduling, invoicing): publish `OrderCreated` and `OrderStatusChanged` events to a queue and split orders into its own service. The service and repository move together; the controller stays thin.
6. **Many people watching live:** push updates over WebSocket or Server-Sent Events instead of reloading.

### Splitting into services

Step 5 in more detail. Orders would become their own service: today's `orderService`, `orderRepo` and `priority.js`, with a PostgreSQL database that no other service reads directly. The rest of the ERP would talk to it in two ways:

- **Requests that need an answer now**, such as creating an order or changing its status, go through its HTTP API behind an API gateway, which also checks the login token once for every service.
- **Events for everything else.** After a change is saved, the order service publishes `OrderCreated` or `OrderStatusChanged` to a message queue such as RabbitMQ or Kafka. Inventory can reserve materials, scheduling can plan machine time and invoicing can bill completed orders, each at its own pace. If one of them is down, orders keep working and the events wait in the queue.
- **No lost events.** If the order is saved but the publish fails, the other services would never hear about it. So the order and its event are saved in the same database transaction, and a small worker sends saved events to the queue afterwards (the outbox pattern).

The code is already split along this line: the controller only handles HTTP, and the service has no HTTP or SQL in it. Moving orders out is mostly packaging and wiring, not a rewrite.

## Known limitations

- **SQLite allows one writer at a time.** Fine for one factory's planners, not for many sites writing at once. PostgreSQL is step 1 above.
- **Offset paging walks past skipped rows**, so very deep pages get slower. Keyset paging fixes it.
- **Search uses `LIKE '%text%'`**, which cannot use an index and checks every row. SQLite FTS5 or a PostgreSQL trigram index would fix it at scale.
- **Sorting by priority scores every row on each request**, because a score that changes daily cannot be indexed. It is 3.4 ms at 10,000 orders.
- **The per-status counts add one extra query** (about 0.35 ms at 10,000 orders) to every list request.
- **Sorting by product, quantity or status has no index.** Fine at this size; add one per column if needed.
- **Priority bands jump at their edges** (due in 7 days scores 25, in 8 days scores 15). That is the trade-off for rules people can read.
- **The live demo's database resets** whenever the free Render instance restarts; it refills itself with the 15 demo orders.
- **One shared demo account.** Real use needs one account per person, stored with a password hash, and roles.
- **The login token is kept in `sessionStorage`**, which a script injected into the page could read. Vue escapes everything it displays and the app never inserts raw HTML. An httpOnly cookie would hide it, but the live dashboard and API are on different domains, where browsers increasingly block cookies.

## Assumptions

- **"Update" means changing an order's status**, as in the task's API (`PATCH /api/orders/:id`). Product, quantity and due date cannot be edited after creation.
- **There is no delete.** Production orders are kept for history; a real system would add a Cancelled status instead.
- **Status flow:** Pending ⇄ In Progress → Completed. The task's example toggles Pending and In Progress, and work does get paused. Completed is final.
- **New orders always start as Pending.**
- **"Today" is the factory's date in Malaysia** (`Asia/Kuala_Lumpur`), not the server's UTC date. At 7am in Kuala Lumpur it is still yesterday in UTC.
- **Product names start with a SKU code** in the demo data (for example `PKG-C1208 Corrugated Carton 12x10x8`); the table shows the code above the name. Names without a code are shown as typed.
- **Viewing orders also needs a login**, because production orders are company data.
- The demo data models a Malaysian packaging manufacturer, with SKU-coded products like SuDu's own demo.

## Deployment

| Part | Host | Settings |
|---|---|---|
| API | Render, free web service, Singapore | Root `server`, build `npm ci`, start `npm start`, Node 24 from `server/.node-version`, health check `/api/health`. Environment: `NODE_ENV=production`, `JWT_SECRET` (generated by Render), `AUTH_PASSWORD`, `CORS_ORIGIN=https://sudu-orders.vercel.app` |
| Dashboard | Vercel, Hobby | Root `client`, Vite preset, `VITE_API_URL=https://sudu-orders-api.onrender.com` |

Both redeploy on every push to `main`. With `NODE_ENV=production` and an empty database, the server adds the 15 demo orders on start.

## AI Usage Log

I built this with Claude (Anthropic) through Claude Code as a pair programmer. Planning (stack, layers, API, scalability, UI in Figma) was done with Claude before the build. During the build I worked one piece at a time: Claude wrote a piece and explained it, ran it, and I reviewed it before the next. I asked for changes when something did not fit, and I made the product decisions. All code was read before it was committed. The full log, with every prompt and what I changed, is in [AI_LOG.md](AI_LOG.md); below are the exchanges that changed the result.

| My prompt (exact) | What the AI did | What I changed or decided |
|---|---|---|
| "Today's goal: Monday's build slice — server scaffold, db schema + index + WAL, repo/service/controller, validation + errors, seed data." | Built the server in six reviewed pieces, each checked with a throwaway script | Approved each piece; chose to record AI use in this log rather than as co-author lines in every commit |
| "for comment, the purpose of the comment for understandment, make the commented word is not too ai-slops" | Rewrote the comments to say why the code exists, in plain sentences | Set this as the rule for every file |
| "next, make the ui layout/components responsive yea" | Read the Figma file and built the table, cards, form, filters, search and states, then checked them in a browser at several widths | Reviewed in my own browser |
| "control chrome find it yourself what went wrong" | Measured the page in my Chrome: my browser font size is set to Large, and fixed pixel column widths were cutting off the Action column | Fix: sizes in `rem` so the layout scales with the font setting |
| "try 2 column cards, i wanna see" | Showed tablets with two columns of cards | Kept two columns on tablets |
| "yes build it but before building, are you sure to go with this calculation?if yes, why? is there any other algorithm or calculcation that are more efficient that we can use and the same time employer can understood why" | Admitted its weighted formula was hard to justify, compared five methods including Critical Ratio, and looked up real uses of points scorecards | Chose the points scorecard and its bands |
| "add sorting for priority" | Moved the bands into one file used by both the score and a SQL `CASE`, added a 300-order test, and while benchmarking found a slowdown it had introduced (a date formatter created per order) | Approved; the fix made every list request faster |
| "before that, finish this first could you add Animated Success Checkmark inside a Confirmation Modal (or Success State). when success creating the order" | Built it on the native `<dialog>`, with reduced-motion support; testing found keyboard focus was lost after closing | Focus fix approved; chose to close the form after saving on smaller screens |
| JWT login: "proceed" (on its recommendation) | Built login with `scrypt` and `jose`, tests for common token attacks, and production checks for missing secrets | Agreed that viewing orders should also need a login |

Mistakes the AI made that tests or review caught: a crash on month 13 found by the first test run, a counting error in one of its own tests, a comment claiming a speed it had not measured, a stale-focus bug in the dialog, and one test run that briefly created an empty local database file (deleted).

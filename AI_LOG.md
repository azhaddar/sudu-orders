# AI Usage Log

I used Claude (Anthropic) as a pair programmer for this task. This log lists my prompts, the relevant part of each answer, and what I changed. I reviewed every file before committing it.

## 1. Planning (earlier session, 30 Nov 2026)

Planning was done with Claude in an earlier session: stack, folder layout, API contract, validation rules, status rules, scalability decisions and the UI design (Figma). The decisions are written up in the README.

## 2. Build, day 1 (30 Nov 2026): server scaffold

**Prompt** (build part; job-search parts of the same message left out):

> Priority today: build the SuDu AI pre-task.
> - Project: sudu-orders (create + git init)
> - Stack: Vue 3 + Vite + Pinia + Tailwind v4 (own @theme) · Node 24 + Express 5 · node:sqlite · Vitest + supertest
> - Backend: controllers/ → services/ → repos/ (+ errorHandler); createApp({ db, now }); BUSINESS_TZ=Asia/Kuala_Lumpur; conditional status UPDATE; Pending ⇄ In Progress → Completed (final, 409)
> - Seed data theme: DECIDED — Malaysian SME packaging manufacturer, SKU-style names [...]
>
> How we work on the build:
> - I must understand every line: one piece at a time, explain simply, let me review before moving on. I'm new to Vue and Node (I know React and PHP CodeIgniter MVC).
> - Keep AI_LOG.md from the first step (my exact prompts, your answer or the relevant part, what I changed).
> - Small commits with clear messages.
>
> Today's goal: Monday's build slice — server scaffold, db schema + index + WAL, repo/service/controller, validation + errors, seed data.

Claude built this in small pieces and I reviewed each one before the next ("next").

**Piece 1: scaffold.** Created the repo, `.gitignore`, `server/package.json` (ES modules, Node 24+, scripts `dev` / `start` / `seed` / `test`) and installed Express 5, cors, Vitest and supertest.
*What I changed:* nothing. I agreed to leave the job-search parts of my prompt out of this log because they contain personal details.

**Piece 2: `src/db.js`.** `openDb(path)` opens SQLite with `node:sqlite`, turns on WAL mode and `busy_timeout = 5000`, and creates the `orders` table (CHECK constraints on quantity and status) and the `(status, due_date)` index. A quick script confirmed that WAL is on, that bad rows are rejected by the CHECKs, and that `EXPLAIN QUERY PLAN` shows the index being used.
*What I changed:* I asked for the comments to be rewritten. My prompt:
> for comment, the purpose of the comment for understandment, make the commented word is not too ai-slops

The comments now say *why* each part exists in plain sentences (for example, why CHECK rules are kept even though the service validates, and why in-memory databases skip the WAL check) instead of short labels.

**Piece 3: `src/repos/orderRepo.js`.** My prompt: "proceed". `makeOrderRepo(db)` returns `list`, `count`, `insert`, `findById` and `updateStatus`, and is the only file with SQL. Sorting goes through a whitelist of fixed SQL snippets (user text never goes into ORDER BY), search escapes LIKE wildcards, the status sort follows workflow order instead of alphabetical, and `updateStatus` only updates if the row still has the expected status (race-safe). A throwaway script checked sort, paging without overlap, search by SKU / `#id` / `50%`, the stale-update case and a rejected sort key.
*What I changed:* no code changes. I asked to see the commit message first ("when committing, what words or phrase you will put there?"), then had the `Co-Authored-By` and `Claude-Session` trailer lines removed from all commits ("remove the co-authored-by and the claude-session"). AI use is disclosed in this log instead.

**Piece 4: `src/errors.js` + `src/services/orderService.js`.** My prompt: "next". `HttpError` carries the status code and per-field messages. The service holds the rules: `validateNewOrder` (name 1–100 chars, quantity a JSON whole number 1–1,000,000, real date not before today in Malaysia time), `validateListQuery` (status, search ≤ 50 chars, whitelisted sort, limit 1–100, offset ≥ 0), and `changeStatus` (400 unknown status, 404 missing order, 409 for a disallowed move or when someone else changed the order first). A throwaway script checked each case, including a clock at 07:00 in KL (23:00 the previous day in UTC). The priority score is not built yet (its formula is decided Thursday).
*What I changed:* nothing; approved as written.

**Piece 5: HTTP layer.** My prompt: "next". `controllers/orderController.js` (reads the request, calls the service, sets 200/201), `middleware/errorHandler.js` (one JSON error shape; 413 for oversized bodies, 400 for broken JSON, generic 500 with no stack trace), `app.js` (`createApp({ db, now })` wires repo → service → controller, 10 KB body limit, CORS only when `CORS_ORIGIN` is set, `/api/health`, JSON 404 for unknown API paths) and `server.js` (the only file that opens a port; closes cleanly on SIGTERM / Ctrl+C). The npm scripts hide Node's "SQLite is experimental" warning. A script started the real server on a temporary database and called every endpoint: 200, 201, 400 (fields, broken JSON, no body, bad limit), 404, 409 and 413 all came back as expected.
*What I changed:* nothing; approved as written.

**Piece 6: `seed.js`.** My prompt: "next". 15 demo orders for a Malaysian packaging manufacturer with SKU-coded names (7 Pending, 4 In Progress, 4 Completed; one overdue, several due this week). Due dates are stored as "days from today", so the demo looks current on any day. `npm run seed` replaces all orders; `npm run seed -- --count 10000` adds random orders for load testing. `server.js` refills an empty database when `NODE_ENV=production`, because the free host wipes the file on restart. The default timezone and database path were moved into one place each (`DEFAULT_TIME_ZONE`, `DB_PATH`). Claude's first draft said in a comment that 10,000 inserts take "well under a second"; that was not measured, so it was replaced with the reason the transaction is faster.
*What I changed:* nothing; approved as written.

## 3. Build, day 1 continued: server tests

**Prompt:**
> theres nothing wrong if you finished it today correct?

**Answer (relevant part):** finishing before the Saturday deadline is fine as long as I still review each piece. The fresh-clone check and submission should happen later with fresh eyes, and the two open decisions (priority formula, JWT) get asked when we reach them.

**Piece 7: Vitest tests** (prompt: "next"). `test/orderService.test.js` tests the rules with no database (a small fake repository stands in where needed, including the "someone else changed it first" case). `test/orders.api.test.js` sends real requests through the whole app with supertest, using an in-memory database and a clock frozen at 07:00 in KL (23:00 UTC the day before). It covers 201/400/404/409/413/500, the timezone rule, paging without repeats, the sort whitelist, search by SKU / `#id` / `%`, the health check, and an `EXPLAIN QUERY PLAN` check that the status-filtered list uses the index without an extra sort. 48 tests.
- **Bug the tests found:** a due date of `2026-13-01` made `toISOString()` throw on an invalid date, so the API would have answered 500 instead of 400. `isRealDate` now checks for an invalid date first.
- Claude's first draft of the race-condition test had leftover lines that checked nothing; they were removed before review.
- `vitest.config.js` hides Node's "SQLite is experimental" warning in test output.
- Checking the query plans also showed that the "All" tab (no status filter) scans and sorts the whole table, because the index starts with `status`.

*What I changed:* Claude suggested a second index and I approved it ("add it"). `db.js` now also has `idx_orders_due ON orders (due_date)`, and a new test checks that the All tab uses it without an extra sort (49 tests).

**Piece 8: `bench.js`** (prompt: "next"). `npm run bench` seeds 10,000 random orders into a temporary database, starts the app on a free port, and times 1,000 requests for each of five screens (status tab, All tab, deep page, sort by quantity, search), printing p50 and p95. It also prints the CPU, Node version and date, so the numbers in the README are tied to the machine they came from.
*What I changed:* nothing; approved as written.

**Piece 9: Vue client scaffold** (prompt: "next"). Written by hand instead of `npm create vue` so there is no router, demo component or sample CSS to delete. `client/` has Vite 8 + Vue 3.5 + Pinia + Tailwind 4 (`@tailwindcss/vite`), `vite.config.js` with a dev proxy (`/api` → `http://localhost:3000`), `style.css` with the Figma tokens in `@theme` (Tailwind's default colours removed with `--color-*: initial` so only design colours exist), and IBM Plex Sans/Mono bundled through `@fontsource` (no Google Fonts call). Checked: production build works, the built CSS only contains design colours, and a request to `localhost:5173/api/orders` reached the API through the proxy.
*What I changed:* nothing; approved as written.

**Piece 10: `api.js` + Pinia store** (prompt: "next").
- Server: the Figma tabs show a count per status, which the API did not return. `GET /api/orders` now also returns `counts` (one `GROUP BY status` query; follows the search, ignores the selected tab). One new API test (50 server tests).
- `client/src/api.js`: the only file with `fetch`. Every failure becomes an `ApiError { status, message, fields }`. A reply that isn't JSON is treated as "Can't reach the API"; checked that Vite's proxy answers 502 with an empty body when the API is down.
- `client/src/stores/orders.js`: one page of orders plus the tab, search, sort and paging choices; `load`, `setFilter`, `setSearch`, `setSort`, `nextPage`, `prevPage`, `create` (returns field errors for the form), `changeStatus` (reloads after success or a 409). Older answers that arrive after newer ones are ignored, and an emptied last page steps back one page.
- Claude first named the tab action `setStatus`, too close to `changeStatus`; renamed to `setFilter` before review.
- `client/src/__tests__/orders.store.test.js`: 4 tests with a fake API (sort toggle, stale answer ignored, empty page steps back, 409 message).
*What I changed:* nothing; approved as written.

## 4. UI components

**Prompt:**
> next, make the ui layout/components responsive yea

**Answer (relevant part):** Claude read the Figma file (desktop 1440, mobile 390, states, components) and built the screen to match it, then checked it in a real browser at 1440, 1024 and 390 px.
- Breakpoints: cards below 1024 px (the table's columns don't fit), table from 1024 px, form beside the table from 1440 px (the Figma desktop width, added as a `wide:` breakpoint). Below 1440 px a "New order" button opens the form.
- `format.js`: shared display rules (`#0007` IDs, SKU split from the name, `4 Dec 2026` dates, "in 3 days" / "2 days overdue" in Malaysia time, sort labels). 5 tests.
- `BaseButton.vue` (primary/secondary), `AppBadge.vue` (Figma's status and priority badges differ only in colour, so one component with a `tone`; the dot is a CSS circle in the text colour instead of six copies of the Figma dot SVG), `OrderActions.vue` (Start / Complete + Pause / Final, shared by table and cards), `OrderTable.vue` (real `<table>` with caption, sortable header buttons with `aria-sort`; card list on narrow screens), `OrderForm.vue` (labels, `aria-invalid` + `aria-describedby` errors, focus moves to the first bad field, input kept on failure), `views/OrdersView.vue` (header, message bar with `aria-live`, search with 300 ms pause, status filter as `aria-pressed` buttons, mobile sort menu, load-error / loading / empty / no-results states, pager). The search icon is the SVG exported from Figma.
- Global keyboard focus ring in `style.css`.
- Fixes made after looking at the browser: Action column narrowed (product names were wrapping), the empty message bar left a 12 px gap that pushed the toolbar below the form, form validation errors also appeared in the top message bar (now only next to the fields), 409 messages use the amber "conflict" colour.
- Not built yet: priority score (Thursday), so the Priority column shows "—".

*What I changed:* I opened it in my own Chrome and it looked wrong, so I asked Claude to check it there itself. My prompt:
> control chrome find it yourself what went wrong

Claude measured the page in my Chrome: my browser font size is set to Large (20px instead of 16px). Tailwind's sizes are in rem and grew with it, but the table column widths and a few text sizes were fixed pixels, so the text outgrew the columns and the Action column (Pause buttons) was cut off. Fix: column widths and the page width are now in rem, the odd text sizes became theme tokens in rem (`text-caption` 11px, `text-meta` 13px, `text-card` 15px, `text-title` 22px), and the table wrapper scrolls sideways instead of clipping. Checked again in my Chrome (nothing cut off) and at the standard 16px (same widths as before).

**Follow-up testing prompts** (all checked in my own Chrome, 20px font, with the app loaded in device-sized frames):
> so does the page responsive or not?
> try various of resolution using inspect feature
> try create order in laptop resolution
> how about in mac resolution
> A
> test again on tablet view

- 15 widths from 320 to 1920 px, 8 phone/tablet/laptop sizes, and 6 Mac sizes: no sideways scrolling and no clipped content at any of them.
- Creating an order at laptop size worked, but the open form pushed the new order off screen. Claude gave three options; I chose **A**: after a successful create on screens under 1440 px the form closes and keyboard focus goes back to "New order" (on wide screens the form stays). Re-tested on an iPad Air frame: order #0017 saved, form closed, focus on "New order", order in the list.
- The product name placeholder was longer than the box at laptop size; shortened to `e.g. PKG-C1208 Corrugated Carton`.
- Safari was not tested (no Mac here); Chromium only.
- On tablets the single-column cards were stretched very wide (about 2 orders on screen in iPad landscape). I asked to see two columns ("try 2 column cards, i wanna see"): the card list is now a grid with 2 columns from the `md` breakpoint until the table takes over, and the buttons sit at the bottom of each card so pairs line up. Checked: iPad Air 820 px at the standard font shows 2 columns and about 8 cards on screen; phones stay 1 column.

## 5. Frontend component test

**Prompt:** "next"

**Answer (relevant part):** installed `@vue/test-utils` and `jsdom` (a fake browser page for tests) and wrote `client/src/__tests__/OrderTable.test.js`, 4 tests: one row per order with the design formatting (`#0002`, SKU, `20,000`, "3 days overdue", "Final" with no buttons for Completed), clicking Start / Complete emits `change-status` with the right order and new status, only the busy order's buttons are disabled, and the sorted column has `aria-sort` while clicking another header emits `sort`. 13 client tests, 50 server tests.
- Claude's first draft expected "4 days overdue" for an order due 28 Nov with today 1 Dec; that was a counting mistake in the test (it is 3 days). The component was right; the test was fixed.
- `npm audit` reports 5 moderate issues, all in test-only packages pulled in by `@vue/test-utils` (js-beautify → glob/minimatch). They never ship in the app or run on the server, and the suggested fix downgrades test-utils, so they were left as they are.

*What I changed:* nothing; approved as written.

## 6. Priority score (optional task item)

**Prompts** (in order):
> is this requested in the pre-task [link]
> yes build it but before building, are you sure to go with this calculation?if yes, why? is there any other algorithm or calculcation that are more efficient that we can use and the same time employer can understood why
> is this use in real world? if yes, give me citations
> yes

**Answer (relevant part):**
- The task lists the priority score as optional ("mock AI priority score: higher quantity + nearer due date = higher priority").
- Claude's first proposal was a weighted formula (70% urgency over 14 days, 30% log-scaled quantity). When I asked if it was sure, it said no: the formula needed three constants that were hard to justify, quantity barely changed the result, and SQLite may not have `log`. All the options cost about the same to run, so the real differences were how easy each is to explain, whether it uses the data we have, and whether it could move into SQL later.
- Options compared: weighted formula, points scorecard, units per day needed (qty ÷ days left), simple rules, and the manufacturing standard Critical Ratio (time left ÷ processing time left). Critical Ratio needs processing time per product, which the task does not give, and quantity is not the same as work across different products.
- Chosen: a **points scorecard**, the same pattern as the NHS NEWS2 early-warning score, bank credit scorecards and the ITIL impact × urgency matrix (sources checked by web search: RCP NEWS2 chart, MathWorks credit scorecard docs, BMC/IBM/ServiceNow priority matrix docs; Critical Ratio from scheduling course notes and a Winter Simulation Conference paper).
  - Due date: overdue 70, today 60, 1–2 days 50, 3–7 days 25, 8–14 days 15, later 0.
  - Quantity: 10,000+ 30, 5,000–9,999 20, 1,000–4,999 10, under 1,000 0.
  - Total out of 100: High 50+, Medium 25–49, Low under 25. Completed orders get none.
- Built in `services/orderService.js` as three small band tables plus a `priority()` function; every order sent by the API carries `priority: { score, label, points: { dueDate, quantity } }`, worked out from today's date in Malaysia time (never stored, since it changes every day). Hovering a badge shows "Due date 70 + quantity 10 = 80 of 100".
- Tests: band edges (day 7 vs 8, 9,999 vs 10,000), the worked examples, small-and-soon beats big-and-far, Completed gives none, and an API test for the Malaysian date. 55 server tests, 13 client tests.

*What I changed:* I asked for the calculation rules to be written into my notes ("take note the calculation rules"), then asked for one more feature:
> add sorting for priority

- To sort every page (not just the 20 on screen), the database has to compute the score. The three points tables moved into their own file, `server/src/priority.js`, read by both the service (score shown on each order) and the repository, which builds a SQL `CASE` from the same tables, so the rules exist in one place. Today's date is a bound parameter; `days_left` is worked out once per row in a sub-select only when sorting by priority, so the other sorts still use their indexes. Completed orders sort last.
- A new API test seeds 300 random orders and checks the scores come back in order across 3 pages. To prove the test can fail, Claude temporarily broke the SQL (`<=` to `<`): the test failed, then passed again once restored.
- UI: Priority header is now sortable (first click = highest first), two new mobile "Sort by" options. 56 server tests, 14 client tests.
- Re-running the benchmark showed every screen had become slower (Pending tab p50 0.51 → 2.25 ms). Timing each query showed the database was not the cause: `todayIn()` created a new `Intl.DateTimeFormat` for every order. Fixed at the root: the formatter is created once per time zone, and each request uses one date. Pending tab back to 0.91 ms; the remaining extra is the per-status tab counts query (~0.35 ms), a cost of showing counts on the tabs. Sorting by priority: 3.15 ms p50 at 10,000 orders (scores and sorts every row; no index possible for a score that changes daily).

## 7. Success confirmation

**Prompt:**
> before that, finish this first could you add Animated Success Checkmark inside a Confirmation Modal (or Success State). when success creating the order

**Answer (relevant part):**
- New `client/src/components/SuccessDialog.vue`, built on the browser's own `<dialog>` element (`showModal()`), which already keeps focus inside, closes on Esc, blocks the page behind and is announced by screen readers. No library.
- The checkmark is an SVG: a ring and a tick drawn with a CSS `stroke-dashoffset` animation (about 0.7 s). Turned off for people who set "reduce motion" in their system (`prefers-reduced-motion`).
- The dialog shows what was saved (order ID, product, quantity, due date, status) and two buttons through `<form method="dialog">`: **Create another** (dialog closes, cursor goes to the empty Product name field) and **Done** (on screens under 1440 px the form also closes and focus moves to "New order"). Focus starts on Done.
- `store.create()` now returns `{ order }` or `{ fields }`. The success message bar was removed for creates, because screen readers would hear the success twice (dialog + message bar).
- Bug found while testing in my Chrome: after closing the dialog, keyboard focus was lost. Cause: the Create order button was `disabled` while saving, and a disabled button loses focus, so the browser had nothing to return to. Fixed at the root: the button uses `aria-disabled` while saving (stays focusable) and `submit()` ignores repeat clicks. Re-tested: Esc returns focus to Create order, Create another puts the cursor in Product name, Done on a phone closes the form and focuses New order.

*What I changed:* nothing; approved as written.

## 8. JWT login (optional task item)

**Prompt:** Claude laid out yes/no for JWT login with a recommendation (yes, kept small); my answer:
> proceed

**Answer (relevant part):**
- Changed from the first proposal: all `/api/orders` routes need a login, not only create/update, because production orders are company data. `/api/health` and `/api/login` stay open.
- Server (`src/auth.js`): one demo account from the environment. The password is kept only as a salted `scrypt` hash (Node's built-in crypto) and compared with `timingSafeEqual`; a wrong username and a wrong password get the same 401 answer. Tokens are signed with the `jose` library (HS256 only, so an `alg: "none"` token is refused), expire after 8 hours, and use the injected clock so expiry is testable. `requireAuth` middleware answers 401 with `WWW-Authenticate: Bearer`.
- `server.js`: local defaults so the app runs right after cloning; in production `JWT_SECRET` and `AUTH_PASSWORD` must be set or the server refuses to start (checked: exit code 1, no database opened).
- Client: `api.js` adds the token to every request and sends any 401 to one handler; `stores/auth.js` keeps the session in `sessionStorage` (survives a reload, cleared when the tab closes; the XSS trade-off and why not an httpOnly cookie across two domains are written in the code comment); `LoginView.vue`; header shows the user and a Log out button.
- Tests: 7 new server tests (token for the right login, same answer for wrong user/password, missing fields, no/edited token, unsigned `alg: none` token, other server's secret, expired token) → 63 server tests; 4 auth store tests → 18 client tests. The benchmark now logs in first (the token check adds about 0.2 ms per request).
- Checked in my Chrome: wrong password message (password field cleared, cursor back in it), login, reload keeps the session, a damaged token sends me back to the login screen with "Your session has ended", Log out.
- A slip while testing: Claude's first start command only gave the temporary database path to the seeding step, so the server created a new empty `server/data/orders.db`. It was a fresh file made by that run (not my data); Claude stopped the server, deleted it, and restarted on the temporary database.

*What I changed:* nothing in the code. I asked how the live demo password is set on the host.

## 9. Deploy

**Prompts** (in order):
> deploy now
> public now, complete the readme also today. move the AI_log.md somewhere so it not get posted into the gihub
> https://dashboard.render.com/web/new please fill it
> double check
> click it

**Answer (relevant part):**
- Before the first push: the commits were rewritten to use my GitHub "noreply" email instead of my personal one, and this log was taken out of every commit (I wanted to read it before publishing it; it is back in the repo now). A scan of all tracked files and history found no personal data, keys or local paths. Then the public repo was created and `main` pushed.
- Small deploy fixes first: `server/.node-version` pins Node 24 for the host, and the login screen says "the demo server is waking up" if login takes more than 3 seconds (the free host sleeps when idle).
- **Render (API):** Claude filled in the form in my browser (name, Singapore region, `server` folder, `npm ci` / `npm start`, Free plan instead of the $7 default, health check `/api/health`, `NODE_ENV=production`). I generated `JWT_SECRET` with Render's own button and typed the password myself; Claude checked only that both were filled, without reading them. After "double check" it confirmed every field, and deployed when I said "click it". The log showed Node 24, the 15 demo orders being added, and the service going live.
- **Vercel (website):** I logged in and gave Vercel access to the repo; Claude imported only the `client` folder with the Vite preset and set `VITE_API_URL` to the Render address. One wrong turn: typing the repo address into Vercel's box opened a "clone" flow that would have copied the repo; Claude stopped there and used the proper import after I reconnected GitHub.
- **Connecting them:** `CORS_ORIGIN=https://sudu-orders.vercel.app` on Render, then checked that the browser's permission check passes for the Vercel site only.
- Live checks: health 200, orders without login 401, wrong login 401, empty login 400, unknown path 404 JSON, no `x-powered-by` header, and a wrong-password login from the live site answered "Wrong username or password" with no console errors.

*What I changed:* I chose a public repo, the noreply email, and to type the secrets myself.

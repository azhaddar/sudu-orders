// The only file that talks to the server. Components and the store call
// these functions and never use fetch themselves, so if the API address or
// error format changes, this is the one file to update.

// Empty in development (Vite's proxy forwards /api). For the live demo it
// is set to the API's own address at build time.
const BASE = import.meta.env.VITE_API_URL ?? '';

// Every failed request becomes one of these, so the rest of the app only
// has to deal with one kind of error. status 0 means the server could not
// be reached at all.
export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

function unreachable() {
  const where = BASE || window.location.origin;
  return new ApiError(0, `Can't reach the API at ${where}. Is the server running?`);
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch only throws when no answer came back at all (server down,
    // no network, or CORS refused).
    throw unreachable();
  }

  // Our API always answers in JSON, even for errors. A reply that isn't
  // JSON came from something in between, such as Vite's proxy when the
  // API is not running, so treat it the same as no answer.
  const data = await res.json().catch(() => null);
  if (data === null) throw unreachable();
  if (!res.ok) throw new ApiError(res.status, data.error, data.fields);
  return data;
}

export function listOrders({ status, q, sort, order, limit, offset }) {
  const params = new URLSearchParams({ sort, order, limit, offset });
  // Leave out empty filters rather than sending ?status=&q=
  if (status) params.set('status', status);
  if (q) params.set('q', q);
  return request(`/api/orders?${params}`);
}

export function createOrder(input) {
  return request('/api/orders', { method: 'POST', body: input });
}

export function updateOrderStatus(id, status) {
  return request(`/api/orders/${id}`, { method: 'PATCH', body: { status } });
}

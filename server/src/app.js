import express from 'express';
import cors from 'cors';
import { makeOrderRepo } from './repos/orderRepo.js';
import { makeOrderService } from './services/orderService.js';
import { makeOrderController } from './controllers/orderController.js';
import { errorHandler } from './middleware/errorHandler.js';

// Builds the app but does not start listening on a port. Tests call this
// with an in-memory database and a fixed clock, then send requests to it
// directly. server.js is the only place that opens a real port.
export function createApp({ db, now }) {
  const repo = makeOrderRepo(db);
  // If BUSINESS_TZ is not set, the service falls back to Asia/Kuala_Lumpur.
  const service = makeOrderService({ repo, now, timeZone: process.env.BUSINESS_TZ });
  const orders = makeOrderController(service);

  const app = express();
  // No need to tell everyone the server runs Express.
  app.disable('x-powered-by');

  // An order is a few short fields, so 10 KB is plenty. Anything bigger is
  // refused before it is read into memory.
  app.use(express.json({ limit: '10kb' }));

  // Only needed when the Vue app is served from a different domain (the
  // live demo). Locally, Vite forwards /api calls so the browser sees one
  // domain and CORS never comes into play.
  if (process.env.CORS_ORIGIN) {
    app.use(cors({ origin: process.env.CORS_ORIGIN }));
  }

  // Lets the hosting platform check the server can still reach its database.
  app.get('/api/health', (req, res) => {
    db.prepare('SELECT 1').get();
    res.json({ ok: true });
  });

  app.get('/api/orders', orders.list);
  app.post('/api/orders', orders.create);
  app.patch('/api/orders/:id', orders.changeStatus);

  // Without this, Express answers unknown API paths with an HTML page.
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // Must be registered last so it catches errors from everything above.
  app.use(errorHandler);
  return app;
}

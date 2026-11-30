import { HttpError } from '../errors.js';

// Every error ends up here, so the client always gets the same JSON shape:
// { error: "message", fields?: { fieldName: "message" } }.
// Express knows this is an error handler because it takes four arguments,
// so `next` has to stay even though it is not used.
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, fields: err.fields });
  }

  // These two come from express.json() before our code runs.
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }

  // Anything else is a bug. Log the details for us, but don't send the
  // stack trace to the client, since it shows how the server is built.
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
}

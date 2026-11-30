import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { HttpError } from './errors.js';

// Login and token checks. There is one demo account, set from the
// environment. A real system would keep users in the database, storing
// only a salted password hash, exactly like the hash kept below.

// One work shift. After that the planner logs in again.
const TOKEN_HOURS = 8;

export function makeAuth({ secret, username, password, now = () => new Date() }) {
  const key = new TextEncoder().encode(secret);

  // Keep only a salted scrypt hash of the password, never the password
  // itself. scrypt is built into Node and is made to be slow, which makes
  // guessing passwords from a stolen hash expensive.
  const salt = randomBytes(16);
  const passwordHash = scryptSync(password, salt, 64);

  async function login(body) {
    const { username: name, password: pass } = body ?? {};
    const fields = {};
    if (typeof name !== 'string' || !name.trim()) fields.username = 'Enter your username';
    if (typeof pass !== 'string' || !pass) fields.password = 'Enter your password';
    if (Object.keys(fields).length) throw new HttpError(400, 'Please fill in both fields', fields);

    // The password is always checked, even when the username is wrong, and
    // both mistakes get the same message. That way the answer (and the time
    // it takes) doesn't tell anyone whether a username exists.
    // timingSafeEqual compares every byte, so the time taken doesn't reveal
    // how much of the password was right.
    const passwordOk = timingSafeEqual(scryptSync(pass, salt, 64), passwordHash);
    if (!passwordOk || name.trim() !== username) {
      throw new HttpError(401, 'Wrong username or password');
    }

    // Times are in whole seconds, as the JWT standard expects. They come from
    // the injected clock so tests can check expiry without waiting 8 hours.
    const issuedAt = Math.floor(now().getTime() / 1000);
    const expiresAt = issuedAt + TOKEN_HOURS * 3600;
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(username)
      .setIssuedAt(issuedAt)
      .setExpirationTime(expiresAt)
      .sign(key);

    return { token, username, expiresAt: new Date(expiresAt * 1000).toISOString() };
  }

  // Middleware for routes that need a logged-in user. Express 5 passes the
  // thrown HttpError on to the error handler.
  async function requireAuth(req, res, next) {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    // Tells API clients what kind of login this route expects.
    res.set('WWW-Authenticate', 'Bearer');
    if (scheme !== 'Bearer' || !token) {
      throw new HttpError(401, 'Please log in');
    }
    try {
      // Only HS256 is accepted, so a token can't switch itself to a weaker
      // algorithm. A changed, wrongly signed or expired token fails here.
      const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], currentDate: now() });
      req.user = payload.sub;
    } catch {
      throw new HttpError(401, 'Your session has ended. Please log in again.');
    }
    next();
  }

  return { login, requireAuth };
}

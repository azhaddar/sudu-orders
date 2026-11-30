// @vitest-environment jsdom
// (jsdom provides sessionStorage, which the auth store uses.)
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { login, setToken } from '../api.js';
import { useAuthStore } from '../stores/auth.js';

// A fake API, so these tests check only what the store does with the answers.
vi.mock('../api.js', () => ({ login: vi.fn(), setToken: vi.fn() }));

const SESSION = { token: 'header.payload.signature', username: 'planner', expiresAt: '2999-01-01T00:00:00.000Z' };

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  setActivePinia(createPinia());
});

describe('auth store', () => {
  it('logs in, keeps the session for this tab and uses the token', async () => {
    login.mockResolvedValue(SESSION);
    const auth = useAuthStore();

    expect(await auth.login('planner', 'pass')).toBeNull();
    expect(auth.username).toBe('planner');
    expect(setToken).toHaveBeenLastCalledWith(SESSION.token);
    expect(JSON.parse(sessionStorage.getItem('sudu-orders-session'))).toEqual(SESSION);
  });

  it('returns the error for the form when the password is wrong', async () => {
    login.mockRejectedValue(Object.assign(new Error('Wrong username or password'), { status: 401 }));
    const auth = useAuthStore();

    expect(await auth.login('planner', 'nope')).toEqual({ error: 'Wrong username or password', fields: {} });
    expect(auth.username).toBeNull();
  });

  it('forgets everything on logout and keeps the reason to show', () => {
    sessionStorage.setItem('sudu-orders-session', JSON.stringify(SESSION));
    const auth = useAuthStore();
    expect(auth.username).toBe('planner');

    auth.logout('Your session has ended. Please log in again.');
    expect(auth.username).toBeNull();
    expect(auth.message).toBe('Your session has ended. Please log in again.');
    expect(setToken).toHaveBeenLastCalledWith(null);
    expect(sessionStorage.getItem('sudu-orders-session')).toBeNull();
  });

  it('does not reuse a saved session that has already expired', () => {
    sessionStorage.setItem('sudu-orders-session', JSON.stringify({ ...SESSION, expiresAt: '2000-01-01T00:00:00.000Z' }));
    expect(useAuthStore().username).toBeNull();
  });
});

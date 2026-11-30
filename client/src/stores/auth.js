import { defineStore } from 'pinia';
import { login as apiLogin, setToken } from '../api.js';

// Who is logged in. The session (token, username, expiry) is kept in
// sessionStorage: it survives a page reload but is gone when the tab is
// closed, which suits a shared factory computer.
// Trade-off: any script running on the page could read it (an XSS attack).
// Vue escapes everything it displays and the app never inserts raw HTML,
// which is the main protection here. An httpOnly cookie would hide the token
// from scripts, but the live demo's frontend and API are on different
// domains, where browsers increasingly block cookies.
const STORAGE_KEY = 'sudu-orders-session';

function savedSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    // Don't reuse a session that has already expired.
    return session && Date.parse(session.expiresAt) > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export const useAuthStore = defineStore('auth', {
  state: () => {
    const session = savedSession();
    setToken(session?.token ?? null);
    return {
      username: session?.username ?? null,
      // Shown on the login screen, e.g. why the user was logged out.
      message: null,
    };
  },

  actions: {
    // Returns null on success, or { error, fields } for the login form.
    async login(username, password) {
      try {
        const session = await apiLogin(username, password);
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        setToken(session.token);
        this.username = session.username;
        this.message = null;
        return null;
      } catch (err) {
        return { error: err.message, fields: err.fields ?? {} };
      }
    },

    logout(message = null) {
      sessionStorage.removeItem(STORAGE_KEY);
      setToken(null);
      this.username = null;
      this.message = message;
    },
  },
});

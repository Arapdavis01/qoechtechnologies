// ============================================================
// EAGLEVISION CLOUDBOARD — AUTH SERVICE
// ============================================================
// The ONLY module that talks about tokens and users.
// Uses utils/storage.js internally — no direct localStorage.
//
// Endpoints:
//   POST /api/auth/login            (step 1)
//   POST /api/auth/2fa/verify       (step 2)
//   POST /api/auth/2fa/setup | /2fa/enable | /password
//   POST /api/auth/logout
//   GET  /api/auth/session
//   POST /api/auth/qr/session
//   GET  /api/auth/qr/session/:token/status
//   POST /api/auth/qr/session/:token/approve
// ============================================================

import { api } from './api.js';
import { storage } from '../utils/storage.js';


// ============================================================
// HELPERS
// ============================================================

function devWarn(...args) {
  if (import.meta?.env?.DEV) {
    console.warn('[authService]', ...args);
  }
}

/**
 * Build the local user object from the login response.
 * Currently the backend returns { email }, so we keep it minimal.
 * If the backend later returns a full user object, this picks it up.
 */
function persistSession(data) {
  storage.auth.setToken(data.token);
  const user = buildUser(data);
  if (user) storage.auth.setUser(user);
}

function finishIfSignedIn(data) {
  if (data?.step === 'done' || (!data?.step && data?.token)) {
    if (!data.token) throw new Error('Login failed — server did not return a token.');
    persistSession(data);
  }
  return data;
}

function buildUser(data) {
  if (data?.user) return data.user;   // future-proof
  if (data?.email) return { email: data.email };
  return null;
}


// ============================================================
// PUBLIC API
// ============================================================

export const authService = {

  // ----------------------------------------------------------
  // Session lifecycle
  // ----------------------------------------------------------

  /**
   * Step 1: e-mail / phone / staff ID + password.
   * Returns the server's answer. What happens next depends on `step`:
   *   'done'  -> signed in (token stored)
   *   'totp'  -> ask for the authenticator code (use data.mfa_token)
   *   'setup' -> this person must set up an authenticator first (use data.setup_token)
   */
  login: async (identifier, password) => {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    return finishIfSignedIn(data);
  },

  /** Step 2: 6-digit authenticator code, or a backup code. */
  verifyTwoFactor: async (mfaToken, code) => {
    const data = await api('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ mfa_token: mfaToken, code }),
    });
    return finishIfSignedIn(data);
  },

  /** Authenticator set-up. Pass setupToken during first sign-in; omit when already signed in. */
  startTwoFactorSetup: (setupToken) =>
    api('/api/auth/2fa/setup', { method: 'POST', body: JSON.stringify(setupToken ? { setup_token: setupToken } : {}) }),

  confirmTwoFactorSetup: async (code, setupToken) => {
    const data = await api('/api/auth/2fa/enable', {
      method: 'POST',
      body: JSON.stringify(setupToken ? { code, setup_token: setupToken } : { code }),
    });
    // With a setup token the server also signs the person in.
    if (data?.token) persistSession(data);
    return data;
  },

  /** Update my name / phone. */
  updateProfile: async (fields) => {
    const me = await api('/api/auth/profile', { method: 'PUT', body: JSON.stringify(fields) });
    if (me?.id) storage.auth.setUser({ ...me });
    return me;
  },

  /** New set of backup codes (needs password + a current authenticator code). */
  regenerateBackupCodes: (password, code) =>
    api('/api/auth/2fa/backup-codes', { method: 'POST', body: JSON.stringify({ password, code }) }),

  /** Change password (signed in). The server returns a fresh token because every other device is signed out. */
  changePassword: async (currentPassword, newPassword) => {
    const data = await api('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
    if (data?.token) persistSession(data);
    return data;
  },

  /**
   * Standard logout.
   * Clears local session; does NOT navigate (routing is the router's job).
   */
  logout: async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      devWarn('server logout failed — clearing local session only', err);
    } finally {
      storage.auth.clearAll();
    }
  },

  /**
   * Verify the current session with the server.
   * Returns { authenticated: true, email } on success.
   */
  checkSession: () => api('/api/auth/session'),

  // ----------------------------------------------------------
  // Session state (used by router + UI)
  // ----------------------------------------------------------

  isAuthenticated: () => storage.auth.isAuthed(),

  getToken: () => storage.auth.getToken(),

  getCurrentUser: () => storage.auth.getUser(),

  /**
   * Convenience — returns email or null.
   */
  getCurrentEmail: () => {
    const u = storage.auth.getUser();
    return u?.email || null;
  },

  /**
   * Force-clear local session without hitting the server.
   * Useful when a 401 comes back mid-session.
   */
  clearSession: () => storage.auth.clearAll(),

  // ----------------------------------------------------------
  // QR login flow
  // ----------------------------------------------------------

  /** Step 1 — create a new QR session (laptop side) */
  generateLoginSession: () =>
    api('/api/auth/qr/session', { method: 'POST' }),

  /** Step 2 — poll session status (laptop side) */
  checkLoginSessionStatus: (sessionToken) =>
    api(`/api/auth/qr/session/${encodeURIComponent(sessionToken)}/status`),

  /** Phone (signed in): who is asking? */
  getLoginSessionInfo: (sessionToken) =>
    api(`/api/auth/qr/session/${encodeURIComponent(sessionToken)}/info`),

  /** Phone (signed in): approve by typing the 4-digit number shown on the computer */
  approveLoginSession: (sessionToken, matchCode) =>
    api(`/api/auth/qr/session/${encodeURIComponent(sessionToken)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ match_code: matchCode }),
    }),

  // ----------------------------------------------------------
  // Who am I / what may I do  (used to hide pages and buttons)
  // ----------------------------------------------------------
  getRole: () => storage.auth.getUser()?.role || null,

  /** can('finance', 'view' | 'create' | 'edit' | 'delete') - the server enforces this too */
  can: (area, action = 'view') => Boolean(storage.auth.getUser()?.permissions?.[area]?.[action]),

  /** Re-read my profile + permissions from the server and keep them locally. */
  refreshUser: async () => {
    const me = await api('/api/auth/session');
    if (me?.id) storage.auth.setUser({ ...me });
    return me;
  },
};

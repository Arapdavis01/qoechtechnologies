// ============================================================
// EAGLEVISION CLOUDBOARD — USER SERVICE (owner only)
// ============================================================
//   GET    /api/users
//   POST   /api/users
//   PUT    /api/users/:id
//   POST   /api/users/:id/reset-password   -> { temporary_password }
//   POST   /api/users/:id/reset-2fa
//   POST   /api/users/:id/sign-out
//   DELETE /api/users/:id
// ============================================================
import { api } from './api.js';

const id = (v) => encodeURIComponent(String(v));

export const userService = {
  list:          async () => (await api('/api/users'))?.users || [],
  create:        (body) => api('/api/users', { method: 'POST', body: JSON.stringify(body) }),
  update:        (uid, body) => api(`/api/users/${id(uid)}`, { method: 'PUT', body: JSON.stringify(body) }),
  resetPassword: (uid) => api(`/api/users/${id(uid)}/reset-password`, { method: 'POST' }),
  resetTwoFactor:(uid) => api(`/api/users/${id(uid)}/reset-2fa`, { method: 'POST' }),
  signOut:       (uid) => api(`/api/users/${id(uid)}/sign-out`, { method: 'POST' }),
  remove:        (uid) => api(`/api/users/${id(uid)}`, { method: 'DELETE' }),
};

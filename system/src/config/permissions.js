// ============================================================
// WHICH PAGE NEEDS WHICH PERMISSION
// ============================================================
// The server has the final say (it refuses what a role may not do).
// This table only decides what the screens show or hide.
// Areas and actions come from the server: backend/config/roles.js
// ============================================================
import { ROUTES } from './constants.js';

export const ROUTE_AREAS = {
  [ROUTES.DASHBOARD]:       'dashboard',
  [ROUTES.PROJECTS]:        'projects',
  [ROUTES.SHOWCASE]:        'projects',
  [ROUTES.SERVICE_PLANNER]: 'servicePlans',
  [ROUTES.SERVICE_RECORD]:  'servicePlans',
  [ROUTES.CLIENT_REQUESTS]: 'requests',
  [ROUTES.FINANCE]:         'finance',
  [ROUTES.ALERTS]:          'alerts',
  [ROUTES.MONITORING]:      'monitoring',
  [ROUTES.PEOPLE]:          'users',
  // #profile: every signed-in person
};

export const ROLE_LABELS = { owner: 'Owner', admin: 'Admin', staff: 'Staff', viewer: 'Viewer' };
export const ROLE_HELP = {
  owner:  'Everything, including adding people and changing roles.',
  admin:  'Everything except managing people.',
  staff:  'Day-to-day work. No finance, and cannot delete projects or requests.',
  viewer: 'Can look at everything allowed, but cannot change anything.',
};

/* ============================================================
   QOECH TECHNOLOGIES — SITE CONFIG
   ------------------------------------------------------------
   The only place that holds addresses and tunable limits.
   Never put passwords, API keys or tokens in this file: every
   file in this website is public to anyone who opens it.
   ============================================================ */

// Request-a-system form endpoint
export const WIZARD_API = 'https://api.qoechtechnologies.co.ke/api/public/system-requests';

// Form behaviour
export const STORAGE_KEY = 'qoech_wizard_v1';       // draft saved in sessionStorage
export const TOTAL_STEPS = 4;
export const SUBMIT_TIMEOUT_MS = 60000;             // free hosting can take ~50s to wake
export const SLOW_NOTICE_MS = 5000;                 // tell the visitor we are still working

// Anti-abuse (client side; the API must enforce its own limits too)
export const MIN_FILL_MS = 4000;                    // a human needs more than 4s to fill 4 steps
export const RESUBMIT_COOLDOWN_MS = 60000;          // one request per minute per browser
export const COOLDOWN_KEY = 'qoech_last_submit';

// Client follow-up ("Track your request")
// Same server as the request form. Every lookup needs the reference code AND the e-mail address.
const API_ROOT = new URL(WIZARD_API).origin + '/api/public';
export const TRACK_API = API_ROOT + '/track';
export const TRACK_MESSAGE_API = API_ROOT + '/track/message';
export const TRACK_TIMEOUT_MS = 60000;              // free hosting can take ~50s to wake
export const FOLLOW_MIN = 5;                        // same limits as the API
export const FOLLOW_MAX = 2000;

// Live status ("Are we online?") — read-only, public, shows only the monitors we choose to publish
export const STATUS_API = API_ROOT + '/status';
export const VERIFY_API = API_ROOT + '/verify-number';   // number + printed total, rate-limited
export const STATUS_TIMEOUT_MS = 60000;             // free hosting can take ~50s to wake

// Site notices (banner shown between a start and an end time; managed in Qoech Core)
export const NOTICE_API = 'https://api.qoechtechnologies.co.ke/api/public/notices?site=website';

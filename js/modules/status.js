/* ============================================================
   LIVE STATUS
   Reads /api/public/status and fills the navbar pill, the
   "Are we online?" card and the footer line. Uses textContent
   only, so nothing from the server can inject markup.
   ============================================================ */
import { STATUS_API, STATUS_TIMEOUT_MS } from '../config.js';

const WORDS = {
  operational: 'All systems operational',
  degraded: 'Some services are slow or down',
  outage: 'Major outage',
  unknown: 'Status unavailable'
};
const SHORT = { operational: 'Online', degraded: 'Issues', outage: 'Outage', unknown: 'Status' };
const STATE_WORD = { UP: 'Operational', WARNING: 'Slow', DOWN: 'Down', PAUSED: 'Paused', UNKNOWN: 'Unknown' };

function setState(el, state) { if (el) el.dataset.state = state; }
function setText(el, text) { if (el) el.textContent = text; }

function paint(data) {
  const overall = WORDS[data.overall] ? data.overall : 'unknown';
  const nav = document.getElementById('navStatus');
  const navM = document.getElementById('navStatusMobile');
  const foot = document.getElementById('footerStatus');
  const card = document.getElementById('statusCard');
  setState(navM, overall); setText(navM && navM.querySelector('.status-text'), WORDS[overall]);
  setState(nav, overall); setState(foot, overall); setState(card, overall);
  setText(nav && nav.querySelector('.status-text'), SHORT[overall]);
  setText(foot && foot.querySelector('.status-text'), WORDS[overall]);
  setText(document.getElementById('statusOverall'), WORDS[overall]);

  const list = document.getElementById('statusList');
  const empty = document.getElementById('statusEmpty');
  const services = Array.isArray(data.services) ? data.services : [];
  if (list) {
    list.textContent = '';
    for (const s of services) {
      const li = document.createElement('li');
      li.className = 'status-row';
      li.dataset.state = String(s.state || 'UNKNOWN').toLowerCase();
      const dot = document.createElement('span'); dot.className = 'status-dot';
      const name = document.createElement('span'); name.className = 'status-name'; name.textContent = String(s.name || '');
      const up = document.createElement('span'); up.className = 'status-up';
      up.textContent = typeof s.uptime30d === 'number' ? s.uptime30d.toFixed(2) + '% last 30 days' : '';
      const st = document.createElement('span'); st.className = 'status-state'; st.textContent = STATE_WORD[s.state] || 'Unknown';
      li.append(dot, name, up, st);
      list.appendChild(li);
    }
  }
  if (empty) empty.hidden = services.length > 0;
  if (data.updatedAt) {
    const d = new Date(data.updatedAt);
    if (!Number.isNaN(d.getTime())) setText(document.getElementById('statusUpdated'), 'Updated ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }
}

function unavailable() {
  paint({ overall: 'unknown', services: [] });
  setText(document.getElementById('statusOverall'), WORDS.unknown);
}

export function initStatus() {
  if (!document.getElementById('statusCard')) return;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), STATUS_TIMEOUT_MS);
  fetch(STATUS_API, { signal: ctl.signal, headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('status ' + r.status))))
    .then(paint)
    .catch(unavailable)
    .finally(() => clearTimeout(t));
}

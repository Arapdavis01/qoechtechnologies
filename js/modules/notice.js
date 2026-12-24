/* ============================================================
   SITE NOTICE BANNER
   Shows notices set in Qoech Core for this website, between
   their start and end times. Text is inserted with textContent.
   The last answer is remembered on this device, so a visitor
   still sees a warning while the free API server wakes up.
   ============================================================ */
import { NOTICE_API } from '../config.js';

const CACHE = 'qoech_notice_cache';
const SEEN = 'qoech_notice_dismissed';
const ICON = { INFO: 'ⓘ', MAINTENANCE: '🛠', WARNING: '⚠', URGENT: '⛔' };
const KINDS = Object.keys(ICON);

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const until = (iso) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Nairobi' });
const live = (n) => n && typeof n.endsAt === 'string' && new Date(n.endsAt).getTime() > Date.now();
const safe = (list) => (Array.isArray(list) ? list.filter((n) => live(n) && KINDS.includes(n.kind) && typeof n.title === 'string' && typeof n.message === 'string') : []);

export function initNotice() {
  let list = safe(read(CACHE, []));
  let showAll = false;
  let bar = null;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const setHeight = () => document.documentElement.style.setProperty('--notice-h', bar ? `${bar.offsetHeight}px` : '0px');

  function render() {
    list = list.filter(live);
    const seen = read(SEEN, {});
    const shown = list.filter((n) => !(n.dismissible && seen[n.id] === n.version));
    if (bar) { bar.remove(); bar = null; }
    document.body.classList.toggle('has-notice', shown.length > 0);
    if (shown.length === 0) { setHeight(); return; }
    bar = el('div', 'site-notice'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Notices');
    for (const n of showAll ? shown : shown.slice(0, 1)) {
      const row = el('div', `sn sn-${n.kind}`); row.setAttribute('role', n.kind === 'URGENT' ? 'alert' : 'status');
      row.append(el('span', 'sn-ico', ICON[n.kind]));
      const text = el('span', 'sn-text');
      text.append(el('strong', '', `${n.title}. `), document.createTextNode(`${n.message} `), ...(n.showUntil === false ? [] : [el('span', 'sn-until', `Until ${until(n.endsAt)} EAT.`)]));
      if (typeof n.linkUrl === 'string' && n.linkUrl.startsWith('https://')) {
        const a = el('a', '', 'More details'); a.href = n.linkUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
        text.append(document.createTextNode(' '), a);
      }
      row.append(text);
      if (shown.length > 1 && !showAll) { const m = el('button', 'sn-more', `+${shown.length - 1} more`); m.type = 'button'; m.addEventListener('click', () => { showAll = true; render(); }); row.append(m); }
      if (n.dismissible) {
        const x = el('button', 'sn-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Dismiss this notice');
        x.addEventListener('click', () => { write(SEEN, { ...read(SEEN, {}), [n.id]: n.version }); render(); });
        row.append(x);
      }
      bar.append(row);
    }
    document.body.prepend(bar); setHeight();
  }

  async function load() {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(NOTICE_API, { signal: ctl.signal, headers: { Accept: 'application/json' } });
      if (!r.ok) return;
      list = safe(await r.json()); write(CACHE, list); render();
    } catch { /* offline or the server is waking up: keep what we have */ } finally { clearTimeout(timer); }
  }

  render(); void load();
  setInterval(render, 15000);
  setInterval(() => void load(), 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void load(); });
  window.addEventListener('resize', setHeight);
}

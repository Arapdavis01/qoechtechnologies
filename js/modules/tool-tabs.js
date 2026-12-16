/* ============================================================
   TRACK / CHECK A DOCUMENT / LIVE STATUS — one section, three tabs
   Links to #track, #verify or #status open the matching tab.
   ============================================================ */
const MAP = { '#track': 'tabTrack', '#verify': 'tabVerify', '#status': 'tabStatus' };

export function initToolTabs() {
  const tabs = Array.from(document.querySelectorAll('.duo-tab'));
  if (!tabs.length) return;

  function open(tab, focus) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) t.removeAttribute('tabindex'); else t.setAttribute('tabindex', '-1');
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    if (focus) tab.focus();
  }

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => open(t, false));
    t.addEventListener('keydown', (e) => {
      const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (!keys.includes(e.key)) return;
      e.preventDefault();
      let n = i;
      if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
      if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') n = 0;
      if (e.key === 'End') n = tabs.length - 1;
      open(tabs[n], true);
    });
  });

  const fromHash = (h) => { const id = MAP[h]; const t = id && document.getElementById(id); if (t) open(t, false); };
  const first = window.__toolHash || window.location.hash;
  fromHash(first);
  if (window.__toolHash) {
    // Opened from a link such as qoechtechnologies.co.ke/verify: go to the section once the loader has finished.
    setTimeout(() => {
      const target = document.getElementById('track'); const nav = document.getElementById('navbar');
      if (!target) return;
      const top = target.getBoundingClientRect().top + window.pageYOffset - (nav ? nav.getBoundingClientRect().bottom : 72) - 10;
      window.scrollTo({ top, behavior: 'smooth' });
    }, 1800);
  }
  window.addEventListener('hashchange', () => fromHash(window.location.hash));
  // Anchor links smooth-scroll without a hashchange, so open the tab on click as well.
  document.querySelectorAll('a[href="#track"], a[href="#verify"], a[href="#status"]').forEach((a) => {
    a.addEventListener('click', () => fromHash(a.getAttribute('href')));
  });
}

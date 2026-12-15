/* ============================================================
   01. PRELOADER
   Hides once the page has loaded, but never before the logo
   animation has had time to play (about 1.3 seconds in total).
   ============================================================ */
const MIN_SHOW_MS = 1400;

export function initPreloader() {
  window.addEventListener('load', () => {
    const preloader = document.getElementById('preloader');
    if (!preloader) return;
    const wait = Math.max(0, MIN_SHOW_MS - performance.now());
    setTimeout(() => preloader.classList.add('hidden'), wait);
  });
}

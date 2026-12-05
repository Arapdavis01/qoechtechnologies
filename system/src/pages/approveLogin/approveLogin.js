// ============================================================
// EAGLEVISION CLOUDBOARD — APPROVE A SIGN-IN (phone)
// ============================================================
// Reached by scanning the QR code on the computer's sign-in page.
// The phone must already be signed in. The person types the
// 4-digit number shown on the computer to approve it.
//
// URL: #approve-login?session=<token>
// ============================================================

import { authService }     from '../../services/authService.js';
import { escapeHtml }      from '../../utils/dom.js';
import { registerCleanup } from '../../utils/pageLifecycle.js';
import { ROUTES }          from '../../config/constants.js';

const PENDING_KEY = 'pending_approve';          // lets the sign-in page send them back here afterwards
const icon = (n) => `<i class="fas fa-${n}" aria-hidden="true"></i>`;

const remember = (v) => { try { sessionStorage.setItem(PENDING_KEY, v); } catch (_) { /* ignore */ } };
const forget   = () => { try { sessionStorage.removeItem(PENDING_KEY); } catch (_) { /* ignore */ } };

/** "Chrome on Windows" from a user-agent string (best effort, display only). */
function describeDevice(ua = '') {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'A browser';
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android'
    : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown system';
  return `${browser} on ${os}`;
}

const shell = (inner) => `<div class="lg-approve"><div class="lg-card">${inner}</div></div>`;


export async function approveLoginPage() {
  const app = document.getElementById('app');
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const session = params.get('session') || '';

  if (!session) {
    app.innerHTML = shell(`
      <div class="lg-badge">${icon('triangle-exclamation')}</div>
      <header class="lg-head lg-head--center"><h2>Invalid link</h2><p>This QR link is incomplete. Scan the code on the computer again.</p></header>
      <a href="#login" class="lg-btn lg-btn--primary"><span>Go to sign in</span></a>`);
    return;
  }

  // Remember the request so we can come back after signing in
  remember(session);

  // ---------- not signed in on this phone ----------
  if (!authService.isAuthenticated()) {
    app.innerHTML = shell(`
      <div class="lg-badge">${icon('mobile-screen-button')}</div>
      <header class="lg-head lg-head--center">
        <h2>Sign in on this phone first</h2>
        <p>To approve a computer, this phone must already be signed in. Sign in here, and you will come straight back.</p>
      </header>
      <a href="#login" class="lg-btn lg-btn--primary"><span>Sign in on this phone</span>${icon('arrow-right')}</a>`);
    return;
  }

  // ---------- signed in: who is asking? ----------
  app.innerHTML = shell(`<div class="lg-badge">${icon('shield-halved')}</div><p class="lg-muted">Checking the request…</p>`);

  let info;
  try {
    info = await authService.getLoginSessionInfo(session);
  } catch (err) {
    forget();
    app.innerHTML = shell(`
      <div class="lg-badge">${icon('clock')}</div>
      <header class="lg-head lg-head--center"><h2>This code has expired</h2><p>${escapeHtml(err.message || 'Start again on the computer.')}</p></header>
      <a href="${ROUTES.DASHBOARD}" class="lg-btn lg-btn--ghost"><span>Open the dashboard</span></a>`);
    return;
  }

  const who = authService.getCurrentEmail() || 'your account';
  app.innerHTML = shell(`
    <div class="lg-badge">${icon('shield-halved')}</div>
    <header class="lg-head lg-head--center">
      <h2>Approve this sign-in?</h2>
      <p>Someone is signing in as <strong>${escapeHtml(who)}</strong> on another device. Only approve it if it is you.</p>
    </header>
    <ul class="lg-approve-facts">
      <li><span>Device</span><b>${escapeHtml(describeDevice(info.requester_ua))}</b></li>
      <li><span>Network address</span><b>${escapeHtml(info.requester_ip || 'unknown')}</b></li>
    </ul>
    <form id="f-approve" class="lg-form" novalidate>
      <label class="lg-field">
        <span class="lg-label">Type the 4-digit number shown on the computer</span>
        <input id="lg-match" class="lg-code" type="text" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0000" />
      </label>
      <p class="lg-error" role="alert"></p>
      <div class="lg-actions">
        <button type="button" class="lg-btn lg-btn--ghost" id="lg-deny">Not me</button>
        <button type="submit" class="lg-btn lg-btn--primary" id="lg-ok">Approve</button>
      </div>
    </form>`);

  const input = document.getElementById('lg-match');
  const okBtn = document.getElementById('lg-ok');
  const errEl = app.querySelector('.lg-error');
  const showError = (m) => { errEl.textContent = m || ''; errEl.classList.toggle('is-on', Boolean(m)); };
  setTimeout(() => input.focus(), 80);

  input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 4); });

  document.getElementById('lg-deny').addEventListener('click', () => {
    forget();
    app.innerHTML = shell(`
      <div class="lg-badge">${icon('ban')}</div>
      <header class="lg-head lg-head--center"><h2>Sign-in refused</h2><p>Nothing was approved. If you did not start this, consider changing your password.</p></header>
      <a href="${ROUTES.DASHBOARD}" class="lg-btn lg-btn--ghost"><span>Open the dashboard</span></a>`);
  });

  document.getElementById('f-approve').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(input.value)) { showError('Enter the 4 digits shown on the computer.'); return; }
    showError(''); okBtn.disabled = true; okBtn.textContent = 'Approving…';
    try {
      await authService.approveLoginSession(session, input.value);
      forget();
      app.innerHTML = shell(`
        <div class="lg-badge lg-badge--ok">${icon('check')}</div>
        <header class="lg-head lg-head--center"><h2>Approved</h2><p>The computer will now ask for your authenticator code. You can close this page.</p></header>
        <a href="${ROUTES.DASHBOARD}" class="lg-btn lg-btn--ghost"><span>Open the dashboard</span></a>`);
    } catch (err) {
      okBtn.disabled = false; okBtn.textContent = 'Approve';
      showError(err.message || 'Could not approve.');
      input.value = ''; input.focus();
      if (/cancel|expired|already/i.test(err.message || '')) { forget(); okBtn.disabled = true; }
    }
  });

  registerCleanup(() => {});
}

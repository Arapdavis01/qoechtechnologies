// ============================================================
// EAGLEVISION CLOUDBOARD — SIGN-IN PAGE
// ============================================================
// One card that changes "stage" as the person moves through sign-in:
//
//   password  -> e-mail / phone / staff ID + password   (or "Sign in with QR code")
//   qr        -> QR code + 4-digit number to type on a phone that is already signed in
//   totp      -> 6-digit code from the authenticator app (or a backup code)
//   setup     -> first time only: scan a QR with the authenticator app
//   backup    -> one-time backup codes shown after set-up
//   newpass   -> choose a new password (first sign-in or after a reset)
//
// Both the password path and the QR path end at the authenticator code.
// ============================================================

import { authService }     from '../../services/authService.js';
import { escapeHtml, escapeAttr } from '../../utils/dom.js';
import { storage }         from '../../utils/storage.js';
import { registerCleanup } from '../../utils/pageLifecycle.js';
import { qrSvg }           from '../../utils/qr.js';
import { ROUTES, STORAGE_KEYS, APP_COMPANY, APP_NAME } from '../../config/constants.js';

const QR_SECONDS = 120;
const QR_POLL_MS = 2000;
const PENDING_APPROVE_KEY = 'pending_approve';      // sessionStorage: QR link opened while signed out

const STAGES_WITH_STEPPER = ['password', 'totp', 'setup'];


// ============================================================
// SMALL HELPERS
// ============================================================
const $ = (root, sel) => root.querySelector(sel);

function readSession(key) { try { return sessionStorage.getItem(key); } catch (_) { return null; } }
function clearSession(key) { try { sessionStorage.removeItem(key); } catch (_) { /* ignore */ } }

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (_) { return false; }
}

function groupKey(secret) { return String(secret || '').replace(/(.{4})/g, '$1 ').trim(); }

function passwordProblem(pw) {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use both letters and numbers.';
  return '';
}

const icon = (name) => `<i class="fas fa-${name}" aria-hidden="true"></i>`;


// ============================================================
// PAGE ENTRY
// ============================================================
export async function loginPage() {
  if (authService.isAuthenticated()) {
    location.hash = ROUTES.DASHBOARD;
    return;
  }

  const app = document.getElementById('app');
  const isMobile = window.matchMedia('(pointer: coarse)').matches;
  const year = new Date().getFullYear();

  let remembered = ''; let rememberOn = false;
  try {
    remembered = storage.getString(STORAGE_KEYS.REMEMBER_EMAIL, '');
    rememberOn = storage.getBool(STORAGE_KEYS.REMEMBER_FLAG, false);
  } catch (_) { /* storage blocked */ }

  // What we remember while moving between stages
  const ctx = {
    password: '',          // kept in memory only, so a forced password change does not ask for it twice
    mfaToken: '', setupToken: '',
    secret: '', otpauth: '', backupCodes: [],
    via: 'password',       // 'password' | 'qr'
  };
  let timers = [];
  const stopTimers = () => { timers.forEach((t) => { clearInterval(t); clearTimeout(t); }); timers = []; };
  registerCleanup(stopTimers);

  app.innerHTML = `
    <div class="lg-page">
      <aside class="lg-hero" aria-hidden="false">
        <div class="lg-hero-glow lg-hero-glow--a"></div>
        <div class="lg-hero-glow lg-hero-glow--b"></div>
        <div class="lg-hero-grid"></div>
        <div class="lg-hero-inner">
          <div class="lg-brand">
            <img src="assets/images/qoech-q.jpg" alt="" width="52" height="52" />
            <div>
              <span class="lg-brand-name">${escapeHtml(APP_COMPANY)}</span>
              <span class="lg-brand-product">${escapeHtml(APP_NAME)}</span>
            </div>
          </div>

          <h1 class="lg-hero-title">Every system you run,<br /><em>in one calm view.</em></h1>
          <p class="lg-hero-text">Live monitoring, client requests, finance and maintenance — protected by two-step verification.</p>

          <ul class="lg-hero-points">
            <li>${icon('satellite-dish')}<div><strong>Live monitoring</strong><span>Know the moment a site goes quiet.</span></div></li>
            <li>${icon('inbox')}<div><strong>Client requests</strong><span>Reply and track every project request.</span></div></li>
            <li>${icon('shield-halved')}<div><strong>Locked down</strong><span>Password plus an authenticator code, every time.</span></div></li>
          </ul>

          <p class="lg-hero-foot">© ${year} <strong>${escapeHtml(APP_COMPANY)}</strong></p>
        </div>
      </aside>

      <main class="lg-main">
        <div class="lg-card">
          <div class="lg-mobile-brand">
            <img src="assets/images/qoech-q.jpg" alt="" width="40" height="40" />
            <div><span class="lg-brand-name">${escapeHtml(APP_COMPANY)}</span><span class="lg-brand-product">${escapeHtml(APP_NAME)}</span></div>
          </div>
          <ol class="lg-steps" id="lg-steps" aria-label="Sign-in progress">
            <li class="is-current" data-step="1"><span>1</span> Password</li>
            <li data-step="2"><span>2</span> Verify</li>
          </ol>
          <div class="lg-stage" id="lg-stage" tabindex="-1"></div>
        </div>
        <p class="lg-legal">Authorised staff only. Sign-ins are recorded.</p>
      </main>
    </div>`;

  const stageEl = document.getElementById('lg-stage');
  const stepsEl = document.getElementById('lg-steps');

  // ---------- shared widgets ----------
  const showError = (msg) => {
    const el = $(stageEl, '.lg-error');
    if (el) { el.textContent = msg || ''; el.classList.toggle('is-on', Boolean(msg)); }
  };
  const setBusy = (btn, busy, busyText) => {
    if (!btn) return;
    if (busy) { btn.dataset.label = btn.innerHTML; btn.innerHTML = `<span class="lg-spin" aria-hidden="true"></span><span>${escapeHtml(busyText)}</span>`; }
    else if (btn.dataset.label) { btn.innerHTML = btn.dataset.label; }
    btn.disabled = busy;
  };
  const shake = (el) => { if (!el) return; el.classList.remove('lg-shake'); void el.offsetWidth; el.classList.add('lg-shake'); };

  function setStepper(stage) {
    const on = STAGES_WITH_STEPPER.includes(stage);
    stepsEl.hidden = !on;
    if (!on) return;
    const second = stage !== 'password';
    stepsEl.querySelectorAll('li').forEach((li) => {
      const n = Number(li.dataset.step);
      li.classList.toggle('is-current', second ? n === 2 : n === 1);
      li.classList.toggle('is-done', second && n === 1);
    });
  }

  function go(stage, data = {}) {
    stopTimers();
    setStepper(stage);
    stageEl.className = 'lg-stage lg-enter';
    const view = VIEWS[stage](data);
    stageEl.innerHTML = view.html;
    view.bind?.();
    const first = stageEl.querySelector('[data-autofocus]');
    if (first) setTimeout(() => first.focus(), 60); else stageEl.focus({ preventScroll: true });
  }

  // ---------- after a successful sign-in ----------
  function finish() {
    const user = storage.auth.getUser();
    if (user?.must_change_password) { go('newpass'); return; }     // keeps ctx.password for that step
    ctx.password = '';
    const pending = readSession(PENDING_APPROVE_KEY);
    if (pending) {
      clearSession(PENDING_APPROVE_KEY);
      location.hash = `${ROUTES.APPROVE_LOGIN}?session=${encodeURIComponent(pending)}`;
      return;
    }
    location.hash = ROUTES.DASHBOARD;
  }

  // Handle the server's answer to "login" / "QR approved"
  function route(data) {
    if (data.step === 'totp')  { ctx.mfaToken = data.mfa_token; go('totp'); return; }
    if (data.step === 'setup') { ctx.setupToken = data.setup_token; go('setup'); return; }
    finish();
  }

  // ============================================================
  // VIEWS
  // ============================================================
  const VIEWS = {

    // ---------------------------------------------------------- password
    password: (d = {}) => ({
      html: `
        <header class="lg-head">
          <h2>Welcome back</h2>
          <p>Sign in with your e-mail, phone number or staff ID.</p>
        </header>
        <form id="f-pass" class="lg-form" novalidate>
          <label class="lg-field">
            <span class="lg-label">E-mail, phone or staff ID</span>
            <span class="lg-input-wrap">${icon('user')}
              <input id="lg-id" name="identifier" type="text" autocomplete="username" autocapitalize="none" spellcheck="false"
                     placeholder="E-mail, phone or staff ID" maxlength="254"
                     value="${escapeAttr(d.identifier ?? remembered)}" data-autofocus required />
            </span>
          </label>
          <label class="lg-field">
            <span class="lg-label">Password</span>
            <span class="lg-input-wrap">${icon('lock')}
              <input id="lg-pw" name="password" type="password" autocomplete="current-password" placeholder="Your password" maxlength="200" required />
              <button type="button" class="lg-eye" id="lg-eye" aria-label="Show password" tabindex="-1">${icon('eye')}</button>
            </span>
            <span class="lg-caps" id="lg-caps" hidden>${icon('triangle-exclamation')} Caps Lock is on</span>
          </label>
          <div class="lg-row">
            <label class="lg-check"><input type="checkbox" id="lg-remember" ${rememberOn ? 'checked' : ''}/><span>Remember me</span></label>
            <button type="button" class="lg-link" id="lg-forgot">Forgot password?</button>
          </div>
          <p class="lg-error ${d.error ? 'is-on' : ''}" role="alert">${escapeHtml(d.error || '')}</p>
          <button type="submit" class="lg-btn lg-btn--primary" id="lg-submit"><span>Continue</span>${icon('arrow-right')}</button>
        </form>
        ${isMobile ? '' : `
        <div class="lg-or"><span>or</span></div>
        <button type="button" class="lg-btn lg-btn--ghost" id="lg-qr">${icon('qrcode')}<span>Sign in with QR code</span></button>`}
        <p class="lg-help">Need access? <button type="button" class="lg-link" id="lg-contact">Contact ${escapeHtml(APP_COMPANY)}</button></p>`,
      bind() {
        const form = $(stageEl, '#f-pass'); const idIn = $(stageEl, '#lg-id'); const pwIn = $(stageEl, '#lg-pw');
        $(stageEl, '#lg-eye').addEventListener('click', () => {
          const hide = pwIn.type === 'password';
          pwIn.type = hide ? 'text' : 'password';
          $(stageEl, '#lg-eye').innerHTML = icon(hide ? 'eye-slash' : 'eye');
          $(stageEl, '#lg-eye').setAttribute('aria-label', hide ? 'Hide password' : 'Show password');
        });
        pwIn.addEventListener('keyup', (e) => { $(stageEl, '#lg-caps').hidden = !(e.getModifierState && e.getModifierState('CapsLock')); });
        pwIn.addEventListener('blur', () => { $(stageEl, '#lg-caps').hidden = true; });
        idIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pwIn.focus(); } });
        $(stageEl, '#lg-forgot').addEventListener('click', () => showError('Ask the owner to reset your password.'));
        $(stageEl, '#lg-contact').addEventListener('click', () => showError(`Ask ${APP_COMPANY} to add you as a user.`));
        $(stageEl, '#lg-qr')?.addEventListener('click', () => go('qr'));

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const identifier = idIn.value.trim(); const password = pwIn.value;
          showError('');
          if (!identifier || !password) { showError('Enter who you are and your password.'); shake(identifier ? pwIn : idIn); return; }
          const btn = $(stageEl, '#lg-submit');
          setBusy(btn, true, 'Checking…'); idIn.disabled = pwIn.disabled = true;
          try {
            const data = await authService.login(identifier, password);
            try {
              if ($(stageEl, '#lg-remember')?.checked) { storage.setString(STORAGE_KEYS.REMEMBER_EMAIL, identifier); storage.setBool(STORAGE_KEYS.REMEMBER_FLAG, true); }
              else { storage.remove(STORAGE_KEYS.REMEMBER_EMAIL); storage.remove(STORAGE_KEYS.REMEMBER_FLAG); }
            } catch (_) { /* ignore */ }
            ctx.password = password; ctx.via = 'password';
            route(data);
          } catch (err) {
            setBusy(btn, false); idIn.disabled = pwIn.disabled = false;
            showError(err.status === 429 ? 'Too many attempts. Please wait a few minutes.' : (err.message || 'Sign-in failed.'));
            pwIn.value = ''; shake(pwIn); pwIn.focus();
          }
        });
      },
    }),

    // ---------------------------------------------------------- qr
    qr: () => ({
      html: `
        <button type="button" class="lg-back" id="lg-back">${icon('arrow-left')} Back</button>
        <header class="lg-head">
          <h2>Sign in with your phone</h2>
          <p>Use a phone where you are <strong>already signed in</strong>.</p>
        </header>
        <div class="lg-qr-box" id="lg-qr-box"><span class="lg-spin lg-spin--dark" aria-label="Loading"></span></div>
        <div class="lg-match" id="lg-match" hidden>
          <span>Type this number on your phone</span>
          <strong id="lg-match-code" aria-live="polite">----</strong>
        </div>
        <ol class="lg-howto lg-howto--tight">
          <li>Open the dashboard on your phone and scan the code.</li>
          <li>Type the number shown above to approve.</li>
          <li>Then enter your authenticator code here.</li>
        </ol>
        <p class="lg-timer" id="lg-timer" aria-live="off">Preparing…</p>
        <p class="lg-error" role="alert"></p>`,
      bind() {
        $(stageEl, '#lg-back').addEventListener('click', () => go('password'));
        startQr();
      },
    }),

    // ---------------------------------------------------------- totp
    totp: (d = {}) => ({
      html: `
        <button type="button" class="lg-back" id="lg-back">${icon('arrow-left')} Start again</button>
        <div class="lg-badge">${icon('shield-halved')}</div>
        <header class="lg-head lg-head--center">
          <h2>Two-step verification</h2>
          <p id="lg-totp-help">${ctx.via === 'qr' ? 'Approved on your phone. ' : ''}Enter the 6-digit code from your authenticator app.</p>
        </header>
        <form id="f-totp" class="lg-form" novalidate>
          <label class="lg-field">
            <span class="lg-sr">Verification code</span>
            <input id="lg-code" class="lg-code" type="text" inputmode="numeric" autocomplete="one-time-code"
                   maxlength="7" placeholder="000 000" data-autofocus />
          </label>
          <p class="lg-error ${d.error ? 'is-on' : ''}" role="alert">${escapeHtml(d.error || '')}</p>
          <button type="submit" class="lg-btn lg-btn--primary" id="lg-submit"><span>Verify and sign in</span>${icon('arrow-right')}</button>
        </form>
        <p class="lg-help"><button type="button" class="lg-link" id="lg-backup-toggle">Lost your phone? Use a backup code</button></p>`,
      bind() {
        const input = $(stageEl, '#lg-code'); const form = $(stageEl, '#f-totp'); let backupMode = false; let busy = false;
        const tidy = () => {
          if (backupMode) { input.value = input.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 11); return; }
          const digits = input.value.replace(/\D/g, '').slice(0, 6);
          input.value = digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;
          if (digits.length === 6) form.requestSubmit();     // sign in as soon as the 6th digit is typed
        };
        input.addEventListener('input', tidy);
        $(stageEl, '#lg-back').addEventListener('click', () => go('password'));
        $(stageEl, '#lg-backup-toggle').addEventListener('click', (e) => {
          backupMode = !backupMode; input.value = '';
          input.inputMode = backupMode ? 'text' : 'numeric'; input.maxLength = backupMode ? 11 : 7;
          input.placeholder = backupMode ? 'XXXXX-XXXXX' : '000 000';
          input.classList.toggle('lg-code--text', backupMode);
          $(stageEl, '#lg-totp-help').textContent = backupMode ? 'Enter one of your backup codes. Each one works only once.' : 'Enter the 6-digit code from your authenticator app.';
          e.currentTarget.textContent = backupMode ? 'Use the authenticator app instead' : 'Lost your phone? Use a backup code';
          showError(''); input.focus();
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (busy) return;
          const code = input.value.trim();
          if (!code) { showError('Enter the code.'); shake(input); return; }
          busy = true; showError('');
          const btn = $(stageEl, '#lg-submit'); setBusy(btn, true, 'Verifying…'); input.disabled = true;
          try {
            const data = await authService.verifyTwoFactor(ctx.mfaToken, code);
            if (typeof data.backup_codes_left === 'number' && data.backup_codes_left <= 2) {
              try { sessionStorage.setItem('ev_notice', `You have only ${data.backup_codes_left} backup code(s) left. Make new ones in your profile.`); } catch (_) { /* ignore */ }
            }
            finish();
          } catch (err) {
            busy = false; setBusy(btn, false); input.disabled = false;
            if (/sign in again|expired/i.test(err.message || '')) { go('password', { error: 'That step timed out. Please sign in again.' }); return; }
            showError(err.status === 429 ? 'Too many wrong codes. This account is paused for 15 minutes.' : (err.message || 'That code is not right.'));
            input.value = ''; shake(input); input.focus();
          }
        });
      },
    }),

    // ---------------------------------------------------------- setup
    setup: () => ({
      html: `
        <header class="lg-head">
          <h2>Set up two-step verification</h2>
          <p>One quick step makes your account much safer. It takes about a minute.</p>
        </header>
        <ol class="lg-howto">
          <li>Install <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong> or <strong>Authy</strong> on your phone.</li>
          <li>In the app choose <em>Add account</em> and scan this code.</li>
        </ol>
        <div class="lg-qr-box" id="lg-qr-box"><span class="lg-spin lg-spin--dark" aria-label="Loading"></span></div>
        <details class="lg-manual">
          <summary>Can’t scan? Type the key instead</summary>
          <div class="lg-key"><code id="lg-key">…</code><button type="button" class="lg-mini" id="lg-copy-key">Copy</button></div>
        </details>
        <form id="f-setup" class="lg-form" novalidate>
          <label class="lg-field">
            <span class="lg-label">3. Enter the 6-digit code the app shows</span>
            <input id="lg-code" class="lg-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000 000" />
          </label>
          <p class="lg-error" role="alert"></p>
          <button type="submit" class="lg-btn lg-btn--primary" id="lg-submit" disabled><span>Turn on and continue</span>${icon('arrow-right')}</button>
        </form>
        <p class="lg-help"><button type="button" class="lg-link" id="lg-back">Cancel</button></p>`,
      async bind() {
        const input = $(stageEl, '#lg-code'); const form = $(stageEl, '#f-setup'); const btn = $(stageEl, '#lg-submit');
        $(stageEl, '#lg-back').addEventListener('click', () => go('password'));
        input.addEventListener('input', () => {
          const digits = input.value.replace(/\D/g, '').slice(0, 6);
          input.value = digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3)}` : digits;
        });
        try {
          const s = await authService.startTwoFactorSetup(ctx.setupToken);
          ctx.secret = s.secret; ctx.otpauth = s.otpauth_url;
          $(stageEl, '#lg-qr-box').innerHTML = qrSvg(ctx.otpauth, { label: 'Authenticator set-up code' });
          $(stageEl, '#lg-key').textContent = groupKey(ctx.secret);
          btn.disabled = false; input.focus();
        } catch (err) {
          if (/sign in again|expired/i.test(err.message || '')) { go('password', { error: 'That step timed out. Please sign in again.' }); return; }
          $(stageEl, '#lg-qr-box').innerHTML = '<p class="lg-muted">Could not load the set-up code.</p>';
          showError(err.message || 'Could not start set-up.');
        }
        $(stageEl, '#lg-copy-key').addEventListener('click', async (e) => {
          const ok = await copyText(ctx.secret); e.currentTarget.textContent = ok ? 'Copied' : 'Select and copy';
        });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const code = input.value.replace(/\D/g, '');
          if (code.length !== 6) { showError('Enter the 6 digits from the app.'); shake(input); return; }
          showError(''); setBusy(btn, true, 'Checking…'); input.disabled = true;
          try {
            const data = await authService.confirmTwoFactorSetup(code, ctx.setupToken);
            ctx.backupCodes = data.backup_codes || []; ctx.setupToken = '';
            go('backup');
          } catch (err) {
            setBusy(btn, false); input.disabled = false;
            if (/sign in again|expired/i.test(err.message || '')) { go('password', { error: 'That step timed out. Please sign in again.' }); return; }
            showError(err.message || 'That code is not right.'); input.value = ''; shake(input); input.focus();
          }
        });
      },
    }),

    // ---------------------------------------------------------- backup codes
    backup: () => ({
      html: `
        <div class="lg-badge lg-badge--ok">${icon('circle-check')}</div>
        <header class="lg-head lg-head--center">
          <h2>Two-step verification is on</h2>
          <p>Save these backup codes. If you lose your phone, each code lets you in <strong>once</strong>. They are shown only now.</p>
        </header>
        <ul class="lg-codes" aria-label="Backup codes">${ctx.backupCodes.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
        <div class="lg-actions">
          <button type="button" class="lg-btn lg-btn--ghost lg-btn--sm" id="lg-copy">${icon('copy')}<span>Copy</span></button>
          <button type="button" class="lg-btn lg-btn--ghost lg-btn--sm" id="lg-download">${icon('download')}<span>Download</span></button>
        </div>
        <label class="lg-check lg-check--block"><input type="checkbox" id="lg-saved"/><span>I have saved these codes somewhere safe.</span></label>
        <button type="button" class="lg-btn lg-btn--primary" id="lg-continue" disabled><span>Continue</span>${icon('arrow-right')}</button>`,
      bind() {
        const text = ctx.backupCodes.join('\n');
        $(stageEl, '#lg-copy').addEventListener('click', async (e) => {
          const ok = await copyText(text); e.currentTarget.querySelector('span').textContent = ok ? 'Copied' : 'Select and copy';
        });
        $(stageEl, '#lg-download').addEventListener('click', () => {
          const who = storage.auth.getUser()?.email || '';
          const body = `${APP_COMPANY} — ${APP_NAME} backup codes\nAccount: ${who}\nMade: ${new Date().toISOString().slice(0, 10)}\n\nEach code works once.\n\n${text}\n`;
          const url = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
          const a = document.createElement('a'); a.href = url; a.download = 'eaglevision-backup-codes.txt';
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        const saved = $(stageEl, '#lg-saved'); const cont = $(stageEl, '#lg-continue');
        saved.addEventListener('change', () => { cont.disabled = !saved.checked; });
        cont.addEventListener('click', () => { ctx.backupCodes = []; finish(); });
      },
    }),

    // ---------------------------------------------------------- new password
    newpass: () => ({
      html: `
        <div class="lg-badge">${icon('key')}</div>
        <header class="lg-head lg-head--center">
          <h2>Choose your own password</h2>
          <p>You are using a temporary password. Pick a new one that only you know.</p>
        </header>
        <form id="f-new" class="lg-form" novalidate>
          ${ctx.password ? '' : `
          <label class="lg-field"><span class="lg-label">Current password</span>
            <span class="lg-input-wrap">${icon('lock')}<input id="lg-cur" type="password" autocomplete="current-password" maxlength="200" data-autofocus /></span></label>`}
          <label class="lg-field"><span class="lg-label">New password</span>
            <span class="lg-input-wrap">${icon('key')}<input id="lg-new" type="password" autocomplete="new-password" maxlength="200" placeholder="At least 10 characters" ${ctx.password ? 'data-autofocus' : ''} /></span>
            <span class="lg-meter" id="lg-meter" aria-hidden="true"><i></i></span>
            <span class="lg-hint" id="lg-hint">At least 10 characters, with letters and numbers.</span></label>
          <label class="lg-field"><span class="lg-label">Repeat new password</span>
            <span class="lg-input-wrap">${icon('key')}<input id="lg-new2" type="password" autocomplete="new-password" maxlength="200" /></span></label>
          <p class="lg-error" role="alert"></p>
          <button type="submit" class="lg-btn lg-btn--primary" id="lg-submit"><span>Save and continue</span>${icon('arrow-right')}</button>
        </form>`,
      bind() {
        const n1 = $(stageEl, '#lg-new'); const n2 = $(stageEl, '#lg-new2'); const meter = $(stageEl, '#lg-meter');
        n1.addEventListener('input', () => {
          const v = n1.value; let score = 0;
          if (v.length >= 10) score += 1; if (v.length >= 14) score += 1; if (/[A-Za-z]/.test(v) && /\d/.test(v)) score += 1; if (/[^A-Za-z0-9]/.test(v)) score += 1;
          meter.dataset.score = String(v ? score : 0);
        });
        $(stageEl, '#f-new').addEventListener('submit', async (e) => {
          e.preventDefault(); showError('');
          const cur = ctx.password || $(stageEl, '#lg-cur')?.value || '';
          const prob = passwordProblem(n1.value);
          if (!cur) { showError('Enter your current password.'); return; }
          if (prob) { showError(prob); shake(n1); return; }
          if (n1.value !== n2.value) { showError('The two passwords do not match.'); shake(n2); return; }
          const btn = $(stageEl, '#lg-submit'); setBusy(btn, true, 'Saving…');
          try {
            await authService.changePassword(cur, n1.value);
            const u = storage.auth.getUser(); if (u) storage.auth.setUser({ ...u, must_change_password: false });
            ctx.password = '';
            finish();
          } catch (err) { setBusy(btn, false); showError(err.message || 'Could not change the password.'); shake(n1); }
        });
      },
    }),
  };


  // ============================================================
  // QR SIGN-IN (laptop side)
  // ============================================================
  async function startQr() {
    const box = $(stageEl, '#lg-qr-box'); const timerEl = $(stageEl, '#lg-timer');
    try {
      const s = await authService.generateLoginSession();
      const url = `${location.origin}${location.pathname}#approve-login?session=${encodeURIComponent(s.session_token)}`;
      box.innerHTML = qrSvg(url, { label: 'Sign-in QR code' });
      $(stageEl, '#lg-match-code').textContent = s.match_code;
      $(stageEl, '#lg-match').hidden = false;

      let left = QR_SECONDS;
      const fmt = () => `Expires in ${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
      timerEl.textContent = fmt();
      timers.push(setInterval(() => {
        left -= 1;
        if (left <= 0) { go('password', { error: 'The QR code expired. Please try again.' }); return; }
        timerEl.textContent = fmt();
      }, 1000));

      let polling = false;
      timers.push(setInterval(async () => {
        if (polling) return; polling = true;
        try {
          const st = await authService.checkLoginSessionStatus(s.session_token);
          if (st.status === 'approved') {
            stopTimers(); ctx.via = 'qr';
            if (st.step === 'done' && st.token) { storage.auth.setToken(st.token); if (st.user) storage.auth.setUser(st.user); finish(); return; }
            route(st);
          } else if (st.status === 'expired' || st.status === 'used') {
            go('password', { error: 'That QR code was cancelled or expired. Please try again.' });
          }
        } catch (_) { /* a missed poll is fine; try again in 2 seconds */ } finally { polling = false; }
      }, QR_POLL_MS));
    } catch (err) {
      box.innerHTML = '<p class="lg-muted">Could not start QR sign-in.</p>';
      showError(err.message || 'Could not start QR sign-in.');
    }
  }

  go('password');
}

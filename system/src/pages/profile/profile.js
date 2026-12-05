// ============================================================
// EAGLEVISION CLOUDBOARD — MY PROFILE
// ============================================================
// Name and phone, change password, two-step verification
// (turn on / new backup codes), sign out.
// ============================================================

import { renderSidebar, initSidebar } from '../../components/sidebar.js';
import { showModal }                  from '../../components/modal.js';
import { authService }                from '../../services/authService.js';
import { showToast }                  from '../../utils/notifications.js';
import { escapeHtml, escapeAttr }     from '../../utils/dom.js';
import { qrSvg }                      from '../../utils/qr.js';
import { ROLE_LABELS, ROLE_HELP }     from '../../config/permissions.js';
import { ROUTES }                     from '../../config/constants.js';

const icon = (n) => `<i class="fas fa-${n}" aria-hidden="true"></i>`;
const problem = (pw) => (pw.length < 10 ? 'Use at least 10 characters.' : (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) ? 'Use both letters and numbers.' : '');

export async function profilePage() {
  const app = document.getElementById('app');
  app.innerHTML = `${renderSidebar()}<div class="main-content pp-page"><p class="pp-muted">Loading…</p></div>`;
  initSidebar();

  let me;
  try { me = await authService.refreshUser(); } catch (err) { me = authService.getCurrentUser() || {}; }
  const main = app.querySelector('.main-content');

  main.innerHTML = `
    <div class="pp-header"><div><h2>My profile</h2><p class="pp-sub">Your details and how your account is protected.</p></div></div>
    <div class="pp-grid">
      <section class="card pp-panel">
        <h3>${icon('user')} Details</h3>
        <div class="pp-id"><span class="pp-role pp-role--${escapeAttr(me.role)}">${escapeHtml(ROLE_LABELS[me.role] || me.role || '')}</span><span class="pp-muted">${escapeHtml(ROLE_HELP[me.role] || '')}</span></div>
        <form id="pf-details" class="pp-form" novalidate>
          <label>E-mail<input value="${escapeAttr(me.email || '')}" disabled /></label>
          ${me.staff_id ? `<label>Staff ID<input value="${escapeAttr(me.staff_id)}" disabled /></label>` : ''}
          <label>Full name<input name="full_name" maxlength="100" value="${escapeAttr(me.full_name || '')}" /></label>
          <label>Phone<input name="phone" inputmode="tel" placeholder="0712 345 678" value="${escapeAttr(me.phone || '')}" /></label>
          <p class="pp-error" id="pf-d-err" role="alert"></p>
          <div class="pp-actions"><button class="btn btn-primary" type="submit">Save details</button></div>
        </form>
      </section>

      <section class="card pp-panel">
        <h3>${icon('shield-halved')} Two-step verification</h3>
        <p class="pp-status ${me.totp_enabled ? 'is-ok' : 'is-warn'}">${me.totp_enabled ? `On · ${Number(me.backup_codes_left) || 0} backup codes left` : 'Off — your account is protected by a password only.'}</p>
        ${me.totp_enabled
          ? `<p class="pp-muted">If you lose your phone, ask the owner to reset your authenticator, or sign in with a backup code.</p>
             <button type="button" class="btn btn-outline" id="pf-codes">${icon('rotate')} Make new backup codes</button>`
          : `<button type="button" class="btn btn-primary" id="pf-enable">${icon('mobile-screen')} Turn on two-step verification</button>`}
      </section>

      <section class="card pp-panel">
        <h3>${icon('key')} Password</h3>
        <form id="pf-pass" class="pp-form" novalidate>
          <label>Current password<input type="password" name="cur" autocomplete="current-password" maxlength="200" /></label>
          <label>New password<input type="password" name="n1" autocomplete="new-password" maxlength="200" placeholder="At least 10 characters, letters and numbers" /></label>
          <label>Repeat new password<input type="password" name="n2" autocomplete="new-password" maxlength="200" /></label>
          <p class="pp-error" id="pf-p-err" role="alert"></p>
          <div class="pp-actions"><button class="btn btn-primary" type="submit">Change password</button></div>
          <p class="pp-muted">Changing it signs you out on every other device.</p>
        </form>
      </section>
    </div>`;

  // ---------- details ----------
  main.querySelector('#pf-details').addEventListener('submit', async (e) => {
    e.preventDefault(); const err = main.querySelector('#pf-d-err'); err.textContent = '';
    const f = new FormData(e.currentTarget);
    try { await authService.updateProfile({ full_name: f.get('full_name'), phone: f.get('phone') || '' }); showToast('Saved', 'success'); }
    catch (er) { err.textContent = er.message || 'Could not save.'; }
  });

  // ---------- password ----------
  main.querySelector('#pf-pass').addEventListener('submit', async (e) => {
    e.preventDefault(); const err = main.querySelector('#pf-p-err'); err.textContent = '';
    const f = new FormData(e.currentTarget); const n1 = f.get('n1'); const cur = f.get('cur');
    if (!cur) { err.textContent = 'Enter your current password.'; return; }
    const p = problem(n1); if (p) { err.textContent = p; return; }
    if (n1 !== f.get('n2')) { err.textContent = 'The two passwords do not match.'; return; }
    try { await authService.changePassword(cur, n1); e.currentTarget.reset(); showToast('Password changed', 'success'); }
    catch (er) { err.textContent = er.message || 'Could not change the password.'; }
  });

  // ---------- backup codes ----------
  const showCodes = (codes) => {
    const m = showModal(`<div class="modal-body pp-modal"><h3>Your new backup codes</h3>
      <p>Save them now. Each works once, and the old codes no longer work.</p>
      <ul class="pp-codes">${codes.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
      <div class="pp-actions"><button class="btn btn-outline" id="bc-copy">Copy</button><button class="btn btn-primary" id="bc-done">I saved them</button></div></div>`, { size: 'sm', closeOnBackdrop: false });
    m.element.querySelector('#bc-copy').addEventListener('click', async (e) => { try { await navigator.clipboard.writeText(codes.join('\n')); e.currentTarget.textContent = 'Copied'; } catch (_) { /* ignore */ } });
    m.element.querySelector('#bc-done').addEventListener('click', () => { m.close(); profilePage(); });
  };
  main.querySelector('#pf-codes')?.addEventListener('click', () => {
    const m = showModal(`<div class="modal-body pp-modal"><h3>Make new backup codes</h3>
      <form class="pp-form" id="bc-form" novalidate>
        <label>Password<input type="password" name="pw" autocomplete="current-password" /></label>
        <label>Code from your authenticator app<input name="code" inputmode="numeric" maxlength="7" placeholder="000 000" autocomplete="one-time-code" /></label>
        <p class="pp-error" id="bc-err" role="alert"></p>
        <div class="pp-actions"><button type="button" class="btn btn-outline" id="bc-cancel">Cancel</button><button class="btn btn-primary" type="submit">Make codes</button></div>
      </form></div>`, { size: 'sm' });
    m.element.querySelector('#bc-cancel').addEventListener('click', () => m.close());
    m.element.querySelector('#bc-form').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const err = m.element.querySelector('#bc-err');
      try { const r = await authService.regenerateBackupCodes(f.get('pw'), String(f.get('code')).replace(/\D/g, '')); m.close(); showCodes(r.backup_codes); }
      catch (er) { err.textContent = er.message || 'Password or code is not right.'; }
    });
  });

  // ---------- turn on two-step (when optional) ----------
  main.querySelector('#pf-enable')?.addEventListener('click', async () => {
    let s; try { s = await authService.startTwoFactorSetup(); } catch (er) { showToast(er.message || 'Could not start', 'error'); return; }
    const m = showModal(`<div class="modal-body pp-modal"><h3>Turn on two-step verification</h3>
      <p>Scan this with Google Authenticator, Microsoft Authenticator or Authy, then type the 6-digit code.</p>
      <div class="pp-qr">${qrSvg(s.otpauth_url, { label: 'Authenticator set-up code' })}</div>
      <details class="pp-manual"><summary>Can’t scan? Type the key</summary><code>${escapeHtml(s.secret.replace(/(.{4})/g, '$1 ').trim())}</code></details>
      <form class="pp-form" id="en-form" novalidate>
        <label>6-digit code<input name="code" inputmode="numeric" maxlength="7" placeholder="000 000" autocomplete="one-time-code" /></label>
        <p class="pp-error" id="en-err" role="alert"></p>
        <div class="pp-actions"><button type="button" class="btn btn-outline" id="en-cancel">Cancel</button><button class="btn btn-primary" type="submit">Turn on</button></div>
      </form></div>`, { size: 'sm', closeOnBackdrop: false });
    m.element.querySelector('#en-cancel').addEventListener('click', () => m.close());
    m.element.querySelector('#en-form').addEventListener('submit', async (e) => {
      e.preventDefault(); const code = String(new FormData(e.currentTarget).get('code')).replace(/\D/g, ''); const err = m.element.querySelector('#en-err');
      try { const r = await authService.confirmTwoFactorSetup(code); m.close(); showCodes(r.backup_codes || []); }
      catch (er) { err.textContent = er.message || 'That code is not right.'; }
    });
  });
}

// ============================================================
// EAGLEVISION CLOUDBOARD — PEOPLE PAGE (owner only)
// ============================================================
// Add people, give each a role, reset a lost password or
// authenticator, switch someone off, sign them out everywhere.
// ============================================================

import { renderSidebar, initSidebar } from '../../components/sidebar.js';
import { showModal, confirmModal }    from '../../components/modal.js';
import { userService }                from '../../services/userService.js';
import { authService }                from '../../services/authService.js';
import { showToast }                  from '../../utils/notifications.js';
import { escapeHtml, escapeAttr, debounce } from '../../utils/dom.js';
import { ROLE_LABELS, ROLE_HELP }     from '../../config/permissions.js';

const ROLES = ['owner', 'admin', 'staff', 'viewer'];
const icon = (n) => `<i class="fas fa-${n}" aria-hidden="true"></i>`;

const initials = (u) => (u.full_name || u.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const when = (iso) => {
  if (!iso) return 'Never';
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};


export async function peoplePage() {
  const app = document.getElementById('app');
  app.innerHTML = `
    ${renderSidebar()}
    <div class="main-content pp-page">
      <div class="pp-header">
        <div>
          <h2>People</h2>
          <p class="pp-sub">Who can sign in, and what each person is allowed to do.</p>
        </div>
        <button type="button" class="btn btn-primary" id="pp-add">${icon('user-plus')} Add person</button>
      </div>
      <div class="pp-roles">
        ${ROLES.map((r) => `<div class="pp-role-card"><span class="pp-role pp-role--${r}">${ROLE_LABELS[r]}</span><p>${escapeHtml(ROLE_HELP[r])}</p></div>`).join('')}
      </div>
      <div class="pp-toolbar"><input type="search" id="pp-search" placeholder="Search by name, e-mail, phone or staff ID" aria-label="Search people" /></div>
      <div class="card pp-card"><div id="pp-list" class="pp-list" aria-live="polite"><p class="pp-muted">Loading…</p></div></div>
    </div>`;
  initSidebar();

  const me = authService.getCurrentUser();
  let users = [];
  const listEl = document.getElementById('pp-list');

  async function load() {
    try { users = await userService.list(); render(); }
    catch (err) { listEl.innerHTML = `<p class="pp-error">${escapeHtml(err.message || 'Could not load people.')}</p>`; }
  }

  function render() {
    const q = document.getElementById('pp-search').value.trim().toLowerCase();
    const rows = users.filter((u) => !q || [u.full_name, u.email, u.phone, u.staff_id].some((v) => String(v || '').toLowerCase().includes(q)));
    if (!rows.length) { listEl.innerHTML = '<p class="pp-muted">No one matches.</p>'; return; }
    listEl.innerHTML = rows.map((u) => `
      <div class="pp-row ${u.is_active ? '' : 'is-off'}">
        <div class="pp-avatar" aria-hidden="true">${escapeHtml(initials(u))}</div>
        <div class="pp-who">
          <strong>${escapeHtml(u.full_name || '(no name)')} ${u.id === me?.id ? '<span class="pp-you">You</span>' : ''}</strong>
          <span>${escapeHtml(u.email)}</span>
          <span class="pp-meta">${[u.staff_id, u.phone].filter(Boolean).map(escapeHtml).join(' · ') || '&nbsp;'}</span>
        </div>
        <div class="pp-tags">
          <span class="pp-role pp-role--${escapeAttr(u.role)}">${escapeHtml(ROLE_LABELS[u.role] || u.role)}</span>
          <span class="pp-pill ${u.totp_enabled ? 'is-ok' : 'is-warn'}">${icon(u.totp_enabled ? 'shield-halved' : 'triangle-exclamation')} ${u.totp_enabled ? '2-step on' : '2-step off'}</span>
          ${u.is_active ? '' : '<span class="pp-pill is-off">Switched off</span>'}
          ${u.must_change_password ? '<span class="pp-pill is-warn">Temporary password</span>' : ''}
        </div>
        <div class="pp-last"><span>Last sign-in</span><b>${escapeHtml(when(u.last_login_at))}</b></div>
        <button type="button" class="btn btn-outline btn-sm" data-manage="${escapeAttr(u.id)}">Manage</button>
      </div>`).join('');
  }

  // ---------- one-time password dialog ----------
  function showTemp(title, who, password) {
    const m = showModal(`
      <div class="modal-body pp-modal">
        <h3>${escapeHtml(title)}</h3>
        <p>Give this temporary password to <strong>${escapeHtml(who)}</strong>. It is shown <strong>only now</strong>, and they must choose their own when they sign in.</p>
        <div class="pp-temp"><code>${escapeHtml(password)}</code><button type="button" class="btn btn-outline btn-sm" id="pp-copy">Copy</button></div>
        <div class="pp-actions"><button type="button" class="btn btn-primary" id="pp-done">Done</button></div>
      </div>`, { size: 'sm' });
    m.element.querySelector('#pp-copy').addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(password); e.currentTarget.textContent = 'Copied'; } catch (_) { e.currentTarget.textContent = 'Select and copy'; }
    });
    m.element.querySelector('#pp-done').addEventListener('click', () => m.close());
  }

  // ---------- add / manage dialog ----------
  function openPerson(user) {
    const isNew = !user; const self = user && user.id === me?.id; const u = user || { role: 'staff', is_active: true };
    const m = showModal(`
      <div class="modal-body pp-modal">
        <h3>${isNew ? 'Add a person' : 'Manage ' + escapeHtml(u.full_name || u.email)}</h3>
        <form id="pp-form" class="pp-form" novalidate>
          <label>Full name<input name="full_name" maxlength="100" value="${escapeAttr(u.full_name || '')}" required /></label>
          <label>E-mail<input name="email" type="email" maxlength="254" value="${escapeAttr(u.email || '')}" required /></label>
          <div class="pp-two">
            <label>Phone <small>(optional)</small><input name="phone" inputmode="tel" placeholder="0712 345 678" value="${escapeAttr(u.phone || '')}" /></label>
            <label>Staff ID <small>(optional)</small><input name="staff_id" maxlength="20" placeholder="QT-003" value="${escapeAttr(u.staff_id || '')}" /></label>
          </div>
          <fieldset class="pp-roles-pick"><legend>Role</legend>
            ${ROLES.map((r) => `<label class="pp-choice"><input type="radio" name="role" value="${r}" ${u.role === r ? 'checked' : ''} ${self && r !== 'owner' ? 'disabled' : ''}/><span><b>${ROLE_LABELS[r]}</b><small>${escapeHtml(ROLE_HELP[r])}</small></span></label>`).join('')}
          </fieldset>
          ${isNew ? '' : `<label class="pp-switch"><input type="checkbox" name="is_active" ${u.is_active ? 'checked' : ''} ${self ? 'disabled' : ''}/><span>Allowed to sign in</span></label>`}
          <p class="pp-error" id="pp-err" role="alert"></p>
          <div class="pp-actions"><button type="button" class="btn btn-outline" id="pp-cancel">Cancel</button><button type="submit" class="btn btn-primary" id="pp-save">${isNew ? 'Add and show password' : 'Save changes'}</button></div>
        </form>
        ${isNew ? '' : `
        <div class="pp-danger">
          <h4>Account actions</h4>
          <div class="pp-danger-grid">
            <button type="button" class="btn btn-outline btn-sm" data-act="pw">${icon('key')} Reset password</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="2fa">${icon('mobile-screen')} Reset authenticator</button>
            <button type="button" class="btn btn-outline btn-sm" data-act="out">${icon('right-from-bracket')} Sign out everywhere</button>
            ${self ? '' : `<button type="button" class="btn btn-danger btn-sm" data-act="rm">${icon('trash')} Remove</button>`}
          </div>
        </div>`}
      </div>`, { size: 'md' });
    const el = m.element; const err = el.querySelector('#pp-err');
    const say = (t) => { err.textContent = t || ''; };
    el.querySelector('#pp-cancel').addEventListener('click', () => m.close());

    el.querySelector('#pp-form').addEventListener('submit', async (e) => {
      e.preventDefault(); say('');
      const f = new FormData(e.currentTarget);
      const body = { full_name: f.get('full_name'), email: f.get('email'), phone: f.get('phone') || '', staff_id: f.get('staff_id') || '', role: f.get('role') };
      if (!isNew) body.is_active = el.querySelector('[name="is_active"]').checked;
      const btn = el.querySelector('#pp-save'); btn.disabled = true;
      try {
        if (isNew) { const r = await userService.create(body); m.close(); await load(); showTemp('Person added', body.full_name, r.temporary_password); }
        else { if (self) { delete body.role; delete body.is_active; } await userService.update(u.id, body); m.close(); showToast('Saved', 'success'); await load(); }
      } catch (er) { btn.disabled = false; say(er.message || 'Could not save.'); }
    });

    el.querySelector('.pp-danger')?.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act; const name = u.full_name || u.email;
      const cfg = {
        pw:  { title: 'Reset password?', message: `${name} will be signed out everywhere and get a new temporary password.`, ok: 'Reset password' },
        '2fa': { title: 'Reset authenticator?', message: `${name} will set up a new authenticator the next time they sign in. Do this only if they lost their phone.`, ok: 'Reset authenticator' },
        out: { title: 'Sign out everywhere?', message: `${name} will have to sign in again on every device.`, ok: 'Sign out' },
        rm:  { title: 'Remove this person?', message: `${name} will lose access for good. If they have history in the system, switch them off instead.`, ok: 'Remove', cls: 'btn-danger' },
      }[act];
      m.close();
      if (!(await confirmModal({ title: cfg.title, message: cfg.message, confirmText: cfg.ok, confirmClass: cfg.cls || 'btn-primary' }))) return;
      try {
        if (act === 'pw') { const r = await userService.resetPassword(u.id); showTemp('Password reset', name, r.temporary_password); }
        if (act === '2fa') { await userService.resetTwoFactor(u.id); showToast('Authenticator removed', 'success'); }
        if (act === 'out') { await userService.signOut(u.id); showToast('Signed out everywhere', 'success'); }
        if (act === 'rm') { await userService.remove(u.id); showToast('Removed', 'success'); }
        await load();
      } catch (er) { showToast(er.message || 'Action failed', 'error'); }
    });
  }

  document.getElementById('pp-add').addEventListener('click', () => openPerson(null));
  document.getElementById('pp-search').addEventListener('input', debounce(render, 150));
  listEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-manage]'); if (!b) return;
    const u = users.find((x) => String(x.id) === b.dataset.manage); if (u) openPerson(u);
  });

  await load();
}

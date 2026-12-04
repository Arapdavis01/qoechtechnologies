/* ============================================================
   TRACK YOUR REQUEST
   ------------------------------------------------------------
   A client enters the reference code + the e-mail they used.
   The API checks BOTH on every call, so nothing secret is kept
   here: the e-mail lives in this file's memory only, never in
   localStorage / sessionStorage / cookies, and is gone when the
   tab is closed or "Look Up Another Request" is pressed.

   Everything that comes back from the API is put on the page with
   textContent (never innerHTML), so a message can never inject markup.
   ============================================================ */
import {
  TRACK_API, TRACK_MESSAGE_API, TRACK_TIMEOUT_MS, SLOW_NOTICE_MS,
  FOLLOW_MIN, FOLLOW_MAX
} from '../config.js';

const REF_RE   = /^SYS-\d{4}-[A-Z0-9]{4,10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_REF = 'SYS-0000-0000';              // shown for bot (honeypot) submissions

const STEP_ORDER = ['new', 'reviewing', 'approved', 'converted'];
const KIND_LABELS = {
  question: 'Question',
  change_request: 'Change request',
  issue: 'Issue',
  message: 'Message',
  reply: 'Reply',
  update: 'Update'
};

const $ = (id) => document.getElementById(id);

/** Create an element with optional class and text (text is always escaped). */
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const formatDate = (value, withTime) => {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(undefined, withTime
      ? { dateStyle: 'medium', timeStyle: 'short' }
      : { dateStyle: 'medium' }).format(d);
  } catch (_) {
    return d.toDateString();
  }
};

/** Only http(s) links are ever placed in an href. */
const safeUrl = (value) => {
  try {
    const u = new URL(String(value));
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
  } catch (_) {
    return '';
  }
};

/** Tidy what a person typed or pasted: spaces, odd dashes, lower/upper case. */
const normaliseRef = (value) =>
  String(value || '')
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, '')
    .toUpperCase();

export function initTracker() {
  const lookupForm = $('trackForm');
  if (!lookupForm) return;

  const refInput    = $('trackRef');
  const emailInput  = $('trackEmail');
  const lookupHp    = $('trackHp');
  const refError    = $('trackRefError');
  const emailError  = $('trackEmailError');
  const lookupStatus = $('trackStatus');
  const lookupBtn   = $('trackSubmit');

  const result      = $('trackResult');
  const refChip     = $('trackRefChip');
  const badge       = $('trackBadge');
  const titleEl     = $('trackTitle');
  const typeEl      = $('trackType');
  const noteEl      = $('trackNote');
  const submittedEl = $('trackSubmitted');
  const updatedEl   = $('trackUpdated');
  const stepsEl     = $('trackSteps');
  const projectBox  = $('trackProject');
  const projectStatus  = $('trackProjectStatus');
  const projectUpdated = $('trackProjectUpdated');
  const projectLink    = $('trackProjectLink');
  const thread      = $('trackThread');
  const emptyNote   = $('trackEmpty');
  const liveNote    = $('trackLive');
  const refreshBtn  = $('trackRefresh');
  const leaveBtn    = $('trackLeave');

  const followForm  = $('followForm');
  const followHp    = $('followHp');
  const followKind  = $('followKind');
  const followText  = $('followText');
  const followError = $('followError');
  const followCount = $('followCount');
  const followStatus = $('followStatus');
  const followBtn   = $('followSend');
  const followOff   = $('followOff');

  // Held in memory only (see the note at the top of this file)
  let session = null;        // { ref, email }
  let messages = [];

  /* ---------- small UI helpers ---------- */

  const setStatus = (box, type, text) => {
    box.className = type ? 'form-status ' + type : 'form-status';
    box.textContent = text || '';
  };

  const showFieldError = (input, errorEl, text) => {
    errorEl.textContent = text || '';
    errorEl.classList.toggle('visible', Boolean(text));
    input.classList.toggle('invalid', Boolean(text));
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };

  const setBusy = (button, busy, busyLabel) => {
    const label = button.querySelector('span');
    if (busy) {
      button.dataset.label = label ? label.textContent : '';
      if (label && busyLabel) label.textContent = busyLabel;
    } else if (label && button.dataset.label) {
      label.textContent = button.dataset.label;
    }
    button.disabled = busy;
    button.setAttribute('aria-busy', busy ? 'true' : 'false');
  };

  /** POST JSON with a timeout and a "still working" notice. */
  const post = async (url, payload, onSlow) => {
    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), TRACK_TIMEOUT_MS);
    const slowTimer = setTimeout(onSlow, SLOW_NOTICE_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data };
    } finally {
      clearTimeout(abortTimer);
      clearTimeout(slowTimer);
    }
  };

  const failureText = (err) =>
    err && err.name === 'AbortError'
      ? 'The server took too long to answer. It may be waking up, so please try again in a moment.'
      : 'Network error. Please check your connection and try again.';

  const apiErrorText = (status, data) => {
    if (data && typeof data.error === 'string' && data.error) return data.error;
    if (status === 429) return 'Too many attempts. Please try again later.';
    return 'Something went wrong. Please try again, or use the Contact section.';
  };

  /* ---------- rendering ---------- */

  const renderSteps = (status) => {
    const rejected = status === 'rejected';
    stepsEl.hidden = rejected;
    if (rejected) return;

    const current = Math.max(0, STEP_ORDER.indexOf(status));
    stepsEl.querySelectorAll('.track-step').forEach((li, i) => {
      li.classList.toggle('is-done', i < current);
      li.classList.toggle('is-current', i === current);
      if (i === current) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');

      const hidden = li.querySelector('.track-sr');
      if (hidden) hidden.textContent = i < current ? ' (completed)' : i === current ? ' (current step)' : ' (upcoming)';
    });
  };

  const renderProject = (project) => {
    if (!project) {
      projectBox.hidden = true;
      return;
    }
    projectBox.hidden = false;
    projectStatus.textContent = project.status || 'In progress';
    projectUpdated.textContent = formatDate(project.last_updated) || '-';

    const href = safeUrl(project.live_url);
    projectLink.hidden = !href;
    if (href) projectLink.href = href;
    else projectLink.removeAttribute('href');
  };

  const renderThread = () => {
    thread.textContent = '';
    emptyNote.hidden = messages.length > 0;
    thread.hidden = messages.length === 0;

    messages.forEach((m) => {
      const mine = m.sender === 'client';
      const item = el('article', 'track-msg ' + (mine ? 'track-msg--client' : 'track-msg--team'));

      const meta = el('p', 'track-msg-meta');
      meta.appendChild(el('strong', '', mine ? 'You' : 'Qoech team'));
      const kind = KIND_LABELS[m.kind];
      if (kind && kind !== 'Message') meta.appendChild(el('span', 'track-msg-kind', kind));
      meta.appendChild(el('time', '', formatDate(m.created_at, true)));

      item.appendChild(meta);
      item.appendChild(el('p', 'track-msg-body', m.body));
      thread.appendChild(item);
    });

    thread.scrollTop = thread.scrollHeight;
  };

  const render = (data, { moveFocus } = { moveFocus: true }) => {
    const r = data.request || {};

    refChip.textContent = r.reference_code || '';
    badge.textContent = r.status_label || '';
    badge.dataset.status = r.status || '';
    titleEl.textContent = r.title || 'Your request';
    typeEl.textContent = r.system_type || '';
    typeEl.hidden = !r.system_type;
    noteEl.textContent = r.status_note || '';
    submittedEl.textContent = formatDate(r.submitted_at) || '-';
    updatedEl.textContent = formatDate(r.updated_at) || '-';

    renderSteps(r.status);
    renderProject(data.project);

    messages = Array.isArray(data.messages) ? data.messages : [];
    renderThread();

    const canMessage = data.can_message !== false;
    followForm.hidden = !canMessage;
    followOff.hidden = canMessage;

    lookupForm.hidden = true;
    result.hidden = false;
    if (moveFocus) titleEl.focus({ preventScroll: true });
  };

  /* ---------- look up ---------- */

  const validateLookup = () => {
    const ref = normaliseRef(refInput.value);
    const email = emailInput.value.trim().toLowerCase();
    let ok = true;

    if (!REF_RE.test(ref)) {
      showFieldError(refInput, refError, 'Enter your reference code, for example SYS-2026-K7M4QH.');
      ok = false;
    } else {
      showFieldError(refInput, refError, '');
    }

    if (!EMAIL_RE.test(email) || email.length > 254) {
      showFieldError(emailInput, emailError, 'Enter the e-mail address you used on your request.');
      ok = false;
    } else {
      showFieldError(emailInput, emailError, '');
    }

    return ok ? { ref, email } : null;
  };

  const lookup = async (creds, { manual } = { manual: true }) => {
    const res = await post(
      TRACK_API,
      { reference_code: creds.ref, email: creds.email, website: lookupHp.value },
      () => {
        const target = manual ? lookupStatus : liveNote;
        if (manual) setStatus(target, 'info', 'Still working… our server may be waking up. Please keep this page open.');
        else target.textContent = 'Still working…';
      }
    );
    return res;
  };

  lookupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setStatus(lookupStatus, '', '');

    // A bot filled the hidden field: pretend nothing is wrong, send nothing
    if (lookupHp.value.trim() !== '') {
      setStatus(lookupStatus, 'error', "We couldn't find a request that matches those details.");
      return;
    }

    const creds = validateLookup();
    if (!creds) {
      const firstBad = lookupForm.querySelector('.invalid');
      if (firstBad) firstBad.focus();
      return;
    }

    setBusy(lookupBtn, true, 'Searching…');
    try {
      const { status, data } = await lookup(creds);
      if (status === 200 && data && data.request) {
        session = creds;
        setStatus(lookupStatus, '', '');
        render(data);
        setStatus(followStatus, '', '');
        liveNote.textContent = '';
      } else {
        setStatus(lookupStatus, 'error', apiErrorText(status, data));
      }
    } catch (err) {
      setStatus(lookupStatus, 'error', failureText(err));
    } finally {
      setBusy(lookupBtn, false);
    }
  });

  [refInput, emailInput].forEach((input) => {
    input.addEventListener('input', () => {
      const errorEl = input === refInput ? refError : emailError;
      if (input.classList.contains('invalid')) showFieldError(input, errorEl, '');
    });
  });
  refInput.addEventListener('blur', () => { refInput.value = normaliseRef(refInput.value); });

  /* ---------- refresh / leave ---------- */

  refreshBtn.addEventListener('click', async () => {
    if (!session) return;
    liveNote.textContent = '';
    setBusy(refreshBtn, true, 'Refreshing…');
    try {
      const { status, data } = await lookup(session, { manual: false });
      if (status === 200 && data && data.request) {
        render(data, { moveFocus: false });
        liveNote.textContent = 'Updated just now.';
      } else {
        liveNote.textContent = apiErrorText(status, data);
      }
    } catch (err) {
      liveNote.textContent = failureText(err);
    } finally {
      setBusy(refreshBtn, false);
    }
  });

  const showLookup = (focusField) => {
    session = null;
    messages = [];
    thread.textContent = '';
    followText.value = '';
    updateCount();
    setStatus(followStatus, '', '');
    setStatus(lookupStatus, '', '');
    liveNote.textContent = '';
    emailInput.value = '';
    result.hidden = true;
    lookupForm.hidden = false;
    if (focusField) refInput.focus();
  };

  leaveBtn.addEventListener('click', () => showLookup(true));

  /* ---------- send a follow-up ---------- */

  function updateCount() {
    followCount.textContent = followText.value.length + ' / ' + FOLLOW_MAX;
  }
  followText.addEventListener('input', () => {
    updateCount();
    if (followText.classList.contains('invalid')) showFieldError(followText, followError, '');
  });
  followText.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      followForm.requestSubmit();
    }
  });
  updateCount();

  followForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setStatus(followStatus, '', '');
    if (!session) return;

    // A bot filled the hidden field: look successful, send nothing
    if (followHp.value.trim() !== '') {
      setStatus(followStatus, 'success', 'Message sent.');
      return;
    }

    const text = followText.value.trim();
    if (text.length < FOLLOW_MIN) {
      showFieldError(followText, followError, 'Please write at least ' + FOLLOW_MIN + ' characters.');
      followText.focus();
      return;
    }
    showFieldError(followText, followError, '');

    setBusy(followBtn, true, 'Sending…');
    try {
      const { status, data } = await post(
        TRACK_MESSAGE_API,
        {
          reference_code: session.ref,
          email: session.email,
          kind: followKind.value,
          message: text.slice(0, FOLLOW_MAX),
          website: followHp.value
        },
        () => setStatus(followStatus, 'info', 'Still working… our server may be waking up.')
      );

      if ((status === 201 || status === 200) && data && data.message) {
        if (!messages.some((m) => m.id === data.message.id)) messages.push(data.message);
        renderThread();
        followText.value = '';
        updateCount();
        setStatus(followStatus, 'success', 'Message sent. Our reply will appear here, so check back with Refresh.');
      } else {
        setStatus(followStatus, 'error', apiErrorText(status, data));
      }
    } catch (err) {
      setStatus(followStatus, 'error', failureText(err));
    } finally {
      setBusy(followBtn, false);
    }
  });

  /* ---------- link from the "Request Received" screen ---------- */
  // Fills in the reference code (and the e-mail typed on the form) so a
  // client who just submitted needs one tap to see their request.
  const successTrack = $('successTrack');
  if (successTrack) {
    successTrack.addEventListener('click', () => {
      if (session) showLookup(false);

      const chip = $('successRefCode');
      const code = chip ? normaliseRef(chip.textContent) : '';
      if (REF_RE.test(code) && code !== DEFAULT_REF) refInput.value = code;

      const formEmail = $('email');
      if (formEmail && formEmail.value.trim()) emailInput.value = formEmail.value.trim();

      setTimeout(() => {
        const target = refInput.value ? (emailInput.value ? lookupBtn : emailInput) : refInput;
        target.focus({ preventScroll: true });
      }, 700);
    });
  }
}

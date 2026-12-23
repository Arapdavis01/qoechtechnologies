/* ============================================================
   CHECK A DOCUMENT
   Number + printed total (or the date, for a letter) -> genuine / not recognised.
   Shows only what the API returns, via textContent.
   ============================================================ */
import { VERIFY_API } from '../config.js';

const KIND = { invoice: 'Invoice', receipt: 'Receipt', 'credit-note': 'Credit note', quote: 'Quotation', letter: 'Letter' };
const STATUS = { PAID: 'Paid in full', PART_PAID: 'Part paid', UNPAID: 'Not yet paid', VOID: 'Cancelled (void)', VALID: 'Valid', ACCEPTED: 'Accepted by the client', DECLINED: 'Declined by the client' };
const kes = (n) => 'KES ' + Number(n).toLocaleString('en-KE');
const longDate = (s) => (s ? new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '—');

export function initVerify() {
  const form = document.getElementById('verifyForm');
  if (!form) return;
  const num = document.getElementById('verifyNumber');
  const amt = document.getElementById('verifyAmount');
  const btn = document.getElementById('verifySubmit');
  const status = document.getElementById('verifyStatus');
  const box = document.getElementById('verifyResult');
  const title = document.getElementById('verifyTitle');
  const issuer = document.getElementById('verifyIssuer');
  const list = document.getElementById('verifyList');
  const note = document.getElementById('verifyNote');

  const show = (state, t, who, rows, n) => {
    box.hidden = false; box.dataset.state = state;
    title.textContent = t; issuer.textContent = who || ''; note.textContent = n || '';
    list.textContent = '';
    for (const [k, v] of rows || []) {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      list.append(dt, dd);
    }
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    status.textContent = ''; box.hidden = true;
    const number = num.value.trim(); const amount = amt.value.trim();
    if (number.length < 4 || !amount) { status.textContent = 'Enter the document number and the total amount (or the date, for a letter).'; return; }
    btn.disabled = true; status.textContent = 'Checking…';
    try {
      const res = await fetch(VERIFY_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number, amount }) });
      status.textContent = '';
      if (res.status === 404) { show('bad', 'Not recognised', '', [], 'These details do not match any document issued by us. Check the number and the total (or the date of a letter) on your copy. If they are right, do not rely on that document.'); return; }
      if (res.status === 429) { status.textContent = 'Too many tries. Please wait a minute and try again.'; return; }
      if (!res.ok) { status.textContent = 'Could not check right now. Please try again shortly.'; return; }
      const d = await res.json();
      const void_ = d.status === 'VOID';
      const rows = [['Document', (KIND[d.kind] || 'Document') + ' ' + String(d.number)], ['Date', longDate(d.date)]];
      if (d.amount !== null && d.amount !== undefined) rows.push([d.kind === 'quote' ? 'First-year total' : 'Amount', kes(d.amount)]);
      if (d.reference) rows.push(['For invoice', String(d.reference)]);
      rows.push(['Status', STATUS[d.status] || String(d.status)]);
      if (d.kind === 'invoice' && d.status !== 'VOID' && d.status !== 'PAID') rows.push(['Balance due', kes(d.balance)]);
      show(void_ ? 'bad' : 'ok', void_ ? 'This document was cancelled' : 'Genuine document', 'Issued by ' + String(d.issuer) + '. Compare with your copy.', rows, 'If anything differs from your copy, contact us before paying.');
    } catch {
      status.textContent = 'Could not reach the server. Please try again shortly.';
    } finally { btn.disabled = false; }
  });
}

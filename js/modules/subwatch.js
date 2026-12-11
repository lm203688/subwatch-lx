/* SubWatch business module: local subscription manager + BYOK value rating + ICS.
   Flow: enter subscriptions → local table with monthly/annual cost → BYOK value
   rating (keep / review / cancel) → ICS renewal reminders + CSV export.
   v1 does not connect to a bank; you enter your own data.
   Factory module contract: MODULE = { id, title, order, init(ctx), render(el) }.
   Subscription and AI limits are soft (localStorage, resettable by clearing storage). */
import { makeLimit } from './limit.js';

export const MODULE = {
  id: 'subwatch',
  title: 'Subscriptions',
  order: 70,
  async init(ctx) {
    const api = makeSubWatch(ctx.config, ctx);
    ctx.subwatch = api;
    return api;
  },
  render(el) { el.__api.render(el); }
};

export function makeSubWatch(config, ctx) {
  const cfg = config || {};
  const subLimit = makeLimit({ prefix: cfg.limitPrefix || 'subwatch_sub_', max: cfg.subMax || 10 });
  const aiLimit = (ctx && ctx.limit) || makeLimit({ prefix: 'subwatch_ai_', max: 20 });

  const CYCLES = { monthly: 1, yearly: 1 / 12, weekly: 52 / 12 };
  const MONTHLY_MULT = { monthly: 1, yearly: 1 / 12, weekly: 52 / 12 };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function nowIso() { return new Date().toISOString(); }
  function round2(n) { return Math.round(Number(n) * 100) / 100; }
  function money(n, cur) { return (cur || 'USD') === 'USD' ? '$' + (Number(n) || 0).toFixed(2) : (Number(n) || 0).toFixed(2) + ' ' + (cur || ''); }

  function monthly(r) { return round2((Number(r.amount) || 0) * (MONTHLY_MULT[r.cycle] || 1)); }
  function annual(r) { return round2((Number(r.amount) || 0) * ((r.cycle === 'yearly') ? 1 : (r.cycle === 'weekly' ? 52 : 12))); }

  function mockRating() { return { rating: 'keep', reason: 'Used regularly; good value for the price.' }; }

  async function list() {
    const rows = await ctx.db.getAll('subscriptions');
    return rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async function add(rec) {
    const name = String(rec.name || '').trim();
    if (!name) return { ok: false, error: 'Enter a subscription name.' };
    const amount = Number(rec.amount);
    if (!isFinite(amount) || amount <= 0) return { ok: false, error: 'Enter an amount greater than zero.' };
    const count = (await list()).length;
    if (count + 1 > subLimit.max) {
      return { ok: false, error: 'Subscription limit reached for this month (up to ' + subLimit.max + '). Pro removes the limit.' };
    }
    const row = {
      name, amount: round2(amount), currency: rec.currency || 'USD',
      cycle: rec.cycle || 'monthly', nextRenew: rec.nextRenew || '',
      category: rec.category || '', rating: '', reason: '', note: rec.note || '',
      createdAt: nowIso(), updatedAt: nowIso()
    };
    const id = await ctx.db.add('subscriptions', row);
    return { ok: true, id };
  }

  async function update(id, patch) {
    const rows = await list();
    const row = rows.find((r) => r.id === id);
    if (!row) return { ok: false, error: 'Subscription not found.' };
    await ctx.db.update('subscriptions', id, Object.assign({}, patch, { updatedAt: nowIso() }));
    return { ok: true };
  }

  async function remove(id) { return ctx.db.remove('subscriptions', id); }

  async function rate(id, opts) {
    opts = opts || {};
    if (!ctx.pro.isPro() && !aiLimit.canUse()) {
      return { ok: false, error: 'AI rating limit reached for this month (up to ' + aiLimit.max + '). Pro removes the limit.' };
    }
    const rows = await list();
    const row = rows.find((r) => r.id === id);
    if (!row) return { ok: false, error: 'Subscription not found.' };
    if (opts.mock) { aiLimit.recordUsage(); return { ok: true, data: mockRating() }; }
    const key = (ctx.settings && ctx.settings.getKey()) || '';
    const inputText = 'Subscription: ' + row.name + '\nAmount: ' + row.amount + ' ' + row.currency + '\nCycle: ' + row.cycle +
      '\nCategory: ' + (row.category || 'n/a') + '\nNote: ' + (row.note || '');
    const r = await ctx.gemini.extract(inputText, { apiKey: key, provider: 'gemini' });
    if (!r.ok) return r;
    const data = r.data || {};
    const rating = String(data.rating || 'review');
    if (!['keep', 'review', 'cancel'].includes(rating)) return { ok: false, error: 'Rating must be keep, review or cancel.' };
    aiLimit.recordUsage();
    return { ok: true, data: { rating, reason: data.reason || '' } };
  }

  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportIcs() {
    const rows = await list().then((r) => r.filter((x) => x.nextRenew));
    const body = rows.map((r) => {
      const d = String(r.nextRenew || '').replace(/-/g, '');
      return 'BEGIN:VEVENT\nSUMMARY:Renew ' + (r.name || '').replace(/[,;]/g, ' ') +
        '\nDESCRIPTION:' + (r.category || '').replace(/[,;]/g, ' ') +
        '\nDTSTART;VALUE=DATE:' + d + '\nDURATION:P1D\nEND:VEVENT\n';
    }).join('');
    download('subwatch-renewals.ics',
      'BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//LxStudio//SubWatch//EN\nCALSCALE:GREGORIAN\n' + body + 'END:VCALENDAR',
      'text/calendar');
    return rows.length;
  }

  async function exportCsv() {
    const rows = await list();
    const cols = ['name', 'amount', 'currency', 'cycle', 'nextRenew', 'category', 'rating', 'reason', 'note', 'createdAt'];
    const q = (v) => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [cols.join(',')];
    for (const r of rows) lines.push(cols.map((c) => q(r[c])).join(','));
    download('subwatch-subscriptions.csv', lines.join('\r\n'), 'text/csv');
    return rows.length;
  }

  function ratingBadge(v) {
    const map = { keep: 'b2', review: 'b3', cancel: 'b1' };
    return v ? '<span class="' + (map[v] || 'b3') + '">' + esc(v) + '</span>' : '—';
  }

  function render(el) {
    el.innerHTML =
      '<div class="panel narrow">' +
        '<h2>Subscription manager</h2>' +
        '<div class="row between"><p class="muted small" data-x="limits"></p>' +
        '<button class="ghost" data-x="upgrade">Upgrade to Pro ($14)</button></div>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Add subscription</h3>' +
        '<div class="grid2">' +
          '<label><span>Name</span><input data-x="name" placeholder="Streaming" /></label>' +
          '<label><span>Amount</span><input data-x="amount" type="number" min="0.01" step="0.01" /></label>' +
        '</div>' +
        '<div class="grid2">' +
          '<label><span>Cycle</span><select data-x="cycle"><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="weekly">Weekly</option></select></label>' +
          '<label><span>Next renewal</span><input data-x="nextRenew" type="date" /></label>' +
        '</div>' +
        '<div class="grid2">' +
          '<label><span>Category</span><input data-x="category" placeholder="Entertainment" /></label>' +
          '<label><span>Currency</span><input data-x="currency" value="USD" /></label>' +
        '</div>' +
        '<label><span>Note (optional)</span><input data-x="note" placeholder="Family plan" /></label>' +
        '<button class="primary" data-x="add">Add subscription</button>' +
        '<p class="muted small" data-x="status"></p>' +
      '</div>' +
      '<div class="panel narrow"><h3>Subscriptions</h3>' +
        '<div class="row"><button class="ghost" data-x="export">Export CSV</button>' +
        '<button class="ghost" data-x="ics">ICS renewal reminders</button></div>' +
        '<div data-x="summary"></div>' +
        '<div data-x="list"></div></div>';

    const q = (x) => el.querySelector('[data-x="' + x + '"]');
    const upgradeBtn = el.querySelector('[data-x="upgrade"]');
    if (upgradeBtn) upgradeBtn.addEventListener('click', () => ctx.pro && ctx.pro.openCheckout());
    const renderLimits = () => {
      q('limits').textContent = 'Free limits this month — subscriptions: ' + subLimit.remaining() + '/' + subLimit.max +
        ' · AI: ' + aiLimit.remaining() + '/' + aiLimit.max + '.';
    };
    const renderSummary = async () => {
      const rows = await list();
      const box = q('summary');
      const monthlyTotal = round2(rows.reduce((s, r) => s + monthly(r), 0));
      const annualTotal = round2(rows.reduce((s, r) => s + annual(r), 0));
      box.innerHTML = '<p class="muted small">Monthly: <strong>' + money(monthlyTotal) + '</strong> · Annual: <strong>' + money(annualTotal) + '</strong></p>';
    };
    const renderList = async () => {
      const rows = await list();
      const box = q('list');
      if (!rows.length) { box.innerHTML = '<p class="empty">No subscriptions yet. Add one above.</p>'; return; }
      box.innerHTML = '<div class="table-wrap"><table class="mini"><thead><tr>' +
        '<th>Name</th><th>Cycle</th><th>Cost</th><th>Next</th><th>Rating</th><th></th></tr></thead><tbody>' +
        rows.map((r) => '<tr><td>' + esc(r.name) + (r.category ? '<div class="muted small">' + esc(r.category) + '</div>' : '') + '</td>' +
          '<td>' + esc(r.cycle) + '</td><td>' + money(r.amount, r.currency) + '</td><td>' + esc(r.nextRenew || '—') + '</td>' +
          '<td>' + ratingBadge(r.rating) + '</td>' +
          '<td><button class="btn-inline" data-rate="' + r.id + '">Rate</button> ' +
          '<button class="btn-inline danger" data-del="' + r.id + '">Delete</button></td></tr>').join('') +
        '</tbody></table></div>';
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('Delete this subscription?')) return;
        await remove(Number(b.dataset.del)); renderList(); renderSummary(); renderLimits();
      }));
      box.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', async () => {
        const id = Number(b.dataset.rate);
        q('status').textContent = 'Rating…';
        const r = await rate(id, { mock: true });
        if (!r.ok) { q('status').textContent = r.error; return; }
        await update(id, { rating: r.data.rating, reason: r.data.reason });
        q('status').textContent = 'Rating: ' + r.data.rating + ' — ' + (r.data.reason || '');
        renderLimits(); renderList();
      }));
    };
    q('add').addEventListener('click', async () => {
      const res = await add({ name: q('name').value, amount: q('amount').value, currency: q('currency').value, cycle: q('cycle').value, nextRenew: q('nextRenew').value, category: q('category').value, note: q('note').value });
      if (!res.ok) { q('status').textContent = res.error; return; }
      q('name').value = ''; q('amount').value = ''; q('category').value = ''; q('note').value = ''; q('nextRenew').value = '';
      q('status').textContent = 'Subscription added.';
      renderLimits(); renderList(); renderSummary();
    });
    q('export').addEventListener('click', async () => {
      const n = await exportCsv();
      q('status').textContent = n ? ('Exported ' + n + ' subscriptions.') : 'No subscriptions to export.';
    });
    q('ics').addEventListener('click', async () => {
      const n = await exportIcs();
      q('status').textContent = n ? ('ICS exported for ' + n + ' renewals.') : 'No renewal dates set.';
    });
    q('nextRenew').value = new Date().toISOString().slice(0, 10);
    renderLimits(); renderList(); renderSummary();
  }

  return { list, add, update, remove, rate, exportCsv, exportIcs, monthly, annual, render };
}

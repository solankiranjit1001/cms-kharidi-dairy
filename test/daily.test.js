import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDaily } from '../lib/daily.js';
import { startApp, ownerClient, uuid } from './helpers.js';
import { addDays, todayIST } from '../lib/validate.js';

// v13: 📊 daily dashboard — pure calculation first, then the real API on a fresh database.
function dayRows(end, n, fn) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const d = addDays(end, -i); out.push({ d, ...fn(d, i) }); }
  return out;
}

test('daily: totals, previous-period change, best/worst day, weekday, missing sales', () => {
  // 14 days ending 2026-12-06 (Sunday); current 7-day period = 30 Nov … 6 Dec
  const days = dayRows('2026-12-06', 14, (d, i) => ({ purchases: 1000, returns: i === 0 ? 100 : 0, expenses: 50, transport: 30,
    sales: i === 2 ? 0 : i < 7 ? 1300 : 1200, has_day_sale: i !== 2 }));
  const a = buildDaily({ days, lines: [], traders: [], market: [] }, '2026-12-06', 7);
  assert.equal(a.series.length, 7);
  assert.equal(a.from, '2026-11-30');
  assert.equal(a.totals.buy, 6900); // 7×1000 − 100
  assert.equal(a.totals.sale, 7800); // 6 days × 1300 (one day without sales)
  assert.equal(a.totals.exp, 350);
  assert.equal(a.totals.result, 1600); // 6 complete days (5 × 250 + 350); 4 Dec (no sales typed) is not counted as a loss
  assert.equal(a.totals.pending_days, 1);
  assert.equal(a.totals.avg_result, 267);
  assert.equal(a.totals.prev.result, 1050); // 7 × (1200 − 1000 − 50)
  assert.equal(a.totals.change.sale, -7); // 7800 vs 8400
  assert.equal(a.totals.transport_pct, 3.04); // 210 ÷ 6900
  assert.deepEqual(a.alerts.missing_sales, ['2026-12-04']);
  assert.equal(a.best_day.d, '2026-12-06'); // only 100 less buying that day
  assert.equal(a.best_day.result, 350);
  assert.equal(a.day.d, '2026-12-06');
  const sun = a.weekday.find((w) => w.dow === 7);
  assert.equal(sun.days, 1); assert.equal(sun.avg_result, 350);
  assert.equal(a.weekday.find((w) => w.dow === 5).days, 0); // 4 Dec (Friday) had no sales → not counted
});

test('daily: item rate vs 7-day average, trend, mudda, traders, market', () => {
  const lines = [];
  for (let i = 1; i <= 8; i++) lines.push({ vegetable_id: 1, name: 'ટામેટાં', unit: 'kg', d: addDays('2026-12-06', -i), qty: '100', amount: '2000', mudda: 5 });
  lines.push({ vegetable_id: 1, name: 'ટામેટાં', unit: 'kg', d: '2026-12-06', qty: '100', amount: '2600', mudda: 5 });
  lines.push({ vegetable_id: 2, name: 'મરચાં', unit: 'kg', d: '2026-10-01', qty: '10', amount: '400', mudda: null }); // older than 30 days → hidden
  const a = buildDaily({ days: dayRows('2026-12-06', 14, () => ({})), lines,
    traders: [{ vegetable_id: 1, trader: 'B', qty: '300', amount: '6900', bills: 3 }, { vegetable_id: 1, trader: 'A', qty: '400', amount: '8000', bills: 4 }],
    market: [{ vegetable_id: 1, market: 'ભાવનગર', price: '24', unit: 'kg', obs_date: '2026-12-05' }] }, '2026-12-06', 7);
  assert.equal(a.items.length, 1);
  const t = a.items[0];
  assert.equal(t.last_rate, 26); assert.equal(t.is_today, true);
  assert.equal(t.avg7.rate, 20); assert.equal(t.avg7.days, 7);
  assert.equal(t.change_pct, 30); assert.equal(t.trend, 'up');
  assert.equal(t.period_qty, 700); assert.equal(t.period_mudda, 35);
  assert.equal(t.traders[0].trader, 'A'); // cheapest first
  assert.equal(t.market.diff_pct, 8.33);
  assert.equal(a.alerts.up, 1);
});

test('daily API: period check and numbers from saved entries', async () => {
  const app = await startApp('daily');
  try {
    const o = await ownerClient(app.base);
    const today = todayIST(), y = addDays(today, -1);
    let r = await o.post('/records/purchases', { client_id: uuid(), createTrader: true, entry_date: y, trader: 'રમેશભાઈ',
      lines: [{ vegetable: 'ટામેટાં', createVegetable: true, qty: '100', rate: '20' }], transport_amount: '100' });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    r = await o.post('/records/purchases', { client_id: uuid(), createTrader: true, entry_date: today, trader: 'રમેશભાઈ',
      lines: [{ vegetable: 'ટામેટાં', qty: '50', rate: '30' }] });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    r = await o.put(`/daysale/${y}`, { amount: '2500' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    r = await o.get('/analysis/daily?days=5');
    assert.equal(r.status, 400);
    r = await o.get('/analysis/daily?days=7');
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const a = r.data;
    assert.equal(a.series.length, 7);
    assert.equal(a.totals.buy, 3500);
    assert.equal(a.totals.sale, 2500);
    assert.equal(a.totals.exp, 100);
    assert.equal(a.totals.result, 400); // only yesterday is complete: 2500 − 2000 − 100 (today has no sales yet)
    assert.equal(a.day.has_sale, false);
    assert.equal(a.items[0].last_rate, 30);
    assert.equal(a.items[0].avg7.rate, 20);
    assert.equal(a.items[0].trend, 'up');
  } finally { await app.stop(); }
});

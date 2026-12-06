// v13: 📊 રોજનું વિશ્લેષણ — a daily dashboard that is useful from the first weeks of data
// (the 🔮 yearly planning tabs need a full year before they show anything).
// Read-only, and only from saved records (never invented):
//   • day by day: net buying (purchases − returns), sales (day total + old per-item rows), expenses, result
//   • period totals compared with the period just before it
//   • each item's latest buying rate vs its 7-day / 30-day average (rate = bill amount incl. commission ÷ qty)
//   • cheapest trader per item (last 7 days), our rate vs saved market price, weekday-wise result
// Planning numbers only — plain JS numbers rounded, nothing is saved from this file.
import { q } from './db.js';
import { addDays, anyDate, todayIST } from './validate.js';
import { bad } from './errors.js';

export const PERIODS = [7, 30, 90];
const TRANSPORT = ['ટ્રાન્સપોર્ટ', 'હમાલી/મજૂરી'];
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const n = (v) => Number(v || 0);
const pct = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
// Result (+/−) of the period = sum over days that have sales typed; buying/expenses totals still count every day.
const dow = (d) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w === 0 ? 7 : w; }; // 1 = Monday

function sumDays(list) {
  const t = { buy: 0, sale: 0, exp: 0, transport: 0, result: 0, days: list.length, entry_days: 0, sale_days: 0 };
  for (const x of list) {
    t.buy += x.buy; t.sale += x.sale; t.exp += x.exp; t.transport += x.transport;
    if (x.has_entry) t.entry_days++;
    // result only from complete days: a day whose sales are not typed yet (e.g. this morning) is not a loss
    if (x.has_sale) { t.sale_days++; t.result += x.result; }
  }
  for (const k of ['buy', 'sale', 'exp', 'transport', 'result']) t[k] = r2(t[k]);
  return t;
}

/**
 * Pure calculation (no database) so it is easy to test.
 * rows.days    : [{ d, purchases, returns, sales, expenses, transport, has_day_sale }]  — every date of 2 periods (old → new)
 * rows.lines   : [{ vegetable_id, name, unit, d, qty, amount, mudda }]                 — per item per day, last max(days, 30) + 30 days
 * rows.traders : [{ vegetable_id, trader, qty, amount, bills }]                         — last 7 days
 * rows.market  : [{ vegetable_id, market, price, unit, obs_date }]                      — latest saved price per item, last 7 days
 */
export function buildDaily(rows, date, days) {
  const from = addDays(date, -(days - 1));
  const all = rows.days.map((r) => {
    const buy = n(r.purchases) - n(r.returns), sale = n(r.sales), exp = n(r.expenses);
    return { d: r.d, dow: dow(r.d), buy: r2(buy), sale: r2(sale), exp: r2(exp), transport: r2(n(r.transport)), result: r2(sale - buy - exp),
      has_entry: buy !== 0 || sale !== 0 || exp !== 0, has_sale: Boolean(r.has_day_sale) || sale > 0 };
  });
  const series = all.filter((x) => x.d >= from && x.d <= date);
  const prev = all.filter((x) => x.d < from);
  const t = sumDays(series), p = sumDays(prev);
  const withEntry = series.filter((x) => x.has_entry);
  const ranked = withEntry.filter((x) => x.has_sale).slice().sort((a, b) => b.result - a.result);

  const totals = { ...t,
    avg_result: t.sale_days ? Math.round(t.result / t.sale_days) : 0,
    pending_days: series.filter((x) => x.has_entry && !x.has_sale).length,
    margin_pct: t.sale > 0 ? r2((t.result / t.sale) * 100) : null,
    transport_pct: t.buy > 0 ? r2((t.transport / t.buy) * 100) : null,
    change: { sale: pct(t.sale, p.sale), buy: pct(t.buy, p.buy), exp: pct(t.exp, p.exp),
      result: p.result !== 0 && p.sale_days ? Math.round(((t.result - p.result) / Math.abs(p.result)) * 100) : null },
    prev: p };

  // weekday: average result on days that have both buying/expenses and sales typed
  const weekday = [1, 2, 3, 4, 5, 6, 7].map((w) => {
    const list = withEntry.filter((x) => x.dow === w && x.has_sale);
    const s = list.reduce((a, x) => a + x.result, 0);
    return { dow: w, days: list.length, avg_result: list.length ? Math.round(s / list.length) : null,
      avg_sale: list.length ? Math.round(list.reduce((a, x) => a + x.sale, 0) / list.length) : null };
  });

  // ---- items ----
  const byVeg = new Map();
  for (const l of rows.lines) {
    if (!byVeg.has(l.vegetable_id)) byVeg.set(l.vegetable_id, { id: l.vegetable_id, name: l.name, unit: l.unit || 'kg', days: [] });
    byVeg.get(l.vegetable_id).days.push({ d: l.d, qty: n(l.qty), amount: n(l.amount), mudda: l.mudda === null || l.mudda === undefined ? null : n(l.mudda) });
  }
  const sparkFrom = addDays(date, -(Math.min(days, 30) - 1));
  const items = [];
  for (const v of byVeg.values()) {
    const upto = v.days.filter((x) => x.d <= date).sort((a, b) => a.d.localeCompare(b.d));
    if (!upto.length) continue;
    const last = upto[upto.length - 1];
    if (last.d < addDays(date, -29)) continue; // not bought in the last 30 days
    const avgOver = (k) => {
      const list = upto.filter((x) => x.d < last.d && x.d >= addDays(last.d, -k));
      const qy = list.reduce((a, x) => a + x.qty, 0);
      return qy > 0 ? { rate: r2(list.reduce((a, x) => a + x.amount, 0) / qy), days: list.length } : null;
    };
    const a7 = avgOver(7), a30 = avgOver(30);
    const lastRate = last.qty > 0 ? r2(last.amount / last.qty) : 0;
    const base = a7 || a30;
    const change = base && base.rate > 0 ? r2(((lastRate - base.rate) / base.rate) * 100) : null;
    const inPeriod = upto.filter((x) => x.d >= from);
    const pq = inPeriod.reduce((a, x) => a + x.qty, 0), pa = inPeriod.reduce((a, x) => a + x.amount, 0);
    const pm = inPeriod.some((x) => x.mudda !== null) ? inPeriod.reduce((a, x) => a + (x.mudda || 0), 0) : null;
    const traders = rows.traders.filter((x) => x.vegetable_id === v.id).map((x) => ({ trader: x.trader, qty: r3(n(x.qty)), bills: n(x.bills),
      rate: n(x.qty) > 0 ? r2(n(x.amount) / n(x.qty)) : 0 })).sort((a, b) => a.rate - b.rate);
    const m = rows.market.find((x) => x.vegetable_id === v.id && String(x.unit || 'kg') === String(v.unit));
    items.push({ id: v.id, name: v.name, unit: v.unit,
      last_date: last.d, last_rate: lastRate, last_qty: r3(last.qty), last_mudda: last.mudda, is_today: last.d === date,
      avg7: a7, avg30: a30, change_pct: change, trend: change === null ? null : change >= 10 ? 'up' : change <= -10 ? 'down' : 'same',
      period_qty: r3(pq), period_amount: r2(pa), period_mudda: pm, period_rate: pq > 0 ? r2(pa / pq) : null, buy_days: inPeriod.length,
      spark: upto.filter((x) => x.d >= sparkFrom).map((x) => ({ d: x.d, rate: x.qty > 0 ? r2(x.amount / x.qty) : 0 })),
      traders,
      market: m ? { market: m.market, price: n(m.price), date: m.obs_date, diff_pct: n(m.price) > 0 ? r2(((lastRate - n(m.price)) / n(m.price)) * 100) : null } : null });
  }
  items.sort((a, b) => b.period_amount - a.period_amount || a.name.localeCompare(b.name));

  const day = series.find((x) => x.d === date) || null;
  return { date, days, from, series, totals, weekday, items, day,
    best_day: ranked[0] || null, worst_day: ranked.length > 1 ? ranked[ranked.length - 1] : null,
    alerts: { up: items.filter((x) => x.trend === 'up').length, down: items.filter((x) => x.trend === 'down').length,
      missing_sales: series.filter((x) => x.has_entry && !x.has_sale && x.d < date).map((x) => x.d) },
    note: 'ફક્ત સાચવેલી એન્ટ્રી પરથી. પરિણામ = વેચાણ − (ખરીદી − પરત) − ખર્ચ. ભાવ = કમિશન સહિત બિલની રકમ ÷ જથ્થો.' };
}

const BASE = `FROM purchase_lines l JOIN purchases p ON p.id = l.purchase_id AND p.voided_at IS NULL`;

export async function dailyAnalysis(query = {}) {
  const today = todayIST();
  let date = query.date ? anyDate(query.date) : today;
  if (date > today) date = today;
  const days = Number(query.days || 30);
  if (!PERIODS.includes(days)) throw bad('સમયગાળો 7, 30 કે 90 દિવસ હોવો જોઈએ.');
  const start = addDays(date, -(2 * days - 1));          // this period + the one before it
  const lineFrom = addDays(date, -(Math.max(days, 30) + 30)); // enough history for 30-day averages
  const [d, lines, traders, market] = await Promise.all([
    q(`SELECT to_char(g.d, 'YYYY-MM-DD') AS d,
         (SELECT coalesce(sum(total_amount),0) FROM purchases WHERE entry_date=g.d AND voided_at IS NULL) AS purchases,
         (SELECT coalesce(sum(amount),0) FROM purchase_returns WHERE entry_date=g.d AND voided_at IS NULL) AS returns,
         coalesce((SELECT amount FROM day_sales WHERE sale_date=g.d),0)
           + (SELECT coalesce(sum(amount),0) FROM sales WHERE entry_date=g.d AND voided_at IS NULL) AS sales,
         EXISTS (SELECT 1 FROM day_sales WHERE sale_date=g.d) AS has_day_sale,
         (SELECT coalesce(sum(amount),0) FROM expenses WHERE entry_date=g.d AND voided_at IS NULL) AS expenses,
         (SELECT coalesce(sum(amount),0) FROM expenses WHERE entry_date=g.d AND voided_at IS NULL AND category = ANY($3)) AS transport
       FROM generate_series($1::date, $2::date, interval '1 day') AS g(d) ORDER BY g.d`, [start, date, TRANSPORT]),
    q(`SELECT l.vegetable_id, v.name, v.unit, to_char(p.entry_date, 'YYYY-MM-DD') AS d, sum(l.qty) AS qty, sum(l.amount) AS amount, sum(l.mudda) AS mudda
         ${BASE} JOIN vegetables v ON v.id = l.vegetable_id WHERE p.entry_date BETWEEN $1 AND $2 GROUP BY 1, 2, 3, 4`, [lineFrom, date]),
    q(`SELECT l.vegetable_id, t.name AS trader, sum(l.qty) AS qty, sum(l.amount) AS amount, count(DISTINCT p.id)::int AS bills
         ${BASE} JOIN traders t ON t.id = p.trader_id WHERE p.entry_date BETWEEN $1 AND $2 GROUP BY 1, 2`, [addDays(date, -6), date]),
    q(`SELECT DISTINCT ON (vegetable_id, unit) vegetable_id, market, price, unit, to_char(obs_date, 'YYYY-MM-DD') AS obs_date
         FROM market_prices WHERE voided_at IS NULL AND obs_date BETWEEN $1 AND $2 ORDER BY vegetable_id, unit, obs_date DESC, id DESC`, [addDays(date, -6), date]),
  ]);
  return buildDaily({ days: d.rows, lines: lines.rows, traders: traders.rows, market: market.rows }, date, days);
}

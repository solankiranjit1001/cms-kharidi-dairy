// v11: 🔮 વિશ્લેષણ — rates & quantities by month from our own purchases, next months' plan and "buy ahead" tips.
import { $, esc, money, num, gDate, metric, table, weekday } from './ui.js';
import { get } from './api.js';
import { state } from './state.js';

const TABS = [
  { key: 'daily', label: '📊 રોજનું' }, // v13: daily dashboard — works from the first weeks of data
  { key: 'plan', label: '📅 આવતા મહિના' },
  { key: 'ahead', label: '💡 અગાઉથી ખરીદી' },
  { key: 'days', label: '🗓️ આવતા 30 દિવસ' },
  { key: 'veg', label: '🥬 શાક પ્રમાણે' },
  { key: 'cal', label: '📆 12 મહિના' },
];
const DOW = ['', 'સોમ', 'મંગળ', 'બુધ', 'ગુરુ', 'શુક્ર', 'શનિ', 'રવિ'];
const MONTHS = ['', 'જાન્યુઆરી', 'ફેબ્રુઆરી', 'માર્ચ', 'એપ્રિલ', 'મે', 'જૂન', 'જુલાઈ', 'ઑગસ્ટ', 'સપ્ટેમ્બર', 'ઑક્ટોબર', 'નવેમ્બર', 'ડિસેમ્બર'];
let tab = 'daily';
let vegId = null;
let data = null;
// v13: daily dashboard state
let daily = null;
let dDays = 30;
let dMetric = 'result';
let dSel = null;      // selected date on the chart
let dFilter = 'all';  // all | up | down
let dSort = 'amount'; // amount | change | name
const dOpen = new Set(); // item cards left open

const u = (unit) => esc(unit || 'kg');
const rate = (r, unit) => `${money(r)}<small>/${u(unit)}</small>`;
const ymLabel = (s) => { const [y, m] = s.split('-'); return `${MONTHS[Number(m)]} ${y}`; };
const trust = (x) => `<span class="pill ${x.level >= 3 ? 'green' : x.level === 2 ? '' : 'amber'}">${esc(x.label)}</span>`;
const bar = (v, max, cls = '') => `<div class="anbar ${cls}"><span style="width:${max > 0 ? Math.max(2, Math.round((v / max) * 100)) : 0}%"></span></div>`;

const loadDaily = async () => { daily = await get(`/analysis/daily?days=${dDays}&date=${encodeURIComponent(state.date || '')}`); };

export async function analysisPage(root) {
  [data] = await Promise.all([get('/analysis'), loadDaily()]);
  if (!dSel || dSel > daily.date || dSel < daily.from) dSel = daily.date;
  draw(root);
}

/** Which yearly tabs have something to show (empty ones are hidden instead of showing empty tables). */
function tabHasData(key, d) {
  if (key === 'daily') return true;
  if (key === 'plan') return d.forecast.length > 0;
  if (key === 'ahead') return d.buy_ahead.length > 0;
  if (key === 'days') return d.next30.length > 0;
  if (key === 'veg') return d.vegetables.length > 0;
  if (key === 'cal') return d.calendar.some((c) => c.items.length);
  return true;
}

/** Draw from the data already loaded (switching tab or vegetable needs no server trip). */
function draw(root) {
  const d = data;
  if (!vegId || !d.vegetables.some((v) => v.id === vegId)) vegId = d.vegetables[0]?.id || null;
  const shown = TABS.filter((t) => tabHasData(t.key, d));
  if (!shown.some((t) => t.key === tab)) tab = 'daily';
  const hidden = TABS.length - shown.length;
  const intro = tab === 'daily' ? '' : !d.vegetables.length
    ? '<div class="alert">હજુ કોઈ ખરીદી નોંધાઈ નથી. ખરીદી નોંધશો તેમ અહીં ભાવ અને જથ્થાનું વિશ્લેષણ દેખાશે.</div>'
    : !d.has_last_year
      ? `<div class="alert">ℹ️ ખરીદીનો ડેટા <b>${ymLabel(d.first_month)}</b> થી છે (${d.months_with_data} મહિના). આવતા વર્ષની સાચી આગાહી માટે ગયા વર્ષના એ જ મહિનાનો ડેટા જોઈએ —
         જેમ જેમ ખરીદી નોંધાશે તેમ આ પાનું આપોઆપ વધુ સચોટ બનશે. ત્યાં સુધી "🥬 શાક પ્રમાણે" માં મહિના પ્રમાણે ભાવ અને જથ્થો જુઓ.</div>`
      : '';
  root.innerHTML = `<div class="pagehead"><div><h2>🔮 વિશ્લેષણ</h2>
      <div class="sub">${tab === 'daily' ? 'રોજનો હિસાબ, ભાવ અને વલણ — આપણી પોતાની એન્ટ્રી પરથી' : 'આપણી પોતાની ખરીદી પરથી: કયા મહિને ભાવ ઓછો/વધુ, કેટલો માલ જોઈશે, ક્યારે અગાઉથી ખરીદવું'}</div></div>
    <div class="actions noprint"><button class="btn light" data-action="print">🖨️ પ્રિન્ટ</button></div></div>
  ${intro}
  <div class="card noprint"><div class="periodbtns antabs" role="tablist">${shown.map((t) => `<button class="btn ${t.key === tab ? 'primary' : 'light'} small" role="tab" aria-selected="${t.key === tab}" data-action="an-tab" data-tab="${t.key}">${t.label}</button>`).join('')}</div>
    ${hidden ? '<p class="note">📅 આવતા મહિના, અગાઉથી ખરીદી જેવાં પાનાં ગયા વર્ષના એ જ મહિનાનો ડેટા આવે ત્યારે આપોઆપ દેખાશે.</p>' : ''}</div>
  ${tab === 'daily' ? dailyTab(daily) : d.vegetables.length ? SECTIONS[tab](d) : ''}
  <p class="note">${esc(tab === 'daily' ? daily.note : d.note)}</p>`;
}

// ---------- 📊 daily dashboard (v13) ----------
const METRICS = [
  { key: 'result', label: 'પરિણામ', up: 'good' },
  { key: 'sale', label: 'વેચાણ', up: 'good' },
  { key: 'buy', label: 'ખરીદી', up: 'bad' },
  { key: 'exp', label: 'ખર્ચ', up: 'bad' },
];
const rs = (v) => (v === null || v === undefined ? '—' : (v < 0 ? '−₹' : '₹') + Math.round(Math.abs(v)).toLocaleString('en-IN'));
const short = (v) => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 100000 ? `${s}${(a / 100000).toFixed(1)}L` : a >= 1000 ? `${s}${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : `${s}${Math.round(a)}`; };
const dm = (d) => { const [, m, day] = d.split('-'); return `${Number(day)}/${Number(m)}`; };

/** "↑ 12%" coloured by whether a rise is good (sales) or bad (buying, expenses). */
function changeTag(p, upIs = 'good') {
  if (p === null || p === undefined) return '<span class="muted">પહેલાંનો ડેટા નથી</span>';
  if (p === 0) return '<span class="muted">→ એટલું જ</span>';
  const good = (p > 0) === (upIs === 'good');
  return `<span class="${good ? 'green' : 'red'}">${p > 0 ? '↑' : '↓'} ${Math.abs(p)}%</span> <span class="muted">અગાઉના ${dDays} દિવસ કરતાં</span>`;
}

/** Bar chart of one metric, one bar per day; every day has a full-height tap area. */
function dayChart(dd) {
  const S = dd.series, W = 340, H = 170, top = 14, bottom = 22, left = 34;
  const vals = S.map((x) => (dMetric === 'result' && !x.has_sale ? 0 : x[dMetric]));
  const max = Math.max(0, ...vals), min = Math.min(0, ...vals);
  const span = max - min || 1, ih = H - top - bottom, iw = W - left - 4;
  const y = (v) => top + ((max - v) / span) * ih;
  const step = iw / S.length, bw = Math.max(1.5, step * 0.7);
  const zero = y(0);
  const labelEvery = S.length <= 7 ? 1 : S.length <= 31 ? 5 : 15;
  const bars = S.map((x, i) => {
    const v = vals[i], bx = left + i * step + (step - bw) / 2;
    const pending = dMetric === 'result' && x.has_entry && !x.has_sale; // sales not typed yet → grey, not a loss
    const y1 = pending ? zero - 6 : Math.min(y(v), zero), h = pending ? 6 : Math.max(v === 0 ? 0 : 1.5, Math.abs(y(v) - zero));
    const cls = !x.has_entry || pending ? 'none' : dMetric === 'result' ? (v >= 0 ? 'pos' : 'neg') : dMetric;
    const sel = x.d === dSel;
    const lbl = i % labelEvery === 0 || i === S.length - 1 ? `<text x="${left + i * step + step / 2}" y="${H - 6}" class="dlax" text-anchor="middle">${dm(x.d)}</text>` : '';
    return `<g class="dlbar${sel ? ' sel' : ''}" data-action="dl-day" data-d="${x.d}"><title>${gDate(x.d)}: ${rs(v)}</title>
      <rect class="hit" x="${left + i * step}" y="${top}" width="${step}" height="${ih}"></rect>
      <rect class="b ${cls}" x="${bx.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3, bw / 3).toFixed(1)}"></rect></g>${lbl}`;
  }).join('');
  const grid = [max, min !== 0 ? min : null, max !== 0 && min !== 0 ? 0 : null].filter((v) => v !== null && v !== undefined)
    .map((v) => `<line x1="${left}" x2="${W - 4}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="dlgrid${v === 0 ? ' zero' : ''}"></line><text x="${left - 4}" y="${(y(v) + 4).toFixed(1)}" class="dlax" text-anchor="end">${short(v)}</text>`).join('');
  const label = METRICS.find((m) => m.key === dMetric).label;
  return `<svg class="dlchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)} — છેલ્લા ${S.length} દિવસ, કુલ ${esc(rs(vals.reduce((a, b) => a + b, 0)))}">${grid}${bars}</svg>`;
}

function dayDetail(dd) {
  const i = dd.series.findIndex((x) => x.d === dSel);
  const x = dd.series[i];
  if (!x) return '';
  const res = x.has_entry && !x.has_sale ? '<span class="amber">વેચાણ બાકી</span>' : x.has_entry ? `<b class="${x.result >= 0 ? 'green' : 'red'}">${rs(x.result)}</b>` : '<span class="muted">કોઈ એન્ટ્રી નથી</span>';
  return `<div class="dlday" aria-live="polite">
    <button class="btn light small" data-action="dl-step" data-step="-1" aria-label="પહેલાંનો દિવસ" ${i <= 0 ? 'disabled' : ''}>◀</button>
    <div class="dldaybody"><div><b>${gDate(x.d)}</b> <span class="muted">${esc(weekday(x.d))}</span> — ${res}</div>
      <div class="small">વેચાણ ${rs(x.sale)} • ખરીદી ${rs(x.buy)} • ખર્ચ ${rs(x.exp)}</div>
      ${x.has_entry && !x.has_sale ? '<div class="small amber">⚠️ આ દિવસનું વેચાણ હજુ નોંધાયું નથી — વેચાણ નોંધાય પછી પરિણામ ગણાશે</div>' : ''}</div>
    <button class="btn light small" data-action="dl-step" data-step="1" aria-label="પછીનો દિવસ" ${i >= dd.series.length - 1 ? 'disabled' : ''}>▶</button></div>`;
}

/** Small line of an item's daily rate. */
function spark(points, cls = '') {
  if (points.length < 2) return '';
  const W = 90, H = 28, r = points.map((p) => p.rate), mx = Math.max(...r), mn = Math.min(...r), sp = mx - mn || 1;
  const pts = points.map((p, i) => `${((i / (points.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 3 - ((p.rate - mn) / sp) * (H - 6)).toFixed(1)}`);
  const [lx, ly] = pts[pts.length - 1].split(',');
  return `<svg class="dlspark ${cls}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pts.join(' ')}"></polyline><circle cx="${lx}" cy="${ly}" r="2.6"></circle></svg>`;
}

function itemCard(it) {
  const tag = it.trend === 'up' ? `<span class="pill red">🔺 ${Math.round(it.change_pct)}%</span>` : it.trend === 'down' ? `<span class="pill green">🔻 ${Math.round(Math.abs(it.change_pct))}%</span>`
    : it.change_pct !== null ? `<span class="pill">${it.change_pct > 0 ? '+' : ''}${Math.round(it.change_pct)}%</span>` : '<span class="pill">નવું</span>';
  const best = it.traders.length > 1 ? it.traders[0] : null;
  return `<details class="dlitem ${it.trend || ''}" data-dl-item="${it.id}" ${dOpen.has(String(it.id)) ? 'open' : ''}>
    <summary><div class="dlitemname"><b>${esc(it.name)}</b><small class="muted">${it.is_today ? 'આજે' : gDate(it.last_date)} • ${num(it.last_qty)} ${u(it.unit)}${it.last_mudda ? ` • ${num(it.last_mudda)} મુદ્દા` : ''}</small></div>
      ${spark(it.spark, it.trend || '')}
      <div class="dlitemrate"><b>${rate(it.last_rate, it.unit)}</b>${tag}</div></summary>
    <div class="dlitembody">
      <div class="dlfacts">
        <div><small>7 દિવસ સરેરાશ</small><b>${it.avg7 ? rate(it.avg7.rate, it.unit) : '—'}</b></div>
        <div><small>30 દિવસ સરેરાશ</small><b>${it.avg30 ? rate(it.avg30.rate, it.unit) : '—'}</b></div>
        <div><small>${dDays} દિવસમાં ખરીદી</small><b>${num(it.period_qty)} ${u(it.unit)}</b>${it.period_mudda ? `<small>${num(it.period_mudda)} મુદ્દા</small>` : ''}</div>
        <div><small>${dDays} દિવસની રકમ</small><b>${rs(it.period_amount)}</b><small>${it.buy_days} દિવસ ખરીદી</small></div>
      </div>
      ${it.market ? `<div class="small">📊 બજાર ભાવ (${esc(it.market.market)}, ${gDate(it.market.date)}): <b>${rate(it.market.price, it.unit)}</b> —
        આપણો ભાવ <b class="${it.market.diff_pct > 0 ? 'red' : 'green'}">${it.market.diff_pct > 0 ? '+' : ''}${Math.round(it.market.diff_pct)}%</b></div>` : ''}
      ${it.traders.length ? `<div class="dltraders"><small class="muted">છેલ્લા 7 દિવસ — વેપારી પ્રમાણે (સસ્તો ઉપર)</small>
        ${it.traders.map((t, i) => `<div class="dltrader"><span>${i === 0 && best ? '⭐ ' : ''}${esc(t.trader)}</span><span class="muted">${num(t.qty)} ${u(it.unit)}</span><b>${rate(t.rate, it.unit)}</b></div>`).join('')}</div>` : ''}
      <p class="note">ભાવ = કમિશન સહિત બિલની રકમ ÷ જથ્થો. સરખામણી છેલ્લી ખરીદીના પહેલાંના દિવસો સાથે.</p>
    </div></details>`;
}

function dailyTab(dd) {
  const t = dd.totals;
  if (!t.entry_days && !dd.items.length) {
    return `<div class="card">${periodChips()}<div class="empty">છેલ્લા ${dDays} દિવસમાં કોઈ ખરીદી, વેચાણ કે ખર્ચ નોંધાયો નથી.</div></div>`;
  }
  let items = dd.items.filter((x) => dFilter === 'all' || x.trend === dFilter);
  if (dSort === 'change') items = items.slice().sort((a, b) => Math.abs(b.change_pct || 0) - Math.abs(a.change_pct || 0));
  if (dSort === 'name') items = items.slice().sort((a, b) => a.name.localeCompare(b.name, 'gu'));
  const wdMax = Math.max(1, ...dd.weekday.map((w) => Math.abs(w.avg_result || 0)));
  const miss = dd.alerts.missing_sales;
  return `<div class="card dlhead">${periodChips()}<div class="muted small">${gDate(dd.from)} થી ${gDate(dd.date)} સુધી • ઉપરની તારીખ બદલવાથી બીજો સમય જોઈ શકાય</div></div>
  ${miss.length ? `<div class="alert">⚠️ ${miss.length} દિવસનું વેચાણ નોંધાયું નથી (${miss.slice(-4).map(gDate).join(', ')}${miss.length > 4 ? '…' : ''}) — એ દિવસો પરિણામમાં ગણ્યા નથી. વેચાણ નોંધો એટલે આપોઆપ ઉમેરાશે.</div>` : ''}
  <div class="grid dlkpis">
    ${metric('💰 વેચાણ', rs(t.sale), 'green', changeTag(t.change.sale, 'good'))}
    ${metric('🧺 ખરીદી (પરત બાદ)', rs(t.buy), 'blue', changeTag(t.change.buy, 'bad'))}
    ${metric('💸 ખર્ચ', rs(t.exp), 'amber', changeTag(t.change.exp, 'bad'))}
    ${metric('📈 પરિણામ', rs(t.result), t.result >= 0 ? 'green' : 'red', `${changeTag(t.change.result, 'good')}${t.pending_days ? `<br><span class="muted">વેચાણ બાકી હોય એ ${t.pending_days} દિવસ ગણ્યા નથી</span>` : ''}`)}
  </div>
  <div class="card"><div class="dlchead"><h3 class="sectiontitle">રોજનો ગ્રાફ</h3>
      <div class="periodbtns" role="group" aria-label="શું જોવું">${METRICS.map((m) => `<button class="btn ${m.key === dMetric ? 'primary' : 'light'} small" aria-pressed="${m.key === dMetric}" data-action="dl-metric" data-metric="${m.key}">${m.label}</button>`).join('')}</div></div>
    ${dayChart(dd)}
    <p class="note noprint">👆 કોઈ પણ દિવસના થાંભલા પર ટેપ કરો — નીચે એ દિવસનો હિસાબ દેખાશે.</p>
    ${dayDetail(dd)}</div>
  <div class="grid dlstats">
    <div class="card"><small class="muted">રોજનું સરેરાશ પરિણામ</small><div class="amount ${t.avg_result >= 0 ? 'green' : 'red'}">${rs(t.avg_result)}</div><small class="muted">${t.sale_days} દિવસ વેચાણ સાથે${t.pending_days ? ` • ${t.pending_days} બાકી` : ''}</small></div>
    <div class="card"><small class="muted">વેચાણ પર નફો</small><div class="amount">${t.margin_pct === null ? '—' : `${t.margin_pct}%`}</div><small class="muted">પરિણામ ÷ વેચાણ</small></div>
    <div class="card"><small class="muted">ટ્રાન્સપોર્ટ + હમાલી</small><div class="amount">${t.transport_pct === null ? '—' : `${t.transport_pct}%`}</div><small class="muted">ખરીદીના ${rs(t.transport)}</small></div>
    <div class="card">${dd.best_day ? `<small class="muted">સૌથી સારો દિવસ</small><button class="linkbtn green" data-action="dl-day" data-d="${dd.best_day.d}"><b>${gDate(dd.best_day.d)}</b> ${rs(dd.best_day.result)}</button>` : '<small class="muted">સૌથી સારો દિવસ</small><div>—</div>'}
      ${dd.worst_day ? `<small class="muted">સૌથી નબળો</small><button class="linkbtn red" data-action="dl-day" data-d="${dd.worst_day.d}"><b>${gDate(dd.worst_day.d)}</b> ${rs(dd.worst_day.result)}</button>` : ''}</div>
  </div>
  <div class="card"><div class="dlchead"><h3 class="sectiontitle">🥬 શાકના ભાવ — છેલ્લી ખરીદી vs સરેરાશ</h3>
      <select class="dlsort" data-dl-sort aria-label="ક્રમ">${[['amount', 'વધુ ખરીદી ઉપર'], ['change', 'વધુ ફેરફાર ઉપર'], ['name', 'નામ પ્રમાણે']].map(([k, l]) => `<option value="${k}" ${k === dSort ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="periodbtns" role="group" aria-label="ફિલ્ટર">
      <button class="btn ${dFilter === 'all' ? 'primary' : 'light'} small" aria-pressed="${dFilter === 'all'}" data-action="dl-filter" data-f="all">બધાં (${dd.items.length})</button>
      <button class="btn ${dFilter === 'up' ? 'primary' : 'light'} small" aria-pressed="${dFilter === 'up'}" data-action="dl-filter" data-f="up">🔺 ભાવ વધ્યો (${dd.alerts.up})</button>
      <button class="btn ${dFilter === 'down' ? 'primary' : 'light'} small" aria-pressed="${dFilter === 'down'}" data-action="dl-filter" data-f="down">🔻 ઘટ્યો (${dd.alerts.down})</button></div>
    ${items.length ? items.map(itemCard).join('') : '<div class="empty">આ ફિલ્ટરમાં કોઈ શાક નથી</div>'}
    <p class="note">🔺/🔻 = છેલ્લી ખરીદીનો ભાવ પહેલાંના 7 દિવસની સરેરાશ કરતાં 10% થી વધુ ઊંચો/નીચો. શાક પર ટેપ કરવાથી વેપારી અને બજાર સરખામણી દેખાશે.</p></div>
  <div class="card"><h3 class="sectiontitle">📅 વાર પ્રમાણે સરેરાશ પરિણામ (${dDays} દિવસ)</h3>
    ${dd.weekday.filter((w) => w.days).length ? dd.weekday.map((w) => `<div class="dlwd"><span>${DOW[w.dow]}</span>
      ${w.days ? `${bar(Math.abs(w.avg_result), wdMax, w.avg_result >= 0 ? 'green' : 'red')}<b class="${w.avg_result >= 0 ? 'green' : 'red'}">${rs(w.avg_result)}</b><small class="muted">${w.days} દિવસ</small>` : '<span class="muted small">—</span>'}</div>`).join('')
      : '<div class="empty">વેચાણ નોંધાયેલા દિવસો હજુ નથી</div>'}
    ${dDays === 7 ? '<p class="note">વાર પ્રમાણે સાચી સરખામણી માટે 30 કે 90 દિવસ પસંદ કરો.</p>' : ''}</div>`;
}

function periodChips() {
  return `<div class="periodbtns" role="group" aria-label="સમયગાળો">${[7, 30, 90].map((n) => `<button class="btn ${n === dDays ? 'primary' : 'light'} small" aria-pressed="${n === dDays}" data-action="dl-days" data-days="${n}">છેલ્લા ${n} દિવસ</button>`).join('')}</div>`;
}

// ---------- 📅 coming months ----------
function planTab(d) {
  const groups = [];
  for (const f of d.forecast) {
    let g = groups[groups.length - 1];
    if (!g || g.m !== f.m || g.y !== f.y) { g = { y: f.y, m: f.m, month: f.month, list: [] }; groups.push(g); }
    g.list.push(f);
  }
  if (!groups.length) {
    return `<div class="card"><h3 class="sectiontitle">📅 આવતા મહિનાનું આયોજન</h3><div class="empty">આ મહિના અને આવતા 3 મહિના માટે અગાઉના વર્ષોનો ડેટા હજુ નથી.
      ગયા વર્ષના આ મહિનાઓની ખરીદી નોંધાયેલી હોય તો જ અંદાજ બને છે.</div></div>`;
  }
  return groups.map((g) => {
    const total = g.list.reduce((a, x) => a + x.est_amount, 0);
    return `<div class="card"><h3 class="sectiontitle">📅 ${esc(g.month)} ${g.y} — કેટલું ખરીદવું <small class="muted">અંદાજિત ખર્ચ ${money(total)}</small></h3>
    ${table(['શાક', 'ખરીદવાનો અંદાજ', 'અગાઉના વર્ષે', 'ભાવ (અગાઉ)', 'ઋતુ', 'ભરોસો'], g.list.map((f) => `<tr>
      <td><b>${esc(f.name)}</b></td>
      <td><b>${num(f.plan_qty)} ${u(f.unit)}</b>${f.bought_so_far !== null ? `<br><small class="muted">આ મહિને અત્યાર સુધી ${num(f.bought_so_far)} ${u(f.unit)}</small>` : ''}</td>
      <td>${num(f.past_avg_qty)} ${u(f.unit)}${f.growth !== null && f.growth !== 1 ? `<br><small class="${f.growth > 1 ? 'green' : 'red'}">ધંધો ${f.growth > 1 ? '↑' : '↓'} ${Math.round(Math.abs(f.growth - 1) * 100)}%</small>` : ''}</td>
      <td>${rate(f.rate, f.unit)}${f.low_rate !== f.high_rate ? `<br><small class="muted">${money(f.low_rate)} – ${money(f.high_rate)}</small>` : ''}</td>
      <td>${f.season === 'cheap' ? '<span class="pill green">સૌથી સસ્તો મહિનો</span>' : f.season === 'costly' ? '<span class="pill red">સૌથી મોંઘો મહિનો</span>' : '—'}</td>
      <td>${trust(f)}</td></tr>`))}</div>`;
  }).join('') + `<p class="note">"ખરીદવાનો અંદાજ" = અગાઉના વર્ષોમાં આ મહિને ખરીદેલ સરેરાશ જથ્થો × છેલ્લા 6 મહિનામાં ધંધો કેટલો વધ્યો/ઘટ્યો (ગયા વર્ષની સરખામણીમાં).</p>`;
}

// ---------- 💡 buy ahead ----------
function aheadTab(d) {
  if (!d.buy_ahead.length) {
    return `<div class="card"><h3 class="sectiontitle">💡 અગાઉથી ખરીદી</h3><div class="empty">હજુ કોઈ શાકમાં મોટો ભાવ ફરક દેખાયો નથી.
      ઓછામાં ઓછા 3 અલગ મહિનાનો ડેટા અને સસ્તા-મોંઘા મહિના વચ્ચે 10% થી વધુ ફરક હોય ત્યારે અહીં સલાહ આવશે.</div></div>`;
  }
  return `<div class="card"><h3 class="sectiontitle">💡 મોંઘી ઋતુ પહેલાં ક્યારે ખરીદવું</h3>
    ${d.buy_ahead.map((b) => `<div class="antip ${b.buy_now ? 'now' : ''}">
      <div><b>${esc(b.name)}</b> ${b.storable ? '<span class="pill green">સંગ્રહ થઈ શકે</span>' : '<span class="pill amber">જલ્દી બગડે</span>'} ${trust(b)}
        ${b.buy_now ? '<span class="pill red">⏰ ખરીદીનો સમય હમણાં</span>' : b.buy_soon ? '<span class="pill amber">આવતા મહિને ખરીદી</span>' : ''}</div>
      <div>🔴 <b>${esc(b.peak_month_name)}</b> માં ભાવ સૌથી વધુ: ${rate(b.peak_rate, b.unit)} • 🟢 તેના પહેલાં <b>${esc(b.buy_month_name)}</b> માં: ${rate(b.buy_rate, b.unit)}</div>
      <div>${b.storable ? 'બચત' : 'ભાવ ફરક'}: <b class="green">${money(b.saving_per_unit)}/${u(b.unit)} (${b.saving_pct}%)</b>${b.storable && b.peak_qty ? ` • ${esc(b.peak_month_name)} માં સામાન્ય રીતે ${num(b.peak_qty)} ${u(b.unit)} લઈએ છીએ → અંદાજિત બચત <b class="green">${money(b.est_saving)}</b>` : ''}</div>
      <div class="muted small">${b.storable
        ? `સલાહ: ${esc(b.buy_month_name)} માં ${esc(b.peak_month_name)} ની જરૂર જેટલો માલ વધારે ખરીદી સંગ્રહ કરો. સંગ્રહમાં ઘટ/બગાડ અને ભાડું ગણીને નક્કી કરો.`
        : `આ શાક લાંબું ટકતું નથી — ${esc(b.peak_month_name)} માં જરૂર પૂરતું જ ખરીદો અથવા વેપારી સાથે અગાઉથી ભાવ નક્કી કરો.`}
        ${b.cheapest_month_name !== b.buy_month_name ? ` આખા વર્ષમાં સૌથી સસ્તું: ${esc(b.cheapest_month_name)} (${money(b.cheapest_rate)}).` : ''}</div>
    </div>`).join('')}</div>`;
}

// ---------- 🗓️ same dates in earlier years ----------
function daysTab(d) {
  const from = gDate(addDaysLocal(d.today, 1)), to = gDate(addDaysLocal(d.today, 30));
  if (!d.next30.length) {
    return `<div class="card"><h3 class="sectiontitle">🗓️ આવતા 30 દિવસ (${from} – ${to})</h3><div class="empty">અગાઉના વર્ષોમાં આ જ તારીખોમાં કોઈ ખરીદી નોંધાયેલી નથી.</div></div>`;
  }
  return `<div class="card"><h3 class="sectiontitle">🗓️ આવતા 30 દિવસ (${from} – ${to}) — અગાઉના વર્ષે આ જ દિવસોમાં</h3>
    ${table(['શાક', 'કુલ જથ્થો (સરેરાશ/વર્ષ)', 'ભાવ', 'કઈ તારીખે કેટલું'], d.next30.map((x) => `<tr><td><b>${esc(x.name)}</b><br><small class="muted">${x.years} વર્ષનો ડેટા</small></td>
      <td><b>${num(x.avg_qty)} ${u(x.unit)}</b><br><small class="muted">${x.buy_days} વાર ખરીદી</small></td><td>${rate(x.rate, x.unit)}</td>
      <td class="small">${x.days.map((y) => `${gDate(y.d)}: ${num(y.qty)} @ ${money(y.rate)}`).join('<br>')}</td></tr>`))}</div>`;
}
function addDaysLocal(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

// ---------- 🥬 one vegetable ----------
function vegTab(d) {
  const v = d.vegetables.find((x) => x.id === vegId) || d.vegetables[0];
  const moy = v.month_of_year;
  const maxRate = Math.max(0, ...moy.filter((x) => x.years).map((x) => x.rate));
  const maxQty = Math.max(0, ...moy.filter((x) => x.years).map((x) => x.avg_qty));
  const maxWd = Math.max(0, ...v.weekday.map((x) => x.qty));
  return `<div class="card noprint"><div class="field"><label for="anVeg">શાક પસંદ કરો</label>
    <select id="anVeg" data-an-veg>${d.vegetables.map((x) => `<option value="${x.id}" ${x.id === v.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div></div>
  <div class="grid">
    ${metric('છેલ્લા 12 મહિનાની ખરીદી', `${num(v.last12_qty)} ${u(v.unit)}`, 'blue', money(v.last12_amount))}
    ${metric('સરેરાશ ભાવ (બધો સમય)', money(v.avg_rate), '', `પ્રતિ ${u(v.unit)}, કમિશન સહિત`)}
    ${metric('સૌથી સસ્તો મહિનો', v.cheapest ? esc(v.cheapest.name) : '—', 'green', v.cheapest ? `${money(v.cheapest.rate)}/${u(v.unit)}` : '3 મહિનાનો ડેટા જોઈએ')}
    ${metric('સૌથી મોંઘો મહિનો', v.costliest ? esc(v.costliest.name) : '—', 'red', v.costliest ? `${money(v.costliest.rate)}/${u(v.unit)}` : '3 મહિનાનો ડેટા જોઈએ')}
  </div>
  ${v.yoy || (v.growth && v.growth.ratio !== 1) ? `<div class="card">${v.yoy ? `<div>આ મહિને ભાવ ${rate(v.yoy.now, v.unit)} — ગયા વર્ષે આ મહિને ${rate(v.yoy.last_year, v.unit)} → <b class="${v.yoy.pct > 0 ? 'red' : 'green'}">${v.yoy.pct > 0 ? '+' : ''}${v.yoy.pct}%</b></div>` : ''}
    ${v.growth && v.growth.ratio !== 1 ? `<div>છેલ્લા ${v.growth.months} મહિનામાં ખરીદી ગયા વર્ષ કરતાં <b class="${v.growth.ratio >= 1 ? 'green' : 'red'}">${v.growth.ratio >= 1 ? '↑' : '↓'} ${Math.round(Math.abs(v.growth.ratio - 1) * 100)}%</b></div>` : ''}</div>` : ''}
  <div class="card"><h3 class="sectiontitle">વર્ષના મહિના પ્રમાણે — ભાવ અને જથ્થો (બધાં વર્ષ ભેગાં)</h3>
    ${table(['મહિનો', 'સરેરાશ ભાવ', '', 'જથ્થો / વર્ષ', '', 'બિલમાં ભાવ', 'વર્ષ'], moy.filter((x) => x.years).map((x) => `<tr>
      <td><b>${MONTHS[x.m]}</b></td><td>${rate(x.rate, v.unit)}</td><td class="anbarcell">${bar(x.rate, maxRate, v.cheapest?.m === x.m ? 'green' : v.costliest?.m === x.m ? 'red' : '')}</td>
      <td>${num(x.avg_qty)} ${u(v.unit)}</td><td class="anbarcell">${bar(x.avg_qty, maxQty, 'blue')}</td>
      <td class="small">${money(x.min_bill_rate)} – ${money(x.max_bill_rate)}</td><td>${x.years}</td></tr>`), { empty: 'હજુ પૂરો થયેલ કોઈ મહિનો નથી' })}
    <p class="note">ચાલુ મહિનો અધૂરો હોવાથી આ સરખામણીમાં ગણાતો નથી. "બિલમાં ભાવ" = કમિશન વગરનો ઓછામાં ઓછો – વધુમાં વધુ દર.</p></div>
  <div class="card"><h3 class="sectiontitle">મહિના પ્રમાણે ઇતિહાસ</h3>
    ${table(['મહિનો', 'ખરીદી', 'પરત', 'ભાવ', 'બિલમાં દર', 'રકમ', 'બિલ / દિવસ'], v.months.map((x) => `<tr><td>${ymLabel(x.ym)}</td><td><b>${num(x.qty)} ${u(v.unit)}</b></td>
      <td>${x.returned ? num(x.returned) : '—'}</td><td>${rate(x.rate, v.unit)}</td><td class="small">${money(x.min_rate)} – ${money(x.max_rate)}</td><td>${money(x.amount)}</td><td>${x.bills} / ${x.days}</td></tr>`))}</div>
  <div class="grid two">
    <div class="card"><h3 class="sectiontitle">વેપારી પ્રમાણે ભાવ (છેલ્લા 12 મહિના, સસ્તો ઉપર)</h3>
      ${table(['વેપારી', 'ભાવ', 'જથ્થો', 'બિલ'], v.traders.map((t, i) => `<tr><td>${i === 0 && v.traders.length > 1 ? '⭐ ' : ''}${esc(t.trader)}</td><td><b>${rate(t.rate, v.unit)}</b></td><td>${num(t.qty)}</td><td>${t.bills}</td></tr>`), { empty: 'છેલ્લા 12 મહિનામાં ખરીદી નથી' })}
      <p class="note">ભાવ સાથે માલની ગુણવત્તા પણ જુઓ — સૌથી સસ્તો હંમેશાં સૌથી સારો નથી.</p></div>
    <div class="card"><h3 class="sectiontitle">વાર પ્રમાણે ખરીદી (છેલ્લા 12 મહિના)</h3>
      ${table(['વાર', 'કુલ જથ્થો', '', 'એક દિવસે સરેરાશ'], v.weekday.sort((a, b) => a.dow - b.dow).map((w) => `<tr><td>${DOW[w.dow]}</td><td>${num(w.qty)}</td><td class="anbarcell">${bar(w.qty, maxWd, 'blue')}</td><td>${num(w.avg_qty)} ${u(v.unit)}</td></tr>`), { empty: '—' })}</div>
  </div>`;
}

// ---------- 📆 12-month calendar ----------
function calTab(d) {
  const cur = d.current_month;
  const order = [...Array(12)].map((_, i) => ((cur - 1 + i) % 12) + 1); // start from this month
  return `<div class="card"><h3 class="sectiontitle">📆 વર્ષનું ખરીદી કેલેન્ડર (આ મહિનાથી શરૂ)</h3>
    ${order.map((m) => d.calendar[m - 1]).map((c) => `<div class="ancal"><div class="ancalhead"><b>${esc(c.month)}</b>${c.items.length ? `<span class="muted">અંદાજ ${money(c.est_amount)}</span>` : ''}</div>
      ${c.items.length ? `<div class="small">${c.items.map((x) => `${esc(x.name)} <b>${num(x.avg_qty)} ${u(x.unit)}</b> @ ${money(x.rate)}`).join(' • ')}</div>` : '<div class="muted small">ડેટા નથી</div>'}</div>`).join('')}
    <p class="note">દરેક મહિને સામાન્ય રીતે કેટલો માલ અને કયા ભાવે ખરીદ્યો (અગાઉનાં બધાં વર્ષની સરેરાશ).</p></div>`;
}

const SECTIONS = { daily: () => '', plan: planTab, ahead: aheadTab, days: daysTab, veg: vegTab, cal: calTab };

const redraw = () => { const y = window.scrollY; draw($('#app')); window.scrollTo(0, y); };

export const analysisActions = {
  'an-tab': (el) => { tab = el.dataset.tab; if (data) draw($('#app')); },
  // v13 daily dashboard
  'dl-days': async (el) => { dDays = Number(el.dataset.days); await loadDaily(); if (dSel < daily.from || dSel > daily.date) dSel = daily.date; redraw(); },
  'dl-metric': (el) => { dMetric = el.dataset.metric; redraw(); },
  'dl-day': (el) => { dSel = el.dataset.d; redraw(); },
  'dl-step': (el) => {
    const i = daily.series.findIndex((x) => x.d === dSel) + Number(el.dataset.step);
    if (i >= 0 && i < daily.series.length) { dSel = daily.series[i].d; redraw(); }
  },
  'dl-filter': (el) => { dFilter = el.dataset.f; redraw(); },
};

// daily: sort dropdown, and remember which item cards are open
document.addEventListener('change', (e) => {
  if (!e.target.matches('[data-dl-sort]') || !daily) return;
  dSort = e.target.value; redraw();
});
document.addEventListener('toggle', (e) => {
  const el = e.target;
  if (!el.matches || !el.matches('details[data-dl-item]')) return;
  if (el.open) dOpen.add(el.dataset.dlItem); else dOpen.delete(el.dataset.dlItem);
}, true);

// vegetable dropdown (a change, not a click)
document.addEventListener('change', (e) => {
  if (!e.target.matches('[data-an-veg]') || !data) return;
  vegId = Number(e.target.value);
  const y = window.scrollY;
  draw($('#app'));
  window.scrollTo(0, y);
});

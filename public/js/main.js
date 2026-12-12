// App shell: login, navigation, shared work date, and click-action routing.
import { $, $$, esc, field, toast, askReason, addDays, gDate, backHandledByModal, toggleStyle } from './ui.js';
import './suggest.js'; // v12.5: suggestion list under the box
import './mobile.js'; // v12.6: tables as cards on phones, row buttons in one ⋯ menu
import { get, post, del, ApiError } from './api.js';
import { state, reloadMeta, ROLE_LABEL } from './state.js';
import { FORMS } from './forms.js';
import * as P from './pages.js';
import { reports, showReport } from './reports.js';
import * as S from './settings.js';
import { creditPage, creditActions, resetCredit } from './credit.js';
import * as M from './messages.js';
import { homebookPage, homebookActions } from './homebook.js';
import { analysisPage, analysisActions } from './analysis.js';

const PAGES = {
  home: { label: '🏠 હોમ', render: P.home },
  purchase: { label: '🧺 ખરીદી', render: P.purchase },
  traders: { label: '📒 વેપારી', render: P.traders },
  credit: { label: '📝 ઉધાર', render: creditPage },
  expenses: { label: '💸 ખર્ચ', render: P.expenses },
  homebook: { label: '👪 ઘર ખર્ચ', render: homebookPage }, // v10: home income & expenses
  reports: { label: '🖨️ રિપોર્ટ', render: reports },
  market: { label: '📊 બજાર', render: P.market },
  plan: { label: '🌅 આવતીકાલ', render: P.plan },
  settings: { label: '⚙️ સેટિંગ્સ', render: S.settings },
  analysis: { label: '🔮 વિશ્લેષણ', render: analysisPage }, // v11: rates & quantities by month, plan for next year
};

// ---------- rendering ----------
// v8.1 speed: the server is far away (~0.4 s per request), so a tap must never look dead.
// The last screen of a page is kept and shown at once (dimmed, not clickable) while fresh data loads.
const viewCache = new Map();
let shownKey = null;
let running = null, pending = false;
// Renders never overlap: a tap during loading is remembered and drawn right after (so an old page can never
// overwrite the new one).
async function render() {
  if (running) { pending = true; return running; }
  running = draw();
  try { await running; } finally { running = null; }
  if (pending) { pending = false; return render(); }
}

async function draw() {
  const root = $('#app');
  const page = PAGES[state.page] ? state.page : 'home';
  const key = `${page}|${state.date}`;
  $$('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  if (shownKey !== key) {
    root.innerHTML = viewCache.get(key) || '<div class="loadingview"><span class="spinner"></span> લોડ થઈ રહ્યું છે…</div>';
    shownKey = key;
  }
  root.classList.add('refreshing');
  try {
    await PAGES[page].render(root);
    viewCache.set(key, root.innerHTML);
    saveView(page, root.innerHTML);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return;
    root.innerHTML = `<div class="alert">⚠️ ${esc(e.message || 'માહિતી લાવી શકાઈ નહીં.')}<br><button class="btn light small" data-action="reload">ફરી પ્રયાસ કરો</button></div>`;
  } finally {
    root.classList.remove('refreshing');
  }
}

// v12.4: every page change is one step in the history, so the phone's back button goes one step back
function go(page, fromHistory = false) {
  state.page = PAGES[page] ? page : 'home';
  $$('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.page === state.page)); // instant highlight
  if (location.hash !== '#' + state.page) {
    if (fromHistory) history.replaceState(history.state, '', '#' + state.page);
    else history.pushState({ cmsPage: 1 }, '', '#' + state.page);
  }
  const back = $('#backBtn'); if (back) back.hidden = state.page === 'home';
  render();
  window.scrollTo(0, 0);
}

function shell(show) {
  for (const el of $$('.needauth')) el.hidden = !show;
}

function renderNav() {
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, p]) => `<button data-page="${k}">${p.label}</button>`).join('');
  $('#userChip').textContent = `${state.user.name} • ${ROLE_LABEL[state.user.role]}`;
}

// ---------- login / first setup ----------
async function showLogin() {
  shell(false);
  $('#app').classList.remove('refreshing');
  let status = { needsSetup: false, setupEnabled: false };
  try { status = await get('/auth/status'); } catch (e) { $('#app').innerHTML = `<div class="alert">${esc(e.message)}</div>`; return; }
  if (status.user) return start();
  const setup = status.needsSetup;
  $('#app').innerHTML = `<div class="logincard card">
    <h2>${setup ? 'પ્રથમ સેટઅપ — માલિકનું ખાતું' : '🔐 લોગિન'}</h2>
    ${setup && !status.setupEnabled ? '<div class="alert">સર્વર પર સેટઅપ કોડ (SETUP_CODE) સેટ કરેલ નથી. ડેવલપરનો સંપર્ક કરો.</div>' : ''}
    <form id="loginForm" class="formgrid one" novalidate>
      ${setup ? field('સેટઅપ કોડ (ડેવલપરે આપેલ)', 'setupCode', { type: 'password', attrs: 'required autocomplete="off"' }) + field('તમારું નામ', 'name', { attrs: 'required maxlength="60"' }) : ''}
      ${field('મોબાઇલ નંબર', 'mobile', { type: 'tel', attrs: 'required inputmode="numeric" autocomplete="username" maxlength="13"' })}
      ${field(setup ? 'નવો PIN (4–6 અંક)' : 'PIN', 'pin', { type: 'password', attrs: 'required inputmode="numeric" autocomplete="current-password" maxlength="6" minlength="4"' })}
      <div class="formerror" role="alert" hidden></div>
      <button class="btn primary big" type="submit">${setup ? 'ખાતું બનાવો' : 'લોગિન કરો'}</button>
    </form>
    <p class="note">PIN ભૂલી ગયા? માલિકને "સેટિંગ્સ → પરિવારના સભ્યો" માંથી PIN રીસેટ કરવા કહો. 5 ખોટા પ્રયાસ પછી 15 મિનિટ લૉક થાય છે.</p></div>`;
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, err = $('.formerror', f), b = $('button[type=submit]', f);
    err.hidden = true; b.disabled = true;
    try {
      const body = { mobile: f.mobile.value, pin: f.pin.value };
      if (setup) Object.assign(body, { setupCode: f.setupCode.value, name: f.name.value });
      await post(setup ? '/auth/setup' : '/auth/login', body);
      await start();
    } catch (ex) { err.textContent = ex.message; err.hidden = false; } finally { b.disabled = false; }
  });
}

async function start() {
  try { await reloadMeta(); } catch (e) { if (e.status === 401) return showLogin(); throw e; }
  state.date = state.date || state.meta.today;
  $('#workDate').value = state.date;
  $('#workDate').max = state.meta.today;
  dayStamp = localDay();
  seedSavedView();
  updateDateWarn();
  renderNav();
  shell(true);
  go((location.hash || '#home').slice(1), true);
  // the first step is marked, and one extra step sits on top of it: the first back press there
  // only says "press again to close", the next one closes the app
  if (!history.state?.cmsGuard) {
    history.replaceState({ cmsBase: 1 }, '', location.href);
    history.pushState({ cmsGuard: 1 }, '', location.href);
  }
}

window.addEventListener('popstate', (e) => {
  if (!state.user) return;
  if (backHandledByModal()) return;
  if (e.state?.cmsBase) toast('એપ બંધ કરવા ફરી પાછળ દબાવો', 'warn');
  const p = location.hash.slice(1) || 'home';
  if (p !== state.page) go(p, true);
});
// on-screen ← પાછળ button: same as the phone's back button
$('#backBtn')?.addEventListener('click', () => {
  if (history.state?.cmsBase || history.state?.cmsGuard) go('home');
  else history.back();
});

// ---------- actions ----------
async function reloadAfter(promise) {
  const r = await promise;
  if (r) await render();
  return r;
}

const ACTIONS = {
  go: (el) => { if (el.dataset.page === 'credit') resetCredit(); go(el.dataset.page); },
  reload: () => render(),
  print: () => window.print(),
  // v9: after a NEW purchase / payment, the message to the trader opens by itself when automatic messages are on
  new: (el) => reloadAfter(FORMS[el.dataset.type]().then((r) => M.autoAfterSave(el.dataset.type, r))),
  pay: (el) => reloadAfter(FORMS.payments(null, Number(el.dataset.trader), el.dataset.bill ? Number(el.dataset.bill) : null).then((r) => M.autoAfterSave('payments', r))),
  msg: (el) => M.messageDialog(el.dataset.type, el.dataset.id),
  contacts: (el) => reloadAfter(M.contactsDialog(el.dataset.id, el.dataset.name || '').then(async (r) => { if (r) await reloadMeta(); return r; })),
  'msg-settings': () => reloadAfter(M.settingsDialog()),
  async edit(el) {
    const { type, id } = el.dataset;
    const rec = await get(`/records/${type}/${id}`);
    const dlg = document.getElementById('modal');
    if (dlg?.open) dlg.close(); // v12.3: ✏️ pressed inside the khatu dialog — close it before the edit form opens
    return reloadAfter(FORMS[type](rec));
  },
  async void(el) {
    const { type, id } = el.dataset;
    const extra = type === 'purchases' ? ' (આ બિલ સાથે જોડાયેલ ચુકવણી/ખર્ચ અલગથી રદ કરવા પડશે)' : '';
    const reason = await askReason(`એન્ટ્રી #${id} રદ કરો?${extra}`, 'રદ કરવાનું કારણ (ફરજિયાત)');
    if (!reason) return;
    try { await del(`/records/${type}/${id}`, { reason }); toast('એન્ટ્રી રદ થઈ — હિસાબ ફરી ગણાયો'); await render(); } catch (e) { toast(e.message, 'err'); }
  },
  audit: (el) => P.auditDialog(el.dataset.type, el.dataset.id),
  count: () => reloadAfter(P.countDialog()),
  closing: () => reloadAfter(P.closingDialog()),
  daysale: () => reloadAfter(P.daySaleDialog()),
  period: (el) => P.periodResult(el),
  statement: (el) => { P.statementDialog(el.dataset.id).catch((e) => toast(e.message, 'err')); }, // not awaited: an ✏️ inside may close it
  'trader-new': () => reloadAfter(P.traderDialog().then(async (r) => { if (r) await reloadMeta(); return r; })),
  async 'trader-edit'(el) {
    const list = await get('/traders');
    const t = list.find((x) => x.id === Number(el.dataset.id));
    return reloadAfter(P.traderDialog(t).then(async (r) => { if (r) await reloadMeta(); return r; }));
  },
  'market-analyse': () => P.marketAnalyse(),
  'report-show': () => showReport(),
  'pin-change': () => S.pinDialog(),
  async logout() { await post('/auth/logout').catch(() => {}); forgetView(); state.user = null; state.meta = null; viewCache.clear(); shownKey = null; showLogin(); },
  'user-new': () => reloadAfter(S.userDialog()),
  'user-edit': (el) => reloadAfter(S.userDialog(el.dataset.id)),
  'veg-new': () => reloadAfter(S.vegDialog()),
  'veg-edit': (el) => reloadAfter(S.vegDialog(el.dataset.id)),
  'import-local': (el) => S.importLocal(el.dataset.key),
  'import-commit': () => S.commitImport(),
  backup: () => S.backup(),
  csv: () => S.csv(),
  'style-toggle': () => { toggleStyle(); viewCache.clear(); },
  ...Object.fromEntries(Object.entries(creditActions).map(([k, fn]) => [k, (el) => fn(el, render)])),
  ...Object.fromEntries(Object.entries(homebookActions).map(([k, fn]) => [k, (el) => fn(el, render)])),
  ...Object.fromEntries(Object.entries(analysisActions).map(([k, fn]) => [k, (el) => fn(el, render)])),
};

document.addEventListener('click', async (e) => {
  const nav = e.target.closest('#nav button[data-page]');
  if (nav) { if (nav.dataset.page === 'credit') resetCredit(); return go(nav.dataset.page); }
  const el = e.target.closest('[data-action]');
  if (!el || !ACTIONS[el.dataset.action]) return;
  e.preventDefault();
  if (el.dataset.busy) return;
  el.dataset.busy = '1';
  el.classList.add('busy'); // spinner on the tapped button
  try { await ACTIONS[el.dataset.action](el); } catch (err) { toast(err.message || 'ભૂલ આવી', 'err'); } finally { delete el.dataset.busy; el.classList.remove('busy'); }
});

// ---------- date bar ----------
function setDate(d) {
  if (!d || d > state.meta.today) d = state.meta.today;
  state.date = d; $('#workDate').value = d;
  $('#dateLabel').textContent = d === state.meta.today ? 'આજે' : gDate(d);
  updateDateWarn();
  render();
}

// v13.1: yellow banner when the chosen date is not today, so entries never go to an old date by mistake
function updateDateWarn() {
  const w = $('#dateWarn');
  if (!w || !state.meta) return;
  const off = state.date && state.date !== state.meta.today;
  w.hidden = !off;
  if (off) w.innerHTML = `<span>⚠️ આ આજની તારીખ નથી — ${esc(gDate(state.date))} ની એન્ટ્રી થશે</span><button type="button" class="btn small" id="dateWarnToday">આજે જાઓ</button>`;
}
document.addEventListener('click', (e) => { if (e.target.closest('#dateWarnToday')) setDate(state.meta.today); });

// v13.1: app left open overnight — when it is opened on a new day, jump to the new today
const localDay = () => new Date().toDateString();
let dayStamp = null;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !state.user || !dayStamp || dayStamp === localDay()) return;
  dayStamp = localDay();
  try { await reloadMeta(); } catch { return; }
  $('#workDate').max = state.meta.today;
  viewCache.clear(); shownKey = null;
  setDate(state.meta.today);
});

// v13.1: the last home screen is kept on the phone and shown at once (dimmed) on the next opening,
// while fresh numbers load. Only today's home screen is kept; logout removes it.
const VIEW_KEY = 'cmsLastHome';
function saveView(page, html) {
  if (page !== 'home' || state.date !== state.meta.today) return;
  try { localStorage.setItem(VIEW_KEY, JSON.stringify({ u: state.user.id, d: state.date, html })); } catch { /* storage full: skip */ }
}
function seedSavedView() {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null');
    if (v && v.u === state.user.id && v.d === state.meta.today && state.date === v.d) viewCache.set(`home|${v.d}`, v.html);
  } catch { /* ignore */ }
}
function forgetView() { try { localStorage.removeItem(VIEW_KEY); } catch { /* ignore */ } }
$('#workDate').addEventListener('change', (e) => setDate(e.target.value));
$('#prevDay').addEventListener('click', () => setDate(addDays(state.date, -1)));
$('#nextDay').addEventListener('click', () => setDate(addDays(state.date, 1)));
$('#todayBtn').addEventListener('click', () => setDate(state.meta.today));
window.addEventListener('hashchange', () => { const p = location.hash.slice(1) || 'home'; if (state.user && p !== state.page) go(p, true); });
window.addEventListener('cms:unauthorized', () => { forgetView(); if (state.user) { state.user = null; toast('સત્ર પૂરું થયું — ફરી લોગિન કરો', 'warn'); showLogin(); } });

function netStatus() {
  const s = $('#syncStatus');
  s.textContent = navigator.onLine ? '● ઓનલાઇન — બધા ફોનમાં સરખો ડેટા' : '● ઇન્ટરનેટ નથી — એન્ટ્રી સેવ નહીં થાય';
  s.className = navigator.onLine ? 'online' : 'offline';
}
window.addEventListener('online', () => { netStatus(); if (state.user) render(); });
window.addEventListener('offline', netStatus);
netStatus();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
// v13.1: go straight to the app (one server call less); the login screen comes only if not logged in
start().catch(() => showLogin());

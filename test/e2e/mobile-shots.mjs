// v12.6: phone-size screenshots of every page with sample data (to check the phone layout).
// Usage: BASE=http://localhost:3000 SHOTS=shots node test/e2e/mobile-shots.mjs  (run after back-nav.mjs, which creates the owner)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || 'shots';
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'gu-IN' });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));

await p.goto(BASE + '/');
await p.waitForSelector('#loginForm');
await p.fill('#f_mobile', '9876543210');
await p.fill('#f_pin', '2580');
await p.click('#loginForm button[type=submit]');
await p.waitForSelector('#nav button.active');

const today = await p.evaluate(() => document.querySelector('#workDate').value);
await p.evaluate(async (d) => {
  const api = (m, u, b) => fetch('/api' + u, { method: m, headers: { 'X-CMS': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
  const id = () => crypto.randomUUID();
  const t1 = await api('POST', '/records/purchases', { client_id: id(), entry_date: d, trader: 'Girishbhai', createTrader: true, lines: [{ vegetable: 'ટામેટાં', createVegetable: true, qty: '120', rate: '18' }, { vegetable: 'ડુંગળી', createVegetable: true, qty: '80', rate: '22' }] });
  const t2 = await api('POST', '/records/purchases', { client_id: id(), entry_date: d, trader: 'Pareshbhai Bateta', createTrader: true, lines: [{ vegetable: 'બટાટા', createVegetable: true, qty: '200', rate: '15' }] });
  await api('POST', '/records/payments', { client_id: id(), entry_date: d, trader_id: t1.trader_id, amount: '2000', method: 'રોકડ' });
  await api('POST', '/records/payments', { client_id: id(), entry_date: d, trader_id: t2.trader_id, purchase_id: t2.id, amount: '1500', method: 'UPI' });
  await api('POST', '/records/expenses', { client_id: id(), entry_date: d, category: 'ભાડું', amount: '300', note: 'ટેમ્પો' });
  await api('POST', '/credit', { client_id: id(), entry_date: d, kind: 'credit', customer: 'રવિભાઈ દલાલ', customer_phone: '9123456780', lines: [{ item: 'ટામેટાં', qty: '10', rate: '30' }] });
}, today);

const pages = ['home', 'purchase', 'traders', 'credit', 'expenses', 'homebook', 'reports', 'market', 'plan', 'settings', 'analysis'];
for (const pg of pages) {
  await p.click(`#nav [data-page=${pg}]`);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${SHOTS}/${pg}.png`, fullPage: true });
  // one open ⋯ menu, if the page has any
  const k = p.locator('details.kebab summary').first();
  if (await k.count()) { await k.scrollIntoViewIfNeeded(); await k.click(); await p.waitForTimeout(200); await p.screenshot({ path: `${SHOTS}/${pg}-menu.png` }); await k.click(); }
}
// the second design (📋 યાદી) — switched with the page's own button
await p.click('#nav [data-page=traders]'); await p.waitForTimeout(1000);
await p.click('[data-action=style-toggle]'); await p.waitForTimeout(600);
for (const pg of ['traders', 'credit', 'home', 'purchase']) {
  await p.click(`#nav [data-page=${pg}]`);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${SHOTS}/list-${pg}.png`, fullPage: true });
}
// narrow Android (360 px) report check
await p.setViewportSize({ width: 360, height: 780 });
await p.click('#nav [data-page=reports]'); await p.waitForTimeout(1200);
await p.screenshot({ path: `${SHOTS}/reports-360.png`, fullPage: true });
const repWide = await p.evaluate(() => [...document.querySelectorAll('.ds-part')].map((x) => x.scrollWidth - x.clientWidth).filter((n) => n > 0).length);
console.log('report parts wider than 360px screen:', repWide);
// is anything wider than the phone screen (sideways scrolling)?
const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
console.log('sideways overflow px:', wide, '| page errors:', errors.length ? errors.join(' | ') : 'none');
await browser.close();

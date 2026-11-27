// v12.4: the phone's back button goes one step back (form → page → previous page) and never drops out of the app at once.
// Usage: BASE=http://localhost:3000 SETUP_CODE=... node test/e2e/back-nav.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://localhost:3000';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'gu-IN' });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));
const back = async () => { await p.goBack({ waitUntil: 'commit' }).catch(() => null); await p.waitForTimeout(400); };
const pageNow = () => p.evaluate(() => location.hash);
const modalOpen = () => p.evaluate(() => document.querySelector('#modal').open);

await p.goto(BASE + '/');
await p.waitForSelector('#loginForm');
await p.fill('#f_setupCode', process.env.SETUP_CODE);
await p.fill('#f_name', 'પપ્પા');
await p.fill('#f_mobile', '9876543210');
await p.fill('#f_pin', '2580');
await p.click('#loginForm button[type=submit]');
await p.waitForSelector('#nav button.active');
assert.equal(await pageNow(), '#home');
assert.equal(await p.isVisible('#backBtn'), false, 'no ← on home');

// page → page → back, back
await p.click('#nav [data-page=purchase]'); await p.waitForTimeout(300);
await p.click('#nav [data-page=traders]'); await p.waitForTimeout(300);
assert.equal(await p.isVisible('#backBtn'), true, '← shown on other pages');
await back(); assert.equal(await pageNow(), '#purchase', 'back 1 → previous page');
await back(); assert.equal(await pageNow(), '#home', 'back 2 → home');

// a form: back closes only the form
await p.click('#nav [data-page=purchase]'); await p.waitForTimeout(300);
await p.click('[data-action=new][data-type=purchases]');
await p.waitForFunction(() => document.querySelector('#modal').open);
await back();
assert.equal(await modalOpen(), false, 'back closes the form');
assert.equal(await pageNow(), '#purchase', 'still on the same page');

// form closed with its own રદ કરો button: no extra step left behind
await p.click('[data-action=new][data-type=purchases]');
await p.waitForFunction(() => document.querySelector('#modal').open);
await p.click('#modalCancel'); await p.waitForTimeout(400);
await back(); assert.equal(await pageNow(), '#home', 'after cancel, one back → previous page');

// on-screen ← પાછળ
await p.click('#nav [data-page=traders]'); await p.waitForTimeout(300);
await p.click('#backBtn'); await p.waitForTimeout(400);
assert.equal(await pageNow(), '#home', '← પાછળ goes back');

// first screen: one back only warns, app is still open
await back();
assert.equal(new URL(p.url()).origin, new URL(BASE).origin, 'still inside the app after one back on home');
assert.match(await p.textContent('#toast'), /ફરી પાછળ દબાવો/);

// v12.5: suggestions appear as a list under the box (not only above the keyboard)
await p.evaluate(() => fetch('/api/credit', { method: 'POST', headers: { 'X-CMS': '1', 'Content-Type': 'application/json' },
  body: JSON.stringify({ client_id: crypto.randomUUID(), entry_date: new Date().toISOString().slice(0, 10), kind: 'credit', customer: 'કાનજીભાઈ', lines: [{ item: 'ટામેટાં', qty: '1', rate: '20' }] }) }));
await p.click('#nav [data-page=credit]'); await p.waitForTimeout(500);
await p.click('[data-action=credit-new]');
await p.waitForFunction(() => document.querySelector('#modal').open);
assert.equal(await p.getAttribute('[name=customer]', 'list'), null, 'native keyboard-strip list removed');
await p.click('[name=customer]');
await p.fill('[name=customer]', 'કાન');
await p.waitForSelector('.suggestbox .suggestopt');
await p.click('.suggestbox .suggestopt');
assert.equal(await p.inputValue('[name=customer]'), 'કાનજીભાઈ', 'tapping a suggestion fills the box');
assert.equal(await p.isVisible('.suggestbox'), false, 'list closes after choosing');

assert.deepEqual(errors, []);
console.log('back-nav: all checks passed');
await browser.close();

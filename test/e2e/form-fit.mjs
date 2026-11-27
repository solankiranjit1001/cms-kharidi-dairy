// v12.7: edit forms must fit the phone screen (no sideways scrolling), in Safari (WebKit) and Chrome.
// Usage: BASE=http://localhost:3000 node test/e2e/form-fit.mjs  (run after back-nav.mjs + mobile-shots.mjs)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || 'shots';
let bad = [];
for (const [name, engine, dev] of [['iphone', pw.webkit, pw.devices['iPhone 13']], ['android', pw.chromium, pw.devices['Pixel 7']]]) {
  const browser = await engine.launch();
  const ctx = await browser.newContext({ ...dev, locale: 'gu-IN' });
  const p = await ctx.newPage();
  await p.goto(BASE + '/');
  await p.waitForSelector('#loginForm');
  await p.fill('#f_mobile', '9876543210'); await p.fill('#f_pin', '2580');
  await p.click('#loginForm button[type=submit]');
  await p.waitForSelector('#nav button.active');
  const forms = [
    ['purchase-edit', 'purchase', '.record details.kebab', '[data-action=edit][data-type=purchases]'],
    ['payment-edit', 'traders', '.ecard details.kebab', '[data-action=edit][data-type=payments]'],
    ['credit-edit', 'credit', null, null],
    ['new-purchase', 'purchase', null, '[data-action=new][data-type=purchases]'],
  ];
  for (const [fname, page, menu, item] of forms) {
    await p.click(`#nav [data-page=${page}]`); await p.waitForTimeout(1200);
    if (fname === 'credit-edit') {
      await p.click('.ccard .cmain'); await p.waitForTimeout(1000);
      await p.click('.ecard details.kebab summary'); await p.waitForTimeout(200);
      await p.click('.ecard details[open] [data-action=credit-edit]');
    } else {
      if (menu) { await p.click(`${menu} summary`); await p.waitForTimeout(200); await p.click(`${menu}[open] ${item}`); } else await p.click(item);
    }
    await p.waitForFunction(() => document.querySelector('#modal').open);
    await p.waitForTimeout(600);
    const m = await p.evaluate(() => {
      const d = document.querySelector('#modal');
      const vw = window.innerWidth;
      const wide = [...d.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1); })
        .slice(0, 6).map((e) => `${e.tagName}.${e.className}#${e.id} ${Math.round(e.getBoundingClientRect().left)}..${Math.round(e.getBoundingClientRect().right)}`);
      return { vw, dlgW: Math.round(d.getBoundingClientRect().width), dlgLeft: Math.round(d.getBoundingClientRect().left), scrollW: d.scrollWidth, clientW: d.clientWidth, scrollLeft: d.scrollLeft, pageScrollX: window.scrollX, docW: document.documentElement.scrollWidth, zoom: window.visualViewport?.scale, wide };
    });
    console.log(name, fname, JSON.stringify(m));
    await p.screenshot({ path: `${SHOTS}/form-${name}-${fname}.png` });
    if (m.scrollW > m.clientW + 1 || m.scrollLeft || m.dlgLeft < 0 || m.dlgW > m.vw + 1 || m.wide.length) bad.push(`${name} ${fname}`);
    await p.click('#modalCancel'); await p.waitForTimeout(400);
  }
  await browser.close();
}
console.log('forms not fitting:', bad.length ? bad.join(', ') : 'none');
assert.deepEqual(bad, [], 'every form fits the phone screen');

import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp, ownerClient, uuid } from './helpers.js';

// v12.5: ઉધાર customers have an optional mobile number.
let app, o;
test.before(async () => { app = await startApp('v125'); o = await ownerClient(app.base); });
test.after(async () => { await app.stop(); });

const credit = (b) => o.post('/credit', { client_id: uuid(), entry_date: '2026-11-20', kind: 'credit', lines: [{ item: 'ટામેટાં', qty: '1', rate: '50' }], ...b });

test('optional mobile for udhar customers', async () => {
  // new customer with a mobile (spaces and +91 are cleaned)
  let r = await credit({ customer: 'મહેશભાઈ', customer_phone: '+91 98765 43210' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const withPhone = r.data.customer_id;
  assert.equal((await o.get(`/credit/customers/${withPhone}`)).data.customer.phone, '9876543210');

  // without a mobile is fine
  r = await credit({ customer: 'રમીલાબેન' });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const noPhone = r.data.customer_id;
  assert.equal((await o.get(`/credit/customers/${noPhone}`)).data.customer.phone, null);

  // a wrong number is refused, nothing saved
  r = await credit({ customer: 'ખોટો નંબર', customer_phone: '12345' });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /10 અંક/);

  // add later from the edit dialog, change, then clear
  r = await o.patch(`/credit/customers/${noPhone}`, { name: 'રમીલાબેન', phone: '9123456780' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.phone, '9123456780');
  r = await o.patch(`/credit/customers/${noPhone}`, { name: 'રમીલાબેન', phone: '' });
  assert.equal(r.data.phone, null);
  // renaming without sending a phone keeps the number
  r = await o.patch(`/credit/customers/${withPhone}`, { name: 'મહેશભાઈ પટેલ' });
  assert.equal(r.data.phone, '9876543210');

  // duplicate mobile: warned (409) until the user says OK
  r = await credit({ customer: 'બીજા મહેશભાઈ', customer_phone: '98765 43210' });
  assert.equal(r.status, 409);
  assert.equal(r.data.details.dup_phone, true);
  assert.match(r.data.error, /મહેશભાઈ પટેલ/);
  r = await credit({ customer: 'બીજા મહેશભાઈ', customer_phone: '9876543210', allow_dup_phone: true });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  r = await o.patch(`/credit/customers/${noPhone}`, { name: 'રમીલાબેન', phone: '9876543210' });
  assert.equal(r.status, 409);
  r = await o.patch(`/credit/customers/${noPhone}`, { name: 'રમીલાબેન', phone: '9876543210', allow_dup_phone: true });
  assert.equal(r.status, 200);
  // saving his own number again is not a duplicate
  r = await o.patch(`/credit/customers/${withPhone}`, { name: 'મહેશભાઈ પટેલ', phone: '9876543210' });
  assert.equal(r.status, 200);

  // v12.8: last ઉધાર and last received, with that day's amount
  await o.post('/credit', { client_id: uuid(), entry_date: '2026-11-21', kind: 'credit', customer_id: withPhone, lines: [{ item: 'ડુંગળી', qty: '2', rate: '30' }] }); // 60
  await o.post('/credit', { client_id: uuid(), entry_date: '2026-11-21', kind: 'credit', customer_id: withPhone, lines: [{ item: 'બટાટા', qty: '1', rate: '40' }] }); // 40
  await o.post('/credit', { client_id: uuid(), entry_date: '2026-11-20', kind: 'receipt', customer_id: withPhone, amount: '20' });
  await o.post('/credit', { client_id: uuid(), entry_date: '2026-11-22', kind: 'receipt', customer_id: withPhone, amount: '25' });
  const m = (await o.get('/credit')).data.customers.find((c) => c.id === withPhone);
  assert.equal(m.last_credit, '2026-11-21'); assert.equal(m.last_credit_amount, '100.00');
  assert.equal(m.last_receipt, '2026-11-22'); assert.equal(m.last_receipt_amount, '25.00');

  // list shows the number
  const list = (await o.get('/credit')).data.customers;
  assert.equal(list.find((c) => c.id === withPhone).phone, '9876543210');
});

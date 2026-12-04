import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDatabase } from './sqlite.mjs';
import worker, { shopTime, reportParts } from '../src/worker.js';
import { menu, priceLine } from '../public/menu.js';

const origin = 'https://noa.example';
const requestId = '8520ef37-5e03-4a9f-8b7e-db1e1757726c';
const date = '2026-12-04';

test('Menu source, topping prices, and Vietnamese opening hours', () => {
  assert.equal(menu.length, 26);
  assert.equal(priceLine({ id: 'tra-tac', quantity: 2, toppings: ['hat-chia', 'tran-chau'] }).total, 46000);
  assert.equal(priceLine({ id: 'my-ly', quantity: 1, toppings: ['hat-chia'] }), null);
  assert.equal(shopTime(new Date(date + 'T01:59:00Z')).open, false);
  assert.equal(shopTime(new Date(date + 'T02:00:00Z')).open, true);
  assert.equal(shopTime(new Date(date + 'T15:00:00Z')).open, false);
  assert.equal(shopTime(new Date('2026-12-05T01:00:00Z')).open, true);
  assert.equal(shopTime(new Date('2026-12-05T14:00:00Z')).closedForDay, true);
  assert.equal(shopTime(new Date(date + 'T17:00:00Z')).date, '2026-12-05');
});

test('An order is validated, priced, stored once on retry and kept behind admin authentication', async t => {
  const database = makeDatabase();
  t.after(() => database.close());
  const env = { DB: database, DEMO: '1', ADMIN_TOKEN: 'demo-only' };
  const input = { requestId, name: 'Minh', phone: '', note: 'Ít đá',
    lines: [{ id: 'tra-tac', toppings: ['hat-chia'], quantity: 2, total: 1 }] };
  const submit = (body, from = origin, vars = env) => worker.fetch(new Request(origin + '/api/orders', {
    method: 'POST', headers: { Origin: from, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), vars);
  assert.equal((await submit(input, 'https://other.example')).status, 403);
  assert.equal((await submit({ ...input, lines: [...input.lines, ...input.lines] })).status, 400);
  assert.equal((await submit(input, origin, { DB: database })).status, 503);
  const created = await submit(input);
  assert.equal(created.status, 201);
  const receipt = await created.json();
  assert.equal(receipt.total, 36000);
  const retry = await submit(input);
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), receipt);
  assert.equal((await submit({ ...input, note: 'Changed' })).status, 409);

  assert.equal((await worker.fetch(new Request(origin + '/api/admin/orders'), env)).status, 401);
  const admin = await worker.fetch(new Request(origin + '/api/admin/orders', {
    headers: { Authorization: 'Bearer demo-only' },
  }), env);
  const { orders } = await admin.json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].lines[0].toppings[0].name, 'Hạt chia');
});

test('Reports stay within Zalo limits, include item counts, and never include the phone field', () => {
  const order = { code: 'A1023', total: 36000, customer: 'Minh', phone: '0912345678', note: 'Ít đá',
    lines: [priceLine({ id: 'tra-tac', quantity: 2, toppings: ['hat-chia'] })] };
  const parts = reportParts(date, Array.from({ length: 55 }, () => order));
  const report = parts.join('\n');
  assert(parts.length > 1);
  assert(parts.every(part => part.length <= 2000));
  assert.match(report, /110 × Trà tắc/);
  assert.match(report, /110 × Topping · Hạt chia/);
  assert.match(report, /#A1023 · Minh/);
  assert.doesNotMatch(report, /0912345678/);
});

test('Scheduled reporting sends the daily report only after closing and skips previously delivered messages', async t => {
  const database = makeDatabase();
  t.after(() => database.close());
  const env = { DB: database, ADMIN_TOKEN: 'not-a-secret', ZALO_BOT_TOKEN: 'test:token', ZALO_CHAT_ID: 'test-chat' };
  const deliveries = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^https:\/\/bot-api\.zaloplatforms\.com\/bottest:token\/sendMessage$/);
    deliveries.push(JSON.parse(options.body));
    return Response.json({ ok: true, result: { message_id: 'test-id' } });
  });
  await worker.scheduled({ scheduledTime: Date.parse(date + 'T14:15:00Z') }, env);
  assert.equal(deliveries.length, 0);
  await worker.scheduled({ scheduledTime: Date.parse(date + 'T15:15:00Z') }, env);
  await worker.scheduled({ scheduledTime: Date.parse(date + 'T15:30:00Z') }, env);
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].chat_id, 'test-chat');
  assert.match(deliveries[0].text, /04\/12\/2026.*\n0 đơn/);
});

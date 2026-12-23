import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { INSTALL_STEPS } from '@eaas/contract';
import { createApp } from '../src/app.ts';
import { addMonths } from '../src/core.ts';
import { openDb, type Db } from '../src/db.ts';
import { seed } from '../src/seed.ts';

const PASSWORD = 'test-only-pass';
let db: Db;
let server: Server;
let base = '';
let clock = new Date('2027-01-20T07:00:00Z');

async function call(token: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, { method, headers: { 'x-client': 'mobile', ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() } as { status: number; body: any };
}
async function ok(token: string | null, method: string, path: string, body?: unknown) {
  const r = await call(token, method, path, body);
  assert.equal(r.status, 200, `${method} ${path}: ${JSON.stringify(r.body).slice(0, 400)}`);
  return r.body;
}
const login = async (who: string) => (await ok(null, 'POST', '/login', { email: `${who}@demo.eaasnexus.in`, password: PASSWORD })).token as string;
const siteOf = async (token: string) => (await ok(token, 'GET', '/sites')).sites[0].id as string;

before(async () => {
  db = await openDb();
  await seed(db, PASSWORD, clock);
  server = createApp({ db, now: () => clock }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
after(async () => {
  server.close();
  await db.close();
});

const PHOTO = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const signup = {
  name: 'Test Person', email: 'new@example.com', phone: '+91 98765 43210', password: PASSWORD, language: 'English', contactConsent: true, address: 'Kothrud, Pune', pin: '411038', monthlyUnits: 410,
  services: ['Solar'], batteryKwh: 0, lockInMonths: 60, visitDay: '2027-01-22', visitSlot: 'Morning, 9 am to noon',
  profile: { homeType: 'Independent house', owner: 'Yes', roofAccess: 'Only us', existingSolar: 'No', discom: 'MSEDCL', consumerNumber: '170000000099', nameOnBill: 'Test Person', sanctionedLoadKw: 4, phase: 'Single phase', unpaidBills: 'No', homeInDay: 'Most days', acs: '2', powerCuts: 'Rarely', planned: [], goal: 'Lower bills' },
};

test('the whole journey, from sign-up to the second bill', async () => {
  const [ops, rohan] = [await login('ops'), await login('rohan')];
  const { token: me, siteId } = await ok(null, 'POST', '/signup', { ...signup, role: 'ADMIN' });
  assert.equal((await ok(me, 'GET', '/me')).user.role, 'CUSTOMER');
  const see = () => ok(me, 'GET', `/sites/${siteId}`);
  assert.equal((await see()).estimate.fee, 4053);

  await ok(me, 'POST', `/sites/${siteId}/photos`, { kind: 'roof', mime: 'image/png', data: PHOTO });
  assert.equal((await see()).status, 'ESTIMATED');
  await ok(me, 'POST', `/sites/${siteId}/photos`, { kind: 'meter', mime: 'image/png', data: PHOTO });
  assert.equal((await see()).status, 'PHOTOS_SENT');

  const { engineers } = await ok(ops, 'GET', '/ops/engineers');
  const engineerId = engineers.find((e: any) => e.name === 'Rohan Patil').id;
  await ok(ops, 'POST', `/sites/${siteId}/visit`, { engineerId, day: '2027-01-22', slot: 'Morning, 9 am to noon' });
  const job = async (kind: string) => (await ok(rohan, 'GET', '/jobs')).jobs.find((j: any) => j.siteId === siteId && j.kind === kind);
  await ok(me, 'POST', `/visits/${(await job('survey')).id}/confirm`);

  const survey = { roofLengthM: 7.5, roofWidthM: 4.2, roofType: 'Concrete', shade: 'None', wiring: 'Good', earthing: true, meterReading: 100, agreedServices: ['Solar'], batteryKwh: 0, notes: 'Fine' };
  const surveyPath = `/visits/${(await job('survey')).id}/survey`;
  await ok(rohan, 'PUT', surveyPath, survey);
  await ok(rohan, 'PUT', surveyPath, survey); // a retry after lost signal
  assert.equal((await call(rohan, 'PUT', surveyPath, { ...survey, notes: 'Different' })).status, 409);

  const { request } = await ok(ops, 'GET', `/sites/${siteId}/plan`);
  assert.equal(request.systemKw, 3);
  assert.equal((await ok(ops, 'POST', `/sites/${siteId}/quote`, request)).maths.quotes[60].monthlyFee, 4053);
  await ok(ops, 'POST', `/sites/${siteId}/plan/send`, request);
  const { plan } = await see();
  assert.ok(!JSON.stringify(plan).includes('unitCost') && !JSON.stringify(plan).includes('margin'));

  const accept = { planId: plan.id, lockInMonths: 60, signedName: 'Test Person', pan: 'ABCDE1234F', agreed: true };
  assert.equal((await call(me, 'POST', `/sites/${siteId}/accept`, { ...accept, lockInMonths: 24 })).status, 400);
  const { invoiceId } = await ok(me, 'POST', `/sites/${siteId}/accept`, accept);
  const { paymentId, amount } = await ok(me, 'POST', `/invoices/${invoiceId}/pay`, { method: 'UPI' });
  assert.equal(amount, 4053);
  const failed = await ok(me, 'POST', `/invoices/${invoiceId}/pay`, { method: 'Card' });
  assert.equal((await ok(me, 'POST', `/payments/${failed.paymentId}/finish`, { ok: false })).paid, false);
  assert.equal((await see()).status, 'ACCEPTED');
  await ok(me, 'POST', `/payments/${paymentId}/finish`, { ok: true });
  await ok(me, 'POST', `/payments/${paymentId}/finish`, { ok: true });
  assert.equal((await see()).status, 'PAID');
  assert.equal((await call(me, 'POST', `/invoices/${invoiceId}/pay`, { method: 'UPI' })).status, 409);
  const stored = JSON.stringify(await db.q('select identity from nexus.sites where id = $1', [siteId]));
  assert.ok(!stored.includes('ABCDE1234F'));

  await ok(ops, 'POST', `/sites/${siteId}/visit`, { engineerId, day: '2027-01-25', slot: 'Morning, 9 am to noon' });
  const install = await job('install');
  assert.equal((await call(rohan, 'POST', `/visits/${install.id}/steps/4`)).status, 409);
  for (let i = 0; i < INSTALL_STEPS.length; i++) await ok(rohan, 'POST', `/visits/${install.id}/steps/${i}`);
  assert.equal((await see()).status, 'LIVE');

  assert.ok((await ok(me, 'GET', `/sites/${siteId}/live`)).solarKw > 0);
  const start = clock;
  clock = addMonths(start, 1);
  assert.equal((await call(me, 'GET', '/me')).status, 401); // sessions end after 14 days
  const later = (await ok(null, 'POST', '/login', { email: 'new@example.com', password: PASSWORD })).token;
  const { invoices } = await ok(later, 'GET', `/sites/${siteId}/invoices`);
  assert.deepEqual(invoices.map((i: any) => [i.number, i.total, Boolean(i.paidAt)]), [[2, 4053, false], [1, 4053, true]]);
  await ok(later, 'GET', `/sites/${siteId}/invoices`);
  assert.equal((await ok(later, 'GET', `/sites/${siteId}/invoices`)).invoices.length, 2);
  clock = start;
});

test('nobody reaches a home that is not theirs', async () => {
  const [meera, farhan, sana] = [await login('meera'), await login('farhan'), await login('sana')];
  const theirs = await siteOf(farhan);
  const { photos } = await ok(farhan, 'GET', `/sites/${theirs}`);
  const bill = (await ok(farhan, 'GET', `/sites/${theirs}/invoices`)).invoices[0].id;
  const tries: [string, string, unknown?][] = [
    ['GET', `/sites/${theirs}`], ['GET', `/sites/${theirs}/live`], ['GET', `/sites/${theirs}/energy`], ['GET', `/sites/${theirs}/energy.csv`], ['GET', `/sites/${theirs}/invoices`], ['GET', `/photos/${photos[0].id}`],
    ['POST', `/invoices/${bill}/pay`, { method: 'UPI' }], ['POST', `/sites/${theirs}/ask`, { question: 'hi' }], ['POST', `/sites/${theirs}/cancel`, { note: 'x' }],
    ['POST', `/tickets`, { siteId: theirs, kind: 'Problem', title: 'x', body: 'x' }], ['POST', `/sites/${theirs}/photos`, { kind: 'roof', mime: 'image/png', data: PHOTO }],
  ];
  for (const [method, path, body] of tries) assert.equal((await call(meera, method, path, body)).status, 404, `${method} ${path}`);
  const meeras = await siteOf(meera);
  assert.equal((await call(sana, 'GET', `/sites/${meeras}`)).status, 404);
});

test('a customer can cancel, is told in their own words, and operations can start again', async () => {
  const [lakshmi, joseph, ops] = [await login('lakshmi'), await login('joseph'), await login('ops')];
  const site = await siteOf(lakshmi);
  await ok(lakshmi, 'POST', `/sites/${site}/cancel`, { note: 'We are moving' });
  const [news] = (await ok(lakshmi, 'GET', '/me')).notifications;
  assert.deepEqual([news.title, news.body, news.link], ['Your plan was cancelled', 'You owe nothing.', '/app']);
  assert.equal((await call(lakshmi, 'POST', `/sites/${site}/restart`)).status, 403);
  await ok(ops, 'POST', `/sites/${site}/restart`);
  const again = await ok(lakshmi, 'GET', `/sites/${site}`);
  assert.deepEqual([again.status, again.plan ?? null, again.contract ?? null, again.photos.length], ['PHOTOS_SENT', null, null, 3]);
  // A home that has paid keeps its records.
  const paid = await siteOf(joseph);
  await ok(ops, 'POST', `/sites/${paid}/cancel`, { note: 'The roof is not safe.' });
  assert.match((await ok(joseph, 'GET', '/me')).notifications[0].body, /^The roof is not safe\. We will refund/);
  const { siteId: next } = await ok(ops, 'POST', `/sites/${paid}/restart`);
  assert.notEqual(next, paid);
  const mine = (await ok(joseph, 'GET', '/sites')).sites;
  assert.deepEqual(mine.map((x: any) => [x.id, x.status]), [[next, 'PHOTOS_SENT'], [paid, 'CANCELLED']]);
  assert.equal((await ok(joseph, 'GET', `/sites/${paid}/invoices`)).invoices.length, 1);
  assert.equal((await call(ops, 'POST', `/sites/${paid}/restart`)).status, 409);
});

test('a payment left open cannot land on a cancelled home', async () => {
  const [ops, late] = [await login('ops'), await ok(null, 'POST', '/signup', { ...signup, email: 'late@example.com' })];
  const rohan = await login('rohan');
  await ok(late.token, 'POST', `/sites/${late.siteId}/photos`, { kind: 'roof', mime: 'image/png', data: PHOTO });
  const engineerId = (await ok(ops, 'GET', '/ops/engineers')).engineers.find((e: any) => e.name === 'Rohan Patil').id;
  for (const day of ['2027-99-99', '2027-02-30', '2026-01-01']) {
    assert.equal((await call(ops, 'POST', `/sites/${late.siteId}/visit`, { engineerId, day, slot: 'Morning, 9 am to noon' })).status, 400, day);
    assert.ok((await call(null, 'POST', '/signup', { ...signup, email: 'x@example.com', visitDay: day })).body.fields.visitDay, day);
  }
  await ok(ops, 'POST', `/sites/${late.siteId}/visit`, { engineerId, day: '2027-01-22', slot: 'Morning, 9 am to noon' });
  const visit = (await ok(rohan, 'GET', '/jobs')).jobs.find((j: any) => j.siteId === late.siteId);
  await ok(rohan, 'PUT', `/visits/${visit.id}/survey`, { roofLengthM: 9, roofWidthM: 5, roofType: 'Concrete', shade: 'None', wiring: 'Good', earthing: true, meterReading: 100, agreedServices: ['Solar', 'Battery'], batteryKwh: 5, notes: 'Fine' });
  const { request } = await ok(ops, 'GET', `/sites/${late.siteId}/plan`);
  assert.equal((await call(ops, 'POST', `/sites/${late.siteId}/quote`, { ...request, systemKw: 0, items: [{ sku: 'EV-7', quantity: 1 }], subsidy: 78_000 })).status, 400);
  // An odd lock-in that was only suggested once does not stay on offer.
  await ok(ops, 'PUT', `/sites/${late.siteId}/plan`, { ...request, lockInMonths: 54 });
  assert.ok(!(await ok(ops, 'GET', `/sites/${late.siteId}/plan`)).request.offeredMonths.includes(54));
  await ok(ops, 'POST', `/sites/${late.siteId}/plan/send`, request);
  const { plan } = await ok(late.token, 'GET', `/sites/${late.siteId}`);
  const { invoiceId } = await ok(late.token, 'POST', `/sites/${late.siteId}/accept`, { planId: plan.id, lockInMonths: 60, signedName: 'Test Person', pan: 'ABCDE1234F', agreed: true });
  const { paymentId } = await ok(late.token, 'POST', `/invoices/${invoiceId}/pay`, { method: 'UPI' });
  await ok(ops, 'POST', `/sites/${late.siteId}/cancel`, { note: 'x' });
  assert.equal((await ok(late.token, 'POST', `/payments/${paymentId}/finish`, { ok: true })).paid, false);
});

test('ending a plan bills what is due, calls off visits and closes faults', async () => {
  const [ops, farhan, sana] = [await login('ops'), await login('farhan'), await login('sana')];
  const site = await siteOf(farhan);
  const engineerId = (await ok(ops, 'GET', '/ops/engineers')).engineers.find((e: any) => e.name === 'Sana Khan').id;
  await ok(ops, 'POST', `/sites/${site}/visit`, { engineerId, day: '2027-01-29', slot: 'Morning, 9 am to noon' });
  await ok(ops, 'POST', `/sites/${site}/fault`, { kind: 'inverter_off' });
  await ok(ops, 'DELETE', `/sites/${site}/fault`);
  await ok(ops, 'POST', `/sites/${site}/fault`, { kind: 'panels_dirty' });
  const open = (await ok(farhan, 'GET', '/tickets')).tickets.filter((t: any) => t.automatic && t.status !== 'Fixed');
  assert.deepEqual(open.map((t: any) => t.title), ['The panels are making less than they should']);
  const visit = (await ok(sana, 'GET', '/jobs')).jobs.find((j: any) => j.siteId === site && j.status === 'booked');

  const before = clock;
  clock = addMonths(clock, 1);
  const boss = await login('ops');
  const { fee } = await ok(boss, 'POST', `/sites/${site}/end`, { note: 'Sold' });
  assert.ok(fee > 0);
  const him = await login('farhan');
  const { invoices } = await ok(him, 'GET', `/sites/${site}/invoices`);
  assert.equal(invoices[0].lines[0].label, 'Early exit fee');
  assert.ok(invoices[1].periodStart > before.toISOString().slice(0, 10)); // the month that fell due is still billed
  assert.ok((await ok(him, 'GET', '/tickets')).tickets.every((t: any) => !t.automatic || t.status === 'Fixed'));
  assert.equal((await call(await login('sana'), 'POST', `/visits/${visit.id}/finish`, { note: 'x' })).status, 409);
  assert.equal((await call(boss, 'POST', `/sites/${site}/restart`)).status, 409); // unpaid bills first
  const rows = (await ok(him, 'GET', `/sites/${site}/energy.csv`)).split('\n').length;
  clock = addMonths(clock, 1);
  assert.equal((await ok(await login('farhan'), 'GET', `/sites/${site}/energy.csv`)).split('\n').length, rows);
  clock = before;
});

test('each role is kept to its own work', async () => {
  const [meera, rohan, ops] = [await login('meera'), await login('rohan'), await login('ops')];
  const site = await siteOf(meera);
  for (const token of [meera, rohan]) {
    for (const [method, path] of [['GET', '/ops/materials'], ['GET', `/sites/${site}/plan`], ['POST', `/sites/${site}/fault`], ['PUT', '/ops/policy'], ['POST', '/ops/staff'], ['GET', '/ops/money'], ['GET', '/ops/staff']]) {
      assert.equal((await call(token, method, path)).status, 403, `${method} ${path}`);
    }
  }
  for (const [method, path] of [['PUT', '/ops/materials/PANEL-500'], ['PUT', '/ops/policy'], ['POST', '/ops/staff']]) assert.equal((await call(ops, method, path, {})).status, 403);
  assert.equal((await call(ops, 'GET', '/ops/staff')).status, 403);
  assert.equal((await call(null, 'GET', `/sites/${site}`)).status, 401);
  assert.equal((await call('made-up', 'GET', '/me')).status, 401);
  const engineerSees = await ok(rohan, 'GET', `/sites/${site}`);
  assert.equal(engineerSees.plan, null);
  assert.equal(engineerSees.contract, null);
});

test('a fault reports itself once, and a service visit clears it', async () => {
  const [meera, ops, rohan] = [await login('meera'), await login('ops'), await login('rohan')];
  const site = await siteOf(meera);
  await ok(ops, 'POST', `/sites/${site}/fault`, { kind: 'inverter_off' });
  await ok(ops, 'POST', `/sites/${site}/fault`, { kind: 'inverter_off' });
  assert.equal((await ok(meera, 'GET', `/sites/${site}/live`)).solarKw, 0);
  const problems = async () => (await ok(meera, 'GET', '/tickets')).tickets.filter((t: any) => t.automatic);
  assert.equal((await problems()).length, 1);
  const visit = (await ok(rohan, 'GET', '/jobs')).jobs.find((j: any) => j.siteId === site && j.kind === 'service' && j.status === 'booked');
  await ok(rohan, 'POST', `/visits/${visit.id}/finish`, { note: 'Reset the inverter and tightened a loose cable.' });
  assert.equal((await problems())[0].status, 'Fixed');
  assert.ok((await ok(meera, 'GET', `/sites/${site}/live`)).solarKw > 0);
});

test('a price change never alters a signed plan', async () => {
  const [admin, meera] = [await login('admin'), await login('meera')];
  const site = await siteOf(meera);
  const before = (await ok(meera, 'GET', `/sites/${site}`)).contract;
  await ok(admin, 'PUT', '/ops/materials/PANEL-500', { unitCost: 30_000 });
  await ok(admin, 'PUT', '/ops/policy', { annualFinanceRate: 0.2, marginRate: 0.3, annualUpkeepRate: 0.05, monthlyServiceCost: 500, removalCost: 20_000 });
  assert.deepEqual((await ok(meera, 'GET', `/sites/${site}`)).contract, before);
  const now = await ok(null, 'POST', '/estimate', { monthlyUnits: 410 });
  assert.ok(now.estimate.fee > 4053);
});

test('bad input says which answer is wrong, and errors keep one shape', async () => {
  const bad = await call(null, 'POST', '/signup', { ...signup, email: 'nope', phone: '12', profile: { ...signup.profile, consumerNumber: '1' } });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['email', 'phone', 'profile.consumerNumber']);
  const again = await call(null, 'POST', '/signup', { ...signup, email: 'meera@demo.eaasnexus.in' });
  assert.ok(again.body.fields.email);
  assert.equal((await call(null, 'GET', '/nothing')).body.code, 'NOT_FOUND');
  const meera = await login('meera');
  const fake = await call(meera, 'POST', `/sites/${await siteOf(meera)}/photos`, { kind: 'roof', mime: 'image/png', data: Buffer.from('<svg onload=x>').toString('base64') });
  assert.equal(fake.status, 400);
});

test('answers without Gemini come from the customer\'s own figures', async () => {
  const meera = await login('meera');
  const r = await ok(meera, 'POST', `/sites/${await siteOf(meera)}/ask`, { question: 'Why did I still get an MSEDCL bill?' });
  assert.equal(r.source, 'figures');
  assert.match(r.answer, /units/);
});

test('password guessing is slowed down', async () => {
  let last = 0;
  for (let i = 0; i < 11; i++) last = (await call(null, 'POST', '/login', { email: 'guess@example.com', password: 'wrong' })).status;
  assert.equal(last, 429);
});

test('after the lock-in a plan carries on month by month with no exit fee', async () => {
  const site = await siteOf(await login('meera'));
  const before = clock;
  const [c] = await db.q('select * from nexus.contracts where site_id = $1', [site]);
  clock = new Date(addMonths(c.starts_at, c.lock_in_months - 1).getTime() + 86_400_000);
  assert.equal((await ok(await login('meera'), 'GET', `/sites/${site}`)).contract.exitFee, 0); // the last month is already paid for
  clock = new Date(addMonths(c.starts_at, c.lock_in_months).getTime() + 86_400_000);
  const me = await login('meera');
  assert.equal((await ok(me, 'GET', `/sites/${site}/invoices`)).invoices[0].number, c.lock_in_months + 1);
  assert.ok((await ok(me, 'GET', '/me')).notifications.some((n: any) => n.title === 'Your lock-in is over'));
  clock = before;
});

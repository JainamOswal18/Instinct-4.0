/** Demo data: one home at every step. Built through the real rules, with the clock moved, so nothing is faked in the tables. */
import { readFileSync } from 'node:fs';
import { INSTALL_STEPS, SignupRequest, type Survey } from '@eaas/contract';
import { istDate, STANDARD_COSTS } from '@eaas/pricing';
import { addMonths, hashPassword, toUser, type Ctx, type User } from './core.ts';
import type { Db } from './db.ts';
import * as journey from './journey.ts';
import * as run from './running.ts';
import { TABLE_NAMES } from './schema.ts';

const DAY = 86_400_000;
/** Drawn stand-ins, marked as demo photos. */
const photo = (kind: string) => readFileSync(new URL(`../demo/${kind}.jpg`, import.meta.url)).toString('base64');
const SURVEY: Survey = {
  roofLengthM: 7.5, roofWidthM: 4.2, roofType: 'Concrete', shade: 'None', wiring: 'Good', earthing: true, meterReading: 18_420, agreedServices: ['Solar'], batteryKwh: 0,
  notes: 'South-facing concrete roof. Water tank shades the west edge after 4 pm, so panels sit to the east. Customer wants lower bills now.',
};
const STAGES = ['ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED', 'VISIT_DONE', 'PLAN_SENT', 'PAID', 'INSTALLING', 'LIVE'] as const;

interface Home { name: string; email: string; area: string; units: number; stage: (typeof STAGES)[number]; services: Survey['agreedServices']; batteryKwh?: 0 | 5 | 10; months?: number; load?: number }
const HOMES: Home[] = [
  { name: 'Meera Joshi', email: 'meera@demo.eaasnexus.in', area: 'Kothrud, Pune', units: 410, stage: 'LIVE', services: ['Solar'], months: 2, load: 4 },
  { name: 'Farhan Shaikh', email: 'farhan@demo.eaasnexus.in', area: 'Kondhwa, Pune', units: 620, stage: 'LIVE', services: ['Solar', 'Battery'], batteryKwh: 5, months: 5 },
  { name: 'Anita Kulkarni', email: 'anita@demo.eaasnexus.in', area: 'Aundh, Pune', units: 380, stage: 'INSTALLING', services: ['Solar'] },
  { name: 'Joseph Dsouza', email: 'joseph@demo.eaasnexus.in', area: 'Viman Nagar, Pune', units: 540, stage: 'PAID', services: ['Solar', 'EV charging'] },
  { name: 'Lakshmi Iyer', email: 'lakshmi@demo.eaasnexus.in', area: 'Baner, Pune', units: 460, stage: 'PLAN_SENT', services: ['Solar'] },
  { name: 'Sanjay Pawar', email: 'sanjay@demo.eaasnexus.in', area: 'Hadapsar, Pune', units: 500, stage: 'VISIT_DONE', services: ['Solar', 'Battery'], batteryKwh: 5 },
  { name: 'Ritu Agarwal', email: 'ritu@demo.eaasnexus.in', area: 'Wakad, Pune', units: 430, stage: 'VISIT_BOOKED', services: ['Solar'] },
  { name: 'Vikram Patil', email: 'vikram@demo.eaasnexus.in', area: 'Karve Nagar, Pune', units: 350, stage: 'PHOTOS_SENT', services: ['Solar', 'Cooling'] },
];
export const STAFF = [
  { name: 'Asha Deshmukh', email: 'ops@demo.eaasnexus.in', role: 'OPERATIONS' },
  { name: 'Nikhil Rane', email: 'admin@demo.eaasnexus.in', role: 'ADMIN' },
  { name: 'Rohan Patil', email: 'rohan@demo.eaasnexus.in', role: 'ENGINEER' },
  { name: 'Sana Khan', email: 'sana@demo.eaasnexus.in', role: 'ENGINEER' },
];

export async function seed(db: Db, password: string, today = new Date()): Promise<void> {
  await db.q(`truncate ${TABLE_NAMES.map((t) => `nexus.${t}`).join(', ')} restart identity cascade`);
  let clock = today;
  const ctx: Ctx = { db, now: () => clock };
  const [org] = await db.q("insert into nexus.organisations (name, phone) values ('EaaS Nexus Pune', '02000000000') returning id");
  for (const [sku, c] of Object.entries(STANDARD_COSTS)) {
    await db.q('insert into nexus.materials (sku, label, unit_cost, useful_life_years) values ($1,$2,$3,$4)', [sku, c.label, c.unitCost, c.usefulLifeYears ?? null]);
    await db.q('insert into nexus.material_prices (sku, unit_cost) values ($1,$2)', [sku, c.unitCost]);
  }
  const hash = await hashPassword(password);
  const staff: Record<string, User> = {};
  for (const [i, s] of STAFF.entries()) {
    const [row] = await db.q('insert into nexus.users (org_id, role, name, email, phone, password_hash) values ($1,$2,$3,$4,$5,$6) returning *', [org.id, s.role, s.name, s.email, `900000000${i}`, hash]);
    staff[s.email.split('@')[0]] = toUser(row);
  }
  const { ops, rohan, sana } = staff;

  for (const [i, h] of HOMES.entries()) {
    const reach = STAGES.indexOf(h.stage);
    const engineer = i % 2 ? sana : rohan;
    const switchOn = h.months ? addMonths(new Date(today.getTime() - 3 * DAY), -h.months) : today;
    const at = (daysBefore: number) => { clock = new Date(switchOn.getTime() - daysBefore * DAY); };
    const upTo = (stage: (typeof STAGES)[number]) => reach >= STAGES.indexOf(stage);
    at(11);
    const { siteId } = await journey.signup(ctx, SignupRequest.parse({
      name: h.name, email: h.email, phone: `98765432${10 + i}`, password, language: 'English', contactConsent: true, address: h.area, pin: '411038', monthlyUnits: h.units,
      services: h.services, batteryKwh: h.batteryKwh ?? 0, lockInMonths: 60, visitDay: istDate(switchOn.getTime() - 7 * DAY), visitSlot: 'Morning, 9 am to noon',
      profile: {
        homeType: 'Independent house', owner: 'Yes', roofAccess: 'Only us', existingSolar: 'No', discom: 'MSEDCL', consumerNumber: `1700000000${10 + i}`, nameOnBill: h.name, sanctionedLoadKw: h.load ?? 5,
        phase: 'Single phase', unpaidBills: 'No', homeInDay: 'Most days', acs: '2', powerCuts: 'A few times a month', planned: ['Electric car'], goal: 'Lower bills',
      },
    }));
    const [row] = await db.q('select * from nexus.users where email = $1', [h.email]);
    const customer = toUser(row);
    if (upTo('PHOTOS_SENT')) for (const kind of ['roof', 'meter', 'switchboard']) await journey.addPhoto(ctx, customer, siteId, { kind, mime: 'image/jpeg', data: photo(kind) });
    if (!upTo('VISIT_BOOKED')) continue;
    at(9);
    const future = h.stage === 'VISIT_BOOKED';
    await journey.bookVisit(ctx, ops, siteId, { engineerId: engineer.id, day: istDate(switchOn.getTime() + (future ? 1 : -7) * DAY), slot: 'Morning, 9 am to noon' });
    if (!upTo('VISIT_DONE')) continue;
    at(7);
    const visit = async (kind: string) => (await db.q("select id from nexus.visits where site_id = $1 and kind = $2 and status = 'booked'", [siteId, kind]))[0].id as string;
    await journey.submitSurvey(ctx, engineer, await visit('survey'), { ...SURVEY, roofLengthM: h.units > 410 ? 10 : 7.5, agreedServices: h.services, batteryKwh: h.batteryKwh ?? 0 });
    if (!upTo('PLAN_SENT')) continue;
    at(6);
    const { request } = await journey.planDraft(ctx, ops, siteId);
    await journey.savePlan(ctx, ops, siteId, { ...request, message: 'Panels on the south side of your roof, clear of the water tank.' }, true);
    if (!upTo('PAID')) continue;
    at(5);
    const [plan] = await db.q("select id from nexus.plans where site_id = $1 and status = 'sent'", [siteId]);
    const { invoiceId } = await journey.acceptPlan(ctx, customer, siteId, { planId: plan.id, lockInMonths: 60, signedName: h.name, pan: 'AAAAA0000A', agreed: true });
    const { paymentId } = await run.startPayment(ctx, customer, invoiceId, 'UPI');
    await run.finishPayment(ctx, customer, paymentId, true);
    if (!upTo('INSTALLING')) continue;
    at(3);
    await journey.bookVisit(ctx, ops, siteId, { engineerId: engineer.id, day: istDate(switchOn.getTime()), slot: 'Morning, 9 am to noon' });
    at(0);
    const install = await visit('install');
    for (let step = 0; step < (h.stage === 'LIVE' ? INSTALL_STEPS.length : 2); step++) await journey.installStep(ctx, engineer, install, step);
    if (h.stage !== 'LIVE') continue;
    clock = today;
    await run.bringBillsUpToDate(ctx, siteId);
    // Everything but the newest bill has been paid.
    const { invoices } = await run.invoices(ctx, customer, siteId);
    for (const bill of invoices.filter((b) => !b.paidAt).slice(1)) {
      clock = new Date(bill.issuedAt.getTime() + 2 * DAY);
      await run.finishPayment(ctx, customer, (await run.startPayment(ctx, customer, bill.id, 'UPI')).paymentId, true);
    }
    clock = today;
    if (i === 0) await journey.bookVisit(ctx, ops, siteId, { engineerId: engineer.id, day: istDate(today.getTime() + 12 * DAY), slot: 'Morning, 9 am to noon' });
  }
  await db.q('update nexus.notifications set read = true where at < $1', [new Date(today.getTime() - 4 * DAY)]);
}

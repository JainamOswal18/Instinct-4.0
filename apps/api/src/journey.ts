/** Everything that moves a site along: sign-up, photos, visits, plans, acceptance and installation. */
import {
  BACKUP_KWH, canMove, INSTALL_STEPS, panelSpace, SurveyRequest, type AcceptRequest, type PlanRequest, type SignupRequest, type Status, type Survey,
} from '@eaas/contract';
import {
  BATTERY_OPTIONS, DEFAULT_POLICY, estimate, exitFee, gridSaving, homeBill, istDate, MSEDCL_HOME_2026, PricingError, promisedUnitsPerYear, quote, simulateDay, sizeSolar,
  standardItems, UNITS_PER_KW_MONTH, type Costs, type LineItem, type PricingPolicy, type Quote,
} from '@eaas/pricing';
import type { z } from 'zod';
import { Fail, hashPassword, isStaff, monthsBetween, notify, staffIds, startSession, type Ctx, type User } from './core.ts';
import type { Row, Sql } from './db.ts';

export const batteryFor = (kwh: number, reserve: number) => (kwh ? { capacityKwh: kwh, reserve, maxPowerKw: kwh / 2, efficiency: 0.9 } : undefined);

/** An engineer sees a home while a visit is booked, and for a week after, so late work can still be sent. */
export const ENGINEER_SEES = "(v.status = 'booked' or (v.status = 'done' and v.completed_at > now() - interval '7 days'))";

/** The one place that decides who can see a site. Hidden sites look like missing ones. */
export async function siteFor(sql: Sql, user: User, id: string): Promise<Row> {
  const [site] = await sql.q(
    `select s.*, c.name customer_name, c.phone customer_phone, c.email customer_email, c.language customer_language
     from nexus.sites s join nexus.users c on c.id = s.customer_id where s.id = $1 and (
       ($2 = 'CUSTOMER' and s.customer_id = $3) or ($2 in ('OPERATIONS','ADMIN') and s.org_id = $4)
       or ($2 = 'ENGINEER' and exists (select 1 from nexus.visits v where v.site_id = s.id and v.engineer_id = $3 and ${ENGINEER_SEES})))`,
    [id, user.role, user.id, user.orgId],
  );
  if (!site) throw new Fail('NOT_FOUND', 'We could not find that home');
  return site;
}

export async function move(sql: Sql, now: Date, site: Row, to: Status, by: User | 'SYSTEM', note?: string): Promise<void> {
  const from = site.status as Status;
  if (!canMove(from, to, by === 'SYSTEM' ? 'SYSTEM' : by.role)) throw new Fail('WRONG_STEP', 'This home is not at that step any more. Refresh to see where it is.');
  const changed = await sql.q('update nexus.sites set status = $1 where id = $2 and status = $3 returning id', [to, site.id, from]);
  if (!changed.length) throw new Fail('WRONG_STEP', 'Someone else just updated this home. Refresh and try again.');
  await sql.q('insert into nexus.status_history (site_id, from_status, to_status, by_user, note, at) values ($1,$2,$3,$4,$5,$6)', [
    site.id, from, to, by === 'SYSTEM' ? null : by.id, note ?? null, now,
  ]);
  site.status = to;
}

/** The rough price shown before a plan exists. Only solar homes get one. */
const firstGuess = (h: Pick<SignupRequest, 'services' | 'monthlyUnits' | 'batteryKwh'> & { lockInMonths: number; profile: Pick<SignupRequest['profile'], 'existingSolar' | 'sanctionedLoadKw'> }, policy: PricingPolicy, costs: Costs) =>
  h.services.includes('Solar') && h.profile.existingSolar === 'No'
    ? estimate({ monthlyUnits: h.monthlyUnits, sanctionedLoadKw: h.profile.sanctionedLoadKw, batteryKwh: h.batteryKwh, lockInMonths: h.lockInMonths }, policy, costs)
    : null;

export async function signup(ctx: Ctx, input: SignupRequest): Promise<{ token: string; siteId: string }> {
  const now = ctx.now();
  notPast(now, input.visitDay, 'visitDay');
  const hash = await hashPassword(input.password);
  const { policy, costs } = await pricing(ctx.db);
  const batteryKwh = input.services.includes('Battery') ? input.batteryKwh || BACKUP_KWH[1] : 0;
  const guess = firstGuess({ ...input, batteryKwh: batteryKwh as 0 | 5 | 10 }, policy, costs);
  return ctx.db.tx(async (sql) => {
    const [org] = await sql.q('select id from nexus.organisations order by created_at limit 1');
    if (!org) throw new Fail('UNAVAILABLE', 'Sign-up is not open yet');
    const [user] = await sql.q(
      `insert into nexus.users (role, name, email, phone, password_hash, language, created_at) values ('CUSTOMER',$1,$2,$3,$4,$5,$6) on conflict (email) do nothing returning id`,
      [input.name, input.email, input.phone, hash, input.language, now],
    );
    if (!user) throw new Fail('BAD_INPUT', 'Check the highlighted answers', { email: 'This email already has an account. Sign in instead.' });
    const [site] = await sql.q(
      `insert into nexus.sites (org_id, customer_id, address, pin, monthly_units, services, battery_kwh, lock_in_months, profile, estimate, visit_day, visit_slot, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [org.id, user.id, input.address, input.pin, input.monthlyUnits, JSON.stringify(input.services), batteryKwh, input.lockInMonths, JSON.stringify(input.profile), JSON.stringify(guess), input.visitDay, input.visitSlot, now],
    );
    await sql.q("insert into nexus.status_history (site_id, to_status, by_user, at) values ($1,'ESTIMATED',$2,$3)", [site.id, user.id, now]);
    await notify(sql, now, await staffIds(sql, org.id), 'New home', `${input.name}, ${input.address}`, `/ops/sites/${site.id}`);
    return { token: await startSession(ctx, sql, user.id), siteId: site.id };
  });
}

export async function addPhoto(ctx: Ctx, user: User, siteId: string, photo: { kind: string; mime: string; data: string }): Promise<{ id: string }> {
  const bytes = Buffer.from(photo.data, 'base64');
  const magic = bytes.subarray(0, 12).toString('latin1');
  const real = magic.startsWith('\xff\xd8') ? 'image/jpeg' : magic.startsWith('\x89PNG') ? 'image/png' : magic.startsWith('RIFF') && magic.endsWith('WEBP') ? 'image/webp' : null;
  if (real !== photo.mime) throw new Fail('BAD_INPUT', 'That file is not a photo we can read');
  return ctx.db.tx(async (sql) => {
    const site = await siteFor(sql, user, siteId);
    // A phone that lost signal may send the same photo again.
    const [same] = await sql.q<{ id: string }>('select id from nexus.photos where site_id = $1 and kind = $2 and data = $3', [siteId, photo.kind, bytes]);
    if (same) return same;
    const [{ n }] = await sql.q<{ n: number }>('select count(*)::int n from nexus.photos where site_id = $1', [siteId]);
    if (n >= 60) throw new Fail('BAD_INPUT', 'This home already has 60 photos');
    const [row] = await sql.q<{ id: string }>('insert into nexus.photos (site_id, kind, mime, data, by_user, at) values ($1,$2,$3,$4,$5,$6) returning id', [siteId, photo.kind, photo.mime, bytes, user.id, ctx.now()]);
    if (site.status === 'ESTIMATED' && user.role === 'CUSTOMER') {
      const kinds = await sql.q("select distinct kind from nexus.photos where site_id = $1 and kind in ('roof','meter')", [siteId]);
      if (kinds.length === 2) {
        await move(sql, ctx.now(), site, 'PHOTOS_SENT', user);
        await notify(sql, ctx.now(), await staffIds(sql, site.org_id), 'Photos are in', `Book a visit for ${site.customer_name}`, `/ops/sites/${siteId}`);
      }
    }
    return row;
  });
}

/** 2027-01-04 as Monday 4 January. */
const spoken = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)).replace(',', '');
const notPast = (now: Date, day: string, field: string) => { if (day < istDate(now.getTime())) throw new Fail('BAD_INPUT', 'Pick a day that has not passed', { [field]: 'Pick a day that has not passed' }); };
const VISIT_NAME: Record<string, string> = { survey: 'Site visit', install: 'Installation', service: 'Service visit' };

export async function bookVisit(ctx: Ctx, user: User, siteId: string, req: { engineerId: string; day: string; slot: string }): Promise<void> {
  notPast(ctx.now(), req.day, 'day');
  await ctx.db.tx(async (sql) => {
    // Two people booking at once take turns, so a home never gets two visits of one kind.
    await sql.q('select id from nexus.sites where id = $1 for update', [siteId]);
    const site = await siteFor(sql, user, siteId);
    const kind = ['ESTIMATED', 'PHOTOS_SENT', 'VISIT_BOOKED'].includes(site.status) ? 'survey' : ['PAID', 'INSTALLING'].includes(site.status) ? 'install' : site.status === 'LIVE' ? 'service' : null;
    if (!kind) throw new Fail('WRONG_STEP', 'There is nothing to visit for at this step');
    const [engineer] = await sql.q("select id, name from nexus.users where id = $1 and role = 'ENGINEER' and org_id = $2", [req.engineerId, user.orgId]);
    if (!engineer) throw new Fail('BAD_INPUT', 'Pick an engineer', { engineerId: 'Pick an engineer from your team' });
    const [open] = await sql.q("select id, engineer_id from nexus.visits where site_id = $1 and kind = $2 and status = 'booked'", [siteId, kind]);
    if (open && open.engineer_id !== engineer.id) await notify(sql, ctx.now(), [open.engineer_id], `${VISIT_NAME[kind]}: ${site.customer_name}`, 'This visit was given to someone else.', '/jobs');
    if (open) await sql.q('update nexus.visits set engineer_id = $1, day = $2, slot = $3, confirmed = false where id = $4', [engineer.id, req.day, req.slot, open.id]);
    else await sql.q('insert into nexus.visits (site_id, kind, engineer_id, day, slot, created_at) values ($1,$2,$3,$4,$5,$6)', [siteId, kind, engineer.id, req.day, req.slot, ctx.now()]);
    if (['ESTIMATED', 'PHOTOS_SENT'].includes(site.status)) await move(sql, ctx.now(), site, 'VISIT_BOOKED', user);
    await notify(sql, ctx.now(), [site.customer_id], `${VISIT_NAME[kind]} booked`, `${engineer.name} will come on ${spoken(req.day)}. ${req.slot}.`, '/app/care');
    await notify(sql, ctx.now(), [engineer.id], `${VISIT_NAME[kind]}: ${site.customer_name}`, `${site.address}, ${spoken(req.day)}. ${req.slot}.`, '/jobs');
  });
}

async function visitFor(sql: Sql, user: User, visitId: string): Promise<{ visit: Row; site: Row }> {
  const [visit] = await sql.q('select * from nexus.visits where id = $1', [visitId]);
  if (!visit) throw new Fail('NOT_FOUND', 'We could not find that visit');
  // Said before the access check, because a called-off visit no longer lets the engineer see the home.
  if (visit.status === 'cancelled' && visit.engineer_id === user.id) throw new Fail('WRONG_STEP', 'This visit was called off, so there is nothing more to do');
  const site = await siteFor(sql, user, visit.site_id);
  if (visit.status === 'cancelled') throw new Fail('WRONG_STEP', 'This visit was called off');
  if (user.role === 'ENGINEER' && visit.engineer_id !== user.id) throw new Fail('NOT_FOUND', 'We could not find that visit');
  return { visit, site };
}

export async function answerVisit(ctx: Ctx, user: User, visitId: string, change?: { day: string; slot: string }): Promise<void> {
  if (change) notPast(ctx.now(), change.day, 'day');
  await ctx.db.tx(async (sql) => {
    const { visit, site } = await visitFor(sql, user, visitId);
    if (visit.status !== 'booked') throw new Fail('WRONG_STEP', 'This visit is already finished');
    if (change) await sql.q('update nexus.visits set day = $1, slot = $2, confirmed = true where id = $3', [change.day, change.slot, visitId]);
    else await sql.q('update nexus.visits set confirmed = true where id = $1', [visitId]);
    const text = change ? `moved to ${spoken(change.day)}. ${change.slot}.` : 'confirmed by the customer.';
    await notify(sql, ctx.now(), [visit.engineer_id, ...(await staffIds(sql, site.org_id))], `${VISIT_NAME[visit.kind]}: ${site.customer_name}`, `Visit ${text}`, `/ops/sites/${site.id}`);
  });
}

/** Safe to send twice, so the phone can retry after losing signal. */
export async function submitSurvey(ctx: Ctx, user: User, visitId: string, survey: Survey): Promise<void> {
  await ctx.db.tx(async (sql) => {
    const { visit, site } = await visitFor(sql, user, visitId);
    if (visit.kind !== 'survey') throw new Fail('WRONG_STEP', 'This is not a site visit');
    if (visit.status === 'done') {
      if (JSON.stringify(SurveyRequest.parse(visit.data)) === JSON.stringify(survey)) return;
      throw new Fail('WRONG_STEP', 'This visit was already sent with different answers');
    }
    await sql.q("update nexus.visits set data = $1, status = 'done', completed_at = $2 where id = $3", [JSON.stringify(survey), ctx.now(), visitId]);
    const batteryKwh = survey.agreedServices.includes('Battery') ? survey.batteryKwh || 5 : 0;
    const { policy, costs } = await pricing(sql);
    const guess = firstGuess({ services: survey.agreedServices, profile: site.profile, monthlyUnits: site.monthly_units, batteryKwh: batteryKwh as 0 | 5 | 10, lockInMonths: site.lock_in_months }, policy, costs);
    await sql.q('update nexus.sites set services = $1, battery_kwh = $2, estimate = $3 where id = $4', [JSON.stringify(survey.agreedServices), batteryKwh, JSON.stringify(guess), site.id]);
    await move(sql, ctx.now(), site, 'VISIT_DONE', user);
    await notify(sql, ctx.now(), await staffIds(sql, site.org_id), 'Visit done', `Price the plan for ${site.customer_name}`, `/ops/sites/${site.id}`);
    await notify(sql, ctx.now(), [site.customer_id], 'Your visit is done', 'We are pricing your plan now.', '/app');
  });
}

export async function installStep(ctx: Ctx, user: User, visitId: string, step: number): Promise<void> {
  await ctx.db.tx(async (sql) => {
    const { visit, site } = await visitFor(sql, user, visitId);
    if (visit.kind !== 'install') throw new Fail('WRONG_STEP', 'This is not an installation');
    const done: { name: string; at: string }[] = visit.data.steps ?? [];
    if (step < done.length) return;
    if (step !== done.length || step >= INSTALL_STEPS.length) throw new Fail('WRONG_STEP', `Finish "${INSTALL_STEPS[done.length]}" first`);
    if (site.status === 'PAID') await move(sql, ctx.now(), site, 'INSTALLING', user);
    const steps = [...done, { name: INSTALL_STEPS[step], at: ctx.now().toISOString() }];
    await sql.q('update nexus.visits set data = $1 where id = $2', [JSON.stringify({ ...visit.data, steps }), visitId]);
    if (steps.length < INSTALL_STEPS.length) return;
    const now = ctx.now();
    await move(sql, now, site, 'LIVE', user);
    await sql.q("update nexus.visits set status = 'done', completed_at = $1 where id = $2", [now, visitId]);
    await sql.q('update nexus.sites set live_at = $1 where id = $2', [now, site.id]);
    await sql.q('update nexus.contracts set starts_at = $1 where site_id = $2', [now, site.id]);
    await notify(sql, now, [site.customer_id], 'You are switched on', 'Your system passed its safety test and is live.', '/app');
    await notify(sql, now, await staffIds(sql, site.org_id), 'Home is live', site.customer_name, `/ops/sites/${site.id}`);
  });
}

export async function finishService(ctx: Ctx, user: User, visitId: string, note: string): Promise<void> {
  await ctx.db.tx(async (sql) => {
    const { visit, site } = await visitFor(sql, user, visitId);
    if (visit.kind !== 'service') throw new Fail('WRONG_STEP', 'This is not a service visit');
    if (visit.status === 'done') return;
    const now = ctx.now();
    await sql.q("update nexus.visits set status = 'done', completed_at = $1, data = $2 where id = $3", [now, JSON.stringify({ note }), visitId]);
    await sql.q('update nexus.faults set ends_at = $1 where site_id = $2 and ends_at is null', [now, site.id]);
    // The meter shows whether a fault we found is gone. A problem the customer reported stays open until our team has checked it.
    const fixed = await sql.q("update nexus.tickets set status = case when automatic then 'Fixed' else 'Working on it' end, updated_at = $1 where site_id = $2 and kind = 'Problem' and status <> 'Fixed' returning id", [now, site.id]);
    for (const t of fixed) await sql.q('insert into nexus.ticket_messages (ticket_id, by_user, body, at) values ($1,$2,$3,$4)', [t.id, user.id, note, now]);
    await notify(sql, now, [site.customer_id], 'Service visit finished', note, '/app/care');
  });
}

// ---- Plans

export async function pricing(sql: Sql): Promise<{ policy: PricingPolicy; costs: Costs }> {
  const [saved] = await sql.q('select policy from nexus.policies order by id desc limit 1');
  const rows = await sql.q('select * from nexus.materials');
  const costs: Costs = {};
  for (const m of rows) costs[m.sku] = { label: m.label, unitCost: m.unit_cost, ...(m.useful_life_years ? { usefulLifeYears: m.useful_life_years } : {}) };
  return { policy: { ...DEFAULT_POLICY, ...saved?.policy }, costs };
}

const batterySize = (items: { sku: string }[]) => Math.max(0, ...items.map((i) => (BATTERY_OPTIONS.some((b) => b.sku === i.sku) ? Number(i.sku.slice(4)) : 0)));

export interface PlanMaths {
  items: LineItem[];
  policy: PricingPolicy;
  quotes: Record<string, Quote & { exitAfter24: number; offered?: boolean }>;
  billBefore: number;
  billAfter: number;
  batteryKwh: number;
  promisedUnits: number;
}

export function workOut(site: Row, req: Pick<PlanRequest, 'items' | 'systemKw' | 'subsidy' | 'lockInMonths' | 'offeredMonths'>, policy: PricingPolicy, costs: Costs): PlanMaths {
  const items = req.items.map(({ sku, quantity }): LineItem => {
    const cost = costs[sku];
    if (!cost) throw new Fail('BAD_INPUT', `${sku} is not in the materials list`);
    return { sku, quantity, ...cost };
  });
  if (req.subsidy > 0 && !req.systemKw) throw new Fail('BAD_INPUT', 'Government support is only for solar');
  const covered = req.systemKw * UNITS_PER_KW_MONTH;
  const quotes: PlanMaths['quotes'] = {};
  try {
    for (const months of new Set([...req.offeredMonths, req.lockInMonths])) {
      const input = { items, subsidy: req.subsidy, lockInMonths: months, gridCostAvoided: gridSaving(site.monthly_units, covered, MSEDCL_HOME_2026) };
      quotes[months] = { ...quote(input, policy), exitAfter24: exitFee(input, 24, policy), offered: req.offeredMonths.includes(months) };
    }
  } catch (e) {
    if (e instanceof PricingError) throw new Fail('BAD_INPUT', e.message);
    throw e;
  }
  return {
    items, policy, quotes,
    billBefore: homeBill(site.monthly_units, MSEDCL_HOME_2026),
    billAfter: homeBill(Math.max(0, site.monthly_units - covered), MSEDCL_HOME_2026),
    batteryKwh: batterySize(req.items),
    promisedUnits: promisedUnitsPerYear(req.systemKw),
  };
}

/** What the grid sees on a typical sunny day, with and without the chosen battery. */
export function gridView(site: Row, systemKw: number, batteryKwh: number, reserve: number) {
  const solar = [0, 0, 0, 0, 0, 0, 0.05, 0.25, 0.7, 1.15, 1.55, 1.8, 1.85, 1.75, 1.4, 0.95, 0.45, 0.1, 0, 0, 0, 0, 0, 0].map((v) => (v * systemKw) / 3);
  const use = [0.3, 0.3, 0.25, 0.25, 0.3, 0.45, 0.7, 0.8, 0.6, 0.45, 0.4, 0.4, 0.45, 0.5, 0.5, 0.45, 0.5, 0.6, 0.8, 1.1, 1.2, 1.1, 0.8, 0.5].map((v) => (v * site.monthly_units) / 410);
  const pick = (d: ReturnType<typeof simulateDay>) => ({ evening: Math.round(d.eveningImport * 10) / 10, exported: Math.round(d.totalExport * 10) / 10 });
  return { without: pick(simulateDay(solar, use)), chosen: pick(simulateDay(solar, use, batteryFor(batteryKwh, reserve))) };
}

/** Starting point for the deal desk: the saved draft, or a design built from the visit. */
export async function planDraft(ctx: Ctx, user: User, siteId: string) {
  const site = await siteFor(ctx.db, user, siteId);
  const { policy, costs } = await pricing(ctx.db);
  const [visit] = await ctx.db.q("select v.*, u.name engineer from nexus.visits v join nexus.users u on u.id = v.engineer_id where site_id = $1 and kind = 'survey' and v.status = 'done' order by completed_at desc limit 1", [siteId]);
  const [last] = await ctx.db.q("select * from nexus.plans where site_id = $1 and status <> 'replaced' order by updated_at desc limit 1", [siteId]);
  const space = visit ? panelSpace(visit.data) : 0;
  const kw = site.services.includes('Solar') ? sizeSolar(site.monthly_units, Math.min(space / 2, site.profile.sanctionedLoadKw, 10)) : 0;
  const request: PlanRequest = last
    ? { items: last.items.map((i: LineItem) => ({ sku: i.sku, quantity: i.quantity })), systemKw: last.system_kw, batteryReserve: last.battery_reserve, subsidy: last.subsidy, lockInMonths: last.lock_in_months, offeredMonths: Object.keys(last.quotes).filter((m) => last.quotes[m].offered !== false).map(Number).slice(0, 6), message: last.message }
    : {
        items: standardItems({ solarKw: kw, batteryKwh: site.battery_kwh, cooling: site.services.includes('Cooling'), ev: site.services.includes('EV charging') }, costs).map(({ sku, quantity }) => ({ sku, quantity })),
        systemKw: kw, batteryReserve: 0.3, subsidy: 0, lockInMonths: site.lock_in_months, offeredMonths: [36, 48, 60, 72], message: '',
      };
  return { request, planStatus: last?.status ?? null, maths: request.items.length ? workOut(site, request, policy, costs) : null, visit: visit ? { ...visit.data, engineer: visit.engineer, day: visit.day, space } : null };
}

export async function quoteOnly(ctx: Ctx, user: User, siteId: string, req: PlanRequest) {
  const site = await siteFor(ctx.db, user, siteId);
  const { policy, costs } = await pricing(ctx.db);
  const maths = workOut(site, req, policy, costs);
  return { maths, grid: gridView(site, req.systemKw, maths.batteryKwh, req.batteryReserve) };
}

export async function savePlan(ctx: Ctx, user: User, siteId: string, req: PlanRequest, send: boolean): Promise<void> {
  await ctx.db.tx(async (sql) => {
    const site = await siteFor(sql, user, siteId);
    if (site.status !== 'VISIT_DONE') throw new Fail('WRONG_STEP', 'A plan can only be priced after the visit and before it is sent');
    const panels = req.items.filter((i) => i.sku === 'PANEL-500').reduce((n, i) => n + i.quantity, 0);
    if (panels / 2 !== req.systemKw) throw new Fail('BAD_INPUT', 'The number of panels does not match the system size');
    const { policy, costs } = await pricing(sql);
    const m = workOut(site, req, policy, costs);
    await sql.q("update nexus.plans set status = 'replaced' where site_id = $1 and status in ('draft','sent')", [siteId]);
    await sql.q(
      `insert into nexus.plans (site_id, status, items, policy, quotes, system_kw, battery_kwh, battery_reserve, subsidy, lock_in_months, bill_before, bill_after, promised_units, message, by_user, sent_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [siteId, send ? 'sent' : 'draft', JSON.stringify(m.items), JSON.stringify(policy), JSON.stringify(m.quotes), req.systemKw, m.batteryKwh, req.batteryReserve, req.subsidy, req.lockInMonths,
        m.billBefore, m.billAfter, m.promisedUnits, req.message, user.id, send ? ctx.now() : null, ctx.now()],
    );
    if (!send) return;
    await move(sql, ctx.now(), site, 'PLAN_SENT', user);
    await notify(sql, ctx.now(), [site.customer_id], 'Your plan is ready', `${rupees(m.quotes[req.lockInMonths].monthlyFee)} a month. Have a look and tell us what you think.`, '/app/review');
  });
}

export async function askForChange(ctx: Ctx, user: User, siteId: string, note: string): Promise<void> {
  await ctx.db.tx(async (sql) => {
    const site = await siteFor(sql, user, siteId);
    await move(sql, ctx.now(), site, 'VISIT_DONE', user, note);
    await sql.q("update nexus.plans set status = 'draft' where site_id = $1 and status = 'sent'", [siteId]);
    if (!isStaff(user)) await notify(sql, ctx.now(), await staffIds(sql, site.org_id), `${site.customer_name} asked for a change`, note, `/ops/sites/${siteId}`);
  });
}

export async function acceptPlan(ctx: Ctx, user: User, siteId: string, req: z.infer<typeof AcceptRequest>): Promise<{ invoiceId: string }> {
  return ctx.db.tx(async (sql) => {
    const site = await siteFor(sql, user, siteId);
    const [plan] = await sql.q("select * from nexus.plans where id = $1 and site_id = $2 and status = 'sent'", [req.planId, siteId]);
    if (!plan) throw new Fail('WRONG_STEP', 'This plan has changed. Refresh to see the latest one.');
    const q = plan.quotes[req.lockInMonths] as Quote | undefined;
    if (!q) throw new Fail('BAD_INPUT', 'Pick one of the lock-ins offered');
    const now = ctx.now();
    await move(sql, now, site, 'ACCEPTED', user);
    await sql.q("update nexus.plans set status = 'accepted', lock_in_months = $1 where id = $2", [req.lockInMonths, plan.id]);
    // From here the home has what the plan says, whatever was asked for at the start.
    const has = (sku: string) => plan.items.some((i: LineItem) => i.sku === sku);
    const services = [plan.system_kw > 0 && 'Solar', plan.battery_kwh > 0 && 'Battery', has('AC-15') && 'Cooling', has('EV-7') && 'EV charging'].filter(Boolean);
    // Only the last four characters of the PAN are kept.
    await sql.q('update nexus.sites set identity = $1, services = $2, battery_kwh = $3 where id = $4', [JSON.stringify({ panLast4: req.pan.slice(-4), givenAt: now.toISOString() }), JSON.stringify(services), plan.battery_kwh, siteId]);
    const [contract] = await sql.q(
      'insert into nexus.contracts (site_id, plan_id, lock_in_months, base_fee, gst, monthly_fee, signed_name, signed_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *',
      [siteId, plan.id, req.lockInMonths, q.baseFee, q.gst, q.monthlyFee, req.signedName, now],
    );
    const [invoice] = await sql.q('insert into nexus.invoices (contract_id, number, lines, total, issued_at, due_at) values ($1,1,$2,$3,$4,$4) returning id', [
      contract.id, JSON.stringify(feeLines(contract)), contract.monthly_fee, now,
    ]);
    await notify(sql, now, await staffIds(sql, site.org_id), 'Plan accepted', `${site.customer_name}, ${rupees(q.monthlyFee)} a month`, `/ops/sites/${siteId}`);
    return { invoiceId: invoice.id };
  });
}

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const feeLines = (c: Row) => [{ label: 'Monthly subscription', amount: c.base_fee }, { label: 'GST, 18%', amount: c.gst }];

export function exitFeeNow(plan: Row, contract: Row, now: Date): number {
  const input = { items: plan.items, subsidy: plan.subsidy, lockInMonths: contract.lock_in_months, gridCostAvoided: 0 };
  // Each month is billed on its first day, so the month in progress is already charged.
  return exitFee(input, contract.starts_at ? Math.min(monthsBetween(contract.starts_at, now) + 1, contract.lock_in_months) : 0, plan.policy);
}

export async function callOffVisits(sql: Sql, now: Date, site: Row): Promise<void> {
  const off = await sql.q("update nexus.visits set status = 'cancelled' where site_id = $1 and status = 'booked' returning engineer_id, kind", [site.id]);
  for (const v of off) await notify(sql, now, [v.engineer_id], `${VISIT_NAME[v.kind]}: ${site.customer_name}`, 'This visit was called off. Do not go.', '/jobs');
}

export async function cancelSite(ctx: Ctx, user: User, siteId: string, note: string): Promise<void> {
  await ctx.db.tx(async (sql) => {
    const site = await siteFor(sql, user, siteId);
    const wasPaid = site.status === 'PAID' || site.status === 'INSTALLING';
    await move(sql, ctx.now(), site, 'CANCELLED', user, note);
    await callOffVisits(sql, ctx.now(), site);
    await notify(sql, ctx.now(), [site.customer_id], 'Your plan was cancelled', `${isStaff(user) ? `${note} ` : ''}${wasPaid ? 'We will refund your first month.' : 'You owe nothing.'}`, '/app');
    await notify(sql, ctx.now(), await staffIds(sql, site.org_id), `Cancelled: ${site.customer_name}`, wasPaid ? `${note} The first month needs to be refunded.` : note, `/ops/sites/${siteId}`);
  });
}

/**
 * Starts a home again after it was cancelled or has ended, keeping its details and photos.
 * Once money has been paid the old home stays as a record, and a new one is opened beside it.
 */
export async function restartSite(ctx: Ctx, user: User, siteId: string): Promise<{ siteId: string }> {
  return ctx.db.tx(async (sql) => {
    const now = ctx.now();
    const site = await siteFor(sql, user, siteId);
    if (site.status !== 'CANCELLED' && site.status !== 'ENDED') throw new Fail('WRONG_STEP', 'This home is still running');
    const [newer] = await sql.q('select id from nexus.sites where customer_id = $1 and created_at > $2 limit 1', [site.customer_id, site.created_at]);
    if (newer) throw new Fail('WRONG_STEP', 'This customer has already started again');
    const bills = await sql.q('select i.paid_at from nexus.invoices i join nexus.contracts c on c.id = i.contract_id where c.site_id = $1', [siteId]);
    if (site.status === 'ENDED' && bills.some((b) => !b.paid_at)) throw new Fail('WRONG_STEP', 'There are unpaid bills on the last plan. Settle those first.');
    const kinds = await sql.q("select distinct kind from nexus.photos where site_id = $1 and kind in ('roof','meter')", [siteId]);
    const next = kinds.length === 2 ? 'PHOTOS_SENT' : 'ESTIMATED';
    let id = siteId;
    if (site.status === 'CANCELLED' && !bills.some((b) => b.paid_at)) {
      await move(sql, now, site, next, user, 'Started again');
      await sql.q("update nexus.plans set status = 'replaced' where site_id = $1", [siteId]);
      await sql.q('delete from nexus.contracts where site_id = $1', [siteId]);
    } else {
      const [copy] = await sql.q(
        `insert into nexus.sites (org_id, customer_id, status, address, pin, monthly_units, services, battery_kwh, lock_in_months, profile, estimate, visit_day, visit_slot, created_at)
         select org_id, customer_id, $2, address, pin, monthly_units, services, battery_kwh, lock_in_months, profile, estimate, visit_day, visit_slot, $3 from nexus.sites where id = $1 returning id`, [siteId, next, now]);
      id = copy.id;
      await sql.q("insert into nexus.photos (site_id, kind, mime, data, by_user, at) select $2, kind, mime, data, by_user, at from nexus.photos where site_id = $1 and kind in ('roof','meter','switchboard','parking')", [siteId, id]);
      await sql.q('insert into nexus.status_history (site_id, to_status, by_user, note, at) values ($1,$2,$3,$4,$5)', [id, next, user.id, 'Started again', now]);
    }
    await notify(sql, now, [site.customer_id], 'We have started again', 'Your details and photos are still here. We will book a new visit.', '/app');
    return { siteId: id };
  });
}

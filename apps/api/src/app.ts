import express, { type NextFunction, type Request, type Response } from 'express';
import {
  AcceptRequest, AskRequest, BillFileRequest, BookVisitRequest, ChangeRequest, EndRequest, EstimateRequest, FaultRequest, LoginRequest, MaterialUpdate, MessageRequest, PayRequest,
  PhotoRequest, PlanRequest, PolicyUpdate, ProfileUpdate, RescheduleRequest, SignupRequest, StaffRequest, SurveyRequest, TicketRequest, TicketUpdate, panelSpace,
  type ApiError, type Role,
} from '@eaas/contract';
import { estimate, SHORTFALL_RATE, type LineItem } from '@eaas/pricing';
import { z } from 'zod';
import { checkPassword, endSession, Fail, hashPassword, notify, SESSION_DAYS, startSession, toUser, userFromToken, type Ctx, type User } from './core.ts';
import * as journey from './journey.ts';
import * as run from './running.ts';

const COOKIE = 'nexus_session';
const secure = process.env.NODE_ENV === 'production';

function read<T extends z.ZodType>(shape: T, value: unknown): z.infer<T> {
  const result = shape.safeParse(value);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message;
  throw new Fail('BAD_INPUT', 'Check the highlighted answers', fields);
}

const id = (req: Request, name = 'id'): string => {
  const value = z.uuid().safeParse(req.params[name]);
  if (!value.success) throw new Fail('NOT_FOUND', 'We could not find that');
  return value.data;
};

function tokenOf(req: Request): string | null {
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  return bearer ?? req.headers.cookie?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1] ?? null;
}

/** Slows down password guessing and form spam. Per server, which is enough for this stage. */
function limiter(max: number, minutes: number) {
  const seen = new Map<string, { n: number; until: number }>();
  const hit = (key: string) => {
    const now = Date.now();
    if (seen.size > 5000) for (const [k, v] of seen) if (v.until < now) seen.delete(k);
    const entry = seen.get(key);
    if (!entry || entry.until < now) seen.set(key, { n: 1, until: now + minutes * 60_000 });
    else if (++entry.n > max) throw new Fail('TOO_MANY', `Too many tries. Wait ${minutes} minutes and try again.`);
  };
  /** Takes back a try that turned out fine. */
  const undo = (key: string) => { const e = seen.get(key); if (e) e.n--; };
  return Object.assign(hit, { undo });
}

export function createApp(ctx: Ctx) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' }));
  const v1 = express.Router();
  app.use('/v1', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  }, v1);

  const loginLimit = limiter(10, 15);
  /** Wrong passwords from one place, whatever the email. High enough for a shared office or venue. */
  const placeLimit = limiter(100, 15);
  const signupLimit = limiter(20, 60);
  const billLimit = limiter(10, 60);
  const askLimit = limiter(30, 60);

  type Handler = (req: Request, user: User, res: Response) => unknown;
  /** Every signed-in route goes through here, so none can forget the role check. */
  const on = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, roles: Role[] | 'any', handler: Handler) =>
    v1[method](path, async (req, res) => {
      const token = tokenOf(req);
      const user = token && (await userFromToken(ctx, token));
      if (!user) throw new Fail('SIGN_IN', 'Sign in to carry on');
      if (roles !== 'any' && !roles.includes(user.role)) throw new Fail('NOT_ALLOWED', 'Your account cannot do this');
      const result = await handler(req, user, res);
      if (!res.headersSent) res.json(result ?? { ok: true });
    });
  const OPS: Role[] = ['OPERATIONS', 'ADMIN'];

  const signedIn = (req: Request, res: Response, token: string, body: object) => {
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: SESSION_DAYS * 86_400_000 });
    // Phones keep the token in secure storage. Browsers only ever get the cookie.
    res.json(req.headers['x-client'] === 'mobile' ? { ...body, token } : body);
  };

  // ---- Open to everyone
  v1.get('/health', async (_req, res) => {
    await ctx.db.q('select 1');
    res.json({ ok: true });
  });
  v1.post('/estimate', async (req, res) => {
    const input = read(EstimateRequest, req.body);
    const { policy, costs } = await journey.pricing(ctx.db);
    res.json({ estimate: estimate(input, policy, costs) });
  });
  // Read once and passed on; the file is never stored.
  v1.post('/read-bill', async (req, res) => {
    billLimit(req.ip ?? '');
    res.json(await run.readBill(ctx, read(BillFileRequest, req.body)));
  });
  v1.post('/signup', async (req, res) => {
    const input = read(SignupRequest, req.body);
    signupLimit(req.ip ?? '');
    const { token, siteId } = await journey.signup(ctx, input);
    signedIn(req, res, token, { siteId, role: 'CUSTOMER' });
  });
  v1.post('/login', async (req, res) => {
    const input = read(LoginRequest, req.body);
    const who = `${req.ip}:${input.email}`;
    loginLimit(who);
    placeLimit(req.ip ?? '');
    const [row] = await ctx.db.q('select * from nexus.users where email = $1', [input.email]);
    // Same work and same words either way, so nobody can tell which emails have accounts.
    const ok = await checkPassword(input.password, row?.password_hash ?? `${'00'.repeat(16)}:${'00'.repeat(32)}`);
    if (!row || !ok) throw new Fail('SIGN_IN', 'That email and password do not match');
    loginLimit.undo(who);
    placeLimit.undo(req.ip ?? '');
    signedIn(req, res, await startSession(ctx, ctx.db, row.id), { role: row.role });
  });
  v1.post('/logout', async (req, res) => {
    const token = tokenOf(req);
    if (token) await endSession(ctx, token);
    res.clearCookie(COOKIE, { path: '/' }).json({ ok: true });
  });

  // ---- Everyone signed in
  const publicUser = ({ orgId: _, ...u }: User) => u;
  on('get', '/me', 'any', async (_req, user) => {
    const news = await ctx.db.q('select id, title, body, link, read, at from nexus.notifications where user_id = $1 order by at desc, id desc limit 30', [user.id]);
    return { user: publicUser(user), notifications: news, unread: news.filter((n) => !n.read).length };
  });
  on('post', '/me/read', 'any', (_req, user) => ctx.db.q('update nexus.notifications set read = true where user_id = $1', [user.id]).then(() => undefined));
  on('patch', '/me', 'any', async (req, user) => {
    const { phone, language, ...prefs } = read(ProfileUpdate, req.body);
    // Bills already due keep the choice that applied then.
    if (prefs.autopay !== undefined) await run.bringAllBillsUpToDate(ctx, { customerId: user.id });
    const [row] = await ctx.db.q('update nexus.users set phone = coalesce($1, phone), language = coalesce($2, language), prefs = prefs || $3::jsonb where id = $4 returning *', [
      phone ?? null, language ?? null, JSON.stringify(prefs), user.id,
    ]);
    return publicUser(toUser(row));
  });

  on('get', '/sites', 'any', async (_req, user) => {
    const rows = await ctx.db.q(
      `select s.id, s.status, s.address, s.services, s.created_at, s.visit_day, s.visit_slot, c.name customer,
         (select max(h.at) from nexus.status_history h where h.site_id = s.id) moved_at,
         (select count(*)::int from nexus.tickets t where t.site_id = s.id and t.status <> 'Fixed') open_tickets,
         (select min(t.created_at) from nexus.tickets t where t.site_id = s.id and t.status <> 'Fixed') ticket_at
       from nexus.sites s join nexus.users c on c.id = s.customer_id
       where ($1 = 'CUSTOMER' and s.customer_id = $2) or ($1 in ('OPERATIONS','ADMIN') and s.org_id = $3) or ($1 = 'ENGINEER' and exists (select 1 from nexus.visits v where v.site_id = s.id and v.engineer_id = $2 and ${journey.ENGINEER_SEES}))
       order by s.created_at desc limit 500`, [user.role, user.id, user.orgId]);
    return { sites: rows.map((s) => ({ id: s.id, status: s.status, address: s.address, services: s.services, customer: s.customer, createdAt: s.created_at, movedAt: s.moved_at, visitDay: s.visit_day, visitSlot: s.visit_slot, openTickets: s.open_tickets, ticketAt: s.ticket_at })) };
  });
  on('get', '/sites/:id', 'any', (req, user) => siteView(ctx, user, id(req)));
  on('post', '/sites/:id/photos', 'any', (req, user) => journey.addPhoto(ctx, user, id(req), read(PhotoRequest, req.body)));
  on('get', '/photos/:id', 'any', async (req, user, res) => {
    const [photo] = await ctx.db.q('select * from nexus.photos where id = $1', [id(req)]);
    if (!photo) throw new Fail('NOT_FOUND', 'We could not find that photo');
    await journey.siteFor(ctx.db, user, photo.site_id);
    res.set({ 'content-type': photo.mime, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' }).send(Buffer.from(photo.data));
  });
  on('post', '/visits/:id/confirm', ['CUSTOMER'], (req, user) => journey.answerVisit(ctx, user, id(req)));
  on('post', '/visits/:id/reschedule', ['CUSTOMER', ...OPS], (req, user) => journey.answerVisit(ctx, user, id(req), read(RescheduleRequest, req.body)));

  on('get', '/tickets', 'any', async (_req, user) => ({ tickets: await run.tickets(ctx, user) }));
  on('post', '/tickets', ['CUSTOMER', ...OPS], (req, user) => run.openTicket(ctx, user, read(TicketRequest, req.body)));
  on('post', '/tickets/:id/messages', ['CUSTOMER', ...OPS], (req, user) => run.reply(ctx, user, id(req), read(MessageRequest, req.body).body));
  on('patch', '/tickets/:id', OPS, (req, user) => run.setTicket(ctx, user, id(req), read(TicketUpdate, req.body).status));

  // ---- Energy and money
  on('get', '/sites/:id/live', 'any', (req, user) => run.live(ctx, user, id(req)));
  on('get', '/sites/:id/energy', 'any', (req, user) => run.energy(ctx, user, id(req), read(z.enum(['day', 'week', 'month']), req.query.period ?? 'week')));
  on('get', '/sites/:id/energy.csv', 'any', async (req, user, res) => {
    const csv = await run.energyCsv(ctx, user, id(req));
    res.set({ 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="energy.csv"' }).send(csv);
  });
  on('get', '/sites/:id/invoices', ['CUSTOMER', ...OPS], (req, user) => run.invoices(ctx, user, id(req)));
  on('post', '/invoices/:id/pay', ['CUSTOMER'], (req, user) => run.startPayment(ctx, user, id(req), read(PayRequest, req.body).method));
  on('post', '/payments/:id/finish', ['CUSTOMER'], (req, user) => run.finishPayment(ctx, user, id(req), read(z.object({ ok: z.boolean() }), req.body).ok));
  on('post', '/sites/:id/ask', ['CUSTOMER'], (req, user) => {
    askLimit(user.id);
    return run.ask(ctx, user, id(req), read(AskRequest, req.body).question);
  });

  // ---- Customer decisions
  on('post', '/sites/:id/accept', ['CUSTOMER'], (req, user) => journey.acceptPlan(ctx, user, id(req), read(AcceptRequest, req.body)));
  on('post', '/sites/:id/change', ['CUSTOMER', ...OPS], (req, user) => journey.askForChange(ctx, user, id(req), read(ChangeRequest, req.body).note));
  on('post', '/sites/:id/cancel', ['CUSTOMER', ...OPS], (req, user) => journey.cancelSite(ctx, user, id(req), read(ChangeRequest, req.body).note));

  // ---- Engineer
  on('get', '/jobs', ['ENGINEER'], async (_req, user) => {
    const rows = await ctx.db.q(
      `select v.*, s.address, s.pin, s.status site_status, s.monthly_units, s.services, s.battery_kwh, s.profile, c.name customer, c.phone, c.language from nexus.visits v
       join nexus.sites s on s.id = v.site_id join nexus.users c on c.id = s.customer_id
       where v.engineer_id = $1 and (v.status = 'booked' or v.completed_at > $2) order by v.status, v.day, v.slot desc`, [user.id, new Date(ctx.now().getTime() - 7 * 86_400_000)]);
    return { jobs: rows.map((v) => ({ id: v.id, siteId: v.site_id, kind: v.kind, status: v.status, day: v.day, slot: v.slot, confirmed: v.confirmed, data: v.data, customer: v.customer, phone: v.phone, language: v.language, address: v.address, pin: v.pin, siteStatus: v.site_status, monthlyUnits: v.monthly_units, services: v.services, batteryKwh: v.battery_kwh, profile: v.profile })) };
  });
  on('put', '/visits/:id/survey', ['ENGINEER'], (req, user) => journey.submitSurvey(ctx, user, id(req), read(SurveyRequest, req.body)));
  on('post', '/visits/:id/steps/:step', ['ENGINEER'], (req, user) => journey.installStep(ctx, user, id(req), read(z.coerce.number().int().min(0).max(20), req.params.step)));
  on('post', '/visits/:id/finish', ['ENGINEER'], (req, user) => journey.finishService(ctx, user, id(req), read(ChangeRequest, req.body).note));

  // ---- Operations
  on('get', '/ops/engineers', OPS, async (_req, user) => ({
    engineers: await ctx.db.q("select u.id, u.name, (select count(*)::int from nexus.visits v where v.engineer_id = u.id and v.status = 'booked') booked from nexus.users u where u.org_id = $1 and u.role = 'ENGINEER' order by u.name", [user.orgId]),
  }));
  on('get', '/ops/visits', OPS, async (_req, user) => ({
    visits: await ctx.db.q(`select v.id, v.site_id "siteId", v.kind, v.day, v.slot, v.confirmed, v.status, e.name engineer, c.name customer, s.address, s.status "siteStatus" from nexus.visits v join nexus.sites s on s.id = v.site_id
      join nexus.users e on e.id = v.engineer_id join nexus.users c on c.id = s.customer_id where s.org_id = $1 and v.status <> 'cancelled' order by v.status, v.day desc limit 200`, [user.orgId]),
  }));
  on('get', '/ops/money', OPS, async (_req, user) => {
    await run.bringAllBillsUpToDate(ctx, { orgId: user.orgId! });
    const [m] = await ctx.db.q(
      `select coalesce(sum(i.total) filter (where i.paid_at is not null),0)::int collected, coalesce(sum(i.total) filter (where i.paid_at is null and i.due_at < $2 and s.status in ('LIVE','ENDED')),0)::int overdue
       from nexus.invoices i join nexus.contracts c on c.id = i.contract_id join nexus.sites s on s.id = c.site_id where s.org_id = $1`, [user.orgId, ctx.now()]);
    const [r] = await ctx.db.q("select coalesce(sum(c.monthly_fee),0)::int monthly from nexus.contracts c join nexus.sites s on s.id = c.site_id where s.org_id = $1 and s.status = 'LIVE'", [user.orgId]);
    return { ...m, ...r };
  });
  on('post', '/sites/:id/visit', OPS, (req, user) => journey.bookVisit(ctx, user, id(req), read(BookVisitRequest, req.body)));
  on('get', '/sites/:id/plan', OPS, (req, user) => journey.planDraft(ctx, user, id(req)));
  on('post', '/sites/:id/quote', OPS, (req, user) => journey.quoteOnly(ctx, user, id(req), read(PlanRequest, req.body)));
  on('put', '/sites/:id/plan', OPS, (req, user) => journey.savePlan(ctx, user, id(req), read(PlanRequest, req.body), false));
  on('post', '/sites/:id/plan/send', OPS, (req, user) => journey.savePlan(ctx, user, id(req), read(PlanRequest, req.body), true));
  on('post', '/sites/:id/restart', OPS, (req, user) => journey.restartSite(ctx, user, id(req)));
  on('post', '/sites/:id/end', OPS, (req, user) => run.endSite(ctx, user, id(req), read(EndRequest, req.body)));
  on('post', '/sites/:id/fault', OPS, (req, user) => run.setFault(ctx, user, id(req), read(FaultRequest, req.body).kind));
  on('delete', '/sites/:id/fault', OPS, (req, user) => run.setFault(ctx, user, id(req), null));

  on('get', '/ops/materials', OPS, async () => ({ materials: await ctx.db.q('select sku, label, unit_cost "unitCost", useful_life_years "usefulLifeYears", updated_at "updatedAt" from nexus.materials order by label'), policy: (await journey.pricing(ctx.db)).policy }));
  on('put', '/ops/materials/:sku', ['ADMIN'], async (req, user) => {
    const { unitCost } = read(MaterialUpdate, req.body);
    await ctx.db.tx(async (sql) => {
      const [m] = await sql.q('update nexus.materials set unit_cost = $1, updated_at = $2 where sku = $3 returning sku', [unitCost, ctx.now(), req.params.sku]);
      if (!m) throw new Fail('NOT_FOUND', 'That item is not in the list');
      await sql.q('insert into nexus.material_prices (sku, unit_cost, by_user, at) values ($1,$2,$3,$4)', [m.sku, unitCost, user.id, ctx.now()]);
    });
  });
  on('put', '/ops/policy', ['ADMIN'], async (req, user) => {
    await ctx.db.q('insert into nexus.policies (policy, by_user, at) values ($1,$2,$3)', [JSON.stringify(read(PolicyUpdate, req.body)), user.id, ctx.now()]);
  });
  on('get', '/ops/staff', ['ADMIN'], async (_req, user) => ({
    staff: await ctx.db.q("select u.id, u.name, u.email, u.phone, u.role, (select count(*)::int from nexus.visits v where v.engineer_id = u.id and v.status = 'booked') booked from nexus.users u where u.org_id = $1 and u.role <> 'CUSTOMER' order by u.role, u.name", [user.orgId]),
  }));
  on('post', '/ops/staff', ['ADMIN'], async (req, user) => {
    const s = read(StaffRequest, req.body);
    const [row] = await ctx.db.q('insert into nexus.users (org_id, role, name, email, phone, password_hash) values ($1,$2,$3,$4,$5,$6) on conflict (email) do nothing returning id', [user.orgId, s.role, s.name, s.email, s.phone, await hashPassword(s.password)]);
    if (!row) throw new Fail('BAD_INPUT', 'Check the highlighted answers', { email: 'This email already has an account' });
    await notify(ctx.db, ctx.now(), [row.id], 'Welcome to EaaS Nexus', 'Your account is ready.', '/');
    return row;
  });

  app.use((_req, _res) => {
    throw new Fail('NOT_FOUND', 'There is nothing at this address');
  });
  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    let fail = err instanceof Fail ? err : null;
    if (!fail && err?.type === 'entity.too.large') fail = new Fail('BAD_INPUT', 'That file is too large');
    if (!fail && err?.type === 'entity.parse.failed') fail = new Fail('BAD_INPUT', 'We could not read that request');
    if (!fail) {
      console.error(err);
      fail = new Fail('SERVER', 'Something went wrong on our side. Try again in a minute.');
    }
    const body: ApiError = { code: fail.code, message: fail.message, ...(fail.fields ? { fields: fail.fields } : {}) };
    res.status(fail.http).json(body);
  });
  return app;
}

/** One home, with only what this person may see. */
async function siteView(ctx: Ctx, user: User, siteId: string) {
  const s = await journey.siteFor(ctx.db, user, siteId);
  const staff = user.role === 'OPERATIONS' || user.role === 'ADMIN';
  const q = ctx.db.q;
  const [history, visits, photos, plans, contracts, faults] = await Promise.all([
    q('select h.to_status, h.note, h.at, u.name by_name from nexus.status_history h left join nexus.users u on u.id = h.by_user where site_id = $1 order by h.id', [siteId]),
    q('select v.*, u.name engineer, u.phone engineer_phone from nexus.visits v join nexus.users u on u.id = v.engineer_id where site_id = $1 order by v.created_at', [siteId]),
    q('select id, kind, at from nexus.photos where site_id = $1 order by at', [siteId]),
    q("select * from nexus.plans where site_id = $1 and status in ('sent','accepted') order by updated_at desc limit 1", [siteId]),
    q('select * from nexus.contracts where site_id = $1', [siteId]),
    staff ? q('select kind, starts_at from nexus.faults where site_id = $1 and ends_at is null', [siteId]) : [],
  ]);
  const plan = user.role === 'ENGINEER' ? null : plans[0];
  const contract = user.role === 'ENGINEER' ? null : contracts[0];
  const kit = plans[0]?.items as LineItem[] | undefined;
  return {
    id: s.id, status: s.status, address: s.address, pin: s.pin, monthlyUnits: s.monthly_units, services: s.services, batteryKwh: s.battery_kwh, lockInMonths: s.lock_in_months,
    profile: s.profile, estimate: s.estimate, visitDay: s.visit_day, visitSlot: s.visit_slot, createdAt: s.created_at, liveAt: s.live_at,
    identity: user.role === 'ENGINEER' ? null : s.identity,
    customer: { name: s.customer_name, phone: s.customer_phone, language: s.customer_language, ...(user.role === 'ENGINEER' ? {} : { email: s.customer_email }) },
    history: history.map((h) => ({ status: h.to_status, note: h.note, at: h.at, by: h.by_name })),
    visits: visits.map((v) => ({
      id: v.id, kind: v.kind, engineer: v.engineer, engineerPhone: v.engineer_phone, day: v.day, slot: v.slot, confirmed: v.confirmed, status: v.status, completedAt: v.completed_at,
      steps: v.data.steps ?? [], note: v.data.note ?? null,
      survey: staff && v.kind === 'survey' && v.status === 'done' ? { ...v.data, space: panelSpace(v.data) } : null,
    })),
    photos,
    // Our costs and margin stay out of the customer's copy.
    plan: plan && {
      id: plan.id, status: plan.status, systemKw: plan.system_kw, batteryKwh: plan.battery_kwh, items: kit?.map((i) => ({ label: i.label, quantity: i.quantity })),
      lockInMonths: plan.lock_in_months, billBefore: plan.bill_before, billAfter: plan.bill_after, promisedUnits: plan.promised_units, shortfallRate: SHORTFALL_RATE, message: plan.message, sentAt: plan.sent_at,
      options: Object.values(plan.quotes as journey.PlanMaths['quotes']).map((o) => ({ months: o.lockInMonths, base: o.baseFee, gst: o.gst, fee: o.monthlyFee, saving: o.monthlySaving, exitAfter24: o.exitAfter24 })),
    },
    contract: contract && {
      months: contract.lock_in_months, base: contract.base_fee, gst: contract.gst, fee: contract.monthly_fee, signedName: contract.signed_name, signedAt: contract.signed_at,
      startsAt: contract.starts_at, endedAt: contract.ended_at, exitFee: plan ? journey.exitFeeNow(plan, contract, ctx.now()) : null,
    },
    fault: faults[0]?.kind ?? null,
  };
}

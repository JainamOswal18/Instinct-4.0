import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { ApiError, Role } from '@eaas/contract';
import type { Db, Row, Sql } from './db.ts';

export interface Ctx {
  db: Db;
  /** The clock, so tests and the demo can move time. */
  now: () => Date;
  gemini?: { key: string; model: string };
}

export interface User {
  id: string;
  orgId: string | null;
  role: Role;
  name: string;
  email: string;
  phone: string | null;
  language: string;
  prefs: { autopay?: boolean; billReminders?: boolean; sharePartners?: boolean };
  createdAt: Date;
}

const HTTP: Record<ApiError['code'], number> = {
  BAD_INPUT: 400, SIGN_IN: 401, NOT_ALLOWED: 403, NOT_FOUND: 404, WRONG_STEP: 409, TOO_MANY: 429, UNAVAILABLE: 503, SERVER: 500,
};

export class Fail extends Error {
  code: ApiError['code'];
  fields?: Record<string, string>;
  constructor(code: ApiError['code'], message: string, fields?: Record<string, string>) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
  get http(): number {
    return HTTP[this.code];
  }
}

export const isStaff = (u: User) => u.role === 'OPERATIONS' || u.role === 'ADMIN';

export function toUser(r: Row): User {
  return { id: r.id, orgId: r.org_id, role: r.role, name: r.name, email: r.email, phone: r.phone, language: r.language, prefs: r.prefs, createdAt: r.created_at };
}

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, no) => scrypt(password, salt, 32, (e, key) => (e ? no(e) : ok(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':').map((v) => Buffer.from(v, 'hex'));
  return timingSafeEqual(await derive(password, salt), key);
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const SESSION_DAYS = 14;

export async function startSession(ctx: Ctx, sql: Sql, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(ctx.now().getTime() + SESSION_DAYS * 86_400_000);
  await sql.q('insert into nexus.sessions (token_hash, user_id, expires_at) values ($1,$2,$3)', [hashToken(token), userId, expires]);
  return token;
}

export async function endSession(ctx: Ctx, token: string): Promise<void> {
  await ctx.db.q('delete from nexus.sessions where token_hash = $1', [hashToken(token)]);
}

export async function userFromToken(ctx: Ctx, token: string): Promise<User | null> {
  const [row] = await ctx.db.q('select u.* from nexus.sessions s join nexus.users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > $2', [hashToken(token), ctx.now()]);
  return row ? toUser(row) : null;
}

export async function notify(sql: Sql, now: Date, userIds: string[], title: string, body: string, link: string): Promise<void> {
  for (const id of new Set(userIds)) {
    await sql.q('insert into nexus.notifications (user_id, title, body, link, at) values ($1,$2,$3,$4,$5)', [id, title, body, link, now]);
  }
}

export async function staffIds(sql: Sql, orgId: string): Promise<string[]> {
  return (await sql.q("select id from nexus.users where org_id = $1 and role in ('OPERATIONS','ADMIN')", [orgId])).map((r) => r.id);
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/** Whole months completed between two dates. */
export function monthsBetween(from: Date, to: Date): number {
  let n = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  if (addMonths(from, n) > to) n--;
  return Math.max(0, n);
}

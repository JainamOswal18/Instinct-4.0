'use client';
import type { ApiError, HomeProfile, PlanRequest, Role, Service, Status, Survey } from '@eaas/contract';
import type { Estimate, FaultKind, LineItem, PricingPolicy, Quote } from '@eaas/pricing';
import useSWR, { mutate, type SWRConfiguration } from 'swr';

export class ApiFail extends Error {
  code: ApiError['code'];
  fields: Record<string, string>;
  constructor(e: ApiError) {
    super(e.message);
    this.code = e.code;
    this.fields = e.fields ?? {};
  }
}

export async function api<T = { ok: true }>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/v1${path}`, { method, headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiFail({ code: 'UNAVAILABLE', message: 'We cannot reach our servers. Check your connection and try again.' });
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiFail(json?.code ? json : { code: 'SERVER', message: 'Something went wrong on our side. Try again in a minute.' });
  return json as T;
}

export function useApi<T>(path: string | null, options?: SWRConfiguration) {
  return useSWR<T, ApiFail>(path, (p: string) => api<T>(p), {
    // Try again only when trying again can help. Without a retry, one lost request would stop all later refreshes.
    onErrorRetry: (e: ApiFail, _key, _config, revalidate, { retryCount }) => { if (e.code === 'UNAVAILABLE' || e.code === 'SERVER') setTimeout(() => revalidate({ retryCount }), 5000); },
    ...options,
  });
}
/** Reload everything on screen after a change. */
export const refresh = () => mutate(() => true);
/** Forget the last person's data and errors when someone signs in or out. */
export const forget = () => mutate(() => true, undefined, { revalidate: false });

export interface Me {
  user: { id: string; role: Role; name: string; email: string; phone: string | null; language: string; prefs: { autopay?: boolean; billReminders?: boolean; sharePartners?: boolean }; createdAt: string };
  notifications: { id: number; title: string; body: string; link: string | null; read: boolean; at: string }[];
  unread: number;
}
export interface SiteRow { id: string; status: Status; address: string; services: Service[]; customer: string; createdAt: string; movedAt: string; visitDay: string; visitSlot: string; openTickets: number; ticketAt: string | null }
export interface Visit { id: string; kind: 'survey' | 'install' | 'service'; engineer: string; engineerPhone: string; day: string; slot: string; confirmed: boolean; status: 'booked' | 'done' | 'cancelled'; completedAt: string | null; steps: { name: string; at: string }[]; note: string | null; survey: (Survey & { space: number }) | null }
export interface PlanView { id: string; status: 'sent' | 'accepted'; systemKw: number; batteryKwh: number; items: { label: string; quantity: number }[]; lockInMonths: number; billBefore: number; billAfter: number; promisedUnits: number; shortfallRate: number; message: string; sentAt: string; options: { months: number; base: number; gst: number; fee: number; saving: number; exitAfter24: number }[] }
export interface Site {
  id: string; status: Status; address: string; pin: string; monthlyUnits: number; services: Service[]; batteryKwh: number; lockInMonths: number; profile: HomeProfile; estimate: Estimate | null; visitDay: string; visitSlot: string; createdAt: string; liveAt: string | null;
  identity: { panLast4: string; givenAt: string } | null; customer: { name: string; phone: string; language: string; email: string };
  history: { status: Status; note: string | null; at: string; by: string | null }[]; visits: Visit[]; photos: { id: string; kind: string; at: string }[]; plan: PlanView | null;
  contract: { months: number; base: number; gst: number; fee: number; signedName: string; signedAt: string; startsAt: string | null; endedAt: string | null; exitFee: number } | null; fault: FaultKind | null;
}
export interface Live { at: string; solarKw: number; useKw: number; gridKw: number; batteryKwh: number; batterySize: number; fault: FaultKind | null; hour: number; today: { solar: number[]; use: number[] } }
export interface Energy { bars: { label: string; made: number; used: number }[]; total: { made: number; used: number }; month: { name: string; made: number; used: number; covered: number; fromGrid: number; company: number; health: number | null }; year: { promised: number; made: number } }
export interface Invoice { id: string; number: number; lines: { label: string; amount: number }[]; total: number; periodStart: string | null; periodEnd: string | null; issuedAt: string; dueAt: string; paidAt: string | null; method: string | null }
export interface Ticket { id: string; siteId: string; kind: string; title: string; status: 'Open' | 'Working on it' | 'Fixed'; automatic: boolean; customer: string; address: string; createdAt: string; updatedAt: string; messages: { id: number; from: string; mine: boolean; body: string; at: string }[] }
export interface Maths { items: LineItem[]; policy: PricingPolicy; quotes: Record<string, Quote & { exitAfter24: number }>; billBefore: number; billAfter: number; batteryKwh: number; promisedUnits: number }
export interface Draft { request: PlanRequest; planStatus: string | null; maths: Maths | null; visit: (Survey & { engineer: string; day: string; space: number }) | null }

export const inr = (n: number) => `${n < 0 ? '-' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
const zone = 'Asia/Kolkata';
const toDate = (d: string) => new Date(d.length === 10 ? `${d}T06:00:00Z` : d);
export const shortDate = (d: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: zone }).format(toDate(d));
/** Whole calendar months, counted the way the bills are. */
export const monthsSince = (from: string, to = new Date().toISOString()) => { const [a, b] = [new Date(from), new Date(to)]; const n = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(); const day = Math.min(a.getUTCDate(), new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate()); return Math.max(0, b.getTime() < Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), day, a.getUTCHours(), a.getUTCMinutes(), a.getUTCSeconds()) ? n - 1 : n); };
export const longDate = (d: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: zone }).format(toDate(d));
export const monthYear = (d: string) => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: zone }).format(toDate(d));
export const monthName = (d: string) => new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: zone }).format(toDate(d));
export const time = (d: string) => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(toDate(d));
export const years = (months: number) => (months % 12 ? `${months} months` : `${months / 12} years`);
/** The next few days as YYYY-MM-DD, starting `from` days ahead. */
export const nextDays = (from: number, count: number) => Array.from({ length: count }, (_, i) => new Date(Date.now() + 19_800_000 + (from + i) * 86_400_000).toISOString().slice(0, 10));

/** Shrinks a photo to a sensible size and returns plain base64. */
export async function shrink(file: File): Promise<{ mime: 'image/jpeg'; data: string }> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('That file is not a photo we can read');
  });
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.82).split(',')[1] };
}
export const base64 = (file: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => no(new Error('We could not read that file'));
    r.readAsDataURL(file);
  });

import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { ApiError, HomeProfile, Role, Service, Status } from '@eaas/contract';

const host = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
export const BASE = `${process.env.EXPO_PUBLIC_API_URL || `http://${host}:4000`}/v1`;

/** Where sign-up lives. */
export const WEB = process.env.EXPO_PUBLIC_WEB_URL || `http://${host}:3000`;

const KEY = 'nexus_token';
let token: string | null = null;
export const session = {
  // The browser build is only for previews; phones use the system's secure storage.
  load: async () => (token = Platform.OS === 'web' ? sessionStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY)),
  save: async (t: string) => { token = t; if (Platform.OS === 'web') sessionStorage.setItem(KEY, t); else await SecureStore.setItemAsync(KEY, t); },
  clear: async () => { token = null; if (Platform.OS === 'web') sessionStorage.removeItem(KEY); else await SecureStore.deleteItemAsync(KEY); },
  has: () => token !== null,
  headers: (): Record<string, string> => (token ? { authorization: `Bearer ${token}` } : {}),
};

export class ApiFail extends Error {
  code: ApiError['code'] | 'OFFLINE';
  fields: Record<string, string>;
  constructor(e: { code: ApiFail['code']; message: string; fields?: Record<string, string> }) {
    super(e.message);
    this.code = e.code;
    this.fields = e.fields ?? {};
  }
}

/** Removes saved copies of private data when a session ends. Unsent engineer work stays. */
async function forget() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('cache:'));
  await AsyncStorage.multiRemove(keys);
}

let onSignedOut = () => {};
export const whenSignedOut = (f: () => void) => { onSignedOut = f; };

export async function api<T = { ok: true }>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 25_000);
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, signal: stop.signal, headers: { 'x-client': 'mobile', ...session.headers(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiFail({ code: 'OFFLINE', message: 'No connection right now.' });
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json().catch(() => null);
  if (res.ok) return json as T;
  if (res.status === 401 && token) { await session.clear(); await forget(); onSignedOut(); }
  throw new ApiFail(json?.code ? json : { code: 'SERVER', message: 'Something went wrong on our side. Try again in a minute.' });
}

/** Loads data, keeps the last good copy on the phone, and refreshes while the screen is open. */
export function useApi<T>(path: string | null, every?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiFail | null>(null);
  const [old, setOld] = useState(false);
  const alive = useRef(true);
  const wanted = useRef(path);
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const fresh = await api<T>(path);
      if (!alive.current || wanted.current !== path) return;
      setData(fresh); setError(null); setOld(false);
      AsyncStorage.setItem(`cache:${path}`, JSON.stringify(fresh)).catch(() => {});
    } catch (e) {
      if (!alive.current || wanted.current !== path) return;
      setError(e as ApiFail);
      const saved = await AsyncStorage.getItem(`cache:${path}`).catch(() => null);
      if (saved && alive.current && wanted.current === path && (e as ApiFail).code === 'OFFLINE') { setData((now) => now ?? JSON.parse(saved)); setOld(true); }
    }
  }, [path]);
  useEffect(() => {
    alive.current = true;
    // Another address means other figures, so the old ones must not stay under the new heading.
    if (wanted.current !== path) { wanted.current = path; setData(null); setError(null); setOld(false); }
    load();
    const timer = every ? setInterval(() => AppState.currentState !== 'background' && load(), every) : undefined;
    return () => { alive.current = false; clearInterval(timer); };
  }, [load, every]);
  return { data, error, old, load };
}

export async function signOut() {
  await api('/logout', 'POST').catch(() => {});
  await session.clear();
  await forget();
}

export interface Me { user: { id: string; name: string; email: string; phone: string | null; role: Role; language: string; prefs: { autopay?: boolean } }; unread: number; notifications: { id: number; title: string; body: string; link: string | null; at: string; read: boolean }[] }
export interface Visit { id: string; kind: 'survey' | 'install' | 'service'; engineer: string; engineerPhone: string; day: string; slot: string; confirmed: boolean; status: string; completedAt: string | null; steps: { name: string; at: string }[] }
export interface Site {
  id: string; status: Status; address: string; monthlyUnits: number; services: Service[]; liveAt: string | null; visitDay: string; profile: HomeProfile; history: { status: Status; at: string }[]; visits: Visit[]; photos: { id: string; kind: string }[];
  plan: { id: string; systemKw: number; batteryKwh: number; billBefore: number; billAfter: number; lockInMonths: number; promisedUnits: number; shortfallRate: number; message: string; options: { months: number; fee: number; saving: number; exitAfter24: number }[] } | null;
  contract: { fee: number; months: number; exitFee: number; endedAt: string | null } | null;
}
export interface Live { solarKw: number; useKw: number; gridKw: number; batteryKwh: number; batterySize: number; fault: string | null; hour: number; today: { solar: number[]; use: number[] } }
export interface Energy { bars: { label: string; made: number; used: number }[]; total: { made: number; used: number }; month: { name: string; made: number; covered: number; fromGrid: number; health: number | null } }
export interface Invoice { id: string; number: number; lines: { label: string; amount: number }[]; total: number; periodStart: string | null; dueAt: string; paidAt: string | null }
export interface Ticket { id: string; title: string; status: string; messages: { id: number; from: string; body: string }[] }
export interface Job { id: string; siteId: string; kind: 'survey' | 'install' | 'service'; status: string; day: string; slot: string; confirmed: boolean; data: { steps?: { name: string }[] }; customer: string; phone: string; language: string; address: string; pin: string; monthlyUnits: number; services: Service[]; batteryKwh: 0 | 5 | 10; profile: HomeProfile }

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const parts = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00Z` : new Date(d).getTime() + 19_800_000);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const shortDate = (d: string) => { const x = parts(d); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`; };
export const longDate = (d: string) => `${DAYS[parts(d).getUTCDay()]} ${shortDate(d)}`;
export const monthName = (d: string) => MONTHS[parts(d).getUTCMonth()];
/** The next days in India, as YYYY-MM-DD. */
export const nextDays = (from: number, count: number) => Array.from({ length: count }, (_, i) => new Date(Date.now() + 19_800_000 + (from + i) * 86_400_000).toISOString().slice(0, 10));

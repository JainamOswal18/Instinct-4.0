/**
 * Work done without signal. Each piece is saved on the phone first, then sent in order.
 * The API accepts repeats, so a lost reply never causes a double entry.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { api, ApiFail, session } from './api';
import { dropFile, readFile } from './photo';

export interface Task { key: string; owner: string; visitId: string; label: string; method: string; path: string; body?: unknown; file?: string; problem?: string }

const PREFIX = 'queue:';
const listeners = new Set<(tasks: Task[]) => void>();
/** Work sent since the app opened, so a screen never steps back while it reloads. */
export const sent: Pick<Task, 'visitId' | 'path'>[] = [];
let sending = false;
let owner = '';
let last = 0;

/** Work belongs to whoever did it, so a shared phone never sends it under another name. */
export const setOwner = (id: string) => { owner = id; };

export async function tasks(): Promise<Task[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX)).sort();
  const rows = await AsyncStorage.multiGet(keys);
  return rows.flatMap(([, v]) => (v ? [JSON.parse(v) as Task] : [])).filter((t) => t.owner === owner);
}
const tell = async () => { const list = await tasks(); listeners.forEach((f) => f(list)); };

export async function add(task: Omit<Task, 'key' | 'owner'>): Promise<void> {
  last = Math.max(Date.now(), last + 1);
  const key = `${PREFIX}${String(last).padStart(15, '0')}`;
  await AsyncStorage.setItem(key, JSON.stringify({ ...task, key, owner }));
  await tell();
  flush();
}
export async function drop(task: Task): Promise<void> {
  await AsyncStorage.removeItem(task.key);
  dropFile(task.file);
  await tell();
}

export async function flush(): Promise<void> {
  if (sending || !session.has()) return;
  sending = true;
  const stuck = new Set<string>();
  try {
    for (const t of await tasks()) {
      // Later work on the same visit waits for the earlier piece.
      if (stuck.has(t.visitId)) continue;
      try {
        await api(t.path, t.method, t.file ? { ...(t.body as object), data: await readFile(t.file) } : t.body);
        sent.push({ visitId: t.visitId, path: t.path });
        await AsyncStorage.removeItem(t.key);
        dropFile(t.file);
      } catch (e) {
        const code = (e as ApiFail).code;
        if (code === 'OFFLINE' || code === 'SIGN_IN' || code === 'SERVER' || code === 'UNAVAILABLE' || code === 'TOO_MANY') break;
        stuck.add(t.visitId);
        const { fields, message } = e as ApiFail;
        const problem = Object.values(fields ?? {})[0] ?? (fields ? message : 'This photo could not be read from the phone. Take it again.');
        // It may have been removed while it was being sent.
        if (await AsyncStorage.getItem(t.key)) await AsyncStorage.setItem(t.key, JSON.stringify({ ...t, problem }));
      }
      await tell();
    }
  } finally {
    sending = false;
    await tell();
  }
}

export function useQueue(): Task[] {
  const [list, setList] = useState<Task[]>([]);
  useEffect(() => {
    listeners.add(setList);
    tasks().then(setList);
    flush();
    const timer = setInterval(flush, 15_000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') flush(); });
    return () => { listeners.delete(setList); clearInterval(timer); sub.remove(); };
  }, []);
  return list;
}

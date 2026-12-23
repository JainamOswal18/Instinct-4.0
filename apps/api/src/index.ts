import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { openDb } from './db.ts';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
export const DATA_DIR = fileURLToPath(new URL('../.data', import.meta.url));

const { DATABASE_URL, GEMINI_API_KEY, GEMINI_MODEL, PORT } = process.env;
const db = await openDb(DATABASE_URL || undefined, DATA_DIR);
const app = createApp({
  db,
  now: () => new Date(),
  gemini: GEMINI_API_KEY ? { key: GEMINI_API_KEY, model: GEMINI_MODEL || 'gemini-2.5-flash' } : undefined,
});
const port = Number(PORT) || 4000;
app.listen(port, () => console.log(`API on http://localhost:${port}, ${DATABASE_URL ? 'Supabase' : 'embedded database'}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => db.close().finally(() => process.exit(0)));

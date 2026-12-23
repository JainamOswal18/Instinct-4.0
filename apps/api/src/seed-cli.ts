import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.ts';
import { seed, STAFF } from './seed.ts';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const { DATABASE_URL, DEMO_PASSWORD } = process.env;
if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 8) {
  console.error('Set DEMO_PASSWORD (8 characters or more) in apps/api/.env first.');
  process.exit(1);
}
const db = await openDb(DATABASE_URL || undefined, fileURLToPath(new URL('../.data', import.meta.url)));
// Anyone outside the demo addresses means this is not a demo database, so leave it alone.
const [{ n }] = await db.q<{ n: number }>("select count(*)::int n from nexus.users where email not like '%@demo.eaasnexus.in'");
if (n > 0 && !process.argv.includes('--wipe-everyone')) {
  console.error(`${n} account(s) here are not demo accounts. Resetting deletes them too. Add "-- --wipe-everyone" if you mean it.`);
  await db.close();
  process.exit(1);
}
await seed(db, DEMO_PASSWORD);
console.log(`Demo data is ready. Sign in as ${STAFF.map((s) => s.email).join(', ')} or meera@demo.eaasnexus.in.`);
await db.close();

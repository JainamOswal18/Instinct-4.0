/** Serves the API from the website when deployed. Local work uses `npm run api` instead. */
import type { NextApiRequest, NextApiResponse } from 'next';
import { createApp } from '@eaas/api/app';
import { openDb } from '@eaas/api/db';

export const config = { api: { bodyParser: false, externalResolver: true } };

const { DATABASE_URL, GEMINI_API_KEY, GEMINI_MODEL } = process.env;
let app: Promise<ReturnType<typeof createApp>> | undefined;

async function start() {
  if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
  const db = await openDb(DATABASE_URL, undefined, { prepare: false });
  return createApp({ db, now: () => new Date(), gemini: GEMINI_API_KEY ? { key: GEMINI_API_KEY, model: GEMINI_MODEL || 'gemini-2.5-flash' } : undefined });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const run = await (app ??= start());
    req.url = req.url!.replace(/^\/api(?=\/)/, '');
    run(req as never, res as never);
  } catch (e) {
    app = undefined;
    console.error('api:', (e as Error).message);
    res.status(503).json({ code: 'UNAVAILABLE', message: 'We are having trouble right now. Try again in a minute.' });
  }
}

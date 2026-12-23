import path from 'node:path';
import type { NextConfig } from 'next';

/** Locally the API runs by itself. Deployed, this site serves it from src/pages/api. */
const api = process.env.API_URL ?? (process.env.VERCEL ? '/api' : 'http://localhost:4000');

const config: NextConfig = {
  transpilePackages: ['@eaas/api', '@eaas/contract', '@eaas/pricing'],
  serverExternalPackages: ['pg', '@electric-sql/pglite'],
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  // The browser only ever talks to this site, so the sign-in cookie stays first-party.
  rewrites: async () => [{ source: '/v1/:path*', destination: `${api}/v1/:path*` }],
  headers: async () => [{
    source: '/:path*',
    headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'same-origin' },
    ],
  }],
};
export default config;

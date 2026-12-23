import path from 'node:path';
import type { NextConfig } from 'next';

const api = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  transpilePackages: ['@eaas/contract', '@eaas/pricing'],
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

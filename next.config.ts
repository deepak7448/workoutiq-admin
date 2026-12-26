import type { NextConfig } from 'next';
import { version } from './package.json';
import { readEnv } from './src/server/env';

/* workoutIQ admin. Staff sign in with NextAuth (src/server/auth.ts) and the browser calls /api/v1/… on this same
   origin; the route handler there (src/app/api/v1/[...path]/route.ts) adds the staff member's backend token and
   forwards the call to WORKOUTIQ_API_URL. The browser never talks to the API itself, so no CORS and no third-party
   cookies. Only video uploads go straight from the browser to storage (a presigned PUT), so that origin is in
   connect-src.
   No third-party origins otherwise (fonts and icons are bundled, three.js comes from npm). */
const dev = process.env.NODE_ENV === 'development';
// fails the build / dev start with a clear message when a variable is missing or malformed
const ENV = readEnv();
const CSP = [
  "default-src 'self'",
  // React's dev tooling needs eval; production never does.
  // 'unsafe-inline' stays, on purpose (checked 2026-12-07 against node_modules/next/dist/docs/app/guides/
  // content-security-policy.md): Next inlines the RSC payload as <script> tags on every page. Without
  // 'unsafe-inline' the app never hydrates (tested: experimental.sri + script-src 'self' -> the sign-in form never
  // renders). The two documented ways out don't fit this build: nonces need every page dynamically rendered (a
  // proxy per request; our pages are static), and SRI only hashes the external chunks, not the inline payload.
  // Risk is low here: no dangerouslySetInnerHTML (lint error), no third-party scripts, connect-src 'self' (+ storage).
  // Revisit with the FastAPI deployment (nonce via proxy once pages are served dynamically anyway).
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${ENV.storageOrigin ? ` ${ENV.storageOrigin}` : ''}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // Staff tools: never indexed.
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const nextConfig: NextConfig = {
  // Standalone server: `npm run build` copies .next/static in (postbuild, tools/standalone.mjs) and `npm start` runs
  // node .next/standalone/server.js (`next start` does not work with this output mode).
  output: 'standalone',
  poweredByHeader: false,
  // the side nav's version card (inlined at build time; not a secret)
  env: { APP_VERSION: version },
  reactStrictMode: true,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;

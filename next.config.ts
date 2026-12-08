import type { NextConfig } from 'next';

/* workoutIQ admin. Demo build: every record lives in the browser (src/shared/lib/api/mock), so there is no backend
   and no network call besides the app's own files. The CSP keeps it that way: no third-party origins at all
   (fonts and icons are bundled, three.js comes from npm). */
const dev = process.env.NODE_ENV === 'development';
const CSP = [
  "default-src 'self'",
  // React's dev tooling needs eval; production never does.
  // 'unsafe-inline' stays, on purpose (checked 2026-12-07 against node_modules/next/dist/docs/app/guides/
  // content-security-policy.md): Next inlines the RSC payload as <script> tags on every page. Without
  // 'unsafe-inline' the app never hydrates (tested: experimental.sri + script-src 'self' -> the sign-in form never
  // renders). The two documented ways out don't fit this build: nonces need every page dynamically rendered (a
  // proxy per request; our pages are static), and SRI only hashes the external chunks, not the inline payload.
  // Risk is low here: no dangerouslySetInnerHTML (lint error), no third-party scripts, connect-src 'self'.
  // Revisit with the FastAPI deployment (nonce via proxy once pages are served dynamically anyway).
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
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
  reactStrictMode: true,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;

/* All admin configuration comes from environment variables (.env.example lists them). Checked at start-up
   (next.config.ts for build and dev, src/instrumentation.ts for the standalone server) and again where the server
   uses them, with one clear error naming what is wrong. In production both URLs must be https (localhost excepted).
   None of them reaches the browser. */

export interface AdminEnv {
  /** The FastAPI base, e.g. https://workoutiq-backend.fastapicloud.dev/api/v1. */
  apiUrl: string;
  /** Where presigned video uploads go (the API's upload_url origin), for the CSP; '' when not set. */
  storageOrigin: string;
  /** NextAuth: signs and encrypts the session cookie. */
  authSecret: string;
  /** NextAuth: this admin's own URL, e.g. http://localhost:3000. */
  authUrl: string;
}

type Vars = Record<string, string | undefined>;

const API_URL_RX = /^https?:\/\/[^/\s]+\/api\/v1$/;
const ORIGIN_RX = /^https?:\/\/[^/\s]+$/;
const MIN_SECRET_CHARS = 32;

/** In production, tokens, passwords and user data must not cross the network in clear (a dev box is excepted). */
function secureEnough(url: string): boolean {
  if (url.startsWith('https://')) return true;
  const host = URL.canParse(url) ? new URL(url).hostname : '';
  return host === 'localhost' || host === '127.0.0.1';
}

export function readEnv(vars: Vars = process.env): AdminEnv {
  const env: AdminEnv = {
    apiUrl: (vars.WORKOUTIQ_API_URL ?? '').replace(/\/+$/, ''),
    storageOrigin: vars.WORKOUTIQ_STORAGE_ORIGIN ?? '',
    authSecret: vars.NEXTAUTH_SECRET ?? '',
    authUrl: (vars.NEXTAUTH_URL ?? '').replace(/\/+$/, ''),
  };
  const problems: string[] = [];
  if (env.storageOrigin && !/^https:\/\/[^/\s]+$/.test(env.storageOrigin)) problems.push('WORKOUTIQ_STORAGE_ORIGIN must be an https:// origin with no path');
  if (!API_URL_RX.test(env.apiUrl)) problems.push('WORKOUTIQ_API_URL must be the API base, e.g. https://workoutiq-backend.fastapicloud.dev/api/v1');
  if (env.authSecret.length < MIN_SECRET_CHARS) problems.push(`NEXTAUTH_SECRET must be set (${MIN_SECRET_CHARS}+ characters; make one with: openssl rand -base64 32)`);
  if (!ORIGIN_RX.test(env.authUrl)) problems.push('NEXTAUTH_URL must be this admin\'s origin, e.g. http://localhost:3000');
  if (vars.NODE_ENV === 'production') {
    if (!secureEnough(env.apiUrl)) problems.push('WORKOUTIQ_API_URL must be https:// in production (only localhost / 127.0.0.1 may use http)');
    if (!secureEnough(env.authUrl)) problems.push('NEXTAUTH_URL must be https:// in production (only localhost / 127.0.0.1 may use http)');
  }
  if (problems.length) throw new Error(`workoutIQ admin configuration:\n- ${problems.join('\n- ')}\n(see .env.example)`);
  return env;
}

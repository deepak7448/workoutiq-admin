/* All admin configuration comes from environment variables (.env.example lists them). Checked at start-up
   (next.config.ts for build and dev, src/instrumentation.ts for the standalone server) and again where the server
   uses them, with one clear error naming what is wrong. In production both URLs must be https (localhost excepted).
   None of them reaches the browser. */

export interface AdminEnv {
  /** The FastAPI base, e.g. https://workoutiq-backend.fastapicloud.dev/api/v1. */
  apiUrl: string;
  /** NextAuth: signs and encrypts the session cookie. */
  authSecret: string;
  /** NextAuth: this admin's own URL, e.g. http://localhost:3000. */
  authUrl: string;
}

type Vars = Record<string, string | undefined>;

const MIN_SECRET_CHARS = 32;
const PLACEHOLDER_SECRET = 'replace-with-a-generated-secret';

function parseHttpUrl(raw: string): URL | null {
  if (!URL.canParse(raw)) return null;
  const parsed = new URL(raw);
  return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : null;
}

/** In production, tokens, passwords and user data must not cross the network in clear (a dev box is excepted). */
function secureEnough(url: URL): boolean {
  if (url.protocol === 'https:') return true;
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

export function readEnv(vars: Vars = process.env): AdminEnv {
  const rawAuthUrl = vars.NEXTAUTH_URL?.trim() || (vars.VERCEL_URL?.trim() ? `https://${vars.VERCEL_URL.trim()}` : '');
  const env: AdminEnv = {
    apiUrl: (vars.WORKOUTIQ_API_URL ?? '').trim().replace(/\/+$/, ''),
    authSecret: (vars.NEXTAUTH_SECRET ?? '').trim(),
    authUrl: rawAuthUrl.replace(/\/+$/, ''),
  };
  const parsedApi = parseHttpUrl(env.apiUrl);
  const parsedAuth = parseHttpUrl(env.authUrl);
  const problems: string[] = [];

  if (!parsedApi || parsedApi.pathname !== '/api/v1' || parsedApi.search || parsedApi.hash) {
    problems.push('WORKOUTIQ_API_URL must be the API base, e.g. https://workoutiq-backend.fastapicloud.dev/api/v1');
  }
  if (env.authSecret.length < MIN_SECRET_CHARS || env.authSecret === PLACEHOLDER_SECRET) {
    problems.push(`NEXTAUTH_SECRET must be set (${MIN_SECRET_CHARS}+ characters; make one with: openssl rand -base64 32)`);
  }
  if (!parsedAuth || parsedAuth.pathname !== '/' || parsedAuth.search || parsedAuth.hash) {
    problems.push('NEXTAUTH_URL must be this admin\'s origin, e.g. http://localhost:3000');
  }
  if (vars.NODE_ENV === 'production') {
    if (parsedApi && !secureEnough(parsedApi)) problems.push('WORKOUTIQ_API_URL must be https:// in production (only localhost / 127.0.0.1 may use http)');
    if (parsedAuth && !secureEnough(parsedAuth)) problems.push('NEXTAUTH_URL must be https:// in production (only localhost / 127.0.0.1 may use http)');
  }
  if (problems.length) throw new Error(`workoutIQ admin configuration:\n- ${problems.join('\n- ')}\n(see .env.example)`);
  return env;
}

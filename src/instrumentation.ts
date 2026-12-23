/* Runs once when the server starts. next.config.ts checks the environment at build and dev start; the standalone
   server (npm start) never loads next.config.ts, so the same check runs here, before the first request. */
import { readEnv } from '@/server/env';

export function register() {
  readEnv();
}

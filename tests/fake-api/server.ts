/* TEST-ONLY. A fake of the FastAPI admin endpoints for component tests: AdminApi over an in-memory store seeded from
   ../fitzone-design/data. Each call first crosses the simulated connection (./connection), then authorises the
   session's role against roles.matrix, applies the business rules and writes the audit log, like the server.
   Installed for every test by tests/setup.ts (__setApiForTests); the app itself only has the http client. */
import type { AdminApi } from '@/shared/lib/api/types';
import { mediaApi } from './api-media';
import { contentApi } from './api-content';
import { peopleApi } from './api-people';
import { topBarApi } from './api-top-bar';

export { devSignInAs } from './session';
export { readSession } from '@/shared/lib/api/sessionStore';

export function createFakeApi(): AdminApi {
  return { ...peopleApi, ...contentApi, ...mediaApi, ...topBarApi };
}

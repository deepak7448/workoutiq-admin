/* The demo "server": implements AdminApi over the in-browser store. It behaves like the FastAPI admin endpoints
   will: each call first crosses the simulated connection (./connection), then the server authorises the session's
   role against roles.matrix, applies the business rules and writes the audit log. Nothing leaves the browser. */
import type { AdminApi } from '../types';
import { assetsApi } from './api-assets';
import { contentApi } from './api-content';
import { peopleApi } from './api-people';

export { readSession, subscribeSession, devSignInAs, staffSuspended, __resetSessionForTests } from './session';

export function createMockApi(): AdminApi {
  return { ...peopleApi, ...contentApi, ...assetsApi };
}

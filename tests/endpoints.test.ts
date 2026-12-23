/* Every path in ENDPOINTS exists in the backend's OpenAPI (workoutiq-backend/docs/openapi.json, generated from the
   code), so a renamed or removed route fails here instead of in production. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENDPOINTS } from '@/shared/lib/api/endpoints';

// tests run from the admin folder (npm test); the backend sits next to it
const OPENAPI = resolve(process.cwd(), '../workoutiq-backend/docs/openapi.json');
const API_PREFIX = '/api/v1';

/** "/api/v1/admin/users/{user_id}" -> /^\/admin\/users\/[^/]+$/ */
const routePatterns = (): RegExp[] => {
  const spec = JSON.parse(readFileSync(OPENAPI, 'utf8')) as { paths: Record<string, unknown> };
  return Object.keys(spec.paths)
    .filter((p) => p.startsWith(API_PREFIX))
    .map((p) => new RegExp(`^${p.slice(API_PREFIX.length).replace(/\{[^}]+\}/g, '[^/]+')}$`));
};

/** Every path ENDPOINTS can make: plain strings, and functions called with sample ids. */
function allPaths(node: unknown, at: string): [string, string][] {
  if (typeof node === 'string') return [[at, node]];
  if (typeof node === 'function') return [[at, (node as (...a: string[]) => string)('sample_id', 'image')]];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => allPaths(v, at ? `${at}.${k}` : k));
}

describe('ENDPOINTS', () => {
  const routes = routePatterns();
  const { adminRoot, ...endpoints } = ENDPOINTS;
  const paths = allPaths(endpoints, '');

  it('reads the backend OpenAPI', () => {
    expect(routes.length).toBeGreaterThan(50);
  });
  it.each(paths)('%s (%s) is a backend route', (_name, path) => {
    expect(routes.some((r) => r.test(path))).toBe(true);
  });
  it('admin paths sit under adminRoot, which the forwarder allows', () => {
    for (const [name, path] of paths) {
      if (!name.startsWith('auth.')) expect(path.startsWith(`${adminRoot}/`)).toBe(true);
    }
  });
  it('ids are encoded, so an id can never add a path segment', () => {
    expect(ENDPOINTS.users.one('a/../b')).toBe('/admin/users/a%2F..%2Fb');
  });
});

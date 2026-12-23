/* The one http client: the server's error envelope -> ApiError (kind, copy, bracketed field paths, details,
   request id), query strings, offline / cancelled, and following pages. fetch is mocked. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allPages, errorFrom, request } from '@/shared/lib/api/http/client';

const envelope = (e: Record<string, unknown>) => ({ error: { code: 'x', message_key: 'x', params: {}, fields: {}, details: {}, request_id: 'req-1', ...e } });
const json = (status: number, body: unknown) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('errorFrom', () => {
  it('a 409 says why from details.reason', () => {
    const e = errorFrom(409, envelope({ code: 'conflict', details: { reason: 'featured' } }));
    expect(e).toMatchObject({ kind: 'conflict', code: 'conflict', requestId: 'req-1', details: { reason: 'featured' } });
    expect(e.msg?.key).toBe('conflict.featured');
  });
  it('field errors keep the bracketed path; unknown field keys still say something', () => {
    const e = errorFrom(422, envelope({
      code: 'validation_failed',
      fields: { 'routines[0].exercises[1].sets': { key: 'errors.too_large', params: { max: 10 } }, name: { key: 'errors.not_a_key_we_know' } },
    }));
    expect(e.kind).toBe('validation');
    expect(e.fields).toEqual({
      'routines[0].exercises[1].sets': { key: 'errors.too_large', params: { max: 10 } },
      name: { key: 'errors.field_invalid', params: undefined },
    });
  });
  it.each([
    [401, 'unauthenticated', 'unauthenticated'],
    [403, 'account_suspended', 'unauthenticated'],
    [403, 'forbidden', 'forbidden'],
    [404, 'not_found', 'not_found'],
    [429, 'rate_limited', 'server'],
    [503, 'unavailable', 'server'],
  ])('%i %s -> %s', (status, code, kind) => {
    expect(errorFrom(status, envelope({ code })).kind).toBe(kind);
  });
  it('a body that is not the envelope still gives a kind', () => {
    expect(errorFrom(502, '<html>').kind).toBe('server');
  });
});

describe('request', () => {
  it('calls the same-origin /api/v1 with the query (empty values left out); 204 is null', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await request('GET', '/admin/users', { query: { limit: 50, cursor: undefined, q: '', role: 'support' } })).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/admin/users?limit=50&role=support', expect.objectContaining({ method: 'GET', credentials: 'same-origin' }));
  });
  it('sends JSON and rejects with the mapped error', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => json(409, envelope({ details: { reason: 'in_use' } })));
    vi.stubGlobal('fetch', fetchMock);
    await expect(request('DELETE', '/admin/foods/x', { json: { a: 1 } })).rejects.toMatchObject({ kind: 'conflict', details: { reason: 'in_use' } });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ body: '{"a":1}', headers: { 'Content-Type': 'application/json' } });
  });
  it('network failure -> offline; the caller aborting -> cancelled', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(request('GET', '/me')).rejects.toMatchObject({ kind: 'offline' });
    const c = new AbortController();
    c.abort();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('aborted', 'AbortError'); }));
    await expect(request('GET', '/me', { signal: c.signal })).rejects.toMatchObject({ kind: 'cancelled' });
  });
});

describe('allPages', () => {
  it('follows next_cursor to the end', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(200, { items: [1, 2], next_cursor: 'c2', total: 3 }))
      .mockResolvedValueOnce(json(200, { items: [3], next_cursor: null, total: 3 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await allPages<number>('/admin/foods')).toEqual([1, 2, 3]);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/v1/admin/foods?limit=500', '/api/v1/admin/foods?limit=500&cursor=c2']);
  });
});

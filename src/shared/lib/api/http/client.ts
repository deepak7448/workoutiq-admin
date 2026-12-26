/* The one way the browser reaches the FastAPI server (http mode, API.md §2).
   - Same origin: /api/v1/… on the admin's own host, where src/server/apiProxy.ts adds the staff member's token
     from the NextAuth session cookie (refreshing it when needed) and forwards the call. No token is ever in this
     page's reach.
   - JSON in and out, a timeout, the caller's abort signal.
   - Every failure becomes an ApiError (errors.ts) with the server's code, copy keys, fields, details and request id. */
import { hasCopy, type CopyKey, type CopyParams } from '@/shared/copy';
import { notifyChange } from '../changes';
import { ApiError, type ApiErrorKind, type Msg } from '../errors';
import type { ListQuery } from '../types';

const API_BASE = '/api/v1';
const TIMEOUT_MS = 30_000;

export interface RequestInit {
  query?: Record<string, string | number | null | undefined>;
  /** JSON body (sent as application/json). */
  json?: unknown;
  /** Raw body (an image or CSV file), sent with its own type. */
  file?: Blob;
  /** The answer's type when it isn't JSON (a CSV download). */
  accept?: string;
  signal?: AbortSignal;
}

/** A field problem as the server sends it. */
export interface ServerField { key: string; params?: CopyParams }
/** The server's error envelope (API.md §2). */
export interface ServerError {
  code: string;
  message_key: string;
  params?: CopyParams;
  fields?: Record<string, ServerField>;
  details?: Record<string, unknown>;
  request_id?: string;
}

function urlFor(path: string, query?: RequestInit['query']): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v != null && v !== '') params.set(k, String(v));
  const qs = params.toString();
  return `${API_BASE}${path}${qs ? `?${qs}` : ''}`;
}

/** A copy key the admin has, else null (the screen then shows its own offline / server / conflict line). */
const knownKey = (key: string | undefined): CopyKey | null => (key && hasCopy(key) ? (key as CopyKey) : null);
/** An unknown field key becomes errors.field_invalid, so a field always says something. */
export const fieldMsg = (f: ServerField): Msg => ({ key: knownKey(f.key) ?? 'errors.field_invalid', params: f.params });

function kindOf(status: number, code: string): ApiErrorKind {
  if (status === 401 || code === 'account_suspended') return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 429 || status >= 500) return 'server';
  return 'validation';
}

/** The server's answer -> ApiError. A 409's own sentence is conflict.<details.reason>; unknown field keys become
    errors.field_invalid so a field always says something. */
export function errorFrom(status: number, body: unknown): ApiError {
  const e = (body as { error?: ServerError } | null)?.error;
  if (!e) return new ApiError(status >= 500 ? 'server' : kindOf(status, ''));
  const kind = kindOf(status, e.code);
  const reason = typeof e.details?.reason === 'string' ? e.details.reason : undefined;
  const key = (kind === 'conflict' && knownKey(`conflict.${reason}`)) || knownKey(e.message_key);
  const message: Msg | undefined = key ? { key, params: e.params } : undefined;
  const fields = e.fields && Object.keys(e.fields).length
    ? Object.fromEntries(Object.entries(e.fields).map(([path, f]) => [path, fieldMsg(f)]))
    : undefined;
  return new ApiError(kind, { message, fields, details: e.details, code: e.code, requestId: e.request_id });
}

/** fetch with the caller's signal plus a timeout. Network failure -> offline, timeout -> server, abort -> cancelled. */
async function send(method: string, url: string, init: RequestInit): Promise<Response> {
  const headers: Record<string, string> = { Accept: init.accept ?? 'application/json' };
  let body: BodyInit | undefined;
  if (init.file) { body = init.file; headers['Content-Type'] = init.file.type || 'application/octet-stream'; }
  else if (init.json !== undefined) { body = JSON.stringify(init.json); headers['Content-Type'] = 'application/json'; }
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  try {
    return await fetch(url, { method, headers, body, signal, credentials: 'same-origin', cache: 'no-store' });
  } catch (err) {
    if (init.signal?.aborted) throw new ApiError('cancelled');
    if (timeout.aborted) throw new ApiError('server', { details: { cause: 'timeout' } });
    throw new ApiError('offline', { details: { cause: String(err) } });
  }
}

const readJson = async (r: Response): Promise<unknown> => {
  const text = await r.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
};

/** A call to the API. Resolves with the parsed JSON (null for 204), or rejects with ApiError. */
export async function request<T>(method: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await send(method, urlFor(path, init.query), init);
  const body = await readJson(res);
  if (!res.ok) throw errorFrom(res.status, body);
  return body as T;
}

/** A file download (the exercises CSV): the answer's bytes, or an ApiError from its JSON error body. */
export async function requestBlob(path: string, init: RequestInit): Promise<Blob> {
  const res = await send('GET', urlFor(path, init.query), init);
  if (!res.ok) throw errorFrom(res.status, await readJson(res));
  return res.blob();
}

/** A write: on success the screens showing data re-read it (changes.ts). */
export async function mutate<T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, init: RequestInit = {}): Promise<T> {
  const out = await request<T>(method, path, init);
  notifyChange();
  return out;
}

/** The server refuses a longer search (API.md §19 "Lists": q is 1-80 characters). */
const MAX_Q = 80;
/** One page of a server-paged list: filters, search, sort and cursor as query parameters ('' and null are left out). */
export function listQuery(o: ListQuery<unknown, string>): RequestInit['query'] {
  return {
    ...(o.filters as Record<string, string | undefined>),
    q: o.q?.trim().slice(0, MAX_Q),
    sort: o.sort,
    order: o.order,
    cursor: o.cursor,
    page: o.page,
    limit: o.limit,
  };
}

/** PUT the bytes to a presigned storage URL with exactly the headers the API gave (no cookies: it's storage).
    XHR, because fetch can't report upload progress. */
export function putToStorage(url: string, headers: Record<string, string>, file: Blob, o: { onProgress?: (pct: number) => void; signal?: AbortSignal }): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    let last = 0;
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const pct = Math.floor((e.loaded / e.total) * 100);
      if (pct > last) { last = pct; o.onProgress?.(pct); }
    };
    const onAbort = () => xhr.abort();
    o.signal?.addEventListener('abort', onAbort, { once: true });
    const done = (fn: () => void) => { o.signal?.removeEventListener('abort', onAbort); fn(); };
    xhr.onload = () => done(() => (xhr.status < 300 ? resolve() : reject(new ApiError('server', { details: { storage_status: xhr.status } }))));
    xhr.onerror = () => done(() => reject(new ApiError('offline')));
    xhr.onabort = () => done(() => reject(new ApiError('cancelled')));
    o.onProgress?.(0);
    xhr.send(file);
  });
}

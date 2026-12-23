/* One error type for every API failure, from the FastAPI client.
   kind:
   - offline     no connection; nothing reached the server, nothing changed
   - server      the server failed (5xx); nothing changed
   - forbidden   RBAC: the role can't do this (403). The UI hides such actions, so this means a stale screen
   - not_found   the record doesn't exist (404)
   - conflict    a business rule blocks it (409): delete locks, overlapping featured dates, staff rules …
   - validation  field errors (422): `fields` maps a field path to a copy key + params
   - unauthenticated  no session (401)
   - cancelled   the caller aborted (upload Cancel, leaving the screen)
   From the FastAPI client also: `code` (the server's error code, API.md §2) and `requestId` (ties a report to the
   server's log line). */
import type { CopyKey, CopyParams } from '@/shared/copy';

export type ApiErrorKind = 'offline' | 'server' | 'forbidden' | 'not_found' | 'conflict' | 'validation' | 'unauthenticated' | 'cancelled';

/** A message the UI renders with t(key, params). The API never returns display strings, only copy keys. */
export interface Msg { key: CopyKey; params?: CopyParams; count?: number }

export interface ApiErrorInit {
  message?: Msg;
  fields?: Record<string, Msg>;
  details?: Record<string, unknown>;
  code?: string;
  requestId?: string;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly msg?: Msg;
  readonly fields?: Record<string, Msg>;
  readonly details?: Record<string, unknown>;
  readonly code?: string;
  readonly requestId?: string;
  constructor(kind: ApiErrorKind, init: ApiErrorInit = {}) {
    super(`ApiError(${kind})${init.message ? ': ' + init.message.key : ''}`);
    this.name = 'ApiError';
    this.kind = kind;
    this.msg = init.message;
    this.fields = init.fields;
    this.details = init.details;
    this.code = init.code;
    this.requestId = init.requestId;
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** Network-level failures (the UI shows the offline / server copy and keeps the user's input). */
export const isNetworkError = (e: unknown): e is ApiError => isApiError(e) && (e.kind === 'offline' || e.kind === 'server');

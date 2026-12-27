/* AdminApi over the FastAPI admin endpoints (API.md §19), through the admin's own /api/v1 (./client.ts); paths from
   ../endpoints.ts. Sign-in and sign-out are NextAuth's (src/server/auth.ts); the session's role comes from the
   backend. Writes go through mutate(), so the screens showing data re-read it. */
import { getSession, signIn as nextAuthSignIn, signOut as nextAuthSignOut } from 'next-auth/react';
import type { FoodInput } from '@/shared/lib/domain/content';
import type { Session } from '@/shared/types/admin';
import type { Id, StaffRole } from '@/shared/types/data';
import { notifyChange } from '../changes';
import { ENDPOINTS as E } from '../endpoints';
import { ApiError } from '../errors';
import { isRefusal, refusedKey } from '../refusals';
import { onSessionEnd } from '../sessionEnd';
import { readSession, subscribeSession, writeSession } from '../sessionStore';
import { checkSignIn } from '../signIn';
import type { AdminApi, BulkOutcome, ImportPreview, ListQuery, Page, UploadOptions } from '../types';
import { errorFrom, fieldMsg, listQuery, mutate, putToStorage, request, requestBlob, type RequestInit, type ServerError, type ServerField } from './client';

/** Video checks can take a minute or more (API.md §19); poll this often until ready / rejected. */
const POLL_MS = 1000;
/** Stop polling after this long: a lost check would otherwise poll for ever (sign-in review R3). The slot then shows
    the upload as failed. */
const CHECK_DEADLINE_MS = 10 * 60_000;

const get = <T,>(path: string, init?: RequestInit) => request<T>('GET', path, init);
/** A server-paged list (API.md §19 "Lists"). */
const list = <T, F, S extends string>(path: string) => (o: ListQuery<F, S> = {}) =>
  get<Page<T>>(path, { query: listQuery(o), signal: o.signal });

/* ---- auth ----------------------------------------------------------------------------------------------------- */

interface Me { id: Id; email: string; role: 'user' | StaffRole; status: string; profile: { full_name: string | null } }

/** NextAuth's sign-in failure (src/server/auth.ts SignInFailure) -> what the form shows. */
function signInError(code: string | undefined): ApiError {
  switch (code) {
    case 'not_staff': return new ApiError('validation', { message: { key: 'sign_in.not_staff' }, code });
    case 'account_suspended': return new ApiError('validation', { message: { key: 'sign_in.error_suspended' }, code });
    case 'rate_limited': return new ApiError('validation', { message: { key: 'errors.rate_limited' }, code });
    case 'offline': case 'server': return new ApiError('server', { code });
    default: return new ApiError('validation', { message: { key: 'sign_in.error_wrong' }, code });
  }
}

/* ---- users ---------------------------------------------------------------------------------------------------- */

/** A 429 on a reset email says how long to wait; it comes back as validation (like sign-in's), so the dialog shows
    the wait in minutes instead of the generic server error. */
function resetRefused(e: unknown): unknown {
  if (!(e instanceof ApiError) || e.code !== 'rate_limited') return e;
  const seconds = Number(e.msg?.params?.retry_after_s) || 60;
  return new ApiError('validation', { message: { key: 'users.reset_rate_limited', count: Math.ceil(seconds / 60) }, code: e.code });
}

/* ---- media uploads ---------------------------------------------------------------------------------------------- */

interface Upload { id: Id; status: 'awaiting_upload' | 'pending' | 'ready' | 'rejected' | 'expired'; upload_url?: string | null; upload_headers?: Record<string, string> | null; reason?: string | null }

function rejected(kind: 'image' | 'video', reason: string | null | undefined): ApiError {
  return new ApiError('validation', { message: { key: refusedKey(kind, reason) }, code: reason ?? undefined });
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const h = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(h); reject(new ApiError('cancelled')); }, { once: true });
});

/** Video: start (no file name is ever sent) -> PUT to storage with progress -> complete -> poll until checked. */
async function uploadVideo(exerciseId: Id, file: Blob, o: UploadOptions): Promise<void> {
  const started = await request<Upload>('POST', E.media.videoUploads(exerciseId), { json: { content_type: file.type, size: file.size }, signal: o.signal })
    .catch((e: unknown) => { throw e instanceof ApiError && e.code === 'video_uploads_off' ? rejected('video', e.code) : e; });
  if (!started.upload_url) throw rejected('video', 'upload_failed');
  await putToStorage(started.upload_url, started.upload_headers ?? {}, file, { onProgress: o.onProgress, signal: o.signal });
  o.onChecking?.();
  let up = await request<Upload>('POST', E.media.completeUpload(started.id), { signal: o.signal });
  const deadline = Date.now() + CHECK_DEADLINE_MS;
  while (up.status === 'pending' || up.status === 'awaiting_upload') {
    if (Date.now() >= deadline) throw rejected('video', 'upload_failed');
    await wait(POLL_MS, o.signal);
    up = await get<Upload>(E.media.upload(started.id), { signal: o.signal });
  }
  if (up.status !== 'ready') throw rejected('video', up.reason);
}

/** Image: the file is the body of one request (fetch reports no upload progress, so 0 then 100). */
async function uploadImage(exerciseId: Id, file: Blob, o: UploadOptions): Promise<void> {
  o.onProgress?.(0);
  try {
    await request('PUT', E.media.image(exerciseId), { file, signal: o.signal });
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'validation') throw rejected('image', e.code);
    throw e;
  }
  o.onProgress?.(100);
  o.onChecking?.();
}

/* ---- exercises: bulk actions and CSV import ---------------------------------------------------------------------- */

/** A blocked bulk id's error body has no HTTP status of its own: the status its code stands for. */
const STATUS_OF: Record<string, number> = { conflict: 409, not_found: 404, forbidden: 403 };
interface ServerBulkOutcome { id: Id; result: BulkOutcome['result']; error: ServerError | null }
const bulkOutcome = (o: ServerBulkOutcome): BulkOutcome =>
  ({ id: o.id, result: o.result, error: o.error && errorFrom(STATUS_OF[o.error.code] ?? 422, { error: o.error }) });

type ServerImportPreview = Omit<ImportPreview, 'rows'> & { rows: (Omit<ImportPreview['rows'][number], 'fields'> & { fields: Record<string, ServerField> })[] };
const importPreview = (p: ServerImportPreview): ImportPreview =>
  ({ ...p, rows: p.rows.map((r) => ({ ...r, fields: Object.fromEntries(Object.entries(r.fields).map(([k, f]) => [k, fieldMsg(f)])) })) });

/** A refused CSV file (its type, size, hidden content …) says why in the upload copy; other errors stay as they are. */
async function previewImport(file: Blob, signal?: AbortSignal): Promise<ImportPreview> {
  try {
    return importPreview(await request<ServerImportPreview>('POST', E.exercises.importPreview, { file, signal }));
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'validation' && isRefusal(e.code)) throw new ApiError('validation', { message: { key: refusedKey('csv', e.code) }, code: e.code });
    throw e;
  }
}

/** The form keeps numbers as typed text; the server wants numbers. */
const foodBody = (d: FoodInput) => ({
  ...d,
  kcal: Number(d.kcal), protein_g: Number(d.protein_g), carbs_g: Number(d.carbs_g), fat_g: Number(d.fat_g),
  portions: d.portions.map((x) => ({ ...x, grams: Number(x.grams) })),
});

/** The staff member in the NextAuth session cookie (read through /api/auth/session: who and the role, never the
    backend tokens), or null when there is no valid session. */
async function nextAuthSession(): Promise<Session | null> {
  const user = (await getSession())?.user;
  return user ? { userId: user.id, name: user.name, email: user.email, role: user.role } : null;
}

/** NextAuth sign-out: clears its cookie; its events.signOut ends the backend sign-in. Offline still signs out here. */
const endNextAuthSession = () => nextAuthSignOut({ redirect: false }).catch(() => undefined);

export function createHttpApi(): AdminApi {
  // a session ended by the server (401) also drops the NextAuth cookie, not just the page's copy
  onSessionEnd(() => void endNextAuthSession());
  return {
    auth: {
      async signIn(email, password) {
        const fields = checkSignIn(email, password);
        if (fields) throw new ApiError('validation', { fields });
        // NextAuth credentials are strings
        const r = await nextAuthSignIn('credentials', { email: email.trim(), password, redirect: false });
        if (!r || r.error) throw signInError(r?.error ?? undefined);
        const s = await nextAuthSession();
        if (!s) throw new ApiError('server');
        writeSession(s);
        return s;
      },
      async signOut() {
        await endNextAuthSession();
        writeSession(null);
      },
      async verify(o) {
        const me = await get<Me>(E.auth.me, { signal: o?.signal });
        if (me.role === 'user' || me.status !== 'active') throw new ApiError('unauthenticated');
        const s: Session = { userId: me.id, email: me.email, name: me.profile.full_name || me.email, role: me.role };
        const cur = readSession();
        if (!cur || cur.userId !== s.userId || cur.role !== s.role || cur.name !== s.name || cur.email !== s.email) writeSession(s);
        return s;
      },
      async restore() {
        const s = await nextAuthSession();
        if (s) writeSession(s);
      },
      session: readSession,
      subscribe: subscribeSession,
    },

    lookups: (o) => get(E.lookups, { signal: o?.signal }),
    dashboard: { get: (o) => get(E.dashboard, { query: { days: o?.days }, signal: o?.signal }) },
    audit: { list: list(E.audit) },

    users: {
      list: list(E.users.list),
      summary: (o) => get(E.users.summary, { signal: o?.signal }),
      get: (id, o) => get(E.users.one(id), { signal: o?.signal }),
      activity: (id, o) => get(E.users.activity(id), { query: { days: o?.days }, signal: o?.signal }),
      setStatus: (id, status, o) => mutate('PATCH', E.users.status(id), { json: { status }, signal: o?.signal }),
      setRole: (id, role, o) => mutate('PATCH', E.users.role(id), { json: { role }, signal: o?.signal }),
      sendPasswordReset: (id, o) => mutate<void>('POST', E.users.passwordReset(id), { signal: o?.signal })
        .catch((e: unknown) => { throw resetRefused(e); }),
      delete: (id, typedEmail, o) => mutate('DELETE', E.users.one(id), { json: { typed_email: typedEmail.trim() }, signal: o?.signal }),
    },

    exercises: {
      list: list(E.exercises.list),
      summary: (o) => get(E.exercises.summary, { signal: o?.signal }),
      bulk: async (action, ids, o) => {
        const r = await mutate<{ results: ServerBulkOutcome[] }>('POST', E.exercises.bulk, { json: { action, ids }, signal: o?.signal });
        return r.results.map(bulkOutcome);
      },
      exportCsv: (o = {}) => requestBlob(E.exercises.exportCsv, { query: listQuery(o), accept: 'text/csv', signal: o.signal }),
      importTemplate: (o) => requestBlob(E.exercises.importTemplate, { accept: 'text/csv', signal: o?.signal }),
      importPreview: (file, o) => previewImport(file, o?.signal),
      importApply: (token, o) => mutate('POST', E.exercises.importApply(token), { signal: o?.signal }),
      get: (id, o) => get(E.exercises.one(id), { signal: o?.signal }),
      usage: (id, o) => get(E.exercises.usage(id), { signal: o?.signal }),
      create: (input, o) => mutate('POST', E.exercises.list, { json: input, signal: o?.signal }),
      update: (id, input, o) => mutate('PUT', E.exercises.one(id), { json: input, signal: o?.signal }),
      publish: (id, o) => mutate('POST', E.exercises.publish(id), { signal: o?.signal }),
      unpublish: (id, o) => mutate('POST', E.exercises.unpublish(id), { signal: o?.signal }),
      delete: (id, o) => mutate('DELETE', E.exercises.one(id), { signal: o?.signal }),
    },

    muscles: {
      list: list(E.muscles.list),
      get: (id, o) => get(E.muscles.one(id), { signal: o?.signal }),
      update: (id, input, o) => mutate('PUT', E.muscles.one(id), { json: input, signal: o?.signal }),
      groups: (o) => get(E.muscleGroups.list, { signal: o?.signal }),
      createGroup: (name, order, o) => mutate('POST', E.muscleGroups.list, { json: { name, order }, signal: o?.signal }),
      renameGroup: (id, name, o) => mutate('PATCH', E.muscleGroups.one(id), { json: { name }, signal: o?.signal }),
      deleteGroup: (id, o) => mutate('DELETE', E.muscleGroups.one(id), { signal: o?.signal }),
      summary: (o) => get(E.muscles.summary, { signal: o?.signal }),
    },

    mapping: {
      get: (exerciseId, o) => get(E.mapping(exerciseId), { signal: o?.signal }),
      save: (exerciseId, input, o) => mutate('PUT', E.mapping(exerciseId), { json: input, signal: o?.signal }),
    },

    media: {
      list: list(E.media.list),
      summary: (o) => get(E.media.summary, { signal: o?.signal }),
      get: (exerciseId, o) => get(E.media.one(exerciseId), { signal: o?.signal }),
      async upload(exerciseId, kind, input, o = {}) {
        await (kind === 'video' ? uploadVideo : uploadImage)(exerciseId, input.file, o);
        notifyChange();
        return get(E.media.one(exerciseId), { signal: o.signal });
      },
      remove: (exerciseId, kind, o) => mutate('DELETE', E.media.slot(exerciseId, kind), { signal: o?.signal }),
    },

    programs: {
      list: list(E.programs.list),
      summary: (o) => get(E.programs.summary, { signal: o?.signal }),
      get: (id, o) => get(E.programs.one(id), { signal: o?.signal }),
      create: (input, o) => mutate('POST', E.programs.list, { json: input, signal: o?.signal }),
      update: (id, input, o) => mutate('PUT', E.programs.one(id), { json: input, signal: o?.signal }),
      publish: (id, o) => mutate('POST', E.programs.publish(id), { signal: o?.signal }),
      unpublish: (id, o) => mutate('POST', E.programs.unpublish(id), { signal: o?.signal }),
      delete: (id, o) => mutate('DELETE', E.programs.one(id), { signal: o?.signal }),
    },

    foods: {
      list: list(E.foods.list),
      summary: (o) => get(E.foods.summary, { signal: o?.signal }),
      get: (id, o) => get(E.foods.one(id), { signal: o?.signal }),
      create: (input, o) => mutate('POST', E.foods.list, { json: foodBody(input), signal: o?.signal }),
      update: (id, input, o) => mutate('PUT', E.foods.one(id), { json: foodBody(input), signal: o?.signal }),
      delete: (id, o) => mutate('DELETE', E.foods.one(id), { signal: o?.signal }),
    },

    featured: {
      list: list(E.featured.list),
      create: (input, o) => mutate('POST', E.featured.list, { json: input, signal: o?.signal }),
      update: (id, input, o) => mutate('PUT', E.featured.one(id), { json: input, signal: o?.signal }),
      remove: (id, o) => mutate('DELETE', E.featured.one(id), { signal: o?.signal }),
      restore: (item, o) => mutate('POST', E.featured.restore(item.id), { json: item, signal: o?.signal }),
    },

    reports: {
      list: list(E.reports.list),
      summary: (o) => get(E.reports.summary, { signal: o?.signal }),
      get: (id, o) => get(E.reports.one(id), { signal: o?.signal }),
      setStatus: (id, status, note, o) => mutate('PATCH', E.reports.status(id), { json: { status, note }, signal: o?.signal }),
      saveNote: (id, note, o) => mutate('PUT', E.reports.note(id), { json: { note }, signal: o?.signal }),
    },

    subscriptions: { get: (o = {}) => get(E.subscriptions, { query: listQuery(o), signal: o.signal }) },

    search: (q, o) => get(E.search, { query: { q }, signal: o?.signal }),
    notifications: {
      list: (o = {}) => get(E.notifications.list, { query: listQuery(o), signal: o.signal }),
      // not mutate(): marking notifications seen changes no data on screen, so nothing needs re-reading
      seen: (o) => request('POST', E.notifications.seen, { signal: o?.signal }),
    },

    config: {
      get: (o) => get(E.config.get, { signal: o?.signal }),
      set: (key, value, o) => mutate('PATCH', E.config.set(key), { json: { value }, signal: o?.signal }),
    },
  };
}

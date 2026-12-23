/* Every backend path the admin uses, in one place (API.md §19, under the API base WORKOUTIQ_API_URL from .env).
   No path is written anywhere else: the browser client (http/api.ts), the server-side sign-in (src/server/auth.ts)
   and the same-origin forwarder (src/server/apiProxy.ts) all read them here. tests/endpoints.test.ts checks each
   one against the backend's OpenAPI. */
import type { Id } from '@/shared/types/data';

const p = encodeURIComponent;

export const ENDPOINTS = {
  /** The admin routes all live under this; the forwarder passes only these and `auth.me`. */
  adminRoot: '/admin',
  auth: {
    signIn: '/auth/admin/login',
    refresh: '/auth/refresh',
    signOut: '/auth/logout',
    me: '/me',
  },
  lookups: '/admin/lookups',
  dashboard: '/admin/dashboard',
  audit: '/admin/audit',
  users: {
    list: '/admin/users',
    one: (id: Id) => `/admin/users/${p(id)}`,
    status: (id: Id) => `/admin/users/${p(id)}/status`,
  },
  exercises: {
    list: '/admin/exercises',
    one: (id: Id) => `/admin/exercises/${p(id)}`,
    usage: (id: Id) => `/admin/exercises/${p(id)}/usage`,
    publish: (id: Id) => `/admin/exercises/${p(id)}/publish`,
    unpublish: (id: Id) => `/admin/exercises/${p(id)}/unpublish`,
  },
  muscles: {
    list: '/admin/muscles',
    one: (id: Id) => `/admin/muscles/${p(id)}`,
    summary: '/admin/muscles/summary',
    exercises: (id: Id) => `/admin/muscles/${p(id)}/exercises`,
  },
  muscleGroups: {
    list: '/admin/muscle-groups',
    one: (id: Id) => `/admin/muscle-groups/${p(id)}`,
  },
  mapping: (exerciseId: Id) => `/admin/mapping/${p(exerciseId)}`,
  media: {
    list: '/admin/media',
    one: (exerciseId: Id) => `/admin/media/${p(exerciseId)}`,
    image: (exerciseId: Id) => `/admin/media/${p(exerciseId)}/image`,
    videoUploads: (exerciseId: Id) => `/admin/media/${p(exerciseId)}/video/uploads`,
    upload: (uploadId: Id) => `/admin/media/uploads/${p(uploadId)}`,
    completeUpload: (uploadId: Id) => `/admin/media/uploads/${p(uploadId)}/complete`,
    slot: (exerciseId: Id, kind: 'image' | 'video') => `/admin/media/${p(exerciseId)}/${kind}`,
  },
  programs: {
    list: '/admin/programs',
    one: (id: Id) => `/admin/programs/${p(id)}`,
    publish: (id: Id) => `/admin/programs/${p(id)}/publish`,
    unpublish: (id: Id) => `/admin/programs/${p(id)}/unpublish`,
  },
  foods: {
    list: '/admin/foods',
    one: (id: Id) => `/admin/foods/${p(id)}`,
  },
  featured: {
    list: '/admin/featured',
    one: (id: Id) => `/admin/featured/${p(id)}`,
    restore: (id: Id) => `/admin/featured/${p(id)}/restore`,
  },
  reports: {
    list: '/admin/reports',
    one: (id: Id) => `/admin/reports/${p(id)}`,
    status: (id: Id) => `/admin/reports/${p(id)}/status`,
    note: (id: Id) => `/admin/reports/${p(id)}/note`,
  },
  subscriptions: '/admin/subscriptions',
  config: {
    get: '/admin/config',
    set: (key: string) => `/admin/config/${p(key)}`,
  },
} as const;

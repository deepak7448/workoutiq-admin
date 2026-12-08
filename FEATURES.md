# workoutIQ admin: features map (phase 2 work list)

Phase 1 built the foundation: shared UI, shell, RBAC, copy, mock API, 3D preview, tests. Every route below exists and
renders a labelled placeholder (`PlaceholderScreen`: real title + breadcrumbs, a **Placeholder** tag, one line, no
controls). Phase 2 replaces each placeholder with the feature. Several agents can work in parallel: one per feature
folder. Design source of truth: `fitzone-design/fitzone-admin-v1.html` (prototype screen ids below; open its Review
tools > Screens to jump to one). Spec: master spec §21 (+ §2 "Web administration").

## Route map

| Route | Page file (`src/app/(admin)/…`) | Feature folder to create | Prototype screen | API (`AdminApi`, `src/shared/lib/api/types.ts`) | RBAC area |
|---|---|---|---|---|---|
| `/sign-in` | `src/app/sign-in/page.tsx` (done) | `features/auth` (done) | 0, 0a | `auth.signIn` | none |
| `/dashboard` | `dashboard/page.tsx` (done) | `features/dashboard` (done) | 1 | `dashboard.get`, `audit.list` | dashboard |
| `/dashboard/audit` | `dashboard/audit/page.tsx` (done) | `features/dashboard` (done) | 1a (All changes) | `audit.list`, `lookups` (people) | dashboard |
| `/users` | `users/page.tsx` (done) | `features/users` (done) | 2 | `users.list` | users |
| `/users/[id]` | `users/[id]/page.tsx` (done) | `features/users` (done) | 2a (u_002) | `users.get`, `users.setStatus`, `users.delete` | users |
| `/exercises` | `exercises/page.tsx` (done) | `features/exercises` (done) | 3 | `exercises.list`, `lookups` | exercises |
| `/exercises/new` | `exercises/new/page.tsx` (done) | `features/exercises` (done) | 3a | `exercises.create` | exercises (create) |
| `/exercises/[id]` | `exercises/[id]/page.tsx` (done) | `features/exercises` (done) | 3b (flat_bench_press) | `exercises.get/update/publish/unpublish/delete/usage` | exercises |
| `/muscles` | `muscles/page.tsx` (done) | `features/muscles` (done) | 4, 4b (new group dialog) | `muscles.list`, `muscles.groups`, `muscles.createGroup` | muscles |
| `/muscles/[id]` | `muscles/[id]/page.tsx` (done) | `features/muscles` (done) | 4a (deltoid_lateral) | `muscles.get/update` | muscles |
| `/mapping` | `mapping/page.tsx` (done) | `features/mapping` (done) | 5 | `exercises.list` | mapping |
| `/mapping/[exerciseId]` | `mapping/[exerciseId]/page.tsx` (done) | `features/mapping` (done) | 5 (editor + 3D preview) | `mapping.get/save`, `<AnatomyPreview>` | mapping |
| `/anatomy` | `anatomy/page.tsx` (done) | `features/anatomy` (done) | 6 (versions + GLB upload) | `anatomy.models/uploadGlb/publish/rollback/deleteDraft/acceptLoss/diff` | anatomy |
| `/anatomy/manifest` | `anatomy/manifest/page.tsx` (done) | `features/anatomy` (done) | 6a | `anatomy.manifest` | anatomy |
| `/anatomy/mesh-mapping` | `anatomy/mesh-mapping/page.tsx` (done) | `features/anatomy` (done) | 6b | `anatomy.saveMeshMapping`, `<AnatomyPreview meshes>` | anatomy (edit) |
| `/media` | `media/page.tsx` (done) | `features/media` (done) | 7 | `media.list` | media |
| `/media/[id]` | `media/[id]/page.tsx` (done) | `features/media` (done) | 7a (flat_bench_press) | `media.get/upload/remove` | media |
| `/programs` | `programs/page.tsx` (done) | `features/programs` (done) | 8 | `programs.list` | programs |
| `/programs/new` | `programs/new/page.tsx` (done) | `features/programs` (done) | 8a (new) | `programs.create` | programs (create) |
| `/programs/[id]` | `programs/[id]/page.tsx` (done) | `features/programs` (done) | 8a (full_body_3day) | `programs.get/update/publish` | programs |
| `/nutrition` | `nutrition/page.tsx` (done) | `features/nutrition` (done) | 9 | `foods.list` | nutrition |
| `/nutrition/new` | `nutrition/new/page.tsx` (done) | `features/nutrition` (done) | 9b | `foods.create` | nutrition (create) |
| `/nutrition/[id]` | `nutrition/[id]/page.tsx` (done) | `features/nutrition` (done) | 9a (paneer) | `foods.get/update/delete` | nutrition |
| `/featured` | `featured/page.tsx` (done) | `features/featured` (done) | 10, 10a (schedule dialog) | `featured.list/create/update/remove/restore` | featured |
| `/reports` | `reports/page.tsx` (done) | `features/reports` (done) | 11 | `reports.list` | reports |
| `/reports/[id]` | `reports/[id]/page.tsx` (done) | `features/reports` (done) | 11a (r_001) | `reports.get/setStatus/saveNote` | reports |
| `/subscriptions` | `subscriptions/page.tsx` (done) | `features/subscriptions` (done) | 12 | `subscriptions.get` | subscriptions |
| `/config` | `config/page.tsx` (done) | `features/config` (done) | 13 | `config.get/set` | config |
| `/` | `src/app/page.tsx` | | | redirects to `/dashboard` | |
| any other | `src/app/not-found.tsx` | | | | |
| no access | (in place, any area URL) | `features/auth/components/AccessDenied` | "No access" | | the shell checks `view` |

Data for every API lives in `src/data/*.json`, synced from `fitzone-design/data/` (`npm run sync`). Copy for every
screen is in `copy_admin.json` under the area's key (`users.*`, `exercises.*` …). A screen that needs a new string
asks the content-curator to add it to `fitzone-design/data/copy_admin.json`, then runs `npm run sync`; there is no
local pending-copy file any more.

## How to build a feature (rules for phase 2)

1. **Page stays a Server Component.** `page.tsx` exports `metadata` and renders one client component from the feature
   folder (`features/<area>/components/<Area>Screen.tsx`). `"use client"` only on the interactive leaves.
2. **Data**: `useQuery(key, (api, signal) => api.<ns>.<method>(…, { signal }))` wrapped in `<LoadState q area shape>`
   (skeleton, slow line after 10 s, offline / server error with Retry). Keys include ids (`exercise:${id}`). Saves
   re-read on-screen queries automatically (`changes.ts`). Never call `fetch` directly.
3. **Actions**: `const act = useAction('ex-save')`; `act.run((signal) => api…, { kind: 'save' | 'action' | 'upload',
   label })`; spread `act.buttonProps` on the button and render `act.statusSlot`. Offline/server errors become one
   error toast (no Retry); validation (`error.fields`, render with `fieldTexts`) and conflicts (`error.msg`, render
   with `msgText`) come back to you to show inline or in a dialog.
4. **Forms**: `TextField` / `SelectField` / `TextAreaField` / `CheckboxGroup` / `RadioGroup` (inline `.field-err`,
   aria wired), `ErrorSummary` for long forms, `useInvalidToast()` after a failed submit, `SaveBar` at the foot,
   `useUnsavedChanges(dirty)` so leaving asks "Discard changes?". Read-only roles get `ReadOnlyField`, not disabled
   inputs.
5. **RBAC**: wrap actions in `<Can area action>`: a role that can't act doesn't see the button (hidden, never
   disabled). View-only roles see `<NoCreateNote area>` where Add would be. The shell already blocks areas without
   `view`. The API re-checks every call; don't rely on hiding.
6. **One accent action per view**: `variant="primary"` once per screen (the page header or the Save bar). Destructive
   = `variant="danger"` (tinted outline, never a red fill) inside `ConfirmDialog danger`.
7. **Toasts**: `useToast().show(text, type, { key })`. Success/info/warning/error only; never a Retry button; Undo only
   on exercise "Move to draft" and featured "Remove" (as in the prototype).
8. **Lists**: `DataTable` (sortable columns, `aria-sort`, pagination, `pageSize` 25), `SearchField` + `useDebounced`,
   `FilterChips`; announce result counts with `useAnnounce()` (`common.results_announce`). Index data by id once with
   `useMemo(() => new Map(...))`; never `.find` inside a row render.
9. **Mesh IDs**: the mesh-ID mapping UI must offer mesh names **only from that version's manifest**
   (`api.anatomy.manifest`), as a pick list / chips: never a free-text input. Validate with
   `validateMeshMapping` before saving; the API rejects names not in the manifest or used twice
   (tests/api.test.ts). Show unknown names reported by `<AnatomyPreview onUnknownMeshes>`.
10. **Uploads** (GLB, images, video): `UploadField` (progress bar with %, Cancel, "Still working" after 10 s,
    validation error under the control, "Use test file" in the demo). Version lists show current / draft / previous
    with who and when; GLB uploads create a draft version, publish and rollback are separate confirmed actions.
11. **3D**: `<AnatomyPreview model highlight|meshes caption onPick onMeshes>` from `src/shared/anatomy`. It lazy-loads
    three.js on the client (`next/dynamic`, `ssr: false`) and disposes the renderer on unmount.
12. **Sample data**: records from `admin_demo.json` (users, analytics, reports, subscribers, audit log) carry
    `<SampleTag />`; placeholders carry `<PlaceholderTag />`.
13. **Tests**: add `tests/<area>.test.tsx` (states, RBAC visibility, the happy path, one failure path). `npm test`
    must stay green; copy keys used with `t('…')` are checked automatically.

## Replacing the mock with FastAPI

- `src/shared/lib/api/types.ts` (`AdminApi`) is the contract. Write `src/shared/lib/api/http/client.ts` implementing
  it with `fetch` against the FastAPI admin endpoints: map HTTP status to `ApiError` kinds (network failure ->
  `offline`, 5xx -> `server`, 401 -> `unauthenticated`, 403 -> `forbidden`, 404 -> `not_found`, 409 -> `conflict`,
  422 -> `validation` with `fields` as `{ path: { key, params } }`), pass `signal`, and call `notifyChange()` after
  each successful mutation. Uploads use `XMLHttpRequest` (or fetch + streams) for `onProgress`.
- Select it in `src/shared/lib/api/index.ts` when `NEXT_PUBLIC_WORKOUTIQ_API=http`; add `connect-src` for the API
  origin in `next.config.ts` CSP. `IS_DEMO` turns off Review tools and the demo sign-in note.
- Sessions: an httpOnly cookie set by the backend; `auth.session()` then reads a `/me` result cached in memory.
  RBAC stays server-side (the same matrix); the UI keeps hiding what the role can't do.
- A 401 needs no screen code: every call goes through the wrapper in `src/shared/lib/api/index.ts`, which turns any
  `unauthenticated` (read or action, not Sign in itself) into `endSession()` (`lib/api/sessionEnd.ts`): the session
  and query cache are cleared, the shell goes to `/sign-in?next=<path+query>` and Sign in says "Your session ended".
  `auth.verify()` maps to `GET /me` and runs once per signed-in user on load (a stored role is never trusted).

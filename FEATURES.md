# workoutIQ admin: features map (phase 2 work list)

Phase 1 built the foundation: shared UI, shell, RBAC, copy, the API layer, 3D preview, tests. Every route below exists and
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
| `/muscles` | `muscles/page.tsx` (done) | `features/muscles` (done) | 4, 4b (new group dialog) | `muscles.list`, `muscles.groups`, `muscles.createGroup`, `muscles.summary` | muscles |
| `/muscles/[id]` | `muscles/[id]/page.tsx` (done) | `features/muscles` (done) | 4a (deltoid_lateral; user mockup 2026-12-26) | `muscles.get/update`, `muscles.groups`, `muscles.summary` (Muscle overview), `<AnatomyPreview highlight>` | muscles |
| `/mapping` | `mapping/page.tsx` (done) | `features/mapping` (done) | 5 | `exercises.list` (picker), `exercises.get` | mapping |
| `/mapping/[exerciseId]` | `mapping/[exerciseId]/page.tsx` (done) | `features/mapping` (done) | 5 (editor + 3D preview) | `mapping.get/save`, `<AnatomyPreview>` | mapping |
| `/anatomy` | `anatomy/page.tsx` (done) | `features/anatomy` (done) | 6b (muscle -> meshes, read only; D-22) | `muscles.list` (paged), `muscles.get` (selected), `shared/anatomy/body.ts`, `<AnatomyPreview meshes>` | anatomy |
| `/anatomy/manifest` | `anatomy/manifest/page.tsx` (done) | `features/anatomy` (done) | 6a (read only; D-22) | `shared/anatomy/body.ts` (no API call) | anatomy |
| `/media` | `media/page.tsx` (done) | `features/media` (done) | 7 | `media.list` | media |
| `/media/[id]` | `media/[id]/page.tsx` (done) | `features/media` (done) | 7a (flat_bench_press) | `media.get/upload/remove` | media |
| `/programs` | `programs/page.tsx` (done) | `features/programs` (done) | 8 | `programs.list` | programs |
| `/programs/new` | `programs/new/page.tsx` (done) | `features/programs` (done) | 8a (new) | `programs.create` | programs (create) |
| `/programs/[id]` | `programs/[id]/page.tsx` (done) | `features/programs` (done) | 8a (full_body_3day) | `programs.get/update/publish` | programs |
| `/nutrition` | `nutrition/page.tsx` (done) | `features/nutrition` (done) | 9 | `foods.list` | nutrition |
| `/nutrition/new` | `nutrition/new/page.tsx` (done) | `features/nutrition` (done) | 9b | `foods.create` | nutrition (create) |
| `/nutrition/[id]` | `nutrition/[id]/page.tsx` (done) | `features/nutrition` (done) | 9a (paneer) | `foods.get/update/delete` | nutrition |
| `/featured` | `featured/page.tsx` (done) | `features/featured` (done) | 10, 10a (schedule dialog) | `featured.list/create/update/remove/restore`, item pickers (`programs/exercises/foods.list`) | featured |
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
8. **Lists**: every backend list is searched, filtered, sorted and paged by the server (user 2026-12-25; API.md §19
   "Lists"). `usePages(name, load, filters, { search, initialSort })` (`shared/hooks/usePages.ts`) asks for 25 rows a
   page, debounces the search, keeps the cursors seen for Previous, restarts at page 1 when filters / search / sort
   change or the server refuses a cursor, and keeps the page on screen while the next loads. Render it as
   `<LoadState q={list.query}>` → `<DataTable server={{ sort, onSort: sortBy, busy }}>` (columns with `sortable: true`
   are exactly the server's sort keys) + `<Pager pager={list.pager} />` ("1–25 of 132", the range read out, and a
   rows-per-page picker 15 / 25 / 50 / 100 that restarts at page 1). Offset lists (exercises, muscles, media, programs,
   foods, featured, 3D meshes) pass `numbered: true` and get numbered pages opened with `page=`; keyset lists (users,
   audit, reports, subscriptions) show only ‹ › with "Page X of Y" (user reference 2026-12-25). Selected rows get
   `<BulkBar label countText count onClear>{actions}</BulkBar>` above the table (`shared/ui/BulkBar.tsx`; shown only
   while rows are selected; `focusSelection(el)` when a run empties the selection). All of it inside `<TablePanel toolbar={search + filters + Clear filters}>` (one card, as the GCC lists: the
   filter labels move into their controls but stay their labels). An empty value in a cell is `<NoValue />` (a muted
   "—", read "None"). Nothing loads a whole backend list: a picker is `<SearchPicker name search optionKey optionLabel onPick>`
   (`shared/ui/SearchPicker.tsx`: combobox, 300 ms debounce, 25 matches from the list's `q`, "keep typing" when there
   are more; a stale search is cancelled), and a unique-name or overlap rule is the server's 409. Muscle names for
   saved ids and the muscle ids a picker may add come from the 3D body's manifest (`shared/anatomy/body.ts`
   `BODY_NAMES`, `muscleName`). Client-mode `DataTable` (`sortValue`, `pageSize`) is only for bounded local data (the manifest,
   the groups card). Index data by id once with `useMemo(() => new Map(...))`; never `.find` inside a row render.
9. **Mesh IDs** (D-22, 2026-12-12): the 3D body ships with the apps, so the admin shows its mesh names read only,
   from the bundled manifest (`shared/anatomy/body.ts`, `meshesOf(muscleId)`). Nothing in the admin types, uploads
   or saves a mesh name.
10. **Uploads** (images, video): `UploadField` (progress bar with %, Cancel, "Still working" after 10 s,
    validation error under the control). The file is checked against
    `lookups.uploadLimits` before it is sent (the server checks again). The slot's version list shows current and
    earlier versions with who and when.
    **CSV imports**: `<ImportDialog>` (`shared/ui/ImportDialog.tsx`) runs pick → preview → Apply with the area's
    endpoints and wording passed in (Exercises: `features/exercises/components/ImportExport.tsx`); the template is the
    server's file. Its pieces are shared too: `FileDropZone` (one file, drop or choose, chip with remove, announced),
    `Disclosure` (native details), `Checklist`, `NoteBox`, and `Dialog icon` (icon tile + title + lead).
11. **3D**: `<AnatomyPreview model highlight|meshes caption onPick onMeshes>` from `src/shared/anatomy`. It lazy-loads
    three.js on the client (`next/dynamic`, `ssr: false`) and disposes the renderer on unmount.
12. **Data**: every record comes from the backend through `getApi()`; nothing is bundled but UI copy, the 3D body's
    manifest and the RBAC matrix (`npm run sync`). There is no demo or mock mode. When the server says the numbers
    are sample data (`DashboardData.sample`, `SubscriptionsData.sample`; the real API sends `false`) the screen
    carries `<SampleTag />`; placeholders carry `<PlaceholderTag />`. A screen that needs data the backend has no
    endpoint for shows its empty / unavailable state, never invented data.
13. **Paged lists**: see 8; every list answers `{items, next_cursor, total}` and the fake backend (`listOf` in
    `tests/fake-api/core.ts`) answers like the server, 422s included.
14. **Tests**: add `tests/<area>.test.tsx` (states, RBAC visibility, the happy path, one failure path). `npm test`
    must stay green; copy keys used with `t('…')` are checked automatically. Component tests run against the
    test-only fake backend in `tests/fake-api/` (installed per test by `tests/setup.ts`; seeded from
    `../fitzone-design/data/`; `setMode()` simulates Slow / Offline / Server error). The app has no fake.

## The FastAPI backend

The admin always talks to the backend (configuration in `.env.example`). The design and why:
- **Paths**: every backend path is in `src/shared/lib/api/endpoints.ts` (`ENDPOINTS`), nowhere else;
  `tests/endpoints.test.ts` checks each against `../workoutiq-backend/docs/openapi.json`. Calls per resource are in
  `src/shared/lib/api/http/api.ts`, all through the one client `http/client.ts` (JSON, timeout, the one error mapper:
  `ApiError` with kind, copy, bracketed field paths, `details`, `code`, `requestId`; a 409 says why from
  `conflict.<details.reason>`).
- **Sign-in**: NextAuth v4 (Credentials provider, JWT sessions) in `src/server/auth.ts` signs in against
  `POST /auth/admin/login`. The backend's access and refresh tokens live only inside NextAuth's encrypted httpOnly
  session cookie; the browser keeps the staff member's name and role (for `can()`), never a token.
- **Calls**: the browser calls the admin's own `/api/v1/...`; `src/app/api/v1/[...path]/route.ts`
  (`src/server/apiProxy.ts`) forwards only `/admin/*` and `/me` to `WORKOUTIQ_API_URL` with `Authorization: Bearer`.
  Writes must carry this admin's `Origin` (CSRF). A token about to expire, or a 401, refreshes once (concurrent calls
  share one refresh, so the backend's rotation and reuse detection keep working) and the new pair is written back
  into the session cookie. Same origin, so the backend needs no CORS entry and no cross-site cookies.
- **Pages**: `src/proxy.ts` (Next 16's middleware) sends a page without a NextAuth session, or with one past the
  12-hour limit, to `/sign-in?next=` (`&ended=` makes Sign in say why and end that session). There is no idle
  sign-out (removed by the user 2026-12-25).
- **Sign-out**: NextAuth's `signOut` event calls `POST /auth/logout`.
- **Videos** go straight from the browser to storage (presigned PUT), so `WORKOUTIQ_STORAGE_ORIGIN` is in the CSP.
- A 401 needs no screen code: every call goes through the wrapper in `src/shared/lib/api/index.ts`, which turns any
  `unauthenticated` (read or action, not Sign in itself) into `endSession()` (`lib/api/sessionEnd.ts`): the session
  and query cache are cleared, the shell goes to `/sign-in?next=<path+query>` and Sign in says "Your session ended".
  `auth.verify()` maps to `GET /me` and runs once per signed-in user on load (a stored role is never trusted).

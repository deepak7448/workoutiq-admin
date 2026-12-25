@AGENTS.md

# workoutIQ admin web (Next.js 16 + React 19 + TypeScript)

Staff app for spec §21 (+ §2 "Web administration"). Design source of truth: `../fitzone-design/fitzone-admin-v1.html`
(look B, dark). Route map and phase-2 rules: `FEATURES.md`.

## Commands (run all before reporting; paste real output)
```
npm install
npm run sync -- --check   # copy + manifest JSON, roles matrix, tokens.css, the anatomy3d port and the brand icons match ../fitzone-design
npm run lint              # eslint (zero errors; warnings explained)
npm run typecheck         # tsc --noEmit, strict
npm test                  # vitest
npm run build             # next build (+ postbuild: copies .next/static into .next/standalone)
npm start                 # node .next/standalone/server.js (PORT=3000 by default; not `next start`)
npm run size              # first-load JS per route (Turbopack's build output doesn't print sizes)
npm audit --omit=dev      # must report 0 vulnerabilities
```
`npm run sync` (without `--check`) copies the canonical sources in. Never edit `src/data/`, `src/app/tokens.css`,
`src/shared/anatomy/anatomy3d.js`, `src/shared/ui/icons.generated.ts`, `src/shared/ui/brand.generated.ts` or the brand
icons by hand. Brand icons come from `../fitzone-design/brand/` (see its README) and must sit where Next's metadata file
conventions look: `src/app/icon.svg`, `src/app/favicon.ico`, `src/app/apple-icon.png`, plus `public/icon-192.png` and
`public/icon-512.png` for `src/app/manifest.ts`. The postbuild step fails if an icon route or `<head>` tag is missing.
In the UI the mark is `shared/ui/LogoMark` (single colour `currentColor`, aria-hidden next to the wordmark).

## Structure
- `src/app/` routes only: Server Component pages that export `metadata` and render one feature component. Segment
  files: `(admin)/layout.tsx` (signed-in shell), `(admin)/loading.tsx`, `(admin)/error.tsx`, `not-found.tsx`.
- `src/features/<area>/{components,lib}` one folder per admin area (see FEATURES.md). Features import from `shared`,
  never from each other (except `features/auth` for `useSession`, `Can`, `useCan`).
- `src/shared/ui` the only place controls and styles live (`ui/styles/*.css`, imported in order by `app/layout.tsx`). `src/shared/layout` shell. `src/shared/lib`
  pure helpers, RBAC, the API (`lib/api`), domain rules (`lib/domain`). `src/shared/store` app-wide client state
  (toasts, announcements, unsaved-changes guard). `src/shared/hooks`, `src/shared/storage`, `src/shared/types`,
  `src/shared/copy` (`t()`), `src/shared/anatomy` (3D).

## Engineering standards (apply to every change)
**Next.js**
- Server Components by default; `"use client"` only on interactive leaves (forms, stateful tables, toasts, 3D).
- Heavy client code is split: three.js / `AnatomyPreview` and other heavy widgets via `next/dynamic` with
  `ssr: false`; the API client loads on first call (`getApi()` is a lazy proxy).
- No bundled records: every record comes from the backend. `src/data/` holds only UI copy, the 3D body manifest and
  the RBAC matrix (`npm run sync`). No mock mode in the app; tests use the fake backend in `tests/fake-api/`.
- `next/font/local` only (Open Sans is bundled in `src/fonts/`); no external requests of any kind (CSP is self-only).
- Every route exports `metadata` (title from copy).
- Keep shared first-load JS lean. Run `npm run size` after a build and report before/after when you
  add dependencies or optimise. Baseline (phase 1): ~238 kB gzip per admin route, of which ~169 kB is the shared
  React/Next runtime.

**Performance**
- No O(n²) in render paths: index data by id once (`useMemo(() => new Map(...), [rows])`), memoise derived lists on
  their inputs, never `.find` inside a row render.
- Backend lists page, search, filter and sort on the server (`usePages` + `DataTable server` + `Pager`, 25 rows a
  page; FEATURES.md rule 8); bounded local data may page in `DataTable` (pageSize 25). Search is debounced.
- Async work is cancellable: pass the `signal` you get from `useQuery` / `useAction`; ignore stale results.
- Dispose what you create: three.js viewers (`dispose()`), listeners, timers, object URLs.

**Code quality**
- TypeScript strict; no `any` (lint error); no unused imports/exports; small pure helpers; files ≲400 lines
  (lint warning; data/generated excluded).
- Feature folders + `shared/ui` only: no one-off controls or inline styles; if nothing fits, add one shared
  component (with a test) and reuse it.
- All UI text through `t('area.key')` from `copy_admin.json`. There is no local copy overlay: a new string goes
  straight to the content-curator for `../fitzone-design/data/copy_admin.json`, then `npm run sync` (a test fails on
  any `t()` key missing there and on any JSON under `src/` outside `src/data/`). Phone-only `copy_app.json` and
  `data/i18n/` are not synced (the admin is English-only).
- The typed `AdminApi` is the only way to data. Errors are `ApiError` kinds; messages are copy keys (`Msg`).

**Security and privacy**
- Treat localStorage/sessionStorage, URL params, form input and uploaded files as untrusted: validate shape and
  ranges at the boundary and fall back safely (see `sessionStore.ts`, `server/env.ts`,
  `safeNext`). Redirects only to same-origin admin paths (`safeNext`).
- No `dangerouslySetInnerHTML` (lint error), no `eval`, no `console` (lint error: logs can carry personal data).
- CSP + security headers live in `next.config.ts`; never weaken them for convenience. `script-src` keeps
  `'unsafe-inline'` because Next inlines the RSC payload (strict `'self'` + SRI was tried: the app doesn't hydrate;
  nonces need all pages dynamic). The reasoning is in `next.config.ts`; revisit at deployment.
- No secrets in code; `.env.example` only (placeholders); real values in the git-ignored `.env.local`. Server-only
  values never use the `NEXT_PUBLIC_` prefix.
- Backend (FEATURES.md): backend tokens stay server-side in NextAuth's encrypted cookie; the browser calls the
  same-origin `/api/v1` forwarder. Every backend path is in `src/shared/lib/api/endpoints.ts` and nowhere else.
- RBAC mirrors the backend matrix (`admin_demo.json roles.matrix`, synced as `src/data/roles_matrix.json`): hide what a role can't do, and rely on the API
  to enforce it.

**Product rules** (root CLAUDE.md non-negotiables)
- No dummy buttons, no fake progress, no invented media; placeholders and sample data are labelled.
- Tokens: `src/app/tokens.css` is a byte-identical copy of `tokens-v1.css`; no hex colour anywhere else (tested).
- Mesh names come only from the bundled manifest (read only, D-22), never free text. Uploads show progress,
  validation errors and versions.
- Never commit or push unless the user asks in that message.

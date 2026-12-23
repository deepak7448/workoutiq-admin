# workoutIQ Admin

Admin web application for **workoutIQ**, built with Next.js 16, React 19, TypeScript, Three.js, and `lucide-react`.
Every record it shows comes from the workoutIQ FastAPI backend (there is no demo or mock mode): staff sign in with
NextAuth, and the browser calls the admin's own `/api/v1`, which forwards to the backend.

## Getting Started

```bash
cd workoutiq-admin
npm install
cp .env.example .env.local   # then fill in WORKOUTIQ_API_URL, NEXTAUTH_SECRET, NEXTAUTH_URL
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production bundle and standalone output |
| `npm run start` | Run the standalone production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm test` | Run the Vitest test suite |
| `npm run sync` | Sync shared design tokens, UI copy, the 3D body manifest, the RBAC matrix and `anatomy3d.js` |
| `npm run size` | Report bundle sizes |

## Project Structure

- `src/app/` — App Router entry points, global styles (`globals.css`, `tokens.css`), `layout.tsx`, and `/sign-in`
- `src/features/` — Feature modules: `anatomy`, `auth`, `config`, `dashboard`, `exercises`, `featured`, `mapping`, `media`, `muscles`, `nutrition`, `programs`, `reports`, `subscriptions`, `users`
- `src/shared/` — Shared UI components (`src/shared/ui/`), app shell & navigation (`src/shared/layout/`), stores, hooks, copy helpers, and the API client (`src/shared/lib/api/`)
- `src/data/` — Synced copy files, the 3D body manifest and the RBAC matrix (no records)
- `tests/` — Vitest + Testing Library unit and UI tests; `tests/fake-api/` is a test-only fake of the backend

# workoutIQ Admin

Admin web application for **workoutIQ**, built with Next.js 16, React 19, TypeScript, Three.js, and `lucide-react`.

## Getting Started

```bash
cd workoutiq-admin
npm install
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
| `npm run sync` | Sync shared design tokens, data, and `anatomy3d.js` |
| `npm run size` | Report bundle sizes |

## Project Structure

- `src/app/` — App Router entry points, global styles (`globals.css`, `tokens.css`), `layout.tsx`, and `/sign-in`
- `src/features/` — Feature modules: `anatomy`, `auth`, `config`, `dashboard`, `exercises`, `featured`, `mapping`, `media`, `muscles`, `nutrition`, `programs`, `reports`, `subscriptions`, `users`
- `src/shared/` — Shared UI components (`src/shared/ui/`), app shell & navigation (`src/shared/layout/`), stores, hooks, copy helpers, and mock API client
- `src/data/` — Bundled demo JSON data and copy files
- `tests/` — Vitest + Testing Library unit and UI tests

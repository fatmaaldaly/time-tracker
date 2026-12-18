# Dashboard: admin and manager web app

React (Vite) app where managers and admins review, correct and approve time entries, plan shifts and
export reports.

## Setup

```bash
# from the repo root
npm install

cd dashboard
cp .env.example .env      # API URL, plus the Supabase URL and anon key from `npx supabase status -o env`
npm run dev               # http://localhost:5173
```

The API (`backend/`) must be running, and its `CORS_ORIGINS` must include the dashboard's address.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Vitest unit tests |

Everything in `.env` is bundled into the browser app, so it holds only public values. Never put the
service-role key here.

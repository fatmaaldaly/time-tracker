# Backend: Fastify API

REST API for the mobile app and the dashboard. Every route validates its input with Zod, and every error
has the shape `{ statusCode, error, message }`.

## Setup

```bash
# from the repo root
npm install
npx supabase start                  # local Supabase in Docker
npx supabase status -o env          # API_URL, ANON_KEY, SERVICE_ROLE_KEY

cd backend
cp .env.example .env                # paste the values from the step above
npm run dev                         # http://localhost:3000, restarts on change
```

`GET /health` answers `{ "status": "ok", "serverNow": "…" }`.

The API runs its TypeScript directly on Node (type stripping), so there is no build step. Node 22.18+ is
required. Node versions before 24.3 print an "experimental" warning for this, which can be ignored.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start with `.env` and restart on file changes |
| `npm start` | Start without watching |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Vitest unit tests (no database needed) |
| `npm run seed` | Create the test accounts and the demo data (see [supabase/README.md](../supabase/README.md#demo-data)) |
| `npm run db:types` | Regenerate `src/types/database.ts` from the local database after a migration |

## Environment

All settings are checked at startup by [`src/config/env.ts`](src/config/env.ts), and the API refuses to start
if one is missing or invalid. See [`.env.example`](.env.example) for each value.

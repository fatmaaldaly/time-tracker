# Dashboard: admin and manager web app

React (Vite) app where managers and admins see who is working, review, correct and approve time
entries, plan shifts and export reports. Tailwind CSS 4 with shadcn/ui, TanStack Query and Table,
Recharts, react-hook-form with the shared Zod schemas.

## Setup

```bash
# from the repo root
npm install

cd dashboard
cp .env.example .env      # API URL, plus the Supabase URL and anon key from `npx supabase status -o env`
npm run dev               # http://localhost:5173
```

The API (`backend/`) must be running, and its `CORS_ORIGINS` must include the dashboard's address
(`http://localhost:5173` in `backend/.env.example`). Sign in with the admin or manager test account from
the root README. Employee accounts are refused: they use the mobile app.

## Pages

| Page | What it shows |
|---|---|
| Sign in | Email and password (Supabase Auth). Only managers and admins get in. |
| Overview | Clocked in now, hours and overtime this week, late arrivals today, entries waiting for approval. *Today on the floor*: each person's planned shift against their actual clock-ins and breaks, updated live (see below). Hours per day this week, and the latest entries to approve. |
| Time entries | Every entry with filters for employee, status and dates (kept in the URL). Correct the times with a required note, or approve a finished entry. Late clock-ins and unmet break rules are flagged. |
| Shifts | Weekly planner: employees by Sunday to Saturday. Add a shift from an empty day, click a shift to edit, cancel or restore it. Planned hours against each weekly target. |
| Reports | Hours per day, week or month for everyone or one employee: planned, worked, breaks, overtime (daily and weekly), late arrivals and missed shifts, with totals and a chart. Export CSV downloads the same report; the API also keeps a copy in the `exports` bucket. |

Every page has loading skeletons, an error state with a retry, and an empty state. Every action shows a
toast. The layout works on desktop and tablet; the sidebar folds to icons on narrower screens.

The theme button in the top bar switches between light, dark and the computer's setting. The choice is
saved in the browser and applied before the page first draws, so dark mode never flashes white.

Colours keep one meaning across the dashboard and the app: green for working or approved, amber for breaks,
crimson for late or missed, blue for overtime, grey for pending.

## How it works

- **Sign-in.** supabase-js signs in and keeps the session (it refreshes the access token). The dashboard
  then loads `GET /auth/me` and signs out anyone who is not a manager or admin. Every API call sends the
  current access token; a 401 signs the user out with a message.
- **Live updates.** The signed-in app listens for changes to time entries and breaks through Supabase
  Realtime (migration `…_realtime.sql`). A change is only a signal: the entries, KPIs and reports are reloaded
  through the API, so the role check still applies. The floor board shows **Live**, or *Reconnecting*
  while the connection is down; then it refreshes every minute and catches up once it's back.
- **The API does the work.** All data comes from the Fastify API, which checks the role and runs each query
  as the signed-in user, so database row-level security applies too. Worked time, overtime, lateness and
  break warnings arrive computed; the dashboard only formats them.
- **Cairo time everywhere.** Times are shown and typed in Africa/Cairo time, whatever the browser's time
  zone. Forms turn Cairo dates and times into instants with the shared `zonedTimeToUtc`. A shift whose end
  is at or before its start ends the next day.
- **Shared contracts.** Forms validate with the same Zod schemas as the API (`@time-tracker/shared`), and
  every response is parsed with its schema before a page uses it.

```
src/
  pages/          login, overview, entries, shifts, reports (each loaded on first visit)
  components/     app shell, floor board, hours chart, dialogs, states; ui/ holds the shadcn/ui components
  hooks/          TanStack Query hooks for each API call, and a ticking clock
  lib/            API client, formatting, floor board rows, form schemas, report helpers (pure, unit-tested)
  providers/      auth (session, role check, sign in and out, authenticated requests), theme, live updates
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Vitest unit tests (`src/**/*.test.ts`) |

Everything in `.env` is bundled into the browser app, so it holds only public values. Never put the
service-role key here.

Add shadcn/ui components with `npx shadcn@latest add <name>`. The generated files import `cn` from
`@/lib/utils`; check that the CLI did not rewrite it to a package import.

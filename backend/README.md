# Backend: Fastify API

REST API for the mobile app and the dashboard. Every route validates its input with Zod, and every error
has the shape `{ statusCode, error, message }`. Request and response schemas live in
[`packages/shared`](../packages/shared/src/index.ts), so the apps use exactly the same types.

## Setup

```bash
# from the repo root
npm install
npx supabase start                  # local Supabase in Docker
npx supabase status -o env          # API_URL, ANON_KEY, SERVICE_ROLE_KEY

cd backend
cp .env.example .env                # paste the values from the step above
npm run seed                        # test accounts and demo data
npm run dev                         # http://localhost:3000, restarts on change
```

The API runs its TypeScript directly on Node (type stripping), so there is no build step. Node 22.18+ is
required. Node versions before 24.3 print an "experimental" warning for this, which can be ignored.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start with `.env` and restart on file changes |
| `npm start` | Start without watching |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Unit tests: business rules, reports, auth and validation (no database needed) |
| `npm run test:integration` | The full clock-in → break → clock-out → correct → approve → report flow against the local stack |
| `npm run seed` | Create the test accounts and the demo data (see [supabase/README.md](../supabase/README.md#demo-data)) |
| `npm run db:types` | Regenerate `src/types/database.ts` from the local database after a migration |

The integration tests need the local stack running and seeded. They register a throwaway employee and
delete it afterwards, so the demo data stays as it is.

## Routes

All routes except `/health` and the first three auth routes need `Authorization: Bearer <access token>`.
"Manager" routes are for managers and admins.

| Method | Route | Who | What it does |
|---|---|---|---|
| GET | `/health` | anyone | `{ status, serverNow }` |
| POST | `/auth/register` | anyone | Name, email, password; always creates an employee. Returns a session, or none if email confirmation is on |
| POST | `/auth/login` | anyone | Email and password → `{ session: { accessToken, expiresAt }, user }` |
| POST | `/auth/forgot-password` | anyone | Sends the Supabase reset email; answers the same whether the account exists or not |
| GET | `/auth/me` | signed in | Own profile, including role, weekly target and a signed avatar link |
| POST | `/profile/avatar` | signed in | Multipart image (JPEG, PNG or WebP, up to 2 MB) into the private `avatars` bucket |
| GET | `/shifts/my` | signed in | Own shifts, `from`/`to` (Cairo days; default today + 14 days) |
| GET | `/shifts` | manager | Everyone's shifts for a `week` (any day of it) or `from`/`to`, optional `userId` |
| POST | `/shifts` | manager | Plan a shift; overlapping shifts for one person are refused (409) |
| PATCH | `/shifts/:id` | manager | Change times or location; `cancelled: true/false` cancels or restores |
| POST | `/time-entries/clock-in` | signed in | Opens an entry at the server time, linked to today's shift |
| POST | `/time-entries/clock-out` | signed in | Closes the open entry and any running break at the same instant |
| POST | `/time-entries/:id/breaks` | signed in | Starts a break on the open entry |
| PATCH | `/breaks/:id/end` | signed in | Ends the running break |
| GET | `/time-entries/current` | signed in | The Clock screen in one call: open entry, today's shift, break rules, server time |
| GET | `/time-entries/my` | signed in | Own entries, newest first: `page`, `pageSize`, `from`, `to` |
| GET | `/time-entries` | manager | All entries: `userId`, `from`, `to`, `status`, `open`, `page`, `pageSize` |
| PATCH | `/time-entries/:id` | manager | Correct `clockIn`/`clockOut` with a mandatory `note` → status `corrected` |
| PATCH | `/time-entries/:id/approve` | manager | Approve a finished entry → status `approved` |
| GET | `/reports/my` | signed in | Own hours per `day`, `week` or `month`, with overtime and late arrivals (the app's History screen) |
| GET | `/employees` | manager | Everyone with a profile, for filters and the shift planner |
| GET | `/reports/summary` | manager | Hours per `day`, `week` or `month` (`groupBy`) from `from` to `to`, optional `userId` |
| GET | `/reports/export` | manager | The same report as a CSV download; a copy is saved in the private `exports` bucket |

`/time-entries/current`, `/reports/my`, `/employees` and `/profile/avatar` are additions to the routes in
the spec: the Clock and History screens, the dashboard filters and the avatar upload need them.

Clock-in, clock-out, the break routes, correct and approve all answer `{ entry, serverNow }`. The app uses
`serverNow` to run its timers from the server's clock rather than the phone's.

### Error codes

| Status | When |
|---|---|
| 400 | The request doesn't match its schema; the message names the field |
| 401 | No token, an invalid or expired token, or wrong email/password |
| 403 | The route is for managers, or the action isn't allowed (e.g. approving your own entry) |
| 404 | Not found, or not visible to you |
| 409 | Already clocked in, not clocked in, a break already running, overlapping shifts or entries |
| 422 | Valid shape but not allowed by the rules (e.g. a correction that leaves a break outside the entry) |
| 429 | Too many requests (sign-in, sign-up, password reset, clock actions, exports) |

## Business rules

All in [`src/domain`](src/domain), as pure functions with unit tests. The constants are in
[`packages/shared/src/constants.ts`](../packages/shared/src/constants.ts).

- **Times come from the server.** The database sets every clock-in, clock-out and break time
  (`supabase/migrations/*_clock_functions.sql`); the API never accepts a time from the phone.
- **Worked time** = (clock-out − clock-in) − total break time. Open entries count up to now.
- **Break rule**: the rule with the highest `min_work_minutes` the worked time reaches applies (seeded:
  6 h → 30 min). If the breaks are shorter, the entry has `breakWarning: true` and `breakShortfallMinutes`.
  The warning is worked out when the entry is read, so changing a rule never rewrites history.
- **Late arrival**: clock-in more than `LATE_GRACE_MINUTES` (5) after the planned start. In reports, a shift
  counts as late once, by its first clock-in.
- **Daily overtime**: worked time beyond the day's planned shifts. A day without a shift has none.
- **Weekly overtime**: worked time beyond `weekly_target_hours`, always counted on whole weeks (Sunday to
  Saturday, `WEEK_STARTS_ON`). Unplanned work counts here. Grouped by month, a month adds up the weeks that start in it.
- **Missed shift**: a planned shift that has ended with no clock-in at all.
- **Reports** count days, weeks and months in Africa/Cairo, by the day of the clock-in.

## How access is checked

1. Fastify verifies the access token against Supabase's public signing keys (`jose`, ES256/RS256), or the
   legacy shared secret if `SUPABASE_JWT_SECRET` is set, and reads the `user_role` claim.
2. Manager routes check that claim before doing anything.
3. Every database call then runs **as the user**, with their token, so Postgres Row Level Security and the
   checks inside the clock functions apply too. The service-role key is used only for Auth admin calls and
   Storage, and it can't write time entries at all.

## Environment

All settings are checked at startup by [`src/config/env.ts`](src/config/env.ts), and the API refuses to start
if one is missing or invalid. See [`.env.example`](.env.example) for each value.

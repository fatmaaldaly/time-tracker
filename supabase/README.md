# Supabase: database, auth and storage

SQL migrations, access rules, storage buckets, database tests and demo data for the Time Tracker.

| File | Contents |
|---|---|
| `migrations/…01_schema.sql` | Tables: `profiles`, `break_rules` (with the 6 h → 30 min rule), `shifts`, `time_entries`, `breaks` |
| `migrations/…02_auth.sql` | Profile created on sign-up; access-token hook that adds the `user_role` claim; `is_manager_or_admin()` |
| `migrations/…03_rls.sql` | Row Level Security and column privileges |
| `migrations/…04_clock_functions.sql` | `clock_in()`, `clock_out()`, `start_break()`, `end_break()`, `correct_time_entry()`, `approve_time_entry()` |
| `migrations/…05_storage.sql` | Private `avatars` and `exports` buckets and their policies |
| `migrations/…06_correct_keeps_exact_times.sql` | `correct_time_entry()` keeps a time sent back unchanged (to the millisecond) exactly as stored, so a break that ended at clock-out still fits |
| `migrations/20261219…01_realtime.sql` | Publishes `time_entries` and `breaks` to Realtime for the dashboard's live board (RLS still decides who receives a change) |
| `tests/database.test.sql` | 46 pgTAP tests of the rules below |
| `seed.sql` | Demo data: 5 employees with 2 weeks of shifts and entries, run by `npm run seed` in `backend/` |
| `config.jsonc` | Local stack settings: ports 56320–56329, token hook on, automatic seeding off |

## Setup: local (Docker)

Requires Docker Desktop to be running.

```bash
# from the repo root
npx supabase start          # first run downloads the Docker images; applies the migrations
npx supabase status -o env  # prints API_URL, ANON_KEY, SERVICE_ROLE_KEY and DB_URL
```

Put those values in `backend/.env` (`ANON_KEY` → `SUPABASE_ANON_KEY`, `SERVICE_ROLE_KEY` →
`SUPABASE_SERVICE_ROLE_KEY`). `backend/.env.example` already has the local `SUPABASE_URL` and `DATABASE_URL`.
Then:

```bash
cd backend && npm run seed  # creates the test accounts and the demo data
```

| Service | Address |
|---|---|
| API (`SUPABASE_URL`) | http://127.0.0.1:56321 |
| Database | postgresql://postgres:postgres@127.0.0.1:56322/postgres |
| Studio | http://127.0.0.1:56323 |
| Mailpit (password reset emails) | http://127.0.0.1:56324 |

Other commands:

```bash
npx supabase test db        # run the database tests (rolled back, nothing is left behind)
npx supabase migration up   # apply migrations added since the stack was started
npx supabase db reset       # start from scratch: re-applies the migrations, then run `npm run seed` again
npx supabase stop           # stop the stack and keep the data
```

## Setup: hosted project

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push        # applies the migrations
```

Then in the Supabase dashboard go to **Authentication → Hooks**, add a
**Customize Access Token (JWT) Claims** hook, and choose `public.custom_access_token_hook`.
Without the hook, tokens carry no role and the API rejects every request.

Fill in `backend/.env` (`DATABASE_URL` is under **Project Settings → Database**) and run `npm run seed`.

## Test accounts

Created by `npm run seed`, with the passwords from `SEED_ADMIN_PASSWORD` / `SEED_EMPLOYEE_PASSWORD` in
`backend/.env`. With the defaults from `backend/.env.example`:

| Email | Name | Role | Password | Shift |
|---|---|---|---|---|
| admin@example.com | Nadia Kamal | admin | `LocalAdmin#2026` | |
| manager@example.com | Karim Mansour | manager | `LocalAdmin#2026` | |
| employee@example.com | Omar Farouk | employee | `LocalEmployee#2026` | 09:00–17:00, Nasr City HQ |
| mona@example.com | Mona Adel | employee | `LocalEmployee#2026` | 08:00–16:00, Maadi Branch |
| youssef@example.com | Youssef Samir | employee | `LocalEmployee#2026` | 10:00–18:00, New Cairo Branch, often late |
| salma@example.com | Salma Fathy | employee | `LocalEmployee#2026` | 09:00–15:00, Nasr City HQ, part-time |
| hassan@example.com | Hassan Ibrahim | employee | `LocalEmployee#2026` | 14:00–22:00, Zamalek Branch, often stays late |

## Demo data

`seed.sql` builds the data around today's date in Cairo, so it always looks current:

- Shifts from 14 days ago to 7 days ahead on working days (Sunday–Thursday), plus today on any day of the week,
  so the demo always has a shift. One of Omar's upcoming shifts is cancelled.
- A time entry with a break for every past shift, including late arrivals, overtime, breaks that are too
  short for the break rule, one absence (Mona), corrected entries with notes, and approvals for everything
  older than a week.
- Today: the other employees are clocked in if their shift has started (Youssef 17 minutes late). Omar is not,
  so the walkthrough can clock him in.

Re-running `npm run seed` replaces the shifts and entries of the demo accounts. The same date always gives
the same data.

## Design notes

**Roles.** Sign-up always creates an `employee` profile. The display name is the only sign-up field that
is trusted. The access-token hook copies the role into the `user_role` claim, which Fastify checks. RLS
checks the live `profiles` row through `is_manager_or_admin()`, so a demoted manager loses database access
at once instead of when their token expires.

**Times come from the database, never from the phone.** Employees can only *read* their time entries and
breaks. They are written only by the clock functions, which take the time from `clock_timestamp()` and the
user from `auth.uid()`. The anon key ships inside the apps, so without this rule anyone could send made-up
times straight to Supabase and skip the API. Even the service role can't write these tables directly.

**Invariants live in constraints**, so a double tap or two racing requests can't break them:

- At most one open entry per user, and one running break per entry (partial unique indexes).
- No overlapping entries for one person, no overlapping breaks in one entry, and no overlapping
  shifts for one person (exclusion constraints).
- Clock-out after clock-in, break end after break start, and entries of at most 24 hours.
- A correction always has a note (1–500 characters) and a time. Only finished entries can be reviewed.

**Clock-out** closes the open entry and any running break at the same instant, in one transaction.

**Clock-in** links the planned shift on the same Cairo day, or the shift whose window (from 3 hours before its
start until its end) contains the clock-in, which covers night shifts that cross midnight.
The closest planned start wins.

**Corrections and approvals** are done by managers and admins through `correct_time_entry()` (new times plus a
mandatory note: status `corrected`, needs approving again) and `approve_time_entry()` (status `approved`;
approving twice does nothing). Nobody can correct or approve their own entries. A correction can also close
an entry someone forgot to clock out of; breaks must fit inside the corrected times.

**Break rules** are stored, not hard-coded. The rule with the highest `min_work_minutes` that the worked time
reaches applies. The API derives the warning when it reads an entry, so changing a rule never rewrites history.

**Error codes** raised by the functions, which the API maps to HTTP statuses:
`TT401` not authenticated, `TT403` not allowed, `TT404` not found, `TT409` conflict, `TT422` invalid input.

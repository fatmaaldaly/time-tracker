# Time Tracker

Employees clock in and out, and take breaks, from their phones. Managers and admins check, correct and
approve the hours, plan shifts and export reports from a web dashboard.

| Part | Stack | What it does |
|---|---|---|
| [`mobile/`](mobile/README.md) | Expo SDK 58, React Native, TypeScript | Employee app: clock in/out, breaks, shifts, history, reminders |
| [`backend/`](backend/README.md) | Node.js, Fastify, TypeScript, Zod | REST API for both apps; all time rules live here |
| [`dashboard/`](dashboard/README.md) | React (Vite), TypeScript, Tailwind CSS | Admin and manager web app |
| [`supabase/`](supabase/README.md) | PostgreSQL, Supabase Auth, Storage and Realtime | Schema, Row Level Security, clock functions, demo data |
| [`packages/shared/`](packages/shared/src/index.ts) | TypeScript, Zod | Schemas, types and constants used by all three apps |

## Videos

- [Walkthrough (4–5 min)](https://drive.google.com/file/d/1L_KbKeXNyrbQAgmg6ym0lx5Bq42JBKAW/view?usp=sharing)
- [Strength showcase: Backend (2–3 min)](https://drive.google.com/file/d/1XMIcAhWjG_w-69vBPKLpItvLLgnOZDOU/view?usp=sharing)

## What it does

**Mobile app (employees).** A large clock-in/out button with a live timer, today's planned shift next to the
actual times, breaks with a running break timer and the break rule (30 min after 6 h) with a warning when it
isn't met. Upcoming shifts, and history per day or week with hours, overtime and a status badge (pending,
approved, corrected). Profile picture, sign-up and password reset.

**Dashboard (managers and admins).** Clocked in now, hours and overtime this week, late arrivals today. A
live board of today's planned shifts against actual clock-ins. Time entries with filters, corrections (with
a required note) and approval. A weekly shift planner. Reports per day, week or month with overtime and late
arrivals, as a chart, a table and a CSV export.

**Bonus features**

- **Live board:** the dashboard updates the moment someone clocks in, takes a break or clocks out (Supabase
  Realtime).
- **Reminders:** the phone reminds the employee 15 minutes before each shift and before a break is due.
  Turn them on in the app's Profile tab.
- **Dark and light theme** in both apps: follows the device, or pick one (dashboard top bar, app Profile tab).

Every screen and page has loading skeletons, an error state with a retry and an empty state.

## Run it locally

Requirements: Node.js 22.18+, Docker Desktop (running), and the Expo Go app on a phone on the same Wi-Fi as
the computer.

**1. Install and start Supabase**

```bash
npm install                       # every part at once (npm workspaces)
npx supabase start                # database, auth, storage and realtime in Docker (ports 56320–56329)
npx supabase status -o env        # prints ANON_KEY and SERVICE_ROLE_KEY for the next step
```

**2. Create the `.env` files**

```bash
cp backend/.env.example backend/.env
cp dashboard/.env.example dashboard/.env
cp mobile/.env.example mobile/.env
```

| File | Fill in |
|---|---|
| `backend/.env` | `SUPABASE_ANON_KEY` ← `ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` ← `SERVICE_ROLE_KEY` |
| `dashboard/.env` | `VITE_SUPABASE_ANON_KEY` ← `ANON_KEY` |
| `mobile/.env` | `EXPO_PUBLIC_API_URL=http://<your computer's LAN IP>:3000` (the phone can't reach `localhost`) |

Everything else in the examples already points at the local stack.

**3. Add the test accounts and demo data**

```bash
npm run seed -w @time-tracker/backend
```

The demo data is built around today's date, so run it again on the day you demo.

**4. Start the apps** (one terminal each)

```bash
npm run dev:backend               # API on http://localhost:3000
npm run dev:dashboard             # dashboard on http://localhost:5173
npm run dev:mobile                # scan the QR code with Expo Go
```

To use a hosted Supabase project instead of Docker, see [supabase/README.md](supabase/README.md#setup-hosted-project).

## Test accounts

Created by the seed script, with the default passwords from `backend/.env.example`:

| Role | Email | Password | Use it in |
|---|---|---|---|
| Admin | `admin@example.com` | `LocalAdmin#2026` | Dashboard |
| Manager | `manager@example.com` | `LocalAdmin#2026` | Dashboard |
| Employee | `employee@example.com` | `LocalEmployee#2026` | Mobile app |

`mona@`, `youssef@`, `salma@` and `hassan@example.com` are four more employees with the employee password.
The demo data covers two weeks of shifts and time entries, including late arrivals, overtime, short breaks
and corrections; see [supabase/README.md](supabase/README.md#demo-data).

## Checks

| Command | What it runs |
|---|---|
| `npm run typecheck` | Strict TypeScript in every part |
| `npm test` | Unit tests in every part (no database needed) |
| `npm run lint -w @time-tracker/mobile` | Expo's ESLint rules for the app |
| `npx supabase test db` | pgTAP tests of the access rules, clock functions and constraints |
| `npm run test:integration -w @time-tracker/backend` | The full clock-in → break → clock-out → correct → approve → report flow against the local stack |

## How it fits together

```
 Mobile app ──────┐                          ┌──> Postgres: RLS, clock functions, constraints
 (Expo Go)        ├──> Fastify API ──────────┤
 Dashboard ───────┘    (role check,          └──> Auth, Storage (avatars, CSV exports)
     │                  Zod on every route)
     └──── sign-in and live updates ────────────> Supabase Auth and Realtime
```

- **Times come from the server, never the phone.** Clock-in, clock-out and breaks are database functions
  that use the database's clock and the signed-in user. Employees can only read their time rows, so the
  public key inside the app can't be used to write made-up times.
- **Two layers of access control.** The API checks the role claim in the access token, then runs every query
  as that user, so Row Level Security applies as well. A bug in one layer is caught by the other.
- **Rules that can't be broken by a double tap.** One open entry per person, one running break per entry and
  no overlapping shifts are database constraints, not just checks in code.
- **Business rules are pure, tested functions** in `backend/src/domain` (worked time, breaks, overtime,
  lateness). The break warning is worked out when an entry is read, so changing a rule never rewrites history.
- **One set of types.** Request and response schemas live in `packages/shared` and are used by the API, the
  app and the dashboard, so a contract change fails to compile instead of failing at runtime.
- **Cairo time throughout.** Days, weeks (Sunday to Saturday) and months in reports are counted in
  Africa/Cairo, whatever the device's time zone.

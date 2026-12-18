# Time Tracker

Employees clock in and out, and take breaks, from their phones. Managers and admins check, correct and
approve the hours, plan shifts and export reports from a web dashboard.

| Part | Stack | What it does |
|---|---|---|
| [`mobile/`](mobile/README.md) | Expo, React Native, TypeScript | Employee app: clock in/out, breaks, shifts, history |
| [`backend/`](backend/README.md) | Node.js, Fastify, TypeScript, Zod | REST API for both apps; all time rules live here |
| [`dashboard/`](dashboard/README.md) | React (Vite), TypeScript, Tailwind CSS | Admin and manager web app |
| [`supabase/`](supabase/README.md) | PostgreSQL, Supabase Auth and Storage | Schema, Row Level Security, storage buckets |
| [`packages/shared/`](packages/shared/src/index.ts) | TypeScript, Zod | Schemas, types and constants used by all three apps |

> Work in progress: this is the project scaffold. Setup steps, test accounts and video links will be added
> as the features land.

## Run it locally

Requirements: Node.js 22.18+, Docker Desktop, and the Expo Go app on a phone on the same Wi-Fi.

```bash
npm install                       # installs every part (npm workspaces)

npx supabase start                # database, auth and storage in Docker (ports 56320–56329)
npx supabase status -o env        # URL and keys for the .env files

cp backend/.env.example backend/.env       # then fill in the keys
cp dashboard/.env.example dashboard/.env
cp mobile/.env.example mobile/.env

npm run seed -w @time-tracker/backend     # test accounts and two weeks of demo data

npm run dev:backend               # API on http://localhost:3000
npm run dev:dashboard             # dashboard on http://localhost:5173
npm run dev:mobile                # open the app in Expo Go
```

Checks for every part: `npm run typecheck` and `npm test`. Database tests: `npx supabase test db`.

## Test accounts

Created by the seed script, with the default passwords from `backend/.env.example`:

| Role | Email | Password | Use it in |
|---|---|---|---|
| Admin | `admin@example.com` | `LocalAdmin#2026` | Dashboard |
| Manager | `manager@example.com` | `LocalAdmin#2026` | Dashboard |
| Employee | `employee@example.com` | `LocalEmployee#2026` | Mobile app |

`mona@`, `youssef@`, `salma@` and `hassan@example.com` are four more employees with the employee password.
The demo data covers two weeks of shifts and time entries, including late arrivals and overtime; see
[supabase/README.md](supabase/README.md#demo-data).

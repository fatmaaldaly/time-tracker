# Supabase: database, auth and storage

SQL migrations, access rules and storage buckets for the Time Tracker. Migrations arrive in step 2;
for now this folder holds the local stack settings.

| File | Contents |
|---|---|
| `config.jsonc` | Local CLI stack settings: ports 56320–56329 (so it can run next to other local Supabase projects), automatic seeding off |

## Setup: local (Docker)

Requires Docker Desktop to be running.

```bash
# from the repo root
npx supabase start          # first run downloads the Docker images
npx supabase status -o env  # prints API_URL, ANON_KEY, SERVICE_ROLE_KEY and DB_URL
npx supabase stop           # stops the stack and keeps the data
```

| Service | Address |
|---|---|
| API (`SUPABASE_URL`) | http://127.0.0.1:56321 |
| Database | postgresql://postgres:postgres@127.0.0.1:56322/postgres |
| Studio | http://127.0.0.1:56323 |
| Mailpit (password reset emails) | http://127.0.0.1:56324 |

Demo data is not loaded on `supabase start`: it comes from the backend's seed script, which also creates the
login accounts.

## Setup: hosted project

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push        # applies the migrations
```

# Mobile: employee time clock

Expo (SDK 58) app for employees: clock in and out, breaks, upcoming shifts and history. Every time is
recorded by the server; the app only shows it, in Cairo time.

## Setup

```bash
# from the repo root
npm install

cd mobile
cp .env.example .env      # EXPO_PUBLIC_API_URL=http://<your computer's LAN IP>:3000
npx expo start            # scan the QR code with Expo Go
```

The API (`backend/`, `npm run dev`) and the local Supabase stack must be running.

The phone can't reach `localhost` on your computer, so the API URL must use the computer's LAN IP
(Android emulator: `http://10.0.2.2:3000`). The phone and the computer must be on the same Wi-Fi.

Every native module the app uses ships with Expo Go, so no development build is needed.

**Test account:** `employee@example.com` / `LocalEmployee#2026` (created by `npm run seed`; see the
[root README](../README.md#test-accounts) for all accounts).

## Screens

| Tab | What it shows |
|---|---|
| Clock | The clock button (tap to clock in; tap again to clock out or end a break), live timer, today's planned shift next to the actual times, the break rule and whether it's met |
| Shifts | Planned shifts for the next 14 days: date, start, end, location; cancelled ones are marked |
| History | Hours per day or per week with overtime, late arrivals and missed shifts, and each entry with its status (pending, approved, corrected) |
| Profile | Name, role, weekly target, profile picture upload, sign out |

Signed out: sign in, create an account, reset the password by email.

Every screen has a loading skeleton, an error state with a retry, an empty state and pull-to-refresh.
Light and dark follow the phone's setting.

## How it works

- **Server time only.** Clock actions send no times; the API's database functions record them. Timers on
  screen run on the server's clock: the app measures the difference from `serverNow` in each response.
- **Sessions.** The access token is kept in Expo SecureStore (Keychain / Keystore). The app signs out exactly
  when it expires (there is no refresh), also checked when the app returns to the foreground, and on any
  401 from the API.
- **Shared contracts.** Requests are validated with the same Zod schemas as the API (`@time-tracker/shared`),
  and every response is parsed with its schema before a screen uses it.
- **Business rules stay on the server.** Worked time, overtime, lateness and the break warning come from
  the API (`metrics` on each entry, `/reports/my` for day and week totals); the app only formats them.

```
src/
  app/            expo-router screens: (auth)/ sign-in, register, forgot-password; (tabs)/ clock, shifts, history, profile
  components/     screen parts; ui/ holds the React Native Reusables components
  hooks/          TanStack Query hooks for each API call, and a ticking clock
  lib/            API client, sessions, formatting, timers, history grouping (pure, unit-tested)
  providers/      auth: session restore, expiry, sign in and out
test/             unit tests for src/lib (Vitest, no device needed)
```

## Scripts

| Script | What it does |
|---|---|
| `npm start` | Expo dev server |
| `npm test` | Unit tests for the formatting, timers, history grouping, API client and sessions |
| `npm run typecheck` | Strict TypeScript check |
| `npm run lint` | Expo ESLint config |
| `npm run doctor` | Check Expo dependencies and config |

Add native libraries with `npx expo install <package>` so their versions match the SDK.

The app also runs in a browser (`npx expo start --web`) for quick UI checks. SecureStore has no web
version, so there the session is kept in memory only and ends when the page reloads.

# Mobile: employee time clock

Expo (SDK 58) app for employees: clock in and out, breaks, upcoming shifts, history and reminders. Every
time is recorded by the server; the app only shows it, in Cairo time.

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

Every native module the app uses ships with Expo Go, including local notifications for the reminders, so
no development build is needed.

**Test account:** `employee@example.com` / `LocalEmployee#2026` (created by `npm run seed`; see the
[root README](../README.md#test-accounts) for all accounts).

## Screens

| Tab | What it shows |
|---|---|
| Clock | The clock button (tap to clock in; tap again to clock out or end a break), live timer, today's planned shift next to the actual times, the break rule and whether it's met |
| Shifts | Planned shifts for the next 14 days: date, start, end, location; cancelled ones are marked |
| History | Hours per day or per week with overtime, late arrivals and missed shifts, and each entry with its status (pending, approved, corrected) |
| Profile | Name, role, weekly target, profile picture upload, appearance (phone, light or dark), reminders on or off, sign out |

Signed out: sign in, create an account, reset the password by email.

Every screen has a loading skeleton, an error state with a retry, an empty state and pull-to-refresh.
Light and dark follow the phone's setting unless a theme is picked on the Profile tab.

## Reminders

Turn on **Reminders** on the Profile tab; the app then asks for permission to send notifications. They are
local notifications scheduled on the phone (no push server), so they also work in Expo Go:

- **Before a shift:** 15 minutes before each upcoming shift that isn't cancelled.
- **Break due:** while clocked in, 15 minutes before the worked time reaches the break rule (6 h) if the
  break hasn't been taken yet.

They are rescheduled whenever the shift plan changes and on every clock-in, break and clock-out. They stay
after the hourly automatic sign-out and are removed by signing out from the Profile tab.

To try it, turn Reminders on, then plan a shift for this employee starting about 20 minutes from now in the
dashboard and pull to refresh the Shifts tab: the reminder arrives about 5 minutes later. On Android 12 and
newer, reminders can arrive a few minutes late unless the app is allowed to schedule exact alarms.
Reminders aren't available in the web version.

## How it works

- **Server time only.** Clock actions send no times; the API's database functions record them. Timers on
  screen run on the server's clock: the app measures the difference from `serverNow` in each response.
- **Sessions.** The access token is kept in Expo SecureStore (Keychain / Keystore). The app signs out exactly
  when it expires (there is no refresh), also checked when the app returns to the foreground, and on any
  401 from the API.
- **Shared contracts.** Requests are validated with the same Zod schemas as the API (`@time-tracker/shared`),
  and every response is parsed with its schema before a screen uses it.
- **Business rules stay on the server.** Worked time, overtime, lateness and the break warning come from
  the API (`metrics` on each entry, `/reports/my` for day and week totals); the app only formats them. The
  one calculation the app makes itself is when to remind about a break, from the same entry.

```
src/
  app/            expo-router screens: (auth)/ sign-in, register, forgot-password; (tabs)/ clock, shifts, history, profile
  components/     screen parts; ui/ holds the React Native Reusables components
  hooks/          TanStack Query hooks for each API call, and a ticking clock
  lib/            API client, sessions, formatting, timers, history grouping, reminder times (pure, unit-tested);
                  notifications and theme preference
  providers/      auth (session restore, expiry, sign in and out), theme, reminders
test/             unit tests for src/lib (Vitest, no device needed)
```

## Scripts

| Script | What it does |
|---|---|
| `npm start` | Expo dev server |
| `npm test` | Unit tests for the formatting, timers, history grouping, reminder times, API client and sessions |
| `npm run typecheck` | Strict TypeScript check |
| `npm run lint` | Expo ESLint config |
| `npm run doctor` | Check Expo dependencies and config |

Add native libraries with `npx expo install <package>` so their versions match the SDK.

The app also runs in a browser (`npx expo start --web`) for quick UI checks. SecureStore has no web
version, so there the session is kept in memory only and ends when the page reloads.

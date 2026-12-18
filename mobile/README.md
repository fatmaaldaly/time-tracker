# Mobile: employee time clock

Expo (SDK 58) app for employees: clock in and out, breaks, upcoming shifts and history.

## Setup

```bash
# from the repo root
npm install

cd mobile
cp .env.example .env      # EXPO_PUBLIC_API_URL=http://<your computer's LAN IP>:3000
npx expo start            # scan the QR code with Expo Go
```

The phone can't reach `localhost` on your computer, so the API URL must use the computer's LAN IP
(Android emulator: `http://10.0.2.2:3000`). The phone and the computer must be on the same Wi-Fi.

## Scripts

| Script | What it does |
|---|---|
| `npm start` | Expo dev server |
| `npm run typecheck` | Strict TypeScript check |
| `npm run lint` | Expo ESLint config |
| `npm run doctor` | Check Expo dependencies and config |

Add native libraries with `npx expo install <package>` so their versions match the SDK.

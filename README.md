# Longbox

A mobile-first web app for tracking Western comics, manga, manhwa, and manhua.

- **Frontend:** React + TypeScript + Vite + Tailwind CSS
- **Auth & Database:** Firebase Authentication (Google + Email/Password) + Cloud Firestore (Spark plan)
- **Backend & Hosting:** Vercel Serverless Functions (`/api/*`) + daily Cron

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Firebase web config (`VITE_FIREBASE_*`) and server credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `METRON_API_TOKEN`, `CRON_SECRET`).
3. Start the full app + serverless API routes locally:
   ```bash
   npx vercel dev
   ```

## Firebase Setup (Spark Plan)

1. In Firebase Console, enable **Authentication** providers: **Google** and **Email/Password**.
2. Create a **Cloud Firestore** database.
3. Deploy security rules and indexes:
   ```bash
   npx firebase deploy --only firestore
   ```

## Vercel Deployment

1. Import the repository into Vercel.
2. Add the server environment variables in **Project Settings -> Environment Variables** (never prefix server secrets with `VITE_`):
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY`
   - `METRON_API_TOKEN` (or `METRON_USERNAME` + `METRON_PASSWORD`)
   - `CRON_SECRET`
   - `ENABLE_ANILIST=false`
3. Add the client `VITE_FIREBASE_*` variables and `VITE_ENABLE_ANILIST=false`.
4. Deploy. `vercel.json` handles SPA rewrites and schedules `/api/cron/check-releases` daily at `06:00 UTC`.

## Scripts & Tests

- `npm run lint` — ESLint
- `npm run test` — Vitest unit & static tests
- `npm run build` — TypeScript check + production Vite build
- `npm run test:rules` — Firestore security rules tests (run via `npx firebase emulators:exec --only firestore "npm run test:rules"`)

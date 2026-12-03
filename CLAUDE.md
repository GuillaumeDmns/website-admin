# CLAUDE.md

Administration of the mobility app (admin.guillaumedamiens.com): usage statistics of the app, its backend and the sites, and operating actions (GTFS import, traffic reload…). For admins only (Google sign-in, `ROLE_ADMIN`). In French. React 19 + TypeScript + Vite + React Router, same design as website-react; every number comes from website-back's admin endpoints (`/api/admin/**`, `/api/gtfs/imports`, the admin's own `/api/v2/me/api-tokens` and `/api/v2/me/sessions`): this site keeps no data. No page may cost a PRIM call (the traffic is read with `/api/admin/traffic`, never `/api/v2/traffic`): pages reload every minute.

## Commands

```bash
npm run dev      # localhost:4000, against the local backend (localhost:8080)
npm run lint
npm test         # Vitest (jsdom)
npm run format   # Prettier (printWidth 140)
npm run build    # tsc -b then vite build
```

`VITE_API_URL` / `VITE_GOOGLE_CLIENT_ID` (`.env.local`, not committed) override the backend (production's `https://guillaumedamiens.com` once built) and the Google OAuth client (the apps' web client, `src/config.ts`). Google only signs in from the origins of that client: `http://localhost:4000` and `https://admin.guillaumedamiens.com` must be among its authorized JavaScript origins (Google Cloud console); the backend's CORS allows `localhost` in development and `admin.guillaumedamiens.com` in production.

## Structure (`src/`)

- `api/client.ts`: the session like the apps': `POST /api/auth/google` with Google's ID token, a 1 h access JWT kept in memory, the rotating refresh token in `localStorage` (`admin.refreshToken`, the only thing stored), renewed once on a 401 (`/api/token/refresh`), `/api/logout` on sign-out. `api/types.ts`: the backend's answers.
- `auth/`: `google.ts` (Google Identity Services script, loaded on the sign-in page only), `session.tsx` (`SessionProvider`: restored at load, a non-admin account is signed out at once), `sessionContext.ts` (`useSession`).
- `App.tsx`: sign-in page or the router (`routes.tsx`: `Layout` + pages). `data.ts`: `useApi(path)` (data kept on screen while reloading or after a failure), `useRefresh`, `usePeriod` (days in the URL, `?days=90`); `refresh.tsx`: everything reloaded each minute while the page is visible (toggle kept in `localStorage`).
- `pages/`: six pages, each figure in one place, grouped by subject (former paths such as `/system` or `/security` redirect to their section):
  - `Overview` (`/`): the server's alerts (`/api/admin/alerts`: worked out by the backend every minute and pushed to ntfy, each linking to its page, muted from there for an hour, a day or until resolved; their recent history) and a few key figures linking to their page (the app's errors of the day among them).
  - `UsersPage` (`/users`, one period for the page): `AudienceSections` (accounts and guest devices active per day, platforms, systems (`os:`), kinds of device (`device:`) of the day, visitors and pages of the sites, referrers; `/api/admin/stats/audience`), `VersionSections` (each version's share of the devices per day, `versionShares`; today's devices per platform and version, `release:`, with "Exiger cette version": the platform's minimum version raised after saying how many of today's devices it turns away, `releasesOf`), `AppTelemetry` (what the apps send of their own use, summed over every device: features, errors with their version and place (filtered by version, those the latest version brought marked "nouvelle", `newErrors`), timings in buckets; `/api/admin/stats/telemetry`), `AccountsSections` (accounts, sign-ups, activity, favorites).
  - `PrimPage` (`/prim`): `QuotaSections` (today's quotas, PRIM calls per day, feature, API and guests), PRIM's availability (circuit breakers, share of calls answered in 24 h and 7 days, response times, and per hour over 48 h for one API at a time, `responseTimesPerHour`; `/api/admin/stats/availability`), `ApiSections` (the server's API: requests per hour (2 days) or day, per caller, per route; the slowest routes against the period before, from the two periods' totals, `slowestRoutes`; `/api/admin/stats/usage`).
  - `DataPage` (`/data`): real time (`/api/admin/realtime`: lines watched, the network's vehicle feed, the vehicles' quota against what the day has earned), `NetworkSections` (GTFS, imports, traffic, database).
  - `ServerPage` (`/server`): the machine (no JVM details), sites now and their availability history (24 h, period, per day), background tasks (`/api/admin/tasks`), the server's errors and warnings grouped (`/api/admin/logs`, cleared once read).
  - `ControlPage` (`/admin`, "Réglages & accès"): `SettingsEditor` (settings changed without a deployment, `/api/admin/settings`: the apps' minimum versions, features switched off and message, then quotas, budgets and rate limits; saved or given back to the configuration's value), alerts on the phone (ntfy, test), `ActionSections` (backend actions after a confirmation, the server's journal of admin actions), the settings' history (`/api/admin/settings/history`: each change, the value before and after), `SecuritySections` (refusals since the backend started, admin accounts, sessions and API tokens counted; the signed-in admin's own API tokens (created with the value shown once, revoked) and sessions (sign out everywhere)).
  - `SignIn`, `NotFound`.
- `components/`: `ui.tsx` (sections, key figures, meters, badges, `Load` for loading/error states), `charts.tsx` (bar and line charts in HTML/SVG without library, each with its data table and a CSV export; `chartMath.ts`), `Period`, `Layout`.
- `stats.ts`: series per day, labels (actions, tasks, settings, app features and timings) and tones (quotas 75/90 %, certificates 21/7 days, availability 99.9/99 %, 6 GB free for the GTFS import, 20 refusals of a kind a day); the alerts themselves are the server's. `format.ts`: French numbers, sizes, durations, availability (never rounded up to 100 %), Paris days.
- `styles/global.css`: website-react's tokens plus status colors and chart series. CSS Modules elsewhere.

Statistics are anonymous: the backend only sends counts (never an account's email, name or a position); don't add a page that lists accounts.

## Tests

`src/**/*.test.ts(x)`, Vitest + Testing Library on jsdom: logic (`stats`, `format`, charts, the client's session handling) and the whole app on a fake backend (`test/fakeBackend.ts`, `test/fixtures.ts` shaped like website-back's answers): sign-in gate, pages, no PRIM call, settings, actions, sign-out. A change comes with its tests; CI (`.github/workflows/build.yml`, check "Build", required to merge into master) runs lint, tests and the build.

## Deployment

Tag `vX.Y.Z` on master (the release: refused otherwise, `VITE_APP_VERSION`, shown at the bottom of the pages with `config.ts`'s `appVersion`, "dev" otherwise; the backend's own release is on the server page) → `.github/workflows/deploy.yml` (like website-react's): build, archive in the tag's GitHub release, downloaded by the VPS (`deploy` user) into `/var/www/guillaumedamiens-admin/releases/<name>`, `current` switched, 5 releases kept, pages checked over HTTPS. nginx site `admin.guillaumedamiens.com` in website-back's `deploy/nginx/` (Content-Security-Policy: this origin, the API and Google's sign-in only; `noindex`).

## Design

As website-react: paper background, serif headings, system sans text, one accent color, thin rules between sections; no gradients, shadows or animations, no web font. Status colors (`--ok`, `--warn`, `--bad`) only for states. Every chart has a text summary (`aria-label`) and its numbers in a table; interactive elements are buttons or links with visible focus; layouts hold at phone width without horizontal scrolling.

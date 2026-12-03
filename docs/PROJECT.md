# GuestFlow Office Companion — Project Documentation

**Repository:** `jamestamayo-cyber/guestflow-office-companion`
**Documented commit:** `804591b` ("idk") — branches `main` and `Axistence` are identical at this commit
**Live app:** https://guestflow-office-companion.lovable.app
**Supabase project:** `sjhmhfsamikdiclbwega` (`supabase/config.toml`)

> Written from the code at `804591b`. Every claim below was checked against the repository or produced
> by running a command (marked ✅). Where something does not exist — a public REST API, a tests suite
> runner other than Vitest, a CI workflow — that absence is stated explicitly rather than implied.

---

## 1. Project overview

GuestFlow Office Companion ("OVMS") is a visitor-logbook web app for an administrative office, replacing
a paper logbook at the front desk. Two roles — **receptionist** (`user` in the database) and
**administrator** — get different sidebars and different screens.

Unlike an earlier prototype revision, this version is a **backed application**: data lives in a Supabase
Postgres database (`profiles`, `visitors`, `activity_logs`) and sign-in goes through **Supabase Auth**,
with **Row Level Security** policies enforcing owner-or-admin access at the database, not just in the UI.

It is also **offline-capable**. The build produces an installable PWA; reads are served from a cached
snapshot, writes are queued in `localStorage` and replayed when connectivity returns
(`syncOfflineQueue()`), and offline sign-in is verified against a **bcrypt** password hash cached on the
device. Passwords are additionally hashed with `bcryptjs` (`hashSync`/`compareSync`).

Reports export **real CSV** (formula-injection-guarded) and **real PDF** files (`jspdf` +
`jspdf-autotable`), not browser print dialogs. The app is built with React 19 + TanStack Start, generated
through [Lovable](https://lovable.dev) (`.lovable/project.json` → `tanstack_start_ts_current`), and
deploys as a Nitro/Cloudflare worker output.

---

## 2. Main features

### Authentication and access control

- **Supabase Auth sign-in** (`officeService.login`) via `signInWithPassword`, plus a profile lookup.
- **bcrypt password storage/verification** (`bcryptjs`, cost 10) so a device can verify credentials while
  offline against a cached hash.
- **Sign-in lockout** — `LOGIN_FAILURE_LIMIT = 5` consecutive failures lock the account for
  `LOGIN_LOCK_MS = 60_000` ms, tracked by `nextLoginFailure()` in `src/lib/ovms/rules.ts` and persisted
  in `AppState.loginAttempts`.
- **Idle auto-logout** — `IDLE_LIMIT_MS = 15 * 60 * 1000` with a warning at `IDLE_WARNING_MS = 60_000`;
  activity is persisted through `touchSession()` so the timer survives a reload, and expiry calls
  `officeService.logout(true)`.
- **Role-based routing** — `homeForRole()` sends administrators to `/admin`, receptionists to `/dashboard`.
- **Deactivated accounts refused** — `status: "inactive"` profiles cannot sign in.
- **Access Denied screen** for receptionists opening `/admin/*`; **session-expired screen** after timeout.
- **Row Level Security in the database** — see §12; the UI checks are backed by real policies.

### Receptionist screens

| Screen               | Route               | Implemented behaviour                                                                                                                    |
| -------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Front Desk Dashboard | `/dashboard`        | Today's visitor count, currently-inside count, quick actions                                                                             |
| Register Visitor     | `/register`         | Name, contact, purpose (+ "Other" free text), host, auto-filled read-only time-in ticking every second, inline validation, success toast |
| Current Visitors     | `/current-visitors` | Visitors with no `time_out`, per-row time-out with confirmation, auto-refresh tick                                                       |
| Search Records       | `/search`           | Name/date search, status and purpose filters, masked contact numbers with an explicit reveal toggle                                      |

### Administrator screens

| Screen            | Route              | Implemented behaviour                                                                                                                                                               |
| ----------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin Dashboard   | `/admin`           | Totals, daily-visit chart (Recharts), recent activity                                                                                                                               |
| Visitor Records   | `/admin/records`   | Full table, detail sheet, edit dialog requiring a reason (min 10 chars), archive action                                                                                             |
| Reports           | `/admin/reports`   | Daily/Weekly/Monthly, date range, summary stats, chart, preview table, **CSV export** (`createCsv` + `downloadBlob`) and **PDF export** (`createPdf` → jsPDF, landscape, autoTable) |
| Manage Staff      | `/admin/staff`     | Staff table, add/edit, activate/deactivate, reset password, live password-rule checklist                                                                                            |
| Activity Logs     | `/admin/logs`      | Read-only audit trail, filters by user/action/date                                                                                                                                  |
| Records Retention | `/admin/retention` | 30/90/180/365-day retention, eligible and archived tabs, bulk archive and restore                                                                                                   |

### Cross-cutting behaviour

- **Offline-first** — cached `AppState`, a durable mutation queue (`localStorage["guestflow_sync_queue"]`,
  legacy key `guestflow_offline_mutations` is migrated and removed), an `OfflineStatus` component showing
  pending count / syncing / synced / error states, and `syncOfflineQueue()` replay.
- **Background refresh** — `OvmsProvider` reloads every 30 s while `navigator.onLine`, and on `online` and
  `storage` events.
- **Loading / error / empty states** — `DataState` component renders skeletons, a retryable error panel,
  or an empty-state message; `store.error` + `store.retry` drive it.
- **Audit trail** — every mutation writes an `activity_logs` row (login, logout, session expiry, visitor
  registered/checked out/edited/archived/restored, staff added/edited/activated/deactivated, password
  reset, report export), with `changes` (jsonb) and `reason` columns for edits.
- **PWA** — installable, auto-updating service worker, offline app shell.

---

## 3. Technology stack

| Concern                         | Technology                                                                                              | Version                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Language                        | TypeScript                                                                                              | `^5.8.3` (installed 5.9.3)       |
| UI                              | React + React DOM                                                                                       | `^19.2.0` (installed 19.3.1)     |
| Routing                         | `@tanstack/react-router`                                                                                | `1.170.41`                       |
| SSR framework                   | `@tanstack/react-start`                                                                                 | `1.168.60`                       |
| Data fetching                   | `@tanstack/react-query`                                                                                 | `^5.101.1`                       |
| Backend                         | Supabase (`@supabase/supabase-js`)                                                                      | `^2.119.2`                       |
| Password hashing                | `bcryptjs`                                                                                              | `^3.0.3`                         |
| PDF export                      | `jspdf` + `jspdf-autotable`                                                                             | `^4.2.1` / `^5.0.9`              |
| Build tool                      | Vite (Rolldown)                                                                                         | `8.1.5`                          |
| Vite preset                     | `@lovable.dev/vite-tanstack-config`                                                                     | `2.27.1`                         |
| PWA                             | `vite-plugin-pwa` (Workbox `generateSW`)                                                                | `^2.0.0`                         |
| Styling                         | Tailwind CSS v4 (`@tailwindcss/vite`)                                                                   | `^4.2.1`                         |
| Components                      | shadcn/ui ("new-york") over Radix primitives                                                            | 46 files in `src/components/ui/` |
| Icons / dates / charts / toasts | `lucide-react`, `date-fns` 4, `recharts` 2.15.4, `sonner` 2                                             | —                                |
| Forms                           | `react-hook-form`, `@hookform/resolvers`, `zod` (available; the app's forms use controlled React state) | —                                |
| Server runtime (build)          | Nitro, Cloudflare default target                                                                        | `3.0.260603-beta`                |
| Tests                           | Vitest 4 + jsdom + Testing Library                                                                      | `^4.1.10` (installed 4.1.12)     |
| Lint / format                   | ESLint 9 flat config + typescript-eslint + Prettier                                                     | `^9.32.0` / `^3.7.3`             |
| Lockfile                        | `bun.lock` (no `package-lock.json` committed)                                                           | —                                |

---

## 4. Project structure

```
guestflow-office-companion/
├── .env                      Tracked in git — Supabase project values (see §7)
├── .env.example              VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
├── .lovable/project.json     Lovable template marker
├── public/                   favicon.svg, pwa-192x192.png, pwa-512x512.png, robots.txt
├── supabase/
│   ├── config.toml           project_id = "sjhmhfsamikdiclbwega"
│   └── manual-setup.sql      246 lines — tables, functions, trigger, RLS policies, seed data
├── src/
│   ├── components/
│   │   ├── ovms/             13 app components (app-shell, badges, dialogs, data-state,
│   │   │                     offline-status, table-tools, visitor-fields, …)
│   │   └── ui/               46 shadcn/Radix primitives
│   ├── hooks/use-mobile.tsx
│   ├── integrations/supabase/
│   │   ├── client.ts                Browser client (GENERATED — do not edit)
│   │   ├── client.server.ts         Service-role client (GENERATED — server only)
│   │   ├── types.ts                 Generated Database types (GENERATED)
│   │   ├── auth-middleware.ts       Server-function auth middleware
│   │   └── previewAuthStorage.ts    Auth storage adapter for preview environments
│   ├── lib/
│   │   ├── ovms/                    Data model + pure rules (types, rules, validation, format,
│   │   │                            seed, nav, head, table-data, rules.test)
│   │   ├── error-capture.ts         Last-error capture for SSR diagnostics
│   │   ├── error-page.ts            renderErrorPage() — standalone HTML 500 page
│   │   ├── lovable-error-reporting.ts
│   │   └── utils.ts                 cn() — clsx + tailwind-merge
│   ├── routes/                      14 route files + README.md (file-based routing conventions)
│   ├── services/
│   │   ├── ovms.ts                  1,661 lines — the Supabase data layer + offline queue
│   │   ├── ovms.test.ts             486 lines of service tests
│   │   └── reports.ts               CSV/PDF generation (28 lines)
│   ├── test/{setup.ts, app-routing.test.tsx}
│   ├── client.tsx                   Client entry (TanStack Start)
│   ├── routeTree.gen.ts             GENERATED — never edit
│   ├── router.tsx                   getRouter(), one QueryClient per request
│   ├── server.ts                    SSR fetch entry + h3 error normalisation
│   ├── start.ts                     createStart() with error + CSRF middleware
│   └── styles.css                   Tailwind v4 entry, @theme tokens
├── AGENTS.md                 Lovable operational rules (authoritative)
├── roadmap.md                Completed improvement checklist (5 items, all ticked)
├── README.md                 Original product brief + Lovable links
├── bunfig.toml               bun install config, 24h supply-chain guard
├── eslint.config.js / .prettierrc / .prettierignore
├── tsconfig.json             strict, jsx react-jsx, @/* → ./src/*
├── vite.config.ts            Lovable preset + VitePWA + offlineShellPlugin + client/server entries
└── vitest.config.ts          jsdom, setupFiles, @ alias
```

---

## 5. Important files and their responsibilities

| File                                           | Lines | Responsibility                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/services/ovms.ts`                         | 1,661 | **The heart of the app.** `officeService` (load/login/logout/registerVisitor/checkOut/editVisitor/archiveVisitors/restoreVisitors/addStaff/updateStaff/setStaffStatus/resetPassword/logExport/touchSession/getPendingSyncCount), the offline mutation queue, cached snapshot + cached auth user, bcrypt hashing/verification, and `syncOfflineQueue()` |
| `src/lib/ovms/rows.ts`                         | 143   | The database boundary: `ProfileRow`/`VisitorRow`/`ActivityRow` (exact snake_case shapes), `AUDIT_ACTIONS` allow-list, and the one-way mappers `mapProfileRow`/`mapVisitorRow`/`mapActivityRow`                                                                                                                                                         |
| `src/lib/ovms/store.tsx`                       | 121   | Thin React adapter over `officeService`: context, `loading`/`error`/`retry`, 30 s refresh loop, `online`/`storage` listeners, action wrappers, `useOvms()`, `useCurrentUser()`                                                                                                                                                                         |
| `src/lib/ovms/types.ts`                        | ~90   | `Role`, `StaffUser`, `Visitor`, `ActivityLog`, `AppState` (now with `session.lastActivityAt` and `loginAttempts`), `PURPOSES`, `HOSTS`                                                                                                                                                                                                                 |
| `src/lib/ovms/rules.ts`                        | ~52   | Pure rules + constants: `authenticate`, `homeForRole`, `canAccessAdmin`, `nextLoginFailure`, `IDLE_LIMIT_MS` (15 min), `IDLE_WARNING_MS`, `LOGIN_FAILURE_LIMIT` (5), `LOGIN_LOCK_MS` (60 s), `RETENTION_PERIODS`, `isEligibleForArchive`                                                                                                               |
| `src/lib/ovms/validation.ts`                   | 53    | Visitor form validation, phone validation, password rules, username rules                                                                                                                                                                                                                                                                              |
| `src/lib/ovms/format.ts`                       | ~56   | Phone normalising/masking, `visitorStatus`, date/time formatters, `fmtDuration`, `initials`                                                                                                                                                                                                                                                            |
| `src/lib/ovms/seed.ts`                         | ~108  | Demo dataset used for the SQL seed and offline fallback                                                                                                                                                                                                                                                                                                |
| `src/lib/ovms/nav.ts`                          | 50    | `RECEPTIONIST_NAV` (4), `ADMIN_NAV` (7), `navForRole()`                                                                                                                                                                                                                                                                                                |
| `src/lib/ovms/head.ts`                         | 14    | `pageHead()` meta-tag factory (adds `robots: noindex`)                                                                                                                                                                                                                                                                                                 |
| `src/lib/ovms/table-data.ts`                   | 6     | Shared table column data                                                                                                                                                                                                                                                                                                                               |
| `src/services/reports.ts`                      | 28    | `reportHeaders`, `reportRows`, `createCsv` (BOM + `"`-quoting + `=+-@` formula-injection guard), `downloadBlob`, `createPdf` (dynamic jsPDF + autoTable import)                                                                                                                                                                                        |
| `src/integrations/supabase/client.ts`          | 17    | **Generated.** Browser client with hardcoded project URL + publishable key, custom auth storage                                                                                                                                                                                                                                                        |
| `src/integrations/supabase/client.server.ts`   | 69    | **Generated.** Service-role client for admin/server operations (bypasses RLS)                                                                                                                                                                                                                                                                          |
| `src/integrations/supabase/auth-middleware.ts` | 111   | Server-function auth middleware (bearer token → Supabase user)                                                                                                                                                                                                                                                                                         |
| `src/integrations/supabase/types.ts`           | 155   | **Generated** `Database` types                                                                                                                                                                                                                                                                                                                         |
| `src/components/ovms/app-shell.tsx`            | ~280  | Sidebar + header shell, idle timer, logout, `SessionExpiredScreen`, `FullScreenLoader`                                                                                                                                                                                                                                                                 |
| `src/components/ovms/data-state.tsx`           | 16    | Loading skeletons / error retry / empty state wrapper                                                                                                                                                                                                                                                                                                  |
| `src/components/ovms/offline-status.tsx`       | 70    | Offline badge, pending-sync count, manual sync, "all synced" confirmation                                                                                                                                                                                                                                                                              |
| `src/components/ovms/table-tools.tsx`          | 41    | Shared table search/sort/filter controls                                                                                                                                                                                                                                                                                                               |
| `vite.config.ts`                               | ~120  | Lovable preset + `VitePWA` (manifest, Workbox, font caching) + `offlineShellPlugin` (writes `.output/public/index.html`) + `tanstackStart` client/server entries                                                                                                                                                                                       |
| `src/server.ts`                                | 64    | SSR `fetch` handler; converts h3's swallowed `{"unhandled":true,"message":"HTTPError"}` into the HTML error page                                                                                                                                                                                                                                       |
| `src/start.ts`                                 | 35    | `createStart()` with `errorMiddleware` + `csrfMiddleware` for server functions (defining this file opts out of Start's defaults)                                                                                                                                                                                                                       |
| `src/router.tsx`                               | 18    | `getRouter()`; one `QueryClient` per request to prevent SSR cache leakage                                                                                                                                                                                                                                                                              |
| `supabase/manual-setup.sql`                    | 246   | Full database setup: 3 tables, 4 indexes, 2 functions, 1 trigger, 11 RLS policies, grants, and seed rows                                                                                                                                                                                                                                               |

---

## 6. Installation / setup

**Prerequisites:** **Node.js 22 or newer** + npm, and access to the Supabase project referenced in
`.env`. Node 22 is a hard requirement for the dev server: `@supabase/realtime-js` needs Node's native
WebSocket, so on Node 20 every page returns HTTP 500 with `Error: Node.js detected but native WebSocket
not found`. Verified both ways — Node 20.20.2 → 500, Node 22.23.5 → 200.

```sh
git clone https://github.com/jamestamayo-cyber/guestflow-office-companion.git
cd guestflow-office-companion
npm install
```

✅ Verified: `npm install` → **812 packages, ~1 min**, no errors.

⚠️ `npm ci` **fails on a fresh clone**: the committed `package-lock.json` predates the offline/PWA work
and is missing `vite-plugin-pwa`, so npm reports `` `npm ci` can only install packages when your
package.json and package-lock.json … are in sync ``. Use `npm install`; or refresh the lockfile once
with `npm install --package-lock-only`, after which `npm ci` succeeds (verified: 820 packages in 13 s).

**Database setup** (only needed for a new Supabase project):

1. Create a Supabase project, or reuse `sjhmhfsamikdiclbwega`.
2. Run `supabase/manual-setup.sql` in the Supabase SQL editor. It creates `profiles`, `visitors`,
   `activity_logs`, indexes, `is_guestflow_admin()`, the `create_guestflow_profile()` trigger on
   `auth.users`, RLS policies, grants, and seeds 40 visitor records plus historical activity.
3. Create staff accounts **through Supabase Auth** (dashboard or Admin API) — the SQL file explicitly
   warns against inserting into `auth.users` directly. The trigger assigns the safe default role
   `user`; promote to `admin` only after the Auth account exists.

---

## 7. Environment variables and configuration

**Variable names that exist** (from `.env`, which is committed, and `.env.example`):

| Variable                        | Present in             | Purpose                                 |
| ------------------------------- | ---------------------- | --------------------------------------- |
| `VITE_SUPABASE_URL`             | `.env`, `.env.example` | Supabase project URL                    |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `.env`, `.env.example` | Supabase publishable (client-safe) key  |
| `VITE_SUPABASE_PROJECT_ID`      | `.env`                 | Project ref id                          |
| `SUPABASE_URL`                  | `.env`                 | Non-`VITE_` copy for tooling/migrations |
| `SUPABASE_PUBLISHABLE_KEY`      | `.env`                 | Non-`VITE_` copy for tooling            |
| `SUPABASE_PROJECT_ID`           | `.env`                 | Non-`VITE_` copy for tooling            |

**Important nuance, verified by search:** application code contains **no** `import.meta.env.*` or
`process.env.*` access at all. The Supabase credentials the app actually uses are **hardcoded in the
generated** `src/integrations/supabase/client.ts` (URL + `sb_publishable_…` key). The `.env` values are
therefore for Supabase tooling / Lovable's setup, not read by the browser bundle. `client.server.ts`
(service-role, RLS-bypassing) is generated for server-side use only — its key must never reach browser
code.

⚠️ `.env` is **tracked in git** (added in commit `018c2f1`) and `.gitignore` covers only `*.local` and
`.dev.vars`, **not** `.env`. The committed values are publishable-level, not `service_role`, but the
pattern invites a future secret leak. Recommended: add `.env` to `.gitignore` and `git rm --cached .env`.

**Other configuration files:** `vite.config.ts` (PWA manifest, Workbox caching, offline shell, entries),
`vitest.config.ts`, `tsconfig.json`, `components.json` (shadcn), `eslint.config.js`, `.prettierrc`,
`bunfig.toml` (`minimumReleaseAge = 86400` supply-chain guard with a `@lovable.dev/*` allow-list),
`supabase/config.toml`.

---

## 8. How to run the project

```sh
npm run dev
```

✅ Verified: on **Node 22.23.5**, Vite 8.1.5 serves `HTTP 200` at **`http://localhost:8080/`** (the port
comes from the Lovable preset's sandbox detection — not Vite's default 5173). On Node 20 the server
starts but every request returns 500; see §6.

**Dev-server host restriction:** Vite rejects unknown `Host` headers, so proxying the dev server through a
different hostname returns `HTTP 403 — Blocked request. This host … is not allowed`. Extra Vite config can
be passed through the preset, e.g. a local-only `vite.preview.config.ts`:

```ts
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
export default defineConfig({
  vite: { server: { host: "0.0.0.0", port: 8080, strictPort: true, allowedHosts: true } },
  tanstackStart: { client: { entry: "client" }, server: { entry: "server" } },
});
```

then `npx vite dev --config vite.preview.config.ts`. That file is **not** part of the repository.

Sign-in requires an account created in Supabase Auth (there are no hardcoded demo passwords in this
revision — the earlier prototype's `Staff@2026` / `Admin@2026` accounts belonged to the pre-Supabase
version and are not seeded here).

---

## 9. How to build the project

```sh
npm run build        # production
npm run build:dev    # vite build --mode development
npm run preview      # serve the built output
```

✅ Verified: `npm run build` → **`✓ built in 1.68s`**, then:

- `PWA v2.0.0 — generateSW`, **76 precache entries (2276.58 KiB)**, emitting
  `.output/public/sw.js` + `.output/public/workbox-835c8c05.js`
- `offlineShellPlugin` writes `.output/public/index.html` pointing at the hashed client entry + stylesheet
- `.output/server/wrangler.json`, `.wrangler/deploy/config.json`, `.output/nitro.json`,
  `.output/public/_headers`
- Largest server chunks include `jspdf` (477 kB), `recharts` (492 kB), `@tanstack/react-router` (705 kB),
  `supabase/auth-js` (322 kB)

Gitignored build output: `.output`, `.wrangler`, `.nitro`, `.tanstack/**`, `dist`, `dist-ssr`, `.vinxi`.

---

## 10. How to test the project

```sh
npm test           # vitest run
npm run test:watch
```

✅ Verified: **3 test files, 28 tests passing** in ~4.2 s:

| File                            | Tests | Covers                                                                                              |
| ------------------------------- | ----- | --------------------------------------------------------------------------------------------------- |
| `src/services/ovms.test.ts`     | 14    | Service layer incl. offline queue replay, cached-profile restore, password-verified offline sign-in |
| `src/lib/ovms/rules.test.ts`    | 13    | Auth rules, role routing, retention eligibility, validation, password rules, **sign-in lockout**    |
| `src/test/app-routing.test.tsx` | 1     | `/` matches a real page, not the 404 route                                                          |

`roadmap.md` claims 29 tests; the suite currently reports **28** — a one-test discrepancy between the
roadmap note and the run.

No E2E/browser suite, no coverage configuration and no CI workflow exist in the repository.

Other commands: `npm run lint` (`eslint .`), `npm run format` (`prettier --write .`).

---

## 11. API endpoints

**There is no REST/HTTP API exposed by this project.** No `createServerFn` calls and no API route files
exist; the only HTTP handler is the SSR `fetch` entry in `src/server.ts`, which renders HTML for the app's
own routes.

Data access happens **client-side, directly against Supabase** through `officeService`
(`src/services/ovms.ts`), which queries three tables:

| Table           | Operations issued by the app                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| `profiles`      | select (all, or by id), insert (staff), update (name/username/role/status/password hash), password reset |
| `visitors`      | select, insert, update (check-out, edit, archive, restore)                                               |
| `activity_logs` | select, insert (audit entries)                                                                           |

Plus Supabase Auth calls: `signInWithPassword`, session refresh, sign-out. Authorization is enforced by
**RLS policies** (§12), so these queries are the effective API surface. `src/integrations/supabase/auth-middleware.ts`
exists for server-function authentication, but the app registers no server functions.

---

## 12. Database structure

Supabase Postgres, defined in `supabase/manual-setup.sql`.

### `public.profiles`

| Column          | Type                                   | Notes                                                                     |
| --------------- | -------------------------------------- | ------------------------------------------------------------------------- |
| `id`            | `uuid` PK                              | references `auth.users(id)` `on delete cascade`                           |
| `email`         | `text` not null unique                 |                                                                           |
| `username`      | `text` not null unique                 | login handle                                                              |
| `name`          | `text` not null                        | display name                                                              |
| `role`          | `text` not null default `'user'`       | `check (role in ('user','admin'))` — the app maps `user` → `receptionist` |
| `status`        | `text` not null default `'active'`     | `check (status in ('active','inactive'))`                                 |
| `created_at`    | `timestamptz` not null default `now()` |                                                                           |
| `last_login_at` | `timestamptz`                          |                                                                           |

### `public.visitors`

| Column                                    | Type                                         | Notes                 |
| ----------------------------------------- | -------------------------------------------- | --------------------- |
| `id`                                      | `text` PK                                    | e.g. `VIS-0001`       |
| `full_name`, `contact`, `purpose`, `host` | `text` not null                              |                       |
| `time_in`                                 | `timestamptz` not null default `now()`       |                       |
| `time_out`                                | `timestamptz`                                | `null` = still inside |
| `archived`                                | `boolean` not null default `false`           | soft delete           |
| `archived_at`                             | `timestamptz`                                |                       |
| `registered_by`                           | `uuid` → `profiles(id)` `on delete set null` | accountability link   |

### `public.activity_logs`

| Column      | Type                                         | Notes                                    |
| ----------- | -------------------------------------------- | ---------------------------------------- |
| `id`        | `text` PK                                    | `LOG-00001`                              |
| `timestamp` | `timestamptz` not null default `now()`       |                                          |
| `user_id`   | `uuid` → `profiles(id)` `on delete set null` |                                          |
| `user_name` | `text` not null                              | denormalised at write time               |
| `action`    | `text` not null                              | matches `LogAction`                      |
| `record_id` | `text`                                       | affected visitor/staff id                |
| `details`   | `text`                                       | human context                            |
| `reason`    | `text`                                       | required for edits (≥10 chars in the UI) |
| `changes`   | `jsonb`                                      | old → new field diff                     |

### Functions, trigger and indexes

- `public.is_guestflow_admin()` — `stable security definer`, `set search_path = ''`; returns true when the
  current `auth.uid()` is an **active admin**. Granted to `authenticated`.
- `public.create_guestflow_profile()` + trigger `on_auth_user_created_guestflow` — creates a profile row
  when an Auth user is created, defaulting the role to the safe `'user'`.
- Indexes: `visitors_registered_by_idx`, `visitors_time_in_idx` (desc),
  `activity_logs_user_timestamp_idx` (user_id, timestamp desc), `activity_logs_record_id_idx`.

### Row Level Security (enabled on all three tables)

11 policies, in owner-or-admin form: profiles read/update (self or admin); visitors
read/insert/update/delete (owner or admin); activity_logs read/insert (owner or admin) and
admin-only update/delete. Grants: `select, insert, update, delete` to `authenticated` on all three tables.

### Client-side caches (not the source of truth)

Browser `localStorage` holds an offline snapshot, a cached auth user, and the pending-mutation queue
(`guestflow_sync_queue`, migrating the legacy `guestflow_offline_mutations`). In-memory `AppState` mirrors
the database for rendering; writes queue through `officeService`.

---

## 13. Deployment instructions

### Primary path — Lovable hosting (what this project uses)

Live at https://guestflow-office-companion.lovable.app, published from Lovable project
`5d44a000-e169-401e-8acf-281be0c0ae9f`. Deployment is a publish action in the Lovable editor; there is no
deploy command in this repository.

### Nitro / Cloudflare (from verified build output)

```sh
npm run build
npx vite preview              # preview built output locally
npx nitro deploy --prebuilt   # deploy the prebuilt Nitro output
```

The build emits `.output/server/wrangler.json` and `.wrangler/deploy/config.json`; Cloudflare is the
preset's default Nitro target. No `wrangler.toml` is committed, so this path depends on generated config
plus your own Cloudflare credentials — supported by the toolchain, **not exercised** for this project.

### Database deployment

Run `supabase/manual-setup.sql` against the target Supabase project before first use, and create staff
Auth accounts. The PWA service worker (`registerType: "autoUpdate"`) updates clients automatically on
next load; `navigateFallback: "/index.html"` serves the cached shell offline.

### Repository / Lovable synchronisation rules (from `AGENTS.md`)

- Commits pushed to the connected branch sync into the Lovable editor and appear in its history.
- **Never rewrite published history** — no force-push, rebase, amend or squash of pushed commits.
- Keep the connected branch in a working state; don't hand-edit generated files; don't add/edit
  `supabase/migrations/` or `drizzle/` by hand (schema changes go through the documented SQL / Lovable);
  keep service-role keys out of browser code; secrets are managed outside the repo.

---

## 14. Important development notes

1. **Respect `AGENTS.md`** — it is operational, not advisory (history, generated files, secrets, schema).
2. **`src/services/ovms.ts` is the only data layer.** Components read state through `store.tsx`, which
   delegates every action to `officeService`. Don't call `supabase` directly from components; you would
   bypass the offline queue, the audit log and the cache.
3. **All writes go through the queue** (`enqueue()` serialises operations). Anything that writes but skips
   the queue breaks offline replay and can double-apply.
4. **Generated files — never edit:** `src/integrations/supabase/client.ts`, `client.server.ts`,
   `types.ts`, and `src/routeTree.gen.ts` (regenerated on dev/build). Note the Supabase URL and
   publishable key live inside the generated client, which is why `import.meta.env` is unused.
5. **Pure logic stays pure** in `src/lib/ovms/*` (rules, validation, formatting) so the Vitest suite can
   test it without a database — 27 of the 28 tests rely on this.
6. **Keep `bcryptjs` hashing out of the client only where it matters.** Offline verification necessarily
   runs in the browser against a cached hash; never log, display or transmit the hash.
7. **Idle/lockout constants live in `rules.ts`** (`IDLE_LIMIT_MS` 15 min, `IDLE_WARNING_MS` 60 s,
   `LOGIN_FAILURE_LIMIT` 5, `LOGIN_LOCK_MS` 60 s) and are asserted by tests — changing them means updating
   `rules.test.ts`.
8. **Never add Vite plugins the preset already registers** (TanStack devtools, tanstackStart, viteReact,
   Tailwind, tsConfigPaths, Nitro, env injection, `@` alias, dedupe). `vite.config.ts` currently adds only
   `VitePWA` and the local `offlineShellPlugin`. Never set `ssr.external`/`resolve.external`, and never add
   compression.
9. **Never compress responses in `src/server.ts`** — hosting compresses at the edge; double encoding
   garbles output.
10. **`src/start.ts` opts out of Start's defaults by existing**, so `csrfMiddleware` and `errorMiddleware`
    must stay; append to those arrays rather than replacing them.
11. **One `QueryClient` per request** in `src/router.tsx`, or SSR will leak cached data between users.
12. **Route conventions** (`src/routes/README.md`): file-based routing, `__root.tsx` is the only root
    layout, no `src/pages/` or `app/layout.tsx`, `$id` for dynamic segments, `$.tsx` for splats.
13. **Refresh strategy:** state reloads every 30 s while online, plus on `online` and `storage` events, and
    immediately after a queued sync drains (`getPendingSyncCount()`).
14. **`.env` is tracked** — see §7; fix before adding any real secret.
15. **Formatting:** Prettier `printWidth: 100`, double quotes, semicolons, trailing commas.

---

## 15. Known limitations

**Security / data model**

1. **`.env` is committed** (publishable-level values today). `.gitignore` does not exclude `.env`, so a
   future `service_role` key could be committed silently.
2. **Offline password verification requires a local bcrypt hash.** Any device holding the cached hash can
   be brute-forced offline; the bcrypt cost only slows that down. This is the accepted trade-off for
   offline sign-in.
3. **Publishable Supabase key is in the client bundle** (expected for Supabase) — all protection rests on
   RLS policies. Any new table must ship with policies or it is open to `authenticated` only by default;
   a mistake here is a data exposure, not a UI bug.
4. **Role checks exist twice** (database RLS and UI `canAccessAdmin`), and the two role vocabularies differ:
   the database uses `user`/`admin`, the app uses `receptionist`/`admin`, mapped in the service layer.
   Editing one without the other produces confusing permission behaviour.
5. **The UI gate is not a security boundary** — a receptionist who tampered with the client could render
   admin screens; only the RLS policies actually protect rows.

**Offline behaviour** 6. **The offline queue is best-effort.** Conflicts (two devices editing the same visitor) are resolved
last-write-wins with no merge; a corrupted queue throws
`"The offline sync queue is corrupted."` rather than repairing itself. 7. **Offline sign-in only works for a device that has signed in online before**, since it needs the cached
profile and hash. Pending changes made offline are invisible to other devices until they sync. 8. **`localStorage` quota** bounds the cached snapshot and queue; quota failures are not surfaced as a
dedicated error state.

**Features and behaviour** 9. **No E2E or browser test suite, no CI, no coverage reporting.** 28 Vitest tests are the only automated
checks. 10. **`roadmap.md` claims 29 tests; the suite runs 28** — the roadmap is a historical note, not a live
count. 11. **Refresh is polling** (30 s + events), so two open tabs can briefly disagree. 12. **Reports are computed in the browser** from the loaded `visitors` array; there is no server-side
aggregation, so a very large dataset would be limited by what the client fetched. 13. **No pagination in tables** — every matching row renders. 14. **Time-dependent helpers use the device timezone.** All formatters use local time; the PDF header
prints `Intl.DateTimeFormat().resolvedOptions().timeZone` to make that visible, but a user in another
zone sees shifted times. 15. **Retention is measured from `time_in`**, not `time_out` — an unstated policy choice. 16. **Password symbol rule is `[^A-Za-z0-9]`**, so a space satisfies "one symbol". 17. **`isValidUsername()` expects pre-lowercased input**; callers must lowercase first. 18. **PWA updates on next load** (`autoUpdate`), so a client can run a stale bundle until it reloads. 19. **No dark-mode toggle** despite `dark` tokens in `styles.css`. 20. **`README.md` is still the original product brief** (including its own note that a "leave applications"
requirement was a copy-paste error, and that the source spec skipped section F) — this document is the
developer-facing reference.

**Tooling** 21. **Two lockfiles, and the npm one is stale.** `bun.lock` and `package-lock.json` are both tracked;
the npm lockfile predates the PWA dependency and makes `npm ci` fail until refreshed. Two lockfiles
also means `bun install` and `npm install` can resolve different trees. 22. **Dev server rejects non-localhost `Host` headers** without extra config (§8). 23. **Node 22+ is required to run the app**, not just to build it — the Supabase realtime client needs
native WebSocket (Node 20 throws at module load, so SSR returns 500 on every route).

---

## Appendix — verified command reference

| Command                       | Purpose                               | Verified                                             |
| ----------------------------- | ------------------------------------- | ---------------------------------------------------- |
| `npm install`                 | Install dependencies                  | ✅ 812 packages, ~1 min                              |
| `npm ci`                      | Install from lockfile                 | ❌ fails — committed lockfile is stale (§6)          |
| `npm run dev`                 | Vite dev server, port 8080            | ✅ HTTP 200 on Node 22; HTTP 500 on Node 20          |
| `npm run build`               | Production build (Vite + Nitro + PWA) | ✅ `✓ built in 1.68s`, SW with 76 precache entries   |
| `npm test`                    | Vitest single run                     | ✅ 3 files, 28 tests passing                         |
| `npm run preview`             | Serve built output                    | declared; build output advertises `npx vite preview` |
| `npm run build:dev`           | Development-mode build                | declared; not run                                    |
| `npm run test:watch`          | Vitest watch mode                     | declared; not run                                    |
| `npm run lint`                | `eslint .`                            | declared; not run                                    |
| `npm run format`              | `prettier --write .`                  | declared; not run                                    |
| `npx nitro deploy --prebuilt` | Deploy prebuilt Nitro output          | advertised by build; not exercised                   |

_Superseded: the previous revision of this document described commit `0ec0f7a` (pre-Supabase, no backend).
That revision is no longer accurate for this branch._

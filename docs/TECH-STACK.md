# Technology reference — what each piece actually does in GuestFlow

This document answers one question per technology: **what job does it do in this system?**
It is not a general introduction to React or Supabase. Every entry says where the code lives,
why the choice was made, and what would stop working if the technology were removed.

Companion documents: [`PROJECT.md`](./PROJECT.md) (architecture, features, database) and
[`../AGENTS.md`](../AGENTS.md) (rules for editing this repository).

---

## The stack at a glance

```
Browser
  React 19 + TypeScript          ← screens, state, forms
  TanStack Router                ← file-based routes, guarded areas
  Tailwind CSS 4 + Radix UI      ← styling and accessible primitives
  localStorage (browser API)     ← cached snapshot + pending-change queue
        │
        │  through src/services/ovms.ts (the only data layer)
        ▼
Supabase (hosted)
  Supabase Auth                  ← who the user is (JWT session)
  PostgreSQL                     ← profiles, visitors, activity_logs
  Row Level Security             ← what that user is allowed to read/write
        │
        ▼
Service worker (vite-plugin-pwa) ← serves the app shell when offline
```

| Technology         | Version | Layer      | Job in GuestFlow                                                    |
| ------------------ | ------- | ---------- | ------------------------------------------------------------------- |
| React              | 19.2    | Frontend   | Renders every screen; components and hooks                          |
| TypeScript         | 5.8     | Frontend   | Types the data model and the service API; catches schema drift      |
| TanStack Router    | 1.170   | Frontend   | File-based routing, auth layout, role redirects                     |
| TanStack Start     | 1.168   | Frontend   | Server entry / SSR wrapper around the router                        |
| TanStack Query     | 5.101   | Frontend   | Supplies the `QueryClient` the router expects (not the data source) |
| Vite               | 8.1     | Build      | Dev server (:8080) and production bundle                            |
| Tailwind CSS       | 4.2     | Frontend   | All layout, colour and spacing — CSS-first, no config file          |
| Radix UI           | 1.x     | Frontend   | Accessible dialog/select/table primitives under `components/ui/`    |
| Lucide React       | 0.575   | Frontend   | The icon set (22 files)                                             |
| Recharts           | 2.15    | Frontend   | The daily-visits bar chart on the admin dashboard                   |
| date-fns           | 4.1     | Frontend   | Every date/time rendering and the "3 hours ago" labels              |
| Sonner             | 2.0     | Frontend   | Toast notifications after a write                                   |
| React Hook Form    | 7.71    | Frontend   | Form primitives in the generated `ui/form.tsx`                      |
| Zod                | 3.25    | Full-stack | Staff-account schema, shared by form and server function            |
| Supabase Auth      | —       | Backend    | Password sign-in, sessions, sign-out                                |
| PostgreSQL         | —       | Backend    | The three tables and the trigger that creates profiles              |
| Row Level Security | —       | Backend    | Enforces receptionist vs administrator at the database              |
| supabase-js        | 2.119   | Backend    | The client that talks to Auth and PostgREST                         |
| bcryptjs           | 3.0     | Backend    | Password hashing **for offline sign-in only**                       |
| jsPDF + autoTable  | 4.2/5.0 | Feature    | Real PDF export of visitor reports                                  |
| vite-plugin-pwa    | 2.0     | Delivery   | Service worker, manifest, offline app shell                         |
| Nitro              | 3.0     | Delivery   | Builds the server bundle (`.output/`), Cloudflare target            |
| Vitest             | 4.1     | Quality    | Unit tests for rules, filters, reports and the service              |
| Testing Library    | 16      | Quality    | Renders routes in the routing test                                  |
| ESLint 9           | 9.32    | Quality    | Lint rules, including prettier-as-a-lint-rule                       |
| Prettier           | 3.7     | Quality    | Formatting for TS, TSX, JSON, CSS and Markdown                      |
| Node.js            | 22+     | Runtime    | Dev/build toolchain, plus the SSR runtime on the host               |
| GitHub             | —       | Process    | Source control and review                                           |

---

## Frontend

### React 19 — the rendering layer

Every screen is a React component: the dashboard, the register form, the admin tables. State
that the whole app shares (records, session, loading/error) lives in one context provider,
`src/lib/ovms/store.tsx`, so any screen can read `state.visitors` without prop-drilling.

**Where:** `src/routes/*` (screens), `src/components/ovms/*` (shared pieces),
`src/lib/ovms/store.tsx` (context).
**Without it:** nothing renders — this is the UI framework, not a helper library.

### TypeScript 5.8 — the contract between layers

The database returns `snake_case` rows; the UI wants `camelCase` objects. TypeScript is what
keeps those two worlds honest: `src/lib/ovms/rows.ts` declares the exact row shapes, the
mappers convert them once, and every component downstream is typed against `Visitor`,
`ActivityLog` and `StaffUser`. If a column is renamed in Postgres, the mapper stops compiling
instead of the bug surfacing at runtime on the search screen.

**Where:** everywhere; the model types are in `src/lib/ovms/types.ts`.
**Note:** the Vite build strips types without checking them — types are verified separately
with `npx tsc --noEmit`.
**Without it:** the same code would run, but a schema change would fail silently in production.

### TanStack Router 1.170 — routes, guards and redirects

Routing is file-based: `src/routes/_authenticated.register.tsx` is `/register`, and the
`_authenticated` prefix puts it behind the sign-in layout. The router also decides where a
user lands after login — `homeForRole()` sends administrators to `/admin` and receptionists to
`/dashboard` — and renders the "Access Denied" page when a receptionist opens an admin URL.

**Where:** `src/routes/`, route tree generated into `src/routeTree.gen.ts`.
**Without it:** no navigation, no role-based redirect, no deep links.

### TanStack Start 1.168 — the server entry

Provides the SSR wrapper the router mounts into (`src/start.ts`, `src/client.tsx`,
`src/server.ts`). The app is a client-heavy logbook, so SSR matters mainly for the first paint
and for meta tags (`src/lib/ovms/head.ts` sets titles and `noindex`).

**Without it:** the build has no server entry to render into.

### TanStack Query 5 — present, but not the data source

`src/routes/__root.tsx` mounts a `QueryClientProvider` because TanStack Start expects one.
GuestFlow does **not** fetch through React Query: data comes from `officeService` and the
`OvmsProvider` context. React Query is infrastructure here, not a data layer — worth knowing so
nobody adds a second, competing source of truth.

### Vite 8 — dev server and build

Runs the app on **http://localhost:8080** during development (the port comes from the Lovable
config preset, not from Vite's default 5173) and produces the production bundle. It also hosts
the PWA plugin and the custom offline-shell plugin in `vite.config.ts`.

**Without it:** no dev server, no build.

### Tailwind CSS 4 — styling

All layout and colour are utility classes in the TSX. Version 4 is CSS-first: there is no
`tailwind.config.js`; the theme is declared in `src/styles.css` (`@import "tailwindcss"`). The
app's green/white palette and status colours (green = inside, amber = checked out, red =
deactivated) are defined there as design tokens.

**Without it:** the markup would render unstyled.

### Radix UI + the `components/ui` folder — accessible primitives

Dialogs, selects, tables and toasts all need keyboard support, focus trapping and ARIA
attributes. Radix supplies that behaviour, and the `src/components/ui/*` files are the
shadcn-style wrappers around it (31 files import `@radix-ui/*`). **Those files are generated
and are not edited by hand** — see `AGENTS.md`.

**Without it:** the modals would still open, but keyboard and screen-reader users would be locked out.

### Lucide React — icons

The single icon set used across the UI (search, check-out, shield, archive, …), imported in
22 files. Keeping one set prevents the visual mismatch of mixing icon libraries.

### Recharts — the admin chart

Draws the daily-visits bar chart on `/admin`. It is deliberately the only charting library in
the project: one chart does not justify a second dependency.

### date-fns — dates and durations

Formats every timestamp (`h:mm a`, `MMM d, yyyy`) and computes durations and relative labels
("2 hours ago") in 14 files. Chosen over Moment.js because it is tree-shakeable and immutable;
formatters are centralised in `src/lib/ovms/format.ts` so the table, the CSV and the PDF always
agree.

### Sonner — toasts

The small confirmation that appears after a write ("Visitor registered", "Copied"), used in
10 files. Writes also change the cached state, so the toast is confirmation, not the source of truth.

### Zod — the staff-account schema

`src/lib/ovms/staff-account.ts` declares one Zod schema (`staffAccountSchema`) for creating a
staff account: name, username, role and password, reusing `isValidUsername` and
`isStrongPassword` from `src/lib/ovms/validation.ts`. That single schema is the contract for both
sides of the wire — the client form and the server function that actually creates the Auth user
call `safeParse` on the same object.

The rest of the application's validation (register visitor, edit dialog) is still hand-rolled in
`src/lib/ovms/validation.ts`, a field→message map that the component renders under each input.
So: Zod guards the one operation that is destructive and server-side; everything else is plain
TypeScript functions the whole team can read.

---

## Backend and data

### Supabase — the hosted backend

One service provides three things this app needs: **Auth** (accounts and sessions),
**PostgreSQL** (the data) and **row-level security** (the permissions). Data and identity are
managed, so there is no database server to deploy, patch or back up — the right trade for a
single-office system.

Since staff-account creation landed, the app also has **server-side code**, but it is thin and
runs on the managed SSR host rather than a server we administer:

- `src/lib/ovms/staff-account.functions.ts` — a `createServerFn` guarded by
  `requireSupabaseAuth`, with CSRF protection attached in `src/start.ts`.
- `src/lib/ovms/staff-account.server.ts` — creates the Auth user with the **service-role key**
  (`src/integrations/supabase/client.server.ts`, which bypasses RLS and never reaches the
  browser), after checking the caller is an active admin.
- `src/lib/supabase-bearer.ts` — forwards the signed-in user's token to those server functions.

That is the one place the browser cannot be trusted, so it is the one place that needs a server.

**Where:** `src/integrations/supabase/client.ts` creates the client (URL + publishable key;
that file is generated), and `src/services/ovms.ts` is the only code that calls it.
**Without it:** the app would have no accounts and no persistence — only the local cache.

### Supabase Auth — identity

Handles password sign-in, the JWT session and sign-out. The front desk types a bare username
(`msantos`), which `officeService` expands to `msantos@guestflow.local` before calling
`signInWithPassword` — Supabase identifies users by email, so the convention is baked into the
account provisioning. Deactivated accounts are refused on both sign-in and every load.

**Without it:** anyone could open the dashboard; the audit trail would have no author.

### PostgreSQL — the data

Three tables: `profiles` (staff accounts and roles), `visitors` (one row per visit) and
`activity_logs` (the audit trail). A trigger (`on_auth_user_created_guestflow`) creates a
profile whenever an Auth user is added. Schema and policies are in `supabase/manual-setup.sql`.

**Without it:** no records survive a refresh.

### Row Level Security — the real permission boundary

The UI hides admin screens from receptionists, but that is courtesy, not security: the API key
is in the browser. RLS policies are what actually stop a receptionist from reading staff rows
or rewriting the audit log. Every table has RLS enabled, and the UI checks exist to give a
decent error message — never as the only defence.

**Where:** `supabase/manual-setup.sql`.
**Without it:** anyone with the browser console could read or alter anything.

### supabase-js 2.119 — the client

The library that turns `db.from("visitors").select()` into an HTTP call to PostgREST, and
`db.auth.*` into calls to GoTrue. Imported through the generated client only — components never
import it, which is what keeps the data layer swappable.

### bcryptjs — hashing for offline sign-in

When a user signs in successfully **online**, a bcrypt hash (cost 10) of the password is cached
on the device. If the network is down later, `offlineLogin()` verifies the typed password
against that hash (`compareSync`), so the front desk can still start a shift during an outage.
Only the hash is stored, never the plaintext, and this is the one place a credential touches disk.

**Where:** `src/lib/ovms/rules.ts` (`authenticate`), `src/services/ovms.ts`
(`writeCachedCredentials`, `offlineLogin`).
**Without it:** offline mode would either be impossible or would have to store passwords in the clear.

### jsPDF + jsPDF-autotable — PDF export

Produces the printable visitor report (`/admin/reports`). Both libraries are imported
**dynamically** inside `createPdf()` so roughly 800 kB of PDF code stays out of the main bundle
and is only downloaded when someone actually exports.

**Without it:** CSV export would still work; PDF would not.

---

## Offline and delivery

### vite-plugin-pwa — installable, offline-capable app

Generates the manifest and service worker, precaches the client bundles and an offline HTML
shell, and lets the app be installed to a desktop or phone home screen. This is the reason a
network drop does not turn the front desk back into paper: the shell loads, the cached snapshot
renders, and new writes queue.

**Where:** `vite.config.ts` (`VitePWA`), plus the custom `offlineShellPlugin` in the same file.
**Without it:** a refresh during an outage would show the browser's offline page.

### Nitro — the server build

Bundles the SSR entry into `.output/` for deployment; the config comment records that the
Lovable preset builds with Cloudflare as the default target. The app itself is deployed through
Lovable; Nitro is what makes a self-hosted build possible.

### Lovable preset — build defaults this project inherits

`@lovable.dev/vite-tanstack-config` wires up the TanStack/Vite/React/Tailwind plugins, the `@`
path alias and the sandbox port/host handling. It is why the dev server is on **8080**, and why
`vite.config.ts` warns against re-adding plugins — duplicates break the build.

---

## Quality and tooling

### Vitest + Testing Library + jsdom — tests

28 tests in three files: the pure rules (session expiry, login lockout, retention), the table
filter/search/pagination pipeline and report shaping, plus a routing smoke test that renders a
route in jsdom. `npm test` runs them all; `npm run test:watch` keeps them running.

**Without it:** every change to the offline queue or the login rules would be checked by hand.

### ESLint 9 + typescript-eslint — static checks

Flat-config lint (`eslint.config.js`) with the React hooks and `react-refresh` rules, and
prettier wired in as a lint rule so formatting failures appear in the same report. `npm run lint`.

**Note:** the generated files (`src/components/ui/**`, `src/integrations/supabase/**`,
`src/routeTree.gen.ts`) currently report prettier errors. They are generated, so they are left
alone rather than reformatted.

### Prettier — formatting

`npm run format` formats TS, TSX, JSON, CSS and Markdown (including this file).

### Node.js 22+ — the runtime

Development and build need **Node 22 or newer**. On Node 20 the dev server starts and then
every page returns HTTP 500 (`Error: Node.js detected but native WebSocket not found`), because
`supabase-js` uses Node's native WebSocket.

One caveat for very new Node versions (25/26): Node ships an experimental `localStorage` global
that stays disabled unless the runtime is started with `--localstorage-file`. Vitest's jsdom
environment does not replace globals that already exist, so the storage-backed tests fail with
`localStorage is not available because --localstorage-file was not provided`.
`src/test/setup.ts` installs an in-memory `Storage` for that reason, which keeps `npm test`
identical on Node 22 and Node 26.

### GitHub — source control

The repository (`jamestamayo-cyber/guestflow-office-companion`) is the shared source of truth;
work lands on branches such as `Axistence` and is reviewed before it reaches `main`.

---

## How a request actually flows

**1. Sign-in.** The sign-in screen (`routes/index.tsx`) calls `login()` from the store, which
delegates to `officeService.login(username, password)` →
`toAuthEmail()` expands the username → Supabase Auth verifies it → the profile row is loaded →
a bcrypt hash is cached for offline use → the "Login" row is written to `activity_logs` → the
router sends the user to `/admin` or `/dashboard` by role.

**2. Registering a visitor.** `routes/_authenticated.register.tsx` validates the form with
`validation.ts` → `officeService.registerVisitor()` inserts the row and writes an audit row →
the fresh state is loaded, cached in `localStorage` and rendered. If the insert times out, the
same change is written to the pending queue instead, applied to the cached state, and replayed
when the connection returns.

**3. Working offline.** The service worker serves the app shell → `getInitialCache()` restores
the last state so the screen is not blank → writes go to `guestflow_sync_queue` and are applied
optimistically → the offline badge shows the pending count → on `online`, `syncOfflineQueue()`
replays them oldest-first, then refreshes from Postgres.

---

## Deliberately **not** used

Worth recording, because "why isn't this here?" is a fair question in a review:

| Not used                    | Why not                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| Redux / Zustand             | One context provider covers a single-office app without a state library.                               |
| Axios                       | `supabase-js` already returns typed results; a second HTTP client adds nothing.                        |
| Next.js                     | TanStack Start covers SSR/routing with less configuration for this app's size.                         |
| An ORM (Prisma/Drizzle)     | The app uses three tables through PostgREST; generated types already give type safety.                 |
| Moment.js                   | date-fns is tree-shakeable and immutable.                                                              |
| A charting suite            | Recharts renders the one chart the dashboard needs.                                                    |
| Server-side password resets | Supabase Auth refuses browser-side resets for other users; the app surfaces that instead of faking it. |

---

## Version anchors

Taken from `package.json` at the time of writing — useful when the toolchain is upgraded:

```
react 19.2      typescript 5.8    vite 8.1        tailwindcss 4.2
@tanstack/react-router 1.170      @tanstack/react-start 1.168
@supabase/supabase-js 2.119       bcryptjs 3.0    recharts 2.15
jspdf 4.2       jspdf-autotable 5.0               date-fns 4.1
sonner 2.0      lucide-react 0.575                zod 3.25
vite-plugin-pwa 2.0               vitest 4.1      eslint 9.32
prettier 3.7    nitro 3.0 (beta)                  node 22+
```

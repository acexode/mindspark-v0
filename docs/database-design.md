# Database design

Status: built behind a switch, off by default. Pages and features are unchanged in behaviour; with no settings the app
still uses the JSON files in `app-web/.dev-data/` exactly as before.

This is stage 1 of the hosting plan ([feature-implementation-plan.md §11](feature-implementation-plan.md)): one Postgres
schema that runs on Neon when hosted and on PGlite (Postgres compiled to WebAssembly, stored in one folder) on a school
hub or a desktop install.

## 1. What was built

```
app-web/
  drizzle.config.ts                 drizzle-kit settings (schema in, migrations out)
  lib/server/db/
    schema.ts                       the tables (below)
    config.ts                       MINDSPARK_STORE, DATABASE_URL, MINDSPARK_DB_DIR → which store and which database
    client.ts                       openPglite / openNeon / getDb (one handle per process) / closeDb
    by-mode.ts                      picks a store's file or database implementation
    import-dev-data.ts              .dev-data JSON → database (used by the script and its test)
    migrations/                     generated SQL, checked in
  lib/server/profile/profile-repo.ts      profiles by id: file and database versions
  lib/server/profile/tutor-key-repo.ts    tutor keys by profile id
  lib/server/accounts/account-repo.ts     accounts
  lib/server/exams/mock-repo.ts           timed exam sessions (UTME, SSCE)
  lib/server/materials/material-repo.ts   Study lab materials
  scripts/db-spike.ts               npm run db:spike      PGlite proof on this machine
  scripts/db-migrate.ts             npm run db:migrate    apply migrations (Neon on deploy; PGlite does it on start)
  scripts/migrate-dev-data.ts       npm run db:import-dev copy .dev-data into the database
```

Each existing store module (`profile/store.ts`, `profile/tutor-key-store.ts`, `accounts/store.ts`,
`exams/mock-store.ts`, `materials/store.ts`) keeps its exports and its rules (defaults, limits, patches, chat trimming,
the 20-session cap, the profile id check). What moved out is raw persistence: a small *repo* interface per store with a
file implementation (the old code, unchanged in format) and a database implementation. The store calls `repo()`,
which `byMode` resolves from `MINDSPARK_STORE`.

### Tables

| Table | Key | Holds | Notes |
|---|---|---|---|
| `profiles` | `id` (the session/profile id) | `data jsonb`: the whole `StudentProfile` | `updated_at` indexed. Not normalised yet: the profile type is unchanged and every read is by id. |
| `accounts` | `id` (uuid) | `profile_id`, `name`, `email` (unique), `username` (unique, unused yet), `password_hash` (scrypt `salt:hash`), `created_at` | A check requires an email or a username. |
| `auth_sessions` | `id` (hash of the token) | `account_id`, `profile_id`, `expires_at`, `user_agent` | Placeholder for app-owned sessions; nothing uses it yet. |
| `mock_sessions` | (`profile_id`, `store`, `id`) | `data jsonb`, `deadline`, `submitted_at`, `saved_at` | `store` is `utme-mocks` or `ssce-mocks`. Newest `saved_at` first; only 20 kept per profile and store, as before. |
| `materials` | (`profile_id`, `id`) | `data jsonb`: the whole `StoredMaterial` | `created_at` indexed for listing. |
| `tutor_keys` | `profile_id` | `key` | Plain text, as in the file. Encrypt before hosting (§7). |
| `evidence_events` | `id` | `profile_id`, `at`, `kind`, `payload jsonb`, `device_id`, `seq`, `recorded_at` | The append-only evidence log. `payload` is generic on purpose: the event types live in the domain layer. `device_id` and `seq` are for hub/desktop sync. No store reads or writes it yet. |

There are no foreign keys yet: a guest profile exists before its account, and the file stores never enforced them.
Add them once auth owns account and profile creation.

### Transactions

The database versions do read-change-write in a transaction with a row lock (`select … for update`):
`updateProfile`, every material change (outputs, attempts, chat), and saving a mock (insert, then trim to 20).
That fixes a real problem for hosting: two requests from the same student could previously overwrite each
other's change to `profiles.json`. `updateProfile` now goes through the repo's `update` in both modes, so the file
store also does its read-change-write with no `await` in between.

## 2. How to switch

| Setting | Values | Default |
|---|---|---|
| `MINDSPARK_STORE` | `file` or `db` | `file` |
| `DATABASE_URL` | a Postgres URL (Neon). When set with `MINDSPARK_STORE=db`, it is used. | unset |
| `MINDSPARK_DB_DIR` | PGlite folder, used with `MINDSPARK_STORE=db` when `DATABASE_URL` is unset | `.dev-data/db` |
| `MINDSPARK_DATA_DIR` | where the file stores keep their JSON (tests and the import use it) | `.dev-data` |

Try it locally with PGlite:

```bash
cd app-web
npm run db:import-dev -- --dry-run   # see what would be copied
npm run db:import-dev                # copy .dev-data into .dev-data/db (safe to repeat)
MINDSPARK_STORE=db npm run dev       # PowerShell: $env:MINDSPARK_STORE="db"; npm run dev
```

Back to files: unset `MINDSPARK_STORE`. The JSON files are never changed by the import, so switching back is safe,
but anything done while on the database stays in the database (there is no export back to JSON).

Hosted (Neon): set `DATABASE_URL` and `MINDSPARK_STORE=db`, run `npm run db:migrate` once per release before the new
code serves, then `npm run db:import-dev -- --from <folder>` for any desktop data being moved online.

Changing the schema: edit `schema.ts`, run `npm run db:generate`, check the new file in `migrations/`. PGlite applies
pending migrations when it opens; Neon gets them from `db:migrate`.

## 3. Run modes

The plan's `MINDSPARK_MODE=hosted|hub|desktop` is not built yet; today the storage part of it is these settings:

| Mode | Storage settings | Database |
|---|---|---|
| hosted | `MINDSPARK_STORE=db`, `DATABASE_URL=…` | Neon, WebSocket pool driver (`drizzle-orm/neon-serverless`), which supports transactions |
| hub | `MINDSPARK_STORE=db`, `MINDSPARK_DB_DIR=<folder>` | PGlite in the server process |
| desktop | same as hub (or `file` until the installer exists) | PGlite |
| development (today) | nothing | JSON files |

When `MINDSPARK_MODE` lands it should set these defaults, not replace them.

**PGlite is one process per folder.** It has no server and no file lock: two processes opening the same folder will
corrupt it. A hub runs one `next start`. `getDb()` keeps its handle on `globalThis` so Next's dev reloads do not open
the folder twice. Do not run `db:import-dev` against a folder a running server has open; stop the server first.

## 4. PGlite spike result

Measured with `npm run db:spike` on the development machine (Windows 11, Node 26.13, x64):

| | Result |
|---|---|
| Versions | `@electric-sql/pglite` 0.6.3 (reports PostgreSQL 19.0, wasm32), `drizzle-orm` 0.44.7, `drizzle-kit` 0.31.10, `@neondatabase/serverless` 1.1.0 |
| Runs in Node on Windows | Yes, inside `tsx` scripts, Vitest (node environment) and `next dev` (with `serverExternalPackages: ["@electric-sql/pglite"]`) |
| First open of a new folder (initdb + migrations) | 3.0 s warm, 8.2 s on the very first run (cold disk and WebAssembly compile) |
| Reopen an existing folder | 130–220 ms |
| Write 1,000 evidence rows + 1 profile | 70–110 ms |
| Persists across close and reopen | Yes (profile and events read back after reopen) |
| Folder size, empty schema plus the test rows | 38.8 MB (almost all of it is Postgres's own catalog from initdb; it grows slowly with data) |
| Same schema and migrations as Neon | Yes: the drizzle-kit SQL in `migrations/` is applied by the PGlite migrator unchanged |
| In the app | Signed up, logged out and logged back in with `MINDSPARK_STORE=db` on `next dev`; the account and profile rows were in PGlite and no JSON file was written |

Windows notes: nothing special was needed; paths with spaces work. npm's install-script approval prompt does not
affect PGlite (it has no install script). The first sign-up on a fresh folder took about 12 s in dev, most of it Next
compiling the route plus initdb; later requests are normal.

Conclusion: PGlite works for the hub and desktop modes. One Drizzle schema and one set of migrations run on both
PGlite and (by type, and by being plain Postgres SQL) Neon. The Neon path compiles and is covered by types but has not
been run against a real Neon database from here; do that once with a Neon branch before hosting.

## 5. The async decision

The database drivers are asynchronous, but several store functions were synchronous: `readProfileById`,
`writeProfileById`, the whole accounts store, the mock store and the materials store. Three ways were considered:

1. **Make the interfaces async and add `await` at each caller.** Every caller was already inside an async function
   (Server Components, Server Actions, Route Handlers), so each change is one word and TypeScript flags misuse of a
   promise in a condition or property access.
2. Keep sync signatures over an in-memory cache filled at start, writing to the database in the background. Wrong for
   hosting: several server instances would each hold a stale copy, and a background write can be lost when a
   serverless function ends.
3. Keep sync signatures by blocking on a worker thread (`Atomics.wait`). Blocks the event loop on every query, which
   is unacceptable for Neon over the network, and fragile under Next's bundler.

**Chosen: 1.** The ripple was 21 caller files, all mechanical (`x = f()` → `x = await f()`). They are:

- Accounts: `app/(auth)/layout.tsx`, `app/(student)/profile/page.tsx`, `features/auth/server/actions.ts`,
  `lib/server/exams/access.ts`.
- Profiles by id: `features/auth/server/actions.ts`.
- Mocks: `app/(student)/utme/page.tsx`, `app/(student)/utme/mock/page.tsx`, `app/(student)/utme/mock/[id]/page.tsx`,
  `app/(student)/utme/mock/[id]/review/page.tsx`, `app/(student)/ssce/[subject]/page.tsx`,
  `app/(student)/ssce/mock/[id]/page.tsx`, `app/(student)/ssce/mock/[id]/review/page.tsx`,
  `features/utme/server/mock-actions.ts`, `features/ssce/server/mock-actions.ts`.
- Materials: `app/(student)/study-lab/page.tsx`, `app/(student)/study-lab/[id]/page.tsx`,
  `app/api/v1/materials/route.ts`, `app/api/v1/materials/topic/route.ts`, `app/api/v1/materials/[id]/ask/route.ts`,
  `app/api/v1/materials/[id]/generate/route.ts`, `features/study-lab/server/actions.ts`,
  `features/study-lab/server/chat-actions.ts`.

`resetProfile` now awaits the clearing of keys, materials and mocks. `hashPassword` and `verifyPassword` stay
synchronous (they do no I/O).

## 6. Tests

- `lib/server/profile/store.test.ts`, `lib/server/exams/mock-store.test.ts`, `lib/server/materials/store.test.ts` are
  the store contract suite. Each runs `describe.each(["file", "db"])`, every mode in its own temporary folder (PGlite
  in a temporary folder for `db`), through the stores' public functions with `next/headers` cookies stubbed
  (`tests/helpers/`). They cover sessions, defaults for older profiles, concurrent updates, reset clearing every
  related store, tutor keys, accounts (duplicate email, lookup by profile, password check), mock ordering, the active
  session and grace period, the 20-session cap, UTME/SSCE separation, and all the materials rules.
- `lib/server/db/import-dev-data.test.ts` imports `tests/fixtures/dev-data/` into PGlite: dry run, a full import that
  keeps ids, hashes, dates and mock order and leaves the files byte-for-byte unchanged, a second run that imports
  nothing (and does not overwrite a profile changed in the database), and `--overwrite`.

These files use `// @vitest-environment node`; PGlite does not start under jsdom.

## 7. Before hosting (not done here)

- **Auth** (§8): sessions in `auth_sessions`, rate limiting stored in the database, then foreign keys.
- **Tutor keys** are plain text. Encrypt with a server key (AES-GCM, key from the environment) or stop storing student
  keys when hosted.
- **Neon**: run the migrations and the contract suite against a Neon branch once (`DATABASE_URL=… MINDSPARK_STORE=db`).
  Serverless Postgres needs the pooled connection string.
- **Evidence log store**: the table exists; its store (append, list by profile) belongs with the evidence event work.
- **Backups**: a hub's PGlite folder should be copied while the server is stopped, or dumped with `pg_dump`-style
  export from PGlite, until sync to the cloud exists.

## 8. Authentication recommendation

Requirement recap (plan §11.5 and §9 Q13–14): app-owned sign-in, sessions in our own database, username and password
for secondary students (recovery through a parent or school), email for university students, the same code working
offline on a hub (PGlite) and hosted (Neon), rate limiting and lockout on sign-in, and parent and school accounts later.

| | Auth.js (NextAuth v5) | Better Auth (1.x) |
|---|---|---|
| Status | The Auth.js site now says the project "is now part of Better Auth" and links a migration guide. v5 has been beta for a long time. | Actively developed; stable 1.6 docs, 1.8 in beta at the time of writing. |
| Password sign-in | Credentials provider only. Its docs recommend OAuth, magic links or passkeys where possible and leave hashing, rate limiting and reset to you. | Built in: `emailAndPassword` with hashing, reset and verification flows. |
| Username sign-in | Do it yourself inside `authorize`. | `username()` plugin: `signIn.username`, normalisation, length and validator options, an option to switch off the availability check (prevents finding out who has an account). |
| Sessions in our DB | Credentials sign-in is JWT-only by default; database sessions with Credentials need workarounds. | Database sessions are the default, stored through the adapter. |
| Our database | Drizzle adapter, Postgres. | Drizzle adapter with `provider: "pg"`; it takes our Drizzle instance, so it is the same for PGlite and Neon. Its CLI generates the tables into our schema. |
| Offline hub | Works (no external calls needed for Credentials). | Works: nothing calls out for email/username sign-in. |
| Rate limiting | None; build it. | Built in, per path (sign-in paths are stricter by default), stored in memory, the database or secondary storage. Use database storage so hosted instances share the counters. |
| Lockout | Build it. | Not a built-in account lockout; add it with a `before` hook on sign-in paths backed by a small table (we already lock after 5 failures for 10 minutes in memory). |
| Parents and schools later | Build roles and links yourself. | `organization` plugin (schools as organisations with members and roles), `admin` plugin, and custom fields; a parent–child link is a small table of our own either way. |

**Recommendation: Better Auth**, with the Drizzle adapter (`provider: "pg"`), database sessions, the `username`
plugin for secondary students, email and password for university students, and database-backed rate limiting plus a
small lockout hook. Reasons: it covers our two sign-in styles and rate limiting out of the box, keeps sessions in our
own tables on both PGlite and Neon through the Drizzle instance we already have, and has a path to schools as
organisations. Auth.js would mean writing most of that ourselves on a Credentials provider its own docs discourage,
and the project has folded into Better Auth.

Points to check in the spike for auth:
- Better Auth's user table requires an email. Secondary students without one need either an optional-email
  configuration or a non-deliverable placeholder (for example `<username>@students.mindspark.invalid`) that is never
  shown or mailed; decide before the first migration.
- Map our existing scrypt hashes: Better Auth lets you supply custom `password.hash`/`password.verify`, so current
  accounts can keep their hashes (our `salt:hash` format) and log in unchanged.
- Our profile id must stay the key everything else uses. Keep `profiles` as is and link the auth `user` to it
  (a `profile_id` field on the user), rather than re-keying profiles.
- Run its rate limiter with `storage: "database"` and confirm it on PGlite.

Sources: [Better Auth username plugin](https://www.better-auth.com/docs/plugins/username),
[Better Auth rate limit](https://www.better-auth.com/docs/concepts/rate-limit),
[Better Auth Drizzle adapter](https://better-auth.com/docs/adapters/drizzle),
[Auth.js Credentials provider](https://authjs.dev/getting-started/authentication/credentials).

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
  lib/server/accounts/account-repo.ts     local accounts (file mode only; db mode uses lib/server/auth, §8)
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
| `auth_users` | `id` | `name`, `email` (unique; a never-mailed placeholder for username accounts), `username` (unique), `display_username`, `profile_id` (unique), `email_verified`, timestamps | Better Auth's user. `profile_id` links it to `profiles`. See §8. |
| `auth_accounts` | `id` | `user_id` → `auth_users` (cascade), `provider_id` (`credential`), `account_id`, `password` (scrypt `scrypt:N:r:p:salt:hash`; older rows `salt:hash`), OAuth columns unused | Better Auth's credentials. |
| `auth_sessions` | `id` | `token` (unique), `user_id` → `auth_users` (cascade), `expires_at`, `ip_address`, `user_agent` | One row per signed-in browser; deleted on sign-out. |
| `auth_verifications` | `id` | `identifier`, `value`, `expires_at` | Required by Better Auth; unused (no email flows). |
| `auth_rate_limits` | `id` | `key` (unique: ip + path), `count`, `last_request` | Better Auth's rate-limit counters, shared by every instance. |
| `auth_lockouts` | `key` (`username:<name>` / `email:<address>`) | `failures`, `first_failure_at`, `locked_until` | Ours: the per-name lockout. |
| `mock_sessions` | (`profile_id`, `store`, `id`) | `data jsonb`, `deadline`, `submitted_at`, `saved_at` | `store` is `utme-mocks` or `ssce-mocks`. Newest `saved_at` first; only 20 kept per profile and store, as before. |
| `materials` | (`profile_id`, `id`) | `data jsonb`: the whole `StoredMaterial` | `created_at` indexed for listing. |
| `tutor_keys` | `profile_id` | `key` | AES-256-GCM sealed (`enc:v1:…`, bound to the profile id), as in the file. Older plain-text rows are sealed on first read. |
| `evidence_events` | `id` | `profile_id`, `at`, `kind`, `payload jsonb`, `device_id`, `seq`, `recorded_at` | The append-only evidence log. `payload` is generic on purpose: the event types live in the domain layer. `device_id` and `seq` are for hub/desktop sync. Read and written by `lib/server/evidence/db-store.ts`. |

There are no foreign keys yet: a guest profile exists before its account, and the file stores never enforced them.
Add them once auth owns account and profile creation.

### Transactions

The database versions do read-change-write in a transaction with a row lock (`select … for update`):
`updateProfile`, every material change (outputs, attempts, chat), and saving a mock (insert, then trim to 20).
That fixes a real problem for hosting: two requests from the same student could previously overwrite each
other's change to `profiles.json`. `updateProfile` now goes through the repo's `update` in both modes, so the file
store also does its read-change-write with no `await` in between.

Mock sessions (UTME, SSCE) are changed only through `updateMockWith(profileId, id, fn)`: `fn` gets the stored
session and returns `{ result, write? }`, and the read and write happen in one transaction holding the session's row
lock, so a view ping, an autosave, the submission and the coach summary cannot lose each other's change across
servers. File mode uses an in-process lock (`session-lock.ts`) instead. Keep `fn` quick: slow work (a model call)
goes before it.

`inTransaction(fn)` (`lib/server/db/client.ts`) runs `fn` in one transaction and makes every `getDb()` inside it
return that transaction (AsyncLocalStorage), so stores join it without a handle being passed through them; nested
calls become savepoints. A bring-progress import uses it to write every store at once (`lib/server/portable/transfer.ts`).
On PGlite this also matters for correctness: PGlite runs one transaction at a time, so a query on the shared handle
from inside a transaction would wait for itself.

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

It copies profiles, accounts, tutor keys, exam sessions, materials, vivas, boards, and teachers with their classes,
members, tests and answers. A class comes across whole, and only if the database does not have it: a second run never
puts back a student who has left since. The evidence log is not copied.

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

The step-by-step list for the hosting day (environment variables, proxy, https, the Neon test plan) is
[hosting-checklist.md](hosting-checklist.md).

- **Auth**: built (§8). Still to do: foreign keys from the profile-keyed tables to `profiles`, and recovery through a parent or school.
- **Tutor keys**: done. Encrypted at rest with AES-256-GCM (`lib/server/secrets/`), key derived with HKDF from
  `MINDSPARK_SECRET_KEY`; set it when hosting (required with Neon) and keep it, or stored keys become unreadable and
  students enter them again. Without it (development, hub, desktop) one is generated into `.dev-data/secret-key`.
- **Neon**: run the migrations and `npm run db:smoke` against a Neon branch once (hosting checklist §5).
  Serverless Postgres needs the pooled connection string.
- **Backups**: a hub's PGlite folder should be copied while the server is stopped, or dumped with `pg_dump`-style
  export from PGlite, until sync to the cloud exists.

## 8. Authentication (built)

Requirement recap (plan §11.5 and §9 Q13–14): app-owned sign-in, sessions in our own database, username and password
for secondary students (recovery through a parent or school, later), email for university students, the same code
working offline on a hub (PGlite) and hosted (Neon), rate limiting and lockout on sign-in.

**Chosen: Better Auth 1.7** (Auth.js has folded into Better Auth and its Credentials provider is discouraged by its own
docs), with its Drizzle adapter (`provider: "pg"`) on our existing Drizzle handle, so PGlite and Neon behave the same.
`drizzle-orm` went from 0.44 to 0.45 for its peer range.

### Layout

```
app-web/lib/server/auth/
  index.ts            the one interface: currentProfileId, ensureProfileId, currentAccount, accountForProfile,
                      isTaken, signUp, signIn, signOut. Adds the lockout and the guest cookie to either backend.
  types.ts            AuthBackend, AccountSummary, outcomes
  file-backend.ts     file mode: local accounts (.dev-data/accounts.json), the profile cookie is the session
  db-backend.ts       database mode: Better Auth, called in-process
  better-auth.ts      the Better Auth configuration
  instance.ts         one Better Auth per database handle; the cookie-signing secret
  password.ts         scrypt salt:hash, async (used by both modes and by Better Auth)
  lockout-store.ts    failed sign-ins: memory (file mode) or auth_lockouts (db mode)
  cookies.ts, request-context.ts   cookie helpers; client address, Origin and cookies of the request
  import-accounts.ts  local account → Better Auth tables, for db:import-dev
app-web/lib/domain/auth/   validation (usernames, emails, passwords), common-passwords, lockout policy (pure)
```

`lib/server/profile/store.ts` and `tutor-key-store.ts` ask `currentProfileId()` / `ensureProfileId()` and no longer
read a cookie. Pages, features and the access checks use `currentAccount()`.

### Decisions

- **Tables.** Better Auth's four models plus its rate-limit model are mapped to `auth_users`, `auth_accounts`,
  `auth_sessions`, `auth_verifications`, `auth_rate_limits` (property names are Better Auth's field names). The old
  `accounts` table and the placeholder `auth_sessions` were **replaced**, not kept alongside: two tables of credentials
  would drift. Migration `0001` creates the new tables and copies every row of `accounts` into `auth_users` and
  `auth_accounts` (same ids, same hashes; a placeholder email if a row had none), `0002` drops the old tables, `0003`
  creates the new `auth_sessions`. (Three files only because drizzle-kit asks interactively when one migration both
  drops and creates a table of the same name.) Tested in `legacy-migration.test.ts`.
- **Profile link.** `auth_users.profile_id` (unique) points at `profiles.id`; profiles were not re-keyed. It is set by a
  `databaseHooks.user.create.before` hook from an AsyncLocalStorage value our server sets around the call, and is
  `input: false`, so no request body can choose it.
- **Usernames without email.** Better Auth requires an email. Username accounts get `u-<uuid>@no-email.mindspark.invalid`
  (`.invalid` is reserved: nothing is ever delivered). It is never shown; sign-up refuses `.invalid` addresses and
  sign-in refuses them before Better Auth sees them, so the placeholder is not a second way in.
- **Passwords.** Better Auth is configured with our own `hash`/`verify` (`lib/server/auth/password.ts`), so both modes
  share one hashing module. New hashes are `scrypt:N:r:p:salt:hash` (hex, 64-byte key) with N=2^15, r=8, p=3, one of
  OWASP's equivalent scrypt settings: 32 MiB of memory per hash, about 0.2 s, and at most 4 at once per server process
  (libuv's thread pool), so 128 MiB at peak. The older `salt:hash` format (N=16384, r=8, p=1), used by
  `.dev-data/accounts.json` before, still verifies, so imported and migrated accounts log in with the same password;
  any hash weaker than today's settings is **re-hashed on the next good sign-in** (`needsRehash`), in both modes. Rules: 8–128 characters, not on a
  short common-password list (`lib/domain/auth/common-passwords.ts`), not equal to the username. No composition rules.
- **Handler not mounted.** There is no `/api/auth/*` route. Sign-up, sign-in and sign-out are Next server actions that
  build a `Request` with the browser's address (`X-Forwarded-For`), Origin, Sec-Fetch-Site and cookies, call
  `auth.handler()` in-process and copy the `Set-Cookie` headers onto the response. That keeps Better Auth's **rate
  limiter and origin/CSRF check** in force (they run only in the handler, not in `auth.api.*`), and leaves no public
  endpoint. The current session is read with `auth.api.getSession` (once per request, React `cache`).
- **CSRF.** Two layers: Next's own Origin-vs-Host check on server actions, and Better Auth's origin check with the
  trusted origin set per call to this server's own origin (`MINDSPARK_PUBLIC_URL`, else the Host header). Better Auth
  turns its check off under test by default; we set `disableOriginCheck: false` so tests exercise it.
- **Rate limiting**, narrowest first. (1) Per client address + username or email: 10 sign-in attempts a minute, any
  outcome (`lib/domain/auth/rate-limit.ts`, `attempt-store.ts`; memory in file mode, rows in `auth_rate_limits` under
  `mindspark:` keys in db mode). (2) The **lockout**: 5 wrong passwords for a username or email within 10 minutes
  locks that name for 10 minutes from every address, counted for names that do not exist too, so it reveals nothing.
  (3) Better Auth's per-address ceiling (`storage: "database"`, db mode): 150 sign-ins and 90 sign-ups a minute.
  Deliberately loose: a whole class of 60 behind one school router must be able to sign up or sign in within a
  minute, with room for typos (tested). (1) and (2) are what protect a single account.
- **Cookies.** Session cookie `mindspark.session_token`: httpOnly, SameSite=Lax, path `/`, 30 days, **sliding**: once a
  session is past half its life (15 days), the student's next saved change extends the row and re-sends the cookie
  for another 30 days, so an active student is never signed out. That happens in `ensureProfileId()`, which every
  profile write goes through and which only runs in Server Actions and Route Handlers: Server Components cannot set
  cookies, and middleware runs on the edge runtime, which cannot open PGlite. Page reads pass `disableRefresh`, so
  the row never moves without the cookie. Guests' `mindspark-session` cookie (a year, and in file mode also the
  account's session) slides the same way, with `mindspark-session-at` recording when it was set. Secure when the request came over https or `MINDSPARK_PUBLIC_URL` is https (then also the `__Secure-`
  prefix). A hub on plain http on a LAN cannot use Secure cookies; that is expected.
- **Guests.** The `mindspark-session` cookie still holds a guest's profile id in both modes. In database mode,
  signing in clears it, and an id that belongs to an account is ignored if found there, so knowing a profile id is
  not enough to use it. Sign-up adopts the guest profile, as before.
- **Errors.** One message for wrong password and unknown name ("That username and password don't match."), one for a
  lock, one for the rate limit. Sign-up does say when a username or email is taken (it has to); that is rate-limited.
- **Recovery.** Not built. The login page says "Ask your teacher or the person who set up your account." No email is sent.

### Settings

| Setting | Meaning |
|---|---|
| `BETTER_AUTH_SECRET` | Signs session cookies. Required with `DATABASE_URL` (hosted). Without it, a hub or desktop creates `<MINDSPARK_DATA_DIR>/auth-secret` on first use. Losing it signs everyone out. |
| `MINDSPARK_PUBLIC_URL` | The address students use. https turns on Secure cookies; it is also the trusted origin. |
| `MINDSPARK_TRUSTED_PROXY_HOPS` | Proxies that append to `X-Forwarded-For` (default 1: the last entry is the client). |

### Moving local accounts

`npm run db:import-dev` now copies `.dev-data/accounts.json` into `auth_users` + `auth_accounts` with the hash
unchanged (skipped if the email, username or profile already has a user). `import-dev-data.test.ts` and
`auth-modes.test.ts` check that an imported account logs in with its old password.

### Risks and follow-ups

- Neon has still not been run for real; run the contract suite against a Neon branch before hosting.
- scrypt parameters match the old file (N=2^14, r=8). Raising them needs a versioned hash format and rehash on login.
- `getSession` extends a session in the database daily, but the cookie's own max-age is only re-sent on sign-in, so a
  browser forgets the cookie 30 days after signing in even if active. Re-issue it from a route if that matters.
- A school behind one public address shares the per-address limit (30 sign-ins a minute). Raise `RATE_LIMITS` in
  `better-auth.ts` if classes report "Too many tries from this device".
- Nothing deletes expired `auth_sessions` rows yet (Better Auth ignores them); add a periodic cleanup when hosting.

# Hosting checklist

What a hosted Mindspark (thousands of students, Postgres on Neon) needs before the first student signs in. Design
background is in [database-design.md](database-design.md); this page is the list to work through on the day.

## 1. Environment variables

Set these on every server instance. Values marked *secret* go in the host's secret store, never in git.

| Variable | Required | What it is |
|----------|----------|------------|
| `MINDSPARK_STORE` | yes | `db`. The default, `file`, is for one laptop and is not a security boundary. |
| `MINDSPARK_MODE` | no | `hosted` is the default and right here. Saved topics need https; `/sw.js` must reach students uncached by any proxy. |
| `DATABASE_URL` | yes, *secret* | Neon's **pooled** connection string (`…-pooler…`, `sslmode=require`). With it set the app uses Neon; without it, PGlite. |
| `BETTER_AUTH_SECRET` | yes, *secret* | Signs session cookies. 32+ random characters (`openssl rand -base64 32`), the same on every instance. Changing it signs everyone out. The app refuses to start sign-in on Neon without it. |
| `MINDSPARK_SECRET_KEY` | yes, *secret* | Encrypts students' own tutor API keys at rest (AES-256-GCM). 32+ random characters, **different** from `BETTER_AUTH_SECRET`, the same on every instance. Keep a copy: if it is lost or changed, stored tutor keys can no longer be read and students must enter them again. Refused on Neon if unset. |
| `MINDSPARK_PUBLIC_URL` | yes | The site's public origin, e.g. `https://app.mindspark.ng`. Used as the trusted origin for the CSRF check, and an `https://` value turns on Secure (`__Secure-`) cookies. |
| `MINDSPARK_TRUSTED_PROXY_HOPS` | if more than one proxy | How many proxies sit in front of the app (default 1). See §2. |
| `CLOUD_AI_BASE_URL`, `CLOUD_AI_API_KEY`, `CLOUD_AI_MODEL` | optional, key *secret* | The school's own online model for the tutor and marking, set together. `CLOUD_AI_TIMEOUT_MS` optional (default 25 s). |
| `OPENAI_API_KEY` | optional, *secret* | Alternative online model (OpenAI); `OPENAI_TUTOR_MODEL` sets the model for tutor replies (default `gpt-4o`), `OPENAI_CAREFUL_MODEL` the model for anything with a right answer: homework (photo, placing, solving), all marking, the coach's summary, study lab, viva and notes on a drawing (default `gpt-5.6-luna`; its first name, `OPENAI_DRAWING_MODEL`, still works), and `OPENAI_HELPER_MODEL` the model for small jobs: follow-up chips, scope check, drafting (default `gpt-4o-mini`). |
| `AI_GLOBAL_DAILY_USD` | strongly advised | The whole app's online model spend per Lagos day, in US dollars (default 100; `0` turns the ceiling off). See §8. |
| `AI_LIMIT_SECONDARY_CHAT_USD`, `AI_LIMIT_UNIVERSITY_CHAT_USD`, `…_EXAM_USD`, `…_STUDY_USD` | no | One student's daily allowances on the operator's key. Defaults in §8. |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | no | A local model. Usually absent on a hosted server; students with their own key use that instead. |
| `CONTENT_DB_PATH` | if not at `data/content.db` | The undergraduate content database (SQLite, read-only at run time; see SETUP.md for the bundle). Without it, undergraduate courses have no lessons. |
| `MINDSPARK_DATA_REGION` | yes | Where data is held, in plain words, shown on `/privacy` ("in Neon's Frankfurt region, Germany"). Without it the notice says "on servers chosen by the school or operator". |
| `MINDSPARK_PRIVACY_CONTACT` | yes | Where a parent writes to ask for a child's data to be downloaded or deleted (an email address; shown as a link on `/privacy`). Without it the notice says "ask the school that gave you Mindspark". |
| `NODE_ENV` | yes | `production` (`next start` sets it). |
| `UV_THREADPOOL_SIZE` | optional | Password hashing runs on Node's thread pool, 4 threads by default: at most 4 hashes (32 MiB each, about 0.2 s) at once per process, so roughly 20 sign-ins a second per process. Raise to 8 only if the machine has the cores and memory (8 × 32 MiB). |

Not used when hosted: `MINDSPARK_DB_DIR`, `MINDSPARK_DATA_DIR` (local folders). Without `DATABASE_URL`, the app makes
`auth-secret` and `secret-key` files in `.dev-data/`; that is for a hub or laptop only.

## 2. The reverse proxy and the client address

Sign-in limits are per client address (a loose per-address ceiling, and 10 attempts a minute per address + name), so
the address must be one the browser cannot choose.

- The proxy or load balancer in front of the app **must set `X-Forwarded-For` itself, from the connection's address,
  overwriting whatever the browser sent**. Never pass a client-supplied value through. The app reads the entry
  `MINDSPARK_TRUSTED_PROXY_HOPS` from the right (default: the last one), so with one proxy that overwrites, it sees the
  real client. Check what your host does: Vercel overwrites the header; nginx needs
  `proxy_set_header X-Forwarded-For $remote_addr;` (not `$proxy_add_x_forwarded_for`, which appends). A single proxy
  that appends (some cloud load balancers do) is still read correctly, because its own entry is the last one, but
  overwriting is the rule: it leaves nothing for a mistake in the hop count to expose.
- With two proxies (e.g. a CDN in front of a load balancer), set `MINDSPARK_TRUSTED_PROXY_HOPS=2` and make sure the
  outer one overwrites.
- The proxy must also pass `Host` (or `X-Forwarded-Host`) and `X-Forwarded-Proto`, and must not strip `Origin` or
  `Sec-Fetch-Site`: the CSRF check uses them.
- A whole school behind one router shares an address. The ceiling (150 sign-ins, 90 sign-ups a minute per address)
  lets a class of 60 in at once; it is in `lib/server/auth/better-auth.ts` (`RATE_LIMITS`) if a school is bigger.

## 3. https and cookies

- Serve the site over **https only**, and set `MINDSPARK_PUBLIC_URL` to the `https://` origin. Session cookies are then
  Secure and `__Secure-` prefixed, httpOnly, SameSite=Lax. Redirect http to https at the proxy.
- Secure cookies need https. A **school hub served over plain http** on the LAN cannot use them: there the cookies are
  sent without Secure (expected), and anyone on the same network can read them. Use https on a hub if the network is
  shared with people who should not sign in as students.

## 4. Database

- Run the migrations once per release, before the new code takes traffic: `DATABASE_URL=… npm run db:migrate`.
  The app does not migrate Neon on start (it does for PGlite).
- Expired sessions, spent lockouts and old rate-limit rows are swept by the app itself, at most once an hour per
  instance, on sign-in. No cron job is needed.
- Backups: turn on Neon's point-in-time restore for the production branch.
- Moving a hub's or laptop's data in (`npm run db:import-dev`): tutor keys are copied as stored, sealed with that
  machine's secret (`MINDSPARK_SECRET_KEY` there, else its `.dev-data/secret-key`). They open on the hosted server
  only if its `MINDSPARK_SECRET_KEY` is that same value; otherwise those students enter their keys again. Everything
  else is unaffected.
- Moving one laptop student online (no server access needed): on the laptop, Profile → Your data → Download my
  progress gives a `.mindspark` file; on the hosted app the student creates an account and, before answering anything,
  uses Profile → Your data → Bring progress from another device. An account that already has progress refuses a file
  (no merging until sync is built). The file never carries the password or the tutor key, so the student signs up with
  a new password and saves their key again. Imports show on Profile and on the report ("brought from another device
  on …") and as an `import` evidence event. Tell schools this before the first hosted week; the request body of
  `POST /api/v1/profile/import` can be up to 20 MB, so allow that at the proxy.

- Mock sessions are changed only through `updateMockWith` (`lib/server/exams/mock-store.ts`): in database mode a
  transaction holding the session's row lock (`SELECT … FOR UPDATE`), so a view ping, an autosave, the submission and
  the coach summary never lose each other's changes, whichever server each lands on. A bring-progress import is one
  transaction, under an advisory lock on the account. Both hold a pooled connection only while they run (milliseconds).

## 5. Neon has not been tested yet

Everything above has run against PGlite (the same schema and migrations), not against a real Neon database. Before
students arrive, on a Neon **branch** (not production):

1. Create the branch, and on it a database (or role) whose name says what it is for, e.g. `mindspark_smoke`: a Neon
   connection string does not carry the branch name, so `db:smoke` reads the database and role names instead. Set
   `DATABASE_URL` to its pooled string, plus `MINDSPARK_STORE=db`, `BETTER_AUTH_SECRET`, `MINDSPARK_SECRET_KEY` and
   `MINDSPARK_PUBLIC_URL`. The server needs Node 22 or later (the Neon driver uses Node's built-in WebSocket).
2. `npm run db:migrate`; it should apply every file in `lib/server/db/migrations/` and be a no-op the second time.
3. `npm run db:smoke`. It runs the app's own code against the branch: checks every migration is applied (applying any
   that are missing, and saying so), signs up a username student, signs out and back in (and checks the stored hash is
   `scrypt:32768:8:3:`), saves and reads a profile, saves and reads a tutor key (and checks the row starts `enc:v1:`),
   starts an SSCE objective paper, autosaves it, makes 20 changes to it at once (spread over the pool's connections,
   so this is the cross-connection test of the row lock that PGlite cannot do), submits it, then deletes every row it
   made and checks that none is left. It refuses a database or role named like production, and anything it cannot
   tell is a test, unless `-- --i-know-this-is-not-production` is passed. With no `DATABASE_URL` it rehearses the same
   run on a fresh PGlite folder (this is what was run on the laptop).
4. `npm run build && npm run start` with those variables, behind https. By hand: sign up a username student and an
   email student, sign out, sign in, answer questions, save a tutor key, sit a short UTME mock, sign out.
5. Check the rows: `auth_sessions` has one row per signed-in browser, `tutor_keys.key` starts with `enc:v1:`, and
   `auth_accounts.password` starts with `scrypt:32768:8:3:`.
6. Load: sign in 60 accounts from one address within a minute (all succeed), then 5 wrong passwords for one name
   (locked), and watch Neon's connection count and the app's memory while doing it.
7. Restart the app and confirm students stay signed in (sessions are in the database, the secret is unchanged).

When that passes, repeat 2 and 4 on the production branch before opening it to schools. Do not run `db:smoke` there.

## 6. More than one app server

What each server keeps to itself, checked in round 5. Everything a student owns (profile, sign-in, sessions, tutor key,
mock sessions, study-lab materials, the evidence log) is in Postgres in database mode, and nothing is written to the
server's disk when `DATABASE_URL` is set (`auth-secret` and `secret-key` files are refused on Neon; study-lab uploads
are read in memory and only their text is stored).

Shared already (nothing to do):
- Sign-in limits and lockouts: `auth_rate_limits` and `auth_lockouts`, one count for every server. Better Auth's own
  limiter uses the database too.
- The hourly sweep of expired sessions and spent rate-limit rows runs on each server; the deletes are idempotent.
- Mock-session changes and imports: row and advisory locks (§4).
- Live Arena rooms: each room is one `arena_rooms` row, changed under its row lock. Each server re-reads the rooms it is
  showing every 1.5 s, so players on different servers see each other a second or two late. Game screens hold one
  server-sent-events response open per player (`/api/v1/arena/rooms/<code>/stream`): the proxy must not buffer it, and a
  host that stops long responses (`maxDuration` 300 s on Vercel) is fine, because the browser reconnects.
- Profile changes: every action that changes learning state (answers, quizzes, UTME and WAEC/NECO practice, theory,
  mocks, plans, memory, Teach Me Back, settings, school) goes through `updateProfile`, a row lock on the profile, so
  two requests from one student at once both count. A guard test stops app code calling `writeProfile`.
- Caches that are only caches (content index, UTME/SSCE content, the cloud-model lookup, the local-model probe, the
  study lab's "this provider failed, skip it for this run", which lasts one request): a cold server just rebuilds them.
  Every server needs the same content and the same `data/content.db`.

To do on the day:
- **Same build and `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` on every server.** Next.js encrypts server-action references
  with a key made at build time; servers built separately, or a rolling deploy that mixes two builds, answer "Failed to
  find Server Action" to a page from the other one. Build once and ship that build everywhere, set
  `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (32 random bytes, base64, secret, the same everywhere), and let a deploy finish
  before sending traffic, or expect students on an old page to reload once.
- **Proxy timeouts for streaming.** The tutor and the study lab stream for up to a minute or two
  (`/api/v1/materials/[id]/generate` writes a guide part by part). Set the load balancer's idle timeout to at least
  120 s and do not buffer responses.
- **PGlite is one process.** Database mode without `DATABASE_URL` (a hub) must run exactly one app process per
  `MINDSPARK_DB_DIR`; more servers means Neon (or another Postgres).

Known and accepted for now (on the plan's follow-up list, §12 "From round 5: scale"; per-student limits on model
calls are in §8):
- **Tutor suggestions are trusted per server.** A suggested question is skipped by the scope check only on the server
  that wrote it; on another it is checked like any message (one extra short model call; an on-topic question still passes). The coach
  summary's "one request at a time" is per server too: two servers may each write one (last one kept).
- **Starting a mock twice at once** on two servers can leave a second, unused session that simply expires.

## 7. Privacy and children's data (before the first school signs up)

The Nigeria Data Protection Act 2023 applies as soon as the app is hosted. What is built (round 5, `round5/privacy`):
the notice at `/privacy` (`content/legal/privacy-notice.json`), consent at sign-up (secondary students confirm a
parent or guardian knows; existing accounts are asked once), and Profile → Your data → Delete my account
(`deleteEverything` in `lib/server/erasure/`). What is not done and must be, by a person:

1. **Legal review of the notice.** The notice is a plain-words draft written by the team, **not legal advice**. Have a
   lawyer familiar with the NDPA 2023 read `content/legal/privacy-notice.json` (and the sign-up wording in
   `features/privacy/components/consent-checks.tsx`), then set `"legalReview": "done"`. If the wording changes in
   substance, change `"version"` to the new date: every signed-in student is then asked to agree again.
   **Round 11 added classes** (sections "If you join a teacher's class" and "What a teacher never sees") without changing
   the version, because students agree on the join screen itself (`/classes/join`), which lists the same things. Ask the
   reviewer three things: whether that agreement is enough for an under-18, whether an unverified adult may open a class
   (anyone can sign up as a teacher; a student sees only the name and school they typed), and how long class results may
   be kept (today: until the teacher deletes them, or the student leaves or deletes their account).
2. **Is a checkbox enough consent for under-18s?** Today the student ticks "a parent or guardian knows"; no parent
   details are collected (data minimisation). Ask the reviewer whether the Act needs verified parental consent for
   this kind of service, and whether school enrolment covers it (a school agreement may be the better basis).
3. **Set `MINDSPARK_DATA_REGION` and `MINDSPARK_PRIVACY_CONTACT`** (§1). Someone must read that mailbox and act on a
   parent's request within the time the Act allows; for now that person deletes from Profile together with the
   student, or (if the student can't) runs `deleteEverything(profileId)` from a one-off script after checking who is
   asking. There is no admin console.
4. **Backups.** The notice says copies in backups are overwritten when the backups expire. Set Neon's history
   retention (point-in-time restore window) to a stated number of days and put that number in the notice.
5. **Processors.** OpenAI (and any `CLOUD_AI_*` provider) receive students' text. Check their data processing terms
   (no training on API data, retention), and whether a cross-border transfer basis is needed; the notice names them
   from the environment.
6. **Logs.** A deletion logs only `[privacy] an account and all its data were deleted at <time>`. Make sure the
   host's request logs (which hold IP addresses and URLs) have a retention period too.

## 8. Online model spending

Every online call on the operator's key (`OPENAI_API_KEY`, or `CLOUD_AI_*` without a student key) goes through one
meter, `lib/server/ai/usage/meter.ts`. It records calls, tokens and an estimated cost per profile, Lagos day and feature
in `ai_usage` (never prompt or reply text). A student's own saved key and the local model are not counted or limited.

**Per-student allowances** (US dollars per Lagos day, reset at midnight West Africa Time). Features share three buckets,
so a used-up tutor does not block marking, and a long study guide does not eat the tutor:

| Bucket | Features | Secondary | University | Variables |
|--------|----------|-----------|------------|-----------|
| chat | tutor, its scope check and follow-up chips, Teach Me Back marking, sticky notes from a highlight | $0.12 | $0.15 | `AI_LIMIT_SECONDARY_CHAT_USD`, `AI_LIMIT_UNIVERSITY_CHAT_USD` |
| exam | WAEC/NECO theory pre-marking, the coach's written summary | $0.01 | $0.01 | `AI_LIMIT_SECONDARY_EXAM_USD`, `AI_LIMIT_UNIVERSITY_EXAM_USD` |
| study | Study lab (explain, questions, topic guides, ask), drafting | $0.02 | $0.06 | `AI_LIMIT_SECONDARY_STUDY_USD`, `AI_LIMIT_UNIVERSITY_STUDY_USD` |

What they buy. Tutor replies run on gpt-4o (chosen 21 December 2026 after a side-by-side test,
`reports/Tutor model comparison.html`); work with a right answer runs on gpt-5.6-luna and small jobs on gpt-4o-mini
(22 December 2026, tested on cases with known answers: `reports/AI answers check.html`). Measured through the app that day, a tutor turn costs about
$0.006: about 1,500 prompt tokens and 170 reply tokens on gpt-4o ($0.0057), plus the follow-up chips and the scope
check on gpt-4o-mini ($0.0003). So $0.12 is about 20 turns a day and $0.15 about 25. A theory pre-marking is about
$0.0003, so $0.01 is about 30. A homework photo is about $0.0007 (it was $0.005 on gpt-4o-mini, which counts a picture
as many more tokens), a Teach Me Back marking $0.001, and a topic guide with questions about $0.005, so $0.06 is about
twelve. The limits were left as they were.

To test the answers again after a model or price change: `npm run ai:check -- --env-file <file with the key>` (add
`--feature homework-solve --model <name> --repeat 3`). It makes real, paid calls (under $1 for everything), stops at
`--budget` dollars and is never part of the normal tests.

At 5,000 secondary students the most they could spend if every one used every allowance every day is about $650 a day
($0.13 each). Expected use is far lower: a typical student asks about 10 questions on about 15 days a month, about
$0.90 a month (₦1,300). If a third are active on a day at about $0.06 each, that is about $100 a day, roughly $3,000 a
month. Check the real figures with `npm run ai:usage` after the first week, and set the ceiling below from them.

**The global ceiling.** `AI_GLOBAL_DAILY_USD` (default $100) stops online calls for everyone until midnight Lagos time
once the day's estimated spend reaches it. At 80% the server logs one line per process:

    [ai-usage] WARNING: online model spend today (2027-01-05, Lagos) is $81.40, 81% of AI_GLOBAL_DAILY_USD=$100.00.

and at 100% a `[ai-usage] CEILING REACHED` line. No email is sent: route `[ai-usage]` lines to an alert in the host's
log service. With several app servers each process re-reads the day's total every 30 seconds, so the ceiling can be
passed by up to 30 seconds of calls.

**When a limit is met** nothing breaks: the tutor gives its lesson-based replies (and Socrates its offline plan),
Teach Me Back marks with the quick check, theory answers are self-marked, the coach shows its findings without the
summary, and the Study lab keeps everything already made. Each says so once, kindly. Exam papers never depend on a
model. Limits are checked before a call, so the last call of a day may go a little over.

**Prices** are in `lib/domain/ai-usage/prices.ts`. Update a row when a provider changes its price; an unlisted model is
priced high ($1 in, $3 out per million) so it can only make limits stricter. Costs are estimates; the provider's bill
is the truth, so compare the two in the first month.

**Shared replies.** A first-turn quick-question chip (for example "Break this question down step by step." on a chosen
option, or "Explain this simply" on a lesson) and the lesson's starter questions are the same for every student, so
their replies are cached for 30 days in `ai_reply_cache` under a hash of the whole prompt, and a cache hit costs
nothing even past a limit. Nothing a student typed, their learning memory or their history is ever in a cached prompt.

**Before launch:**

1. Set `AI_GLOBAL_DAILY_USD` to what the budget allows, and set a hard monthly limit in the OpenAI dashboard as a
   second line of defence (the app's figures are estimates).
2. Set `TUTOR_PROVIDER_ORDER=cloud,openai`. A hosted server has no local model; without this every call first tries
   one on localhost, and a student past a limit waits for that to fail before getting the fallback.
3. Point a log alert at `[ai-usage] WARNING` and `[ai-usage] CEILING REACHED`.
4. Run `npm run db:migrate` (migration `0004_ai_usage` adds `ai_usage` and `ai_reply_cache`).
5. Look at `npm run ai:usage` daily for the first two weeks; adjust allowances with the env variables, no deploy needed
   beyond a restart.

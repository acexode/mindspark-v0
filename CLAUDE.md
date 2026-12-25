# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

This repo contains two Next.js apps at the top level:

- **`app-web/`** — the active application. All real work happens here.
- **`maths-studio/`** — a stale pre-rename artifact (untracked in git, almost empty). The app was renamed `maths-studio` → `app-web`; ignore this directory unless the user explicitly points you at it.

All commands below run from `app-web/`.

```bash
cd app-web
npm install
npm run dev
```

No database or auth setup is required for local development — the student profile and local accounts are stored in `app-web/.dev-data/` (file-backed, session-cookie keyed). `MINDSPARK_STORE=db` switches to Postgres/PGlite with Better Auth.

## Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Run production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run test` | Vitest unit/guard tests (run once) |
| `npm run test:watch` | Vitest watch mode |
| `npm run test:e2e` | Playwright end-to-end journeys |
| `npm run content:validate` | Schema and reference integrity across all content |
| `npm run content:validate:tiers` | As above, plus per-subject coverage targets |
| `npm run content:report` | Coverage table and gap list |
| `npm run ai:check` | Real, paid model calls on cases with known answers (never in the test suite) |
| `npm run content:options` | Questions whose right answer is plainly the longest option |
| `npm run content:db:fix` | Make the corrections in `content/db-fixes/` in `data/content.db` |
| `npm run content:index` | Write the generated content manifest |
| `npm run package:windows` | Build the Windows package (laptop or school server) in `app-web/dist/windows/` |
| `npm run hub -- copy\|restore\|password` | School server tools, with the server stopped |
| `npm run hub:load` | 60 students at once against a production build |

Run a single Vitest file with `npx vitest run path/to/file.test.ts`; a single Playwright spec with `npx playwright test tests/e2e/student-journey.spec.ts` (add `E2E_CHANNEL=msedge` when Playwright's own Chromium is not installed; the e2e server runs with no model keys; after `npm run build`, `E2E_BUILT=1` runs the journeys on the build, which takes minutes and does not run out of memory as the dev server does). When `data/content.db` is missing, `tests/global-setup.ts` builds a stand-in from `scripts/lib/catalogue/` (the same builder as `npm run content:db:catalogue`) and points `CONTENT_DB_PATH` at it. Lint includes the type-aware `@typescript-eslint/no-floating-promises`: `await` a promise, or mark it `void` on purpose.

## Architecture

### Content-driven, not code-driven

The defining constraint of this codebase: **all educational content lives in `app-web/content/subjects/`, never in `.ts`/`.tsx` files.** Lessons, questions, and answer keys are JSON, validated against Zod schemas in [lib/content/schema.ts](app-web/lib/content/schema.ts). Guard tests in [tests/guards/content-guards.test.ts](app-web/tests/guards/content-guards.test.ts) fail the build if a question bank, answer key, or hardcoded route slug appears in source. Read [docs/content-authoring-guide.md](docs/content-authoring-guide.md) before touching anything under `content/` — it is the complete contract, including ID grammar and file layout.

Content hierarchy: `Subject → Topic → Subtopic → Objective`, with a `Lesson` (content blocks) and `Questions` hanging off each subtopic. Every entity has a stable dotted ID (e.g. `sec.mathematics.algebra.linear-equations`), enforced by regex in `schema.ts`. Mastery is tracked **per subtopic only** and aggregated upward on read (`lib/domain/mastery/mastery.ts::aggregateMastery`) — topic/subject scores are always derived, never stored, so they cannot drift.

Content is loaded from disk and validated at runtime by [lib/content/loader.ts](app-web/lib/content/loader.ts) (`buildContentIndex`/`getContentIndex`), which builds an in-memory index (subjects, topics, subtopics, lessons, questions) cached briefly in dev. Invalid content files are collected as errors rather than thrown, so one bad JSON file doesn't take down the whole app locally — but `content:validate` and the guard tests must be clean before shipping.

Options are mixed only through `mixOptions` (`lib/domain/assessment/option-order.ts`), which leaves "All of the above" and "Both A and B" as written; an explanation must name the answer, never its letter.

`toPublicQuestion()` in `schema.ts` strips answer-key fields (`correctOptionId`, `explanation`, `markingGuide`, etc.) — this is the only question shape that may reach the client before grading.

### JSS Mathematics and English

JSS1 to JSS3 have their own topics (`jss-*`) in both subjects: 38 Mathematics and 28 English subtopics, each with one class in `classLevels`, in teaching order. Senior topics carry no JSS class. A topic can hold subtopics of several classes, so anything that lists or samples a topic must filter by class (`lib/content/class-visibility.ts`). New topics go at the end of the `topics` array and take their place from `order`: the array position decides a topic's Arena city. Topic order anywhere else comes from `order`.

Questions about a passage (`passageId`) show it beside the question in practice and quizzes and above it in a lesson (`WithPassage`, `passagesFor`); a passage's questions are kept together (`lib/domain/assessment/passages.ts`).

### Subject-agnostic routing

Nothing is scoped to a single subject. Routes are parameterized (`/learn/[subject]/[topic]/[subtopic]`, `/practice/[subject]/[topic]`, `/quiz/[subject]/[mode]`); practice and quizzes always start from an explicit subject picker. No subject slug is ever hardcoded in a route string — a guard test enforces this too.

### Directory structure

```
app/              Next.js routes — thin, compose features, no business logic
  (student)/      home, library, learn, practice, quiz, progress, profile, tutor
  api/v1/         JSON API contracts (lessons, questions, mastery, recommendation, tutor turns)
components/
  ui/             reusable, product-agnostic primitives
  layout/         app shell, sidebar
features/
  <feature>/
    components/   feature-specific UI
    server/       server actions (learning, quiz, tutor)
lib/
  content/        schema, loader, validation, navigation, class-visibility
  domain/         pure, framework-independent logic: mastery, grading, shuffle,
                   recommendations, tutor fallback — no browser/network/DB access
  server/         profile store (file-backed dev persistence), AI tutor integration
content/
  subjects/       ALL educational content (JSON), one directory per subject
scripts/          content tooling (validate, index, report, generate, top-up)
tests/
  guards/         enforce the two rules above
  e2e/            Playwright student-journey tests
```

### Domain logic rules

- `lib/domain/*` functions are pure: typed in, typed out, no framework/browser/DB state. Equation logic, mastery updates, grading, and recommendations all live here and are unit-tested independently of routes.
- Authoritative learning state (mastery, XP, completion, unlocks) is server-only. Clients may request an action but never assign these values themselves.
- Prerequisites (`isUnlocked`/`lockReason` in `mastery.ts`) are advisory, not hard gates — a student can always jump ahead; the UI just suggests a prerequisite first.
- Mastery/recommendation decisions must be explainable: results carry a `reason` string, not just a number.

### Accounts and the sign-up → onboarding → log-in flow

`/signup` asks secondary or university first, then the name and a **username** (secondary: many have no email) or an **email** (university), and a password; `/onboarding` is a six-step wizard for the rest; `/login` has a Username/Email switch (an @ in the field decides). A guest can skip accounts with `/onboarding?guest=1`; signing up later adopts that guest profile. Password rules: 8 to 128 characters and not on a short common-password list, nothing else. No email is ever sent; the login page tells students who forget to ask their teacher or whoever set up the account. See "Sign-in" below for how it works.

### Study lab (undergraduates only)

`/study-lab` lets a university student paste text or upload a .pdf, .docx, .txt or .md (up to 5 MB) and have Mindspark explain it, write multiple choice questions from it, or both. It is deliberately separate from the curriculum: the student's own material lives per profile in `.dev-data/materials/` ([lib/server/materials/store.ts](app-web/lib/server/materials/store.ts)), never in `content/`, and its questions never touch course mastery or completion.
- Pure logic is in `lib/domain/materials/` (section splitting, question parsing and grounding, prompts, grading). Text extraction is in `lib/server/materials/extract.ts`; the file type is decided by the bytes, not the name.
- Generation is in `lib/server/ai/materials.ts`: a section at a time (the local model reads only a few pages at once), providers tried in the tutor's order so a laptop with no internet falls back to Ollama, and a provider that fails once is skipped for the rest of the run. The route `/api/v1/materials/[id]/generate` streams newline-delimited JSON events.
- Generated questions are unreviewed, so each must quote the passage it came from and that quote is checked against the text; ungrounded questions are dropped. The answer key, explanation and quoted passage stay on the server until the student answers (`checkMaterialAnswer`). The document is fenced in the prompt and treated as data, not instructions.
- Access is checked by `studyLabAccess()` in every page, route and action: secondary students get a redirect or a 403.
- **Create from a topic**: a student with no notes types a topic and picks depth, question count and difficulty (`lib/domain/materials/topic.ts`). `POST /api/v1/materials/topic` saves an empty `source: "topic"` material; the generate route's `topic` task then writes the guide part by part (`lib/server/ai/topic-guide.ts`) and questions from it. Topic runs try the online model first (`providersOnlineFirst()`); with none configured, a dialog tells the student the local model gives simpler results. If the topic matches a lesson in the curriculum (`lib/server/materials/reference.ts`), that lesson is the source for the guide. Guides are labelled AI-written, not checked against a textbook.
- **Ask about a material**: `POST /api/v1/materials/[id]/ask` streams plain text, answered from the most relevant parts of the material (`lib/domain/materials/chat.ts`); anything outside it is labelled general knowledge. The last 20 messages are kept on the material.

### UTME prep (SS2 and SS3 with an account)

`/utme` gets a secondary student to 220+ in the JAMB UTME. Design and decisions are in [docs/utme-design.md](docs/utme-design.md).

**Access.** `utmeAccess()` ([lib/server/utme/access.ts](app-web/lib/server/utme/access.ts)) is checked in every UTME page and action. Guests see a sign-up gate.

**Content** lives in `content/exams/utme/`:
- `exam.json`: the layout. 2 hours, and Use of English's fixed 60-question parts.
- `combinations.json`: course to subjects.
- `syllabus/<subject>.json`: JAMB syllabus lines, each mapped to subtopic ids, with `pastPaperCount` as the topic weight.

A subject is offered only once its syllabus file exists. Schemas are in `lib/content/utme-schema.ts`; `content:validate` checks every reference.

**Questions.**
- The pool is `examMeta.board: "JAMB"` MCQs from the mapped subtopics. A line with fewer than 8 falls back to WAEC/NECO MCQs.
- Mocks and the daily set use 4-option questions only. Old 5-option papers are practice-only.
- Questions sharing a passage carry `passageId`, which points to a `*.passages.json` file. A passage's questions stay together and in id order, so number them in reading order (cloze gap 1 first; the stem names the gap: "…fills gap 3.").
- English's comprehension, cloze and reading-text lines draw only on the passage subtopics `passage-comprehension`, `cloze-passages` and `narrative-reading`. The narrative extracts are original practice, not JAMB's set novel.
- The set novel is named by `setNovel` in `exam.json`; its pack is `novels/<slug>.json` (`utmeNovelSchema`), shown at `/utme/novel` with chapter practice. Packs are our own notes, never the book's text. While `checkedAgainstBook` is false its questions are practice only: they stay out of mocks and the daily set, and answering them records nothing. Set it to true only after a person has checked the pack against a copy.
- New questions are `style: "exam-pattern"` with no `year`. Never label generated questions as a real paper.
- Bulk question writing runs in subagents on Sonnet, not Opus (cost).

**Logic** is pure, in `lib/domain/utme/`:
- `blueprint.ts`: builds a paper.
- `prediction.ts`: the score range, from per-line accuracy shrunk toward subject accuracy and weighted by frequency.
- `targets.ts`: easy and hard bands with base targets 72/68/42/42, and the phases.
- `plan.ts`: the daily set, ranked by marks per hour, plus spaced review.
- `promise.ts`: the conditional 210+ promise.
- `scoring.ts`: no deduction for wrong answers.

**State.** It is kept in `StudentProfile.utme` and written through `lib/server/utme/record.ts`, so every answer also updates course mastery. Mock sessions live in `.dev-data/utme-mocks/`. The server owns the deadline; answers autosave and are graded only on the server.

**Styles** are in `src/utme.css`. The hero and summary panels use the sidebar ink (`--sb-*`).

### Exam coach

The review pages of UTME mocks and WAEC/NECO objective papers have a *Coach* tab (`?tab=coach`), plan section 3.5.
- **Trail.** Sessions carry `events?: MockEvent[]` (view, answer, change, flag, unflag), written only by the server with its own clock: autosave and submit diff the answers (`lib/server/exams/progress.ts`), and the exam screen pings `markMockView` / `markSsceMockView` with just a question id. Capped at 2,000 (`EVENT_CAP`). Every read-modify-write of a session goes through `withSessionLock` (in-process; a multi-server deployment needs a row lock). Submission also stores `masteryBefore`.
- **Analysis** is pure in `lib/domain/exam-analytics/`: time per question/section/quarter, rushed wrong answers, changed answers, fatigue (subject-adjusted, minimum counts), time sinks, skipped strengths, blanks, avoidable slips, a time plan, and deterministic wording. Findings carry marks at stake and a `reason`; overlapping findings are dropped. Old sessions without a trail get only the answer-based findings and say coaching starts next time.
- **Timed drill**: `/utme/drill?subject=<slug>&pace=<s>` and `/ssce/<slug>/drill?pace=<s>`, linked from findings. Ten questions graded as ordinary practice; the pace only drives the on-screen clock.
- UI is `features/exam-coach/`, styles `src/coach.css`.

### Placement check (JSS2 and JSS3)

JSS topics hold three years' subtopics, so a short check (8 to 12 questions, no clock) finds where a JSS2 or JSS3 student starts in each topic. `/placement/[subject]`, result at `/placement/[subject]/result`; offered once per class on Home and the subject page to students with little progress, and always reachable from the subject page. Any subject with enough junior work qualifies; no slug is named.
- **Pure logic** is in `lib/domain/placement/`: `check.ts` (`nextStop`: the end of the class before in each topic, then up or down; stops after 8 with none right), `place.ts` (where each topic starts; this year's lessons are passed only by a right answer on each; lone right answers are not relied on when the student looks to be guessing), `words.ts` (reasons, never pass or fail), `state.ts` (stored shape, offers). Tracks and the guide for recommendations are in `lib/content/placement.ts`; questions, grading and views in `lib/server/placement/service.ts`. The seed and the answers decide every question, so a reload continues the same check.
- **The passage.** A subtopic whose only questions are about passages is a `passage` stop. The check reads one passage (`kind: "comprehension"`, 200 words at most, 3+ questions of its own, chosen by the seed) and asks two questions on it, a third only if they disagree; "I haven't learnt this yet" ends it. All count towards the 12. A reading lesson is passed only by a passage answered well, never by the lessons beside it (`reason: "reading"`).
- **It is never mastery.** State is `StudentProfile.placement` only (export version 7). Answers are not written as evidence, mastery, XP, coverage or mistakes: one miss would put a never-taught lesson under "revise", and one right answer would ask for practice on work just passed over.
- **Who reads it**: `progression.ts` (`pastSubtopicIds`, `openByPlacement`; topic status `placed`), `recommendNext` (`placementGuide`), the planner (`placedPast`: not planned as new or counted as weak; today's kept sessions stay) and prerequisite notes. A subtopic shows "Placed past" until the student answers a question on it; then its own record speaks. Root causes ignore placement on purpose, so a wrong placement can still be found.
- `PLACEMENT_TABLE=1 npx vitest run lib/server/placement/simulate.test.ts` prints where simulated students land. Run it after changing a rule. Styles: `src/placement.css`.

### Knowledge graph

The subject map, Why am I stuck? and root-cause suggestions (plan section 4.1).
- Pure logic is in `lib/domain/knowledge-graph/`: `buildGraph` (one level, prerequisites across subjects included), `rootCauses` (breadth-first, 3 steps back, at most 2, each with a `reason`; untested ancestors count only if never seen), the in-house `layout` (a lane per topic, topological columns inside a lane, barycentre order; deterministic), `buildMapView` and `buildListView`. The server side (`lib/server/knowledge-graph/`) caches the graph per content index and adds links.
- **Class rule**: `taughtByClass` (JSS counts as earlier than SS). A subtopic the student's class has not been taught is never suggested; on the map it is drawn quietly as "Taught from SS2".
- **University courses** list no prerequisites, so `buildGraph` infers `course-order` edges (each unit after the one before it). They are marked as inferred in code; the UI only ever says "in course order".
- **Map** is `/library/[subject]?view=map` (`&topic=<slug>`): whole subject up to 40 subtopics, otherwise one topic at a time with a mini-map. Layout is computed on the server; the client (`features/knowledge-graph/`) only pans, zooms and opens the node panel. It opens fitted to the focused topic's lane; arrows with one end outside the topic stay faint until a node is chosen. The list view is the same graph in words, what screen readers get, and the default under 600px; the Map/List choice is kept in the URL (`as=map|list`). Subtopics the placement check put a student past have their own quiet mark ("Placed past", in the legend only when there are any) on the map, list and node panel; they are never counted as mastered and never the focus.
- **Why am I stuck?** is `/learn/[subject]/[topic]/[subtopic]/stuck`, linked from low-mastery subtopics on the topic page (`isStuck`: under 40% after 2+ answers), the node panel and the practice summary. Home shows the strongest root cause (`strongestRootCause`: weak on 3+ answers) and the Up next card skips that subtopic; the planner plans a stuck subtopic's cause just before it (`PlannerSubject.rootCauses`). Nothing here is stored. Styles are in `src/knowledge-graph.css`.

### Revision cards

`/revise/[subject]/[topic]` is a one-screen, printable summary of a topic, reached from the topic page and its lessons. Cards are content: `topics/<topic>/<topic>.revision.json` (schema `lib/content/revision-schema.ts`, contract in the authoring guide §8a). A card summarises our lessons only; every item cites the subtopic it came from, and `content:validate` checks those, the 48-point cap, diagram files and KaTeX. Print styles are in `src/revision.css`; on screen the two columns are split in `lib/domain/revision/columns.ts`. A card covers a whole topic; `cardForSubtopics` (`lib/domain/revision/for-class.ts`) leaves out lines from lessons the student's class cannot open. Cards exist for the six UTME secondary subjects and every JSS topic (a test fails if a JSS lesson is on no card).

### Virtual practicals (labs)

`/labs/[subject]/[lab]` is a WAEC/NECO-style practical on a drawn bench: predict, take readings, plot, work out the result, answer conclusion questions. Listed as Practicals on the subject page (`#labs`) and on linked topic pages. Design: plan section 4.4; content contract: authoring guide §8f.
- Experiments are content: `content/labs/<subject>/<slug>.json` (schema `lib/content/lab-schema.ts`, each engine's `setup` in `lab-setups.ts`, checks `lib/content/lab-validate.ts`, loaded into `labById`/`labsBySubjectId`). Engines are code: a pure model per engine in `lib/domain/simulations/<engine>/` (pendulum, dc-circuit, titration, osmosis, optics, spring, metre-bridge, moments, calorimetry, reaction-rate, salt-analysis) with seeded noise (`random.ts`), registered in `lib/domain/labs/engines.ts`, drawn by `features/labs/engines/`.
- Each attempt has a server-chosen seed; `benchFor(setup, seed)` gives the same bench in the browser and on the server. Readings are checked on the server against the noiseless model with a realistic tolerance, worked-out columns against the student's own values, gradient/intercept/mean titre against the student's own data, the result against the accepted value (two tries, the second earns half). `toPublicLab()` strips the prediction key, tolerances, guides and model answers.
- Marks: readings 40%, graph and working 30%, conclusion 30% (short answers ticked against the guide as in SSCE theory; optional AI suggestion `lab-marking`, online only, pre-ticks). The prediction is never marked. State is `StudentProfile.labs` (active attempt per lab, last 60 attempts), in the export from version 3. A finished attempt is evidence (`src: "lab"`, one per linked subtopic) through `applyCourseEvidence`; 60% or more counts as correct. It does not touch question coverage or the mistakes notebook.
- A WAEC/NECO practice question whose stem matches a lab's `practiceMatch` words shows "Try this experiment" (`AnswerResult.experiment`). Styles: `src/labs.css`, `labs-bench.css`, `labs-results.css`, and `labs-salt.css`, `labs-bio.css`, `labs-physics.css` for the newer benches.
- **Observation practicals** (`kind: "observation"`, salt analysis) have a notebook instead of a table: the runner swaps `MeasureStages` for `ObserveStages`. `simulations/salt-analysis/` holds the ions, what each step shows, the phrases offered and the marking key; `key.ts` and `check.ts` must never be imported by a component (guard test). The notebook is complete when one positive and one negative ion fit everything seen (`candidates`). Naming the salt is `lib/domain/labs/naming.ts`. State: `notebook`, `missed`, `naming` on the active attempt.
- `specFor(setup)` gives an experiment's columns, values and graph; use it, not `ENGINE_SPECS`, because a setup can change them (a pendulum with `bobs`).
- **Adding columns to a practical in use**: list them in `lib/domain/labs/earlier.ts`. `asStarted(lab, active)` gives an attempt under way the table it was begun with; use it wherever a table is checked against an active attempt.
- `linePoints(bench, points)` (`line-points.ts`) decides which points a best line uses; the graph and the marking both call it. A bench where something must balance needs a test that the nearest step of its control reads as balanced.
- Salts: Na⁺ and K⁺ show only in the flame, Br⁻ and I⁻ with silver nitrate, KI is a test for lead; the brown ring test is never laid out with a bromide or iodide (validated). `labs-match.test.ts` lists every bank question the newest practicals match: read a new match before adding it.
- A subject with more than four practicals lists them by topic (`listing.ts`, `labs-list.tsx`). `tests/e2e/labs-journey.spec.ts` plays one measurement and one salt practical to the final mark.
- **Labs lab**: `node scripts/labs-lab.mjs build <out>` makes any practical into one page with no server (`?lab=chemistry/salt-analysis&open=1&salt=zinc-sulphate`). Use it while drawing a bench.

### The Board

`/board` (Study tools) is a free-form drawing board for every level, plan section 4.3 B. No drawing library: we own the canvas and the object model. Content contract for constructions: authoring guide §8h.
- **One document** (`BoardDoc`, `lib/domain/board/types.ts`, checked by `schema.ts`): hand-drawn `items`, exact `geo` objects and `curves`, in paper units with y up (1 unit = one square = 1 cm).
- **Pure logic** in `lib/domain/board/`: `stroke.ts` (smoothing, thinning, pen outline), `edit.ts` (hit tests, move, size, rubber), `view.ts`, `describe.ts` (the board in words, for screen readers and the tutor), `graphs/` (`read.ts` uses the Compute Engine so it runs on the **server only**; `curve.ts`, `features.ts`, `ticks.ts` run in the browser from the tree it returns, never `eval`).
- **Geometry** `lib/domain/board/geometry/`: objects in creation order are their own dependency graph (`evaluate.ts`); crossings keep their side by orientation, so a drag never swaps them. `check.ts` finds the asked-for line, point or circle among everything drawn, measures each fact (`relations.ts`), then moves every free point 18 times (`trials.ts`) and measures again: `done`, `by-eye` (right now, but comes apart) or `not-yet` with the content's own message.
- **Graphs**: every rule becomes a `Graph` (`graphs/relation.ts`: y = f(x), x = a or F(x, y) = 0, with an inequality sign or none), shared with the calculator. `contour.ts` follows F = 0, `region.ts` shades, `points.ts` finds crossings and corners (only once the paper stops moving). `doc.shade` keeps whether the wanted or the unwanted part is shaded.
- **Constructions** are content (`content/constructions/<subject>/`), at `/board/construct/[subject]/[task]`, listed on the subject page and linked topic pages. The server puts the task's own start back (`withTrueStart`), refuses tools the task does not allow and runs the check. A finish is evidence once (`src: "construction"`), and only if at least one step was not looked at (`StudentProfile.constructions`). An exam-board question about one offers it ("Construct it yourself", new tab): `constructionFor()` in `lib/content/constructions.ts` matches the task's `practiceMatch` phrases, only when exactly one task fits, and `constructions.test.ts` lists every question matched (read a new match before adding it). While a theory answer is still being written the link carries `?answer=<question id>` and the task holds back its steps, reasons and pointers.
- Construction facts `arm`, `copies`, `apart` and `divides` are in `relations.ts`; `subtopicForClass` credits a junior finish to the JSS lesson. Compasses opened to a crossing mark it, so the width stays tied.
- **Screen** `features/board/`: `engine/board.ts` (`BoardStore`: state, undo, no React), `engine/pointers.ts` (pointer, pinch, wheel; a stylus turns fingers into the hand), `tools/` (one small object per tool), `engine/paint*.ts` (the same painter draws the sheet, thumbnails and the PNG), `components/`. Two canvases: the sheet, repainted only on change, and a live layer. Colours are the `--bd-*` tokens, read through the DOM. Maths labels are KaTeX over the canvas, copied glyph by glyph into a picture (`paint-maths.ts`).
- **Saving**: `lib/server/board/store.ts` (`boards` table or `.dev-data/boards/<profile>/`), 40 own boards and the newest 40 sketches, 600 KB each, autosaved through `PUT /api/v1/boards/[id]` with a revision so two tabs cannot overwrite each other. In the export from version 5. A sketch beside a practice question or workspace problem ("Sketch it") is found by its link (`linkedId`). A sketch put away before its save lands is waited for, or handed back, when it is opened again (`put-away.ts`).
- **Where "Sketch it" is**: practice, the mistakes notebook, homework (its own question too, link kind `homework`, deleted with the session), quizzes, UTME and WAEC/NECO practice, WAEC/NECO theory and the maths workspace, on questions where `sketchHelps()` (`lib/domain/board/sketchable.ts`) says drawing helps. Not in timed exam papers, class tests or timed drills (paper beside the screen is what the exam gives; a sketch kept with a bank question would also bring old working into a mock), nor in the tutor, which cannot see it. While a sketch is open the answer shortcuts rest (`sketchIsOpen`).
- **Ask about my drawing**: `POST /api/v1/boards/[id]/notes`, online vision model only (`board-notes`, study bucket), only on the button. The picture carries a faint lettered grid; the model answers `{ target: "C2" | "all", kind, text }` and the app places the notes. Nothing is stored.
- Styles: `src/board.css`, `board-tray.css`, `board-panels.css`, `board-task.css`, `board-home.css`.

### Real-world challenges

`/challenges` lists the challenges for the student's level (secondary or university; the student's own courses first) and `/challenges/[challenge]` runs one: a scenario with figures, tables and a drawing beside 3 to 8 stages that unlock in order, then an optional "explain your approach" box and a summary. In the sidebar after Quiz/Assessments. Design: plan section 4.5; content contract: authoring guide §8g.
- Challenges are content: `content/challenges/<sec|ug>/<slug>.json` (schema `lib/content/challenge-schema.ts`, checks `challenge-validate.ts`, loaded into `challengeById`; slugs unique across levels). Every numeric answer is recomputed from the scenario in `lib/content/challenges-content.test.ts`: add a block there for each new challenge.
- Pure logic in `lib/domain/challenges/`: units and conversion (`units.ts`: length, area, ₦ and ₦ thousands, energy, loads, data…), numeric checking with tolerance, rounding and slip notes (`numeric.ts`), marking per kind (`grade.ts`: numeric two tries with half marks on the second; mcq; order by longest run in order; short by quick check; choice by rubric plus backing reasons), flow (`state.ts`), XP and concepts (`scoring.ts`: accuracy 50, no-hint bonus 15, explanation up to 10, hints −4 each; only the improvement on the best run is added), and `public.ts` (`toPublicChallenge` strips every key; `revealStage` only after a stage is settled).
- Actions in `features/challenges/server/challenge-actions.ts`; hints are sent one at a time. The explanation is marked like Teach Me Back (`lib/server/challenges/explain.ts`: quick check offline, model through the meter as `challenge-explain`, chat bucket) and never changes marks. The first finish is mastery evidence for each concept (`src: "challenge"`, through `applyCourseEvidence`, 60% of a concept's marks counts as right); replays add XP only. Subject and topic pages link the challenges that use them (`ChallengeLinks`). State is `StudentProfile.challenges` (active runs, last 60 attempts, topics already offered one), in the export from version 4. Undergraduates see no XP lines (`.chl-xp`). Styles: `src/challenges.css`, `challenges-stages.css`, `challenges-finish.css`.

### WAEC/NECO prep (SS2 and SS3 with an account)

`/ssce` prepares secondary students for the SSCE: objective papers and theory. Design is in [docs/ssce-design.md](docs/ssce-design.md).

- **Access** is `ssceAccess()` ([lib/server/ssce/access.ts](app-web/lib/server/ssce/access.ts)); it and `utmeAccess()` share `examAccess()` in `lib/server/exams/`. Guests see a sign-up gate.
- **Content** is in `content/exams/ssce/`: `exam.json` (grade bands, credit grade, each subject's objective and theory paper layout, `layoutChecked: false` until a person confirms it against the current WAEC syllabus) and `syllabus/<subject>.json` (lines `ssce.<subject>.<slug>` mapped to subtopic ids, same shape as UTME).
- **Objective pool**: 4-option WAEC/NECO MCQs from the mapped subtopics; a line with fewer than 8 also takes its JAMB 4-option MCQs. Papers are built with the UTME `buildPaper`.
- **Theory pool**: WAEC/NECO `type: "theory"` questions with 3+ marking-guide points. Each guide point is one mark. The guide and model answer leave the server only after the student has written an answer (`revealTheoryKey`); the score is computed on the server from the ticked points.
- **AI marking** is optional and online-only (student key, `CLOUD_AI_*` or `OPENAI_API_KEY`); it only pre-ticks points, labelled as a suggestion. The local model is not used for marking.
- **State** is `StudentProfile.ssce`, written through `lib/server/ssce/record.ts`, which applies course mastery through the same `applyCourseEvidence()` UTME uses. A theory answer counts as correct at 60%. Objective paper sessions live in `.dev-data/ssce-mocks/` (shared `createMockStore`).
- **Styles** are in `src/ssce.css`, on top of the UTME layer.

### Cambridge IGCSE Mathematics

`sec.igcse-mathematics` (0580 Extended, exams to 2030), for the classes `IGCSE1` and `IGCSE2`. Design and decisions: [docs/igcse-design.md](docs/igcse-design.md).
- **Curriculum, not country.** `lib/domain/student/curriculum.ts` works it out from the class. Subjects name theirs (`curricula`); `curriculum-fit.ts` decides what a student is offered. IGCSE and Nigerian content never mix: not in lists, homework matching, tutor words or exam pages. An IGCSE student never sees UTME, WAEC/NECO or naira wording (`tests/guards/igcse-words.test.ts`).
- **The course tree and syllabus map** are written by `scripts/igcse/course.py`: change them there. `scripts/igcse/check.ts` checks the course; `blind.py` prepares questions to be solved without their answers.
- **Papers** are at `/igcse` (`igcseAccess()`: IGCSE class and an account). Questions with parts and marks are content, `<subtopic>.papers.json` (`lib/content/paper-question-schema.ts`). Marking is pure, in `lib/domain/igcse/`: an answer we can't read is never a zero, and marks for working are ticked by the student and always shown apart from the computer's. State is `StudentProfile.igcse`; sittings are the session store `igcse-papers`.
- **Our own questions only**: never copy or adapt a Cambridge question, never suggest Cambridge approves of us, never predict a grade.
- **Money in questions** is any currency but never the `$` sign.

### Progress report

`/report` is a one-page, printable summary for every level (JSS, SSS, university), reached from Progress. The student and parent views share the same data and differ only in wording (`?for=parent`).
- `lib/server/report/view.ts::buildReport(profile)` derives everything on read (nothing stored), so the future parent view can call it once per linked child. Pure helpers and tone are in `lib/domain/report/`. JSS2 and JSS3 students the placement check placed get one line per subject on where they started and when (`startingPoints`).
- UTME and WAEC/NECO sections appear only when the student has that state; a range is shown only after about 20 answers.
- The school name and logo are `StudentProfile.school`, saved by `features/report/server/school-actions.ts` (the logo is shrunk to a small png in the browser and re-validated on the server). Move it to a school account when those exist.
- Print styles are in `src/report.css`, scoped with `:has(.rpt-sheet)`; the sheet fits one A4 page for a typical student.

### Teach Me Back

`/learn/[subject]/[topic]/[subtopic]/teach-back`: the student explains a subtopic in their own words and sees which key points they covered, with one follow-up question on the biggest gap. Offered at the end of a lesson and from the topic page for visited subtopics. Design: plan section 3.3.
- Key points are the optional lesson field `teachBack` (authoring guide §8d). `toPublicLesson()` strips it before a lesson reaches the browser. Without it the points are the objectives and only a model can mark, so the feature is hidden when no model is available.
- Pure logic is in `lib/domain/teach-back/`: the offline quick check (`text.ts`, `quick-check.ts`: stems, negation), merging AI marking (`ai.ts`: a "covered" without a quote found in the answer becomes "partly"), coverage, the badge rule and follow-up choice (`result.ts`). Coverage is always computed by code, never by the model.
- `lib/server/teach-back/mark.ts` asks a model local-first through `runStructuredTask`; with none, the quick check stands ("Quick check" vs "AI feedback" labels). Results go to `StudentProfile.teachBack` (best, badgeOn, lastOn) and the evidence log; mastery is not changed. The last answer per subtopic is kept in the session store under the name "teach-back" (20 most recent).

### Worked examples

`/learn/[subject]/[topic]/[subtopic]/examples/[weNN]`: a problem solved one step at a time, each step with its reason; at one or two key steps the student picks the next line from four options before it is shown. Listed in a "Worked examples" section at the end of the lesson (`#worked-examples`) and on the topic page. Design: plan section 4.2.
- Content is `topics/<topic>/<subtopic>.examples.json` (schema `lib/content/examples-schema.ts`, contract in the authoring guide §8e, ids `{subtopicId}.weNN`), loaded into `examplesBySubtopicId`/`workedExampleById` and checked by `content:validate` (`examples-validate.ts`: KaTeX, misconception ids). Mathematics only so far, with two for every JSS lesson. A line that is one `\text{...}` is shown as a sentence (`wordsLine`), so it wraps on a phone.
- `toPublicExample()` is the only shape that reaches the browser: no `correctOptionId`, `optionMisconceptions`, `answer` or `check`, and a predict step carries only its prompt and options (its own line is the correct option). A guard test keeps client components from importing the schema module's values.
- The step-reveal state is a pure reducer in `lib/domain/worked-examples/walkthrough.ts`; grading a pick is `grade.ts`. The `checkPredict` and `finishExample` actions (`features/worked-examples/server/`, logic in `lib/server/worked-examples/walk.ts`) return the step with the verdict, the misconception's student wording for a mapped wrong pick, and the closing check.
- Each checked pick and each finished walkthrough is a `worked-example` evidence event (`act: "predict" | "end"`). Mastery is never changed. The closing area takes a `tryItYourself` node for the maths workspace.

### Calculator

A calculator that opens beside the question ("Calculator" under it), one for the whole app, with a menu of modes: Standard, Scientific (the default), Graphing, Number bases, Statistics, Dates, and converters (`modes.ts`).
- **Pure logic** is in `lib/domain/calculator/`: `read.ts` works out what is typed as it would be read on paper (`2π`, `1 ÷ 2π` is 1 ÷ (2π), `−3²` is −9; the added brackets are shown), `exact.ts` keeps exact values (fractions, roots, π) beside the decimal, `format.ts` rounds and never prints `0.30000000000000004`, `machine.ts` is a reducer over key presses, `keys.ts` the keys and their spoken names. Never `eval`.
- **Which questions**: `calculatorHelps()` (mathematics and anything with numbers to work with, by the question's words, never by subject slug). `QuestionTools` puts it beside "Sketch it"; the two take turns at the side (`lib/utils/side-tool.ts`).
- **Modes**: `graph.ts` reads a rule with the same reader (`x` is a token) and finds crossings, turning points and meetings with the Board's `features.ts`; `bases.ts` (2 to 16, whole numbers, and/or/xor/mod), `statistics.ts` (S.D. divided by n, as WAEC does; the n − 1 one is listed apart), `dates.ts`, `convert.ts` (exact factors, and the step by hand). Currency takes a rate the student types: we keep none, because it would go stale.
- `rule.ts` reads equations and inequalities in x and y for Graphing.
- **Screen** `features/calculator/`: a module-level store (`setDesk`), so mode, sums and lists stay from question to question; one `*-mode.tsx` per mode, all drawing keys through `Pad`; `CalculatorHost` in the student shell. Small beside the question, or filling the window with the history at the side (`full`). Nothing is saved, graded or recorded. While it is open, numbers and signs typed on the page go to it before the page's shortcuts (`use-keyboard.ts`, `useModeKeys`); letters only when it has the focus.
- **Look**: the page's own greys in every theme, and colour only on the = key (the user's wish). Keep it so.
- **Exam papers** give what the real exam allows: `MockExam calculator="scientific"` for WAEC/NECO papers and class tests, where the menu has only Standard and Scientific (`exam`), JAMB's simple one (`features/utme/components/exam/calculator.tsx`) in UTME mocks. Not in the placement check or the Arena. Styles: `src/calculator.css`, `calculator-modes.css`.

### Step-by-step maths workspace

`/workspace/[subject]` lists problems and `/workspace/[subject]/[topic]/[subtopic]/[question]` works one line at a time (plan §4.3 A). Reached from the Mathematics subject and topic pages ("Work step by step") and from practice ("Work it out step by step", before answering).
- Problems are built in code from bank questions with a checkable answer (`lib/domain/maths-workspace/problems.ts`: one equation in one unknown whose roots match the key, a value to work out, a pair of linear equations (`system*.ts`), or an expression to simplify, expand or factorise (`rewrite*.ts`)); `lib/server/maths-workspace/problems.ts` memoises them, secondary subjects only. `toPublicProblem()` strips the answer; the key never reaches the browser.
- Checking is pure and deterministic, on the Compute Engine plus our own evaluator: each line must have the same solution set (or value) as the line before (a pair: true at its one solution; an expression: equal for all values, and finished when in the form asked for); squaring is a caution, a solved line that doesn't fit the question is wrong. `classify.ts` names the slip (sign when moving a term, dropped term, one side only, bracket sign, (a+b)² = a²+b², dividing by the variable, lost ± root…), mapped to the misconception catalogue. Details never reveal a root.
- Inequalities (`inequality*.ts`): each line becomes a set of intervals (`spans.ts`) that must equal the line before's; the answer is drawn by `number-line.ts`.
- Hints: the tutor in `hint` mode on the reply model through the meter (`workspace-hint`, chat bucket); a reply that states the answer, no model, a failure or a spent allowance gives the quick hint from `hints.ts`. The card says which kind.
- Only a solved final line is graded, through `submitAnswer` with surface `workspace` (mastery, XP, one evidence event); flagged lines count as extra attempts. Working lines grade nothing.
- Input is MathLive, imported lazily on the client (`features/maths-workspace/components/math-input.tsx`, KaTeX fonts reused). Styles are in `src/maths-workspace.css`.

### Homework help

`/homework` (secondary and university; "Assignments" in the university sidebar) helps with the student's own homework without giving the answer. Linked from Home and the tutor. Design: plan section 4.6.
- **Input**: typed or pasted (with "Add maths" through MathLive), a PDF/Word/text file (Study Lab extraction, read by the helper model with a numbering split as fallback), or a photo (online vision model only, shrunk in the browser, never stored; offline or limited, the Photo tab says why and offers typing). `POST /api/v1/homework` starts a session; the student then checks and edits the questions before anything else happens.
- **Mapping** (`lib/domain/homework/word-index.ts`, `mapping.ts`, `lib/server/homework/map.ts`): the question's words against the words of our own practice questions (own subjects first unless another fits far better, own half of school first), one batched model call that may only pick among the candidates. Shown as "This looks like: X (SS2)" with the lesson and "Not this?".
- **Help**: Hint me / Guide me / Teach me (tutor modes hint, check-my-thinking, explain; prompts in `lib/domain/homework/help.ts`). Teach me works a worked example or reviewed bank question from the subtopic, never theirs, and never one with the same answer. A low or untested mastery first offers two bank questions (skippable).
- **Integrity is code**: the question is solved privately first (`homework-solve`, kept on the session, stripped by `toPublicSession()` from the page and the export). `answerLeak()` (`lib/domain/homework/leak.ts`) checks every Hint, Guide and review reply for the answer's values, MCQ letter, key phrases and "the answer is"; a leak gets one rewrite, then lesson-based offline help. Confirming an answer the student wrote is allowed.
- **Check my working**: maths the workspace checker can follow (one equation, a pair, a value, or simplify/expand/factorise) is checked line by line with no model; anything else goes to the tutor in review mode.
- **Practise**: reviewed bank MCQs from the subtopic through `submitAnswer` (surface `homework`). Only these touch mastery; nothing else here does.
- **Data**: the session store `homework` (`lib/server/homework/store.ts`, shared mock-store, newest 20, both modes, erased with the profile), export version 4. AI features `homework-extract`/`homework-map` (study bucket) and `homework-solve`/`homework-help` (chat). Styles `src/homework.css`.

### Skills

Study tools that work on a lesson, a highlight or the student's own text. Design: [docs/skills-implementation-plan.md](docs/skills-implementation-plan.md).
- The registry is code, one file per skill in `lib/domain/skills/catalogue/` (command, aliases, engine, renderer, offline behaviour, `promptVersion`); `tests/guards/skills-registry.test.ts` checks it. Prepared outputs (sticky notes, handwritten notes) are content; live ones go through `runStructuredTask` and must quote their source or are dropped.
- Dialogue skills (`/socrates`, `/analogy`, `/hint`, `/checkwork`) carry a `dialogue` spec beside their definition; the tutor request sends only the skill id and `lib/domain/tutor/prompt.ts` swaps in the skill's rule. Typing `/` in the tutor opens the palette (`lib/domain/skills/palette.ts`, `features/skills/palette/`).
- Highlighting lesson text opens the selection menu; the server re-reads the selected blocks by their index (`lib/domain/skills/selection.ts`) rather than trusting the copied text. Skills never change mastery.

### Misconception detection (patterns)

Plan 3.2, Mathematics first; it works from whatever `misconceptions.json` a subject has, so a new catalogue needs no code.
- **State machine** is pure in `lib/domain/misconceptions/` (`detect.ts`, `check.ts`, `followup.ts`, `explain.ts`; thresholds are named constants). A wrong option that maps to a misconception is a hit. Two different questions in 14 days, or one "Very sure" hit, makes it *suspected*; a worked-example prediction is a weaker hit that only counts beside a bank question. Three probe questions (catalogue probes first, unanswered first, never the triggers): 2 or more wrong the pattern's way is *confirmed*, otherwise *dismissed* (three new hits to raise it again). Follow-ups 3 and then 7 days later; two right on separate days *resolves* it, a wrong one keeps it confirmed. Every status carries a plain-words `reason`.
- **State** is `StudentProfile.misconceptions`, read through `readMisconceptionMap` (drops entries that do not parse). Status changes go to the evidence log (`misconception` events, including `dismissed`). Export format version 3 carries it.
- **Class**: one entry lists junior and senior subtopics. Get it with `misconceptionFor(profile, id)` (`fitToClass` in `lib/content/misconception-class.ts`), not `getMisconception`, wherever questions or lessons are chosen: own part of school first, earlier work to fill a gap, never untaught work.
- **Recording**: `recordMisconceptions(profileId, events)` (`lib/server/misconceptions/record.ts`) runs after the evidence write at every answer choke point: `submitAnswer` (practice, lessons, notebook, workspace), quizzes, UTME/SSCE practice, submitted mocks (never mid-paper) and worked-example predictions. It never throws and does no I/O when nothing maps.
- **Screens**: the end-of-session card (`PatternCheckCard`, on practice, quiz, notebook and UTME practice summaries only), the Patterns tab `/mistakes/patterns`, a pattern's page `/mistakes/patterns/[id]` (the fix-it pathway: remedy lesson blocks chosen by `pickRemedyBlocks`, a worked example, the tutor with `misconceptionId`, three questions) and `/mistakes/patterns/[id]/check` (the check or a follow-up; answers graded as ordinary practice through `pattern-actions.ts`). Home and the planner show `agendaFor()` above other work. Styles in `src/patterns.css`.
- **Tutor**: a request may name `misconceptionId`; the server sends the catalogue's words only if the student has a visible status for it, and such a turn is never a shared reply.
- Learning memory reads these statuses where they exist and still infers from answers where none do; the report shows confirmed patterns by name and a count put right (never a suspicion).

### Formulas, joining links and QR codes

- **Formulas** are drawn only through `MathText`/`MathBlock`, which add the spoken words (`lib/domain/read-aloud/`) and the edge fade for a long one (`formula-scroll.tsx`, `src/formulas.css`). Never call KaTeX directly in a screen. A `$` before a digit is money, not the end of a formula.
- **Joining links** `/join/[kind]/[code]` (`room` or `class`) join nothing: the code is kept in the `mindspark-invite` cookie for an hour through sign-up and log-in, and the student confirms. The address comes from the page's host (`lib/server/invites/address.ts`). QR codes are our own (`lib/domain/qr/`, `<QrCode>`), always dark on light. Styles: `src/invites.css`.
- **Timed drills**: the server counts the score (`openDrills`, then `right` and `of` on the finished drill); the browser sends only the seconds.
- **Revision cards in print** use the browser's own columns with sections whole. `lib/domain/revision/pages.ts` holds heights measured from print: measure again if the print styles change.

### Learning memory

`/profile/memory` shows what Mindspark remembers about how a student learns: goals, preferences, what they find hard, mistake patterns, Teach Me Back points still to explain, what helped and last session.
- Only goals, preferences and removed facts are stored, on `StudentProfile.memory`. Everything else is worked out on read from the evidence log by `deriveMemory` in `lib/domain/learning-memory/`, and removed facts never come back.
- The tutor system prompt gets `memoryPrompt()`: at most 120 words, built by code, never by a model. Each tutor turn writes one `tutor` evidence event (subtopic and strategy only, no text), which is how "what helped" is found.
- Home (and the university dashboard) shows a welcome-back card after 3+ days away, with one published bank question from last time's subtopic. Forget everything sets a cut-off time; marks, mastery and the evidence log are untouched.

### Joined-up follow-ups (round 8)

Small links between features, so the student meets the right one at the right moment. Plan §12.
- **Why am I stuck?** is offered after whole-subject practice, a quiz and a notebook review (`StuckOffers` → `stuckAfterSession` → `stuckOffers()` in `lib/server/knowledge-graph/service.ts`: at most two, only when `isStuck` and a cause exists), and under a tutor reply when the student says they are stuck.
- **Tutor aside links** (`lib/domain/tutor/aside-links.ts`, `features/tutor/server/aside-links.ts`): the stuck link and, in explain mode, a worked example (the misconception's fix-it walkthrough first). Chosen by code, sent in the `x-tutor-links` header; the reply text is never changed. Not repeated within a conversation.
- **Home shows one card about something to fix**: `homeFocus()` in `lib/domain/recommendations/home-focus.ts` (follow-up, finish-check or check, then the root cause, then fix); the other is one line under it.
- **The subject map** takes the full width; the details panel lies over it only when a node is chosen (above 1024px) and the map never opens below 85% (`MIN_FIT_K`).
- **Drills and trends**: a finished timed drill is recorded on `utme.drills` / `ssce.drills` and marks that day's suggestion done (`drillDoneOn`); the UTME and WAEC/NECO hubs show the coach's trend from the third comparable coached paper (`hubTrend`, `features/exam-coach/components/hub-trend.tsx`).
- **Maths workspace**: drafts in the session store under "workspace-drafts" (`lib/server/maths-workspace/drafts.ts`; not exported), a slim keyboard (`keyboard-layout.ts`), and the slips `fraction-cancel` and `log-of-sum`.
- "Try this experiment" uses `experimentFor()` (WAEC, NECO and JAMB questions); worked examples carry a "Walked through" mark from `end` events. Styles for these pieces are in `src/followups.css`.

### Arena live (rooms, teams, four worlds)

`/arena` is the hall: Blackout (below, now at `/arena/blackout`) and four live worlds for 2 to 40 students on their own devices. Design, rules and the contract for a world: [docs/arena-worlds-design.md](docs/arena-worlds-design.md).
- A **room** (`LiveRoom`) is one value, changed only on the server: `act` (a player did something) and `advance` (time passed; every step is taken at the moment it was due, so it does not matter who looks or when). Both are pure, in `lib/domain/arena-live/`. A world is a `WorldRules` in `worlds/`, either `sprint` (everyone answers their own questions) or `rounds` (the same question together).
- **Server** `lib/server/arena-live/`: `store.ts` (rooms in `.dev-data/arena-rooms/` or the `arena_rooms` table, watchers, a 250 ms tick only while someone watches; its own eraser), `play.ts` (open, enter, act, collect; each answer counts as practice once, `src: "arena"`). Routes: `POST /api/v1/arena/rooms`, `POST …/[code]` (one action, replies with your own view), `GET …/[code]/stream` (server-sent events). The browser gets a `LiveView` (`live-view.ts`): never a key, a profile id, a real name or another team's plans.
- **Safety**: call signs from a list (`names.ts`), set messages, no free text, join by code only, same level only. Rooms last a day.
- **Screens** `features/arena-live/`: `hall/`, `room/` (lobby, question, ending: shared), `stage/` (the canvas), `worlds/<id>/` (scene, standings, choice, sounds) and `worlds/meta.ts` (stories, team names). Styles: `src/arena-live.css`, `arena-hall.css`, `worlds/<id>.css`.
- **Big screen** `/arena/live/[code]/screen` (`features/arena-live/screen/`, `src/arena-screen.css`), for a projector: opened by the room's host only, takes no seat, and is sent `buildScreenView` (no question, plans or marks; `myTeam` -1, see `isWatching`). Its stream is `GET …/[code]/screen`.
- **Ways in**: Home, and `NextOffer` after a good topic practice (`lib/server/practice/offer.ts`: a challenge once when the topic is mastered, else the Arena). `/arena` and `/arena/worlds/[world]` take `?subject=&topic=`.
- **The lab**: `node scripts/arena-lab.mjs shot <out> 1440x860 "name=world=regatta&teams=3&crew=3&at=60&me=0.8@2"` plays a whole room in one page with no server and takes pictures. Use it for any change to a scene.
- **Sound** (`features/arena-sound/`, all five worlds and the hall): original music and effects rendered by `scripts/arena-score/` (Python with numpy, scipy, soundfile: `dsp.py`, `instruments.py`, `scores.py`, `effects.py`, `render.py [world|music|effects]`, `check.py fx` measures the result) to `public/sounds/arena/*.mp3` and `cues.json`. Never edit those by hand. Each world has three music layers (calm, drive, full) that `player.ts` brings in with `setTension`; `cue(name)` plays an effect from the world's set or the shared `arena` one. Shared moments are in `room/use-soundtrack.ts`; a world adds `sound` and `tension` in its `WorldUi`. Sound is on by default (after the first click, as browsers require), with "Effects only" and "Off" remembered. `tests/guards/arena-sound.test.ts` fails if a named sound was never recorded.
- State is `StudentProfile.arena.worlds` (games, wins, best, total per world), added once per game by `collect`.

### Arena (offline part)

`/arena/blackout`, plan section 6.2, for every student with a profile (guests too). Its story: **Blackout** has taken Nigeria; each topic of a subject is a city, and winning there brings the light back for good. The classroom part waits for teacher accounts.
- **Modes**: a battle against Blackout (`duel`, 8 questions), two players on one laptop (`versus`, 8, keys A S D F and H J K L), a solo run (`best`, 10) and the weekly set (`weekly`, 12).
- **Questions** are published four-option MCQs that stand alone (`isArenaQuestion` in `lib/server/arena/bank.ts`), class-filtered; a topic needs 8.
- **Pure logic** is in `lib/domain/arena/`. `light.ts`: a right answer wins blocks of light (questions 4 and 8 are storm rounds, worth 2), most light wins; two right in a row charges gear (`inverter` cancels Blackout's light on the next question, `generator` doubles yours), spent when a turn opens. `grid.ts`: the 20 cities, which topic is which city (`cityFor`: spread along the route, by the topic's place in the whole subject), and `cityGain` (light on the map never goes down). `versus.ts`, `nigeria.ts` (outline), Elo ratings per subject (`rating.ts`), the bot (`bot.ts`: all decided from the match seed before play), the clock (`timing.ts`: reading grace, then 20/30/40 s, 2.5 s network slack), turns (`match.ts`), results (`records.ts`), the Lagos ISO week and set (`week.ts`), wording.
- **Server**: matches live in the session store `arena-matches` (erased with the other session stores). `play.ts` opens a turn, takes an answer (judged on the server's clock) and finishes. The browser gets the question without its key and only the current turn's opponent time. An answered turn counts as ordinary practice exactly once (`applyCourseEvidence`, `src: "arena"`); a timed-out turn records nothing, and **a versus match records nothing at all** (we cannot know who is at the keys).
- **State** is `StudentProfile.arena` (ratings, bests, weekly cards, recent, `grid`; export format version 4), changed once per match in `finishArena`. Ratings are private. No names, chat or leaderboards. Leaving with half answered counts; before that the match is set aside.
- **Scenes** are drawn in code on a 2D canvas, no images and no library: `features/arena/scene/`. `CityScene` paints a city once and then moves only lights, storm, traffic and effects; `cities.ts` has one recipe per city (a test checks none is missing), landmarks in `landmarks*.ts`; `map-painter.ts` is the night map; Sound is the shared score (see Arena live). Canvases are decoration (`aria-hidden`): whatever they show is also in words. With reduced motion they draw one still picture. Colours are the `--bo-*` tokens and must stay six-digit hex.
- **Battle UI** is `features/arena/battle/` (`use-battle.ts` moves the match on). The match page freezes its setup at first render, because a server action can refresh the page under a running match. The hub is `features/arena/hub/`. Styles: `src/arena-night.css`, `arena-battle.css`, `arena.css` (weekly card, review). The Arena is dark in every theme.

### Sidebar

What the sidebar and phone menu list is `navFor(level, options)` in `lib/domain/student/navigation.ts`: a few pages on their own and the rest in groups (Exams, Practise, Study tools, My progress), one open at a time. Add a page to a group; the test caps the rail at nine rows.

### Study planner

`/planner` and Home's "Today's plan". `buildWeekPlan` (`lib/domain/planner/schedule.ts`) works the week out from mastery on every read, **except today**: the first page to show a day saves its sessions (`planner.today`, `keptSessions`), so studying one never swaps it for another before it is marked done. Pages call `showWeekPlan()` (which saves), not `weekPlanFor()`. Changing the settings plans today afresh; days after today keep adapting.

### Results, GPA and grade targets

`/gpa` (undergraduates) and `/results` (secondary), plan section 5.1. Each page redirects the other level to its own.
- **Grading scales are content**: `content/grading-scales/*.json` (Nigerian university 5-point, university 4-point, polytechnic), schema and checks in `lib/content/grading-scales.ts` (run by `content:validate`). Each stays `"checked": false` until a person confirms it against an institution's handbook; the page says "Check this matches your school's handbook". A student can type their own scale (`scaleId: "custom"`).
- **University**: `StudentProfile.academics` (semesters with course, units, grade or "not out yet", and a what-if `expected` grade; scale; target; programme length). Courses come from the programme so units fill in; free entry is allowed. GPA, CGPA, class, target solver (exact, rounds up, says when out of reach or already secured), what-if and priorities (units × room to improve) are pure in `lib/domain/academic-planning/`. Priorities feed the planner as a weight per course (`gradePriority` on `PlannerSubject`, from `academicPlannerPriorities`).
- **Secondary**: `StudentProfile.termResults` (term scores out of 100 per subject, blank allowed) with average, trend and per-subject change; SS2/SS3 also get WAEC/NECO grade targets from the exam.json bands, the objective estimate and `objectiveShare` (exam.json, approximate). UTME is a link to `/utme`, not a second prediction.
- The pages edit the whole state in the browser and autosave it through `saveAcademics` / `saveTermResults` (checked with the zod schemas in `lib/domain/academic-planning/schema.ts`, written through `updateProfile`). Nothing derived is stored. Both are in the export file (format version 2) and erased with the profile. The progress report prints one "School results" line. Styles are in `src/academics.css`.

### Classes (teachers)

Someone who teaches (an old `role: "teacher"` account, or an adult a school gave classes to: see Schools and parents) has their own shell at `/teach` and no student profile; students join a class with a code at `/classes`.
- **Roles.** `currentProfileId()` is null for a teacher, so every student page, route and action refuses them by default. Teacher pages call `requireTeacher()`, actions go through `teacherAccess()`, students' through `classStudentAccess()` (an account is needed; guests see a gate). A class or test that isn't the teacher's own is "not found".
- **Pure logic** is in `lib/domain/classes/`: `code.ts` (six characters that can't be misread), `words.ts` (`textProblem`: titles and names can't hold links, handles or phone numbers), `schedule.ts` (`testState`, 30 s grace, Lagos times), `build.ts` (picking and swapping questions), `paper.ts` (each student's order from a seed, marking), `analysis.ts` and `overview.ts` (results, each finding with a reason), `notice.ts` (Home's one line), `extra-time.ts` (more time).
- **Server** `lib/server/classes/`: `store.ts` (one contract, `file-repo.ts` and `db-repo.ts`), `teacher.ts`, `membership.ts` (joining and leaving), `sitting.ts`, `results.ts`, `settle.ts`, `erasers.ts`.
- **A test**: published four-option MCQs without a passage. Fixed once set. The browser gets place ids (`q1`, `a` to `d`), never bank ids. Marks, answers and explanations leave the server only once the test has closed for everyone. One attempt; it survives leaving and rejoining. The exam screen is the UTME one (`MockExam`).
- **More time** (`extra-time.ts`; state in `ClassTest.extra` and on the attempt, all JSON). For everyone while open, or for named students who were cut off (`endedBy: "time"`) or never started, up to 7 days after closing; at most 2 hours each way. Never for a student who handed in themselves. Everything that starts, changes or ends an attempt gets the test as it is under the lock (`startAttempt`, `changeAttempt`, `changeSittings`: test first, then attempts). Use `forStudent()` / `attemptEnd()` for one student's times, never `closesAt` alone. Time given before the answers are out holds the whole class's results (`resultsHeldUntil`); given afterwards, it hides them again from that student only, and `held-back.ts` keeps the test's questions out of their mistakes notebook. A student still working is `working` in the results: no mark, not absent, in no average. A browser whose clock runs out calls `timeUp`, which hands back the new time if some was added. A screen sends what it had seen (`staleProblem`), so two tabs can't add time twice.
- **Evidence**: after closing, answers count once as practice (`src: "class-test"`, `countedAt`; `counted` lists the questions already counted when an attempt is reopened), when the student next opens Home, Classes or the test, dated to the day they sat it. Deleting a test, class or teacher counts them first.
- **Privacy**: a teacher sees the name a student joined with and that class's test results, nothing else (when giving more time, also that a student may have seen the answers). Leaving hides both. Students never see each other. The export (version 6) carries `classes` as a record that is never restored; teachers have no file, they print.
- Styles: `src/teach.css`, `teach-test.css`, `classes.css`; colours are `data-level="teacher"` in the tokens. The printed sheets use the progress report's `.rpt-*`.

### Schools and parents (database mode only)

Design and decisions: [docs/schools-design.md](docs/schools-design.md). Students, parents and schools sign up; a teacher comes only by a school's invitation. Everything here needs `MINDSPARK_STORE=db` (`schoolsAvailable()`); in file mode the pages are not found.
- **People.** `role` is `student`, `teacher` (from before schools; keeps their own classes) or `adult`. An adult's record is `Adult` (the `teachers` table); what they may do comes from links, never from the role: `school_staff`, `guardians`, or `owner` (made only with `npm run owner`). `areasOf()` (`lib/server/adults/landing.ts`) lists the places they can go, and `AdultShell` switches between them.
- **What anyone may see** is decided in two pure files: `maySee` (`lib/domain/schools/sight.ts`) for staff, `parentSight` (`lib/domain/family/sight.ts`) for parents. The words students read (`lib/domain/school-lists/sees.ts`) are tested against the first. Tutor chats, homework, notes, boards and interviews are in neither.
- **One school at a time.** School tables are reached only through `forSchool(id)` (`lib/server/schools/repo.ts`), which adds the school to every query; `isolation.test.ts` must cover each new method. Pages use `requireSchool` / `requireList`, actions `schoolAccess` / `listAccess` / `studentAccess`. What is not yours is "not found".
- **Schools** (`/school/[id]`, `/owner`): signed up at `/signup/school`, usable with students only once the owner has phoned and approved. Changes run in `allOrNothing` with `lockSchool`. A school always keeps an administrator.
- **Classes** are the school's (`SchoolClass`); a subject somebody teaches in one is a `ClassRoom` with a `schoolId`, kept in step by `syncClass` (`rooms.ts`), so class tests work unchanged. No joining code, settings or leaving for these (`ClassFace.bySchool`).
- **Students** (`lib/domain/school-lists/`, `lib/server/school-lists/`): a pasted or uploaded list, slips with a one-time password, joining with an account they already have. Staff see learning only after the student agrees at `/my-school/agree`. A school may reset the password only of an account it made. No class figure from fewer than 3 students.
- **Parents** (`/family`, `lib/domain/family/`, `lib/server/family/`): linked by a one-use code from the child or the school, or by making the account; four at most. A secondary student can't remove one alone: the school can end a link its own code made (`school-lists/parents.ts`), and we can end any with `npm run parents`. A university student chooses what to share and can unlink.
- **Record.** What is done to a student's account goes in the log (`lib/server/schools/log.ts`) in the same transaction, and the student is told.
- **Countries** are content: `content/countries/<name>.json` (classes, terms, regions, phone). Never write a class name, term or state in code for these pages (guard test).
- **Tests**: `npm run test:e2e:schools` (own database, `scripts/e2e-seed-*.ts`), `tests/integration/whole-school.test.ts` (`FULL_SCHOOL=1` for 300 students and 20 teachers). Styles: `src/school*.css`, `slips.css`, `my-school.css`, `family.css`.

### Term results, attendance and notices (schools, database mode only)

Design: [docs/schools-design.md](docs/schools-design.md) §6. Tables are in `lib/server/db/school-records-schema.ts`, reached through `forSchool(id)` (`repo-records.ts`). What anyone may see still rests on `sight.ts` (`marks`, `results`, `register`) and `parentSight(...).school`.
- **Results** (`lib/domain/school-results/`, `lib/server/school-results/`, `/school/[id]/results`, `/teach/results`). One `ResultSheet` per class and term holds a copy of the school's `ResultScheme` (parts adding up to 100, grade bands, ratings), so changing the school's marking never reaches a class that has marks. The usual schemes come from the country file. Order: marks, hand in, comments, approve, publish. Reach a sheet only through `sheetAccess(id, need, subjectKey)`.
- **Marks** are saved cell by cell with what was seen before (`was`), so two people never overwrite each other silently; a save after handing in is refused. Unsent marks stay on that computer (`features/school-results`). `null` is not entered, `"absent"` counts as 0.
- **A published card is a finished copy** (`ReportCard`, `v: 1`): later changes to names, marking or marks never touch it. Only `correctResult` does, and it writes the old and new mark on the card.
- **What a school may add** (each optional, off until asked): headings for ratings (`ratingGroups`, `ratingSections`), the terms before from the second term (`earlierTerms`; the last always has them; `yearSoFar` on the card says the year isn't over), one overall grade with a count of each (`overall`), and a letterhead (`School.letterhead`, `lib/domain/schools/letterhead.ts`). New fields on a card are optional, so older cards read and print as they did, and a correction never adds one. A correction reaches every later term's card (`corrections.ts`). `layout.ts` estimates the height of each new part: measure with the print journey after changing one.
- **Reading and printing** (`school-cards`): families load published cards only (`mine.ts`), the school prints only published ones (`print.ts`). One A4 page a student (`src/school-cards.css`). When a student leaves, copies go into `StudentProfile.termResults.fromSchool` (export version 9); a card from an imported file is "brought in", never vouched for and never counted. Topics behind a low score are for the family only, never stored or shown to the school.
- **Register** (`school-days`): `/teach/school/[classId]?tab=register` and `/school/[id]/registers`. A register stores only who was absent or late. `attendanceFor` gives a term's totals and counts a day once. Term dates are needed. The head's page (`head.ts`) shows no figure from fewer than 3 students who agreed.
- **Notices** (`notices`): one way, text only, school to staff, students or parents; the list says how many opened one, never who.
- **Tests**: `tests/integration/term-results.test.ts` follows one mark from teacher to parent. `E2E_SEED_FULL=1 npm run test:e2e:schools -- looks` opens every school, teacher and parent page in light and dark and measures contrast and phone width; run it after changing one of these pages.

### Offline (saved topics, school server, Windows package)

Design: [docs/offline-design.md](docs/offline-design.md). `MINDSPARK_MODE` is `hosted` (default), `hub` or `desktop`, read only in `lib/server/mode.ts`.

**Saved topics** (`hosted` only, `savesForOffline()`).
- The contract is `lib/domain/offline/types.ts`. Server: `lib/server/offline/` (packs, sync), routes `/api/v1/offline/*`. Browser: `features/offline/device/` (IndexedDB, unsent answers, sending; use only what its `index.ts` exports), offline screens `features/offline/app/`, online pieces `features/offline/components/`, styles `src/offline.css`.
- A pack holds answer keys, for practice questions only. The server marks every offline answer again and takes each device's events once, by number (`StudentProfile.offline`, never exported). Online and offline answers share `lib/server/practice/answer.ts`.
- The worker (`public/offline-worker.js`, served through `app/sw.js/route.ts`) exists only while a topic is saved or work is waiting. It keeps `/offline`, its files and saved pictures: **never a student's page or an API reply**. It runs only on a production build.
- **Nothing on `/offline` may load lazily** (`dynamic()`, `import()`): a lazy part would not be on the device. Links there are not `next/link` (`LinkLike`). Measure `FIRST_SAVE` (`lib/domain/offline/sizes.ts`) again if the page grows; add new content fonts to the worker's list.
- Every way for a student to log out uses `LeaveForm`, which sends what is waiting and clears the device.
- `QuestionCardView` is the card itself and takes a `submit`; `QuestionCard` wraps it for the server. A lost connection keeps the answer and offers Try again.
- Tests: `offline-engine.spec.ts` and `offline-journey.spec.ts`, on a build only (`E2E_BUILT=1`); the connection is cut with `tests/e2e/helpers/weak-connection.ts`.

**School server** (`hub`, always PGlite). `lib/server/hub/`, started by `instrumentation.ts`; pure logic `lib/domain/school-server/`; pages `/server`, `/server/set-up`, `/server/poster`; styles `src/server.css`; guide for schools [docs/school-server-guide.md](docs/school-server-guide.md).
- `door.ts` drops forwarded headers a browser made up and marks requests from the computer itself. Pages use `requireServer`, actions `serverAccess` or `serverAdmin`.
- One program per database folder: every tool must hold it with `takeFolder`. Safety copies (`.mscopy`) hold the database and both secrets.
- It is served over plain http: use `copyText()`, never `navigator.clipboard`, and nothing else that needs https (`tests/guards/plain-http.test.ts`).
- A large in-memory cache must live on `globalThis` in production: each Next bundle has its own copy of a module.

**Windows package.** `scripts/package-windows.ts`, set-up in `windows/setup/`, `windows/tools/run.cjs` keeps the app running. An installed laptop stays in file mode. Never use `outputFileTracingExcludes`. Try set-up changes with `-Root <folder> -ShowSystemSteps -Quiet`, never against the real `C:\ProgramData\Mindspark`.

### Viva and interviews

`/viva` (sidebar "Viva" for university, "Interviews" for secondary) is a practice panel, plan section 5.2. University: project defence, proposal, SIWES, seminar, oral exam on a course module, technical interview. Secondary: scholarship and admission interviews (from a few lines the student writes), project presentation, WAEC oral English (speak on a topic); gentler tone, shorter sessions.
- The source is a document (Study Lab extraction, then `outlineDocument` in `lib/domain/viva/outline.ts`: headings, a title page and references the panel never asks about), a course module's lessons, the student's brief or a topic. Kinds, personas and prompts are code in `lib/domain/viva/` (`kinds.ts`, `personas.ts`, `prompts.ts`, `VIVA_PROMPT_VERSION`).
- Every question cites a section; a model's question must quote 5 to 15 words of it, checked like Study Lab quotes (`grounding.ts`), or it is dropped and Mindspark's own heading-based questions (`panel-notes.ts`) fill the plan. Follow-ups quote the student's answer or the section. The opening question is always Mindspark's.
- The flow is a pure reducer (`flow.ts`); the server (`lib/server/viva/service.ts`) saves an answer before the model writes a follow-up, outside the lock. The browser gets `toSessionView()` only: never the plan.
- Online model first (`vivaModels()`, feature `viva`, study bucket); local gives a simpler panel (one follow-up); with none the session offers `/viva/[id]/questions`, a printable list built by code. The report (rubric 1 to 4 for clarity, accuracy, depth, handling challenge; questions to prepare; three fixes with the quoted words) is labelled AI feedback; strongest, weakest and averages are worked out by code, and fixes are topped up by `document-checks.ts`.
- Sessions are a per-profile store (`lib/server/viva/store.ts`, `viva_sessions` table, 40 at most), kept until deleted, in the export from version 4, erased by `vivaEraser`. Nothing goes to mastery. Styles: `src/viva.css`, `viva-room.css`, `viva-report.css`.

### Your data: export and import (Profile)

Profile → Your data downloads a `.mindspark` file (gzip'd JSON: manifest with format version, app version, date and sha256 checksum; optional password, scrypt + AES-256-GCM in `lib/server/secrets/passphrase.ts`) and brings one in. Format, schema, migrations and the restore plan are pure in `lib/domain/portable/`; reading the stores, the codec and the policy are in `lib/server/portable/`; routes are `POST /api/v1/profile/export` and `POST /api/v1/profile/import` (`step=preview|confirm`).
- The file holds the profile, evidence log, study lab materials, UTME/WAEC mocks and Teach Me Back attempts, and the student's own sign-in name. Never the password, sessions or tutor key.
- Import is for signed-in accounts with no learning progress yet (`hasProgress`); a file is never merged. Each import is recorded on `StudentProfile.imports`, as an `import` evidence event, and in the report footer. Bump `CURRENT_EXPORT_VERSION` and add a step in `migrate.ts` when the payload changes; the version 1 fixture is `tests/helpers/portable-fixture.ts`.

### Privacy: notice, consent and deleting an account

`/privacy` is the public privacy notice (no sign-in; linked from sign-up, log-in and Profile). Its words are content: `content/legal/privacy-notice.json` (schema `lib/content/legal-schema.ts`), filled by `fillNotice` (`lib/domain/privacy/notice.ts`) with `MINDSPARK_DATA_REGION`, `MINDSPARK_PRIVACY_CONTACT` and the configured online models. **It needs a legal review before launch** (`docs/hosting-checklist.md` §7); `legalReview` says so.
- **Consent** is `StudentProfile.consent` (`lib/domain/privacy/consent.ts`): sign-up records the notice version; secondary students (all treated as under 18) also tick "a parent or guardian knows". No parent details are collected. An account without a current agreement is sent to `/privacy/agree` once after logging in (and by the student layout); guests are never asked. Changing the notice's `version` asks everyone again.
- **Delete my account**: Profile → Your data → `/profile/delete`: offer the download, then the password (a guest ticks a box only), then `/account-deleted`. The re-check counts towards the sign-in lockout (`confirmPassword`).
- **`deleteEverything(profileId)`** in `lib/server/erasure/` runs one eraser per store (each lives next to its store), the account last. "Start again" uses the same erasers without the account. A new store must add an eraser: `tests/guards/erasure-coverage.test.ts` fails for an unclaimed table, session-store name or persisting module. No soft delete; the log line holds only the time.

### Sign-in (app-owned) and persistence

Decided 20 December 2026 and built: app-owned sign-in, not Clerk (removed), so the same code runs hosted, on a school hub and on a desktop install. Design and decisions: [docs/database-design.md](docs/database-design.md) §8.

- **One door**: [lib/server/auth/index.ts](app-web/lib/server/auth/index.ts) — `currentProfileId()`, `ensureProfileId()`, `currentAccount()`, `accountForProfile()`, `signUp()`, `signIn()`, `signOut()`. An account points at a profile id; pages and features keep calling `readProfile`/`writeProfile`/`updateProfile` and never learn how sign-in works. Never read the `mindspark-session` cookie or Better Auth directly outside `lib/server/auth/`.
- **Database mode** (`MINDSPARK_STORE=db`): Better Auth (Drizzle adapter, `username` plugin) with users, sessions, credentials and rate-limit counters in our own tables (`auth_*`, `lib/server/db/auth-schema.ts`). Its HTTP handler is not mounted: server actions call it in-process (`db-backend.ts`) so its per-IP rate limiting and origin check run on every sign-up, sign-in and sign-out. Username students get a never-mailed placeholder email (`@no-email.mindspark.invalid`). `BETTER_AUTH_SECRET` is required when hosted; a hub makes one in `.dev-data/auth-secret`.
- **File mode** (default, `npm run dev` with no setup): local accounts in `.dev-data/accounts.json`, and the profile cookie is the session. Not a security boundary; database mode is.
- **Guests** hold their profile id in the `mindspark-session` cookie in both modes. In database mode a profile id that belongs to an account is never accepted from that cookie.
- **Passwords** (both modes, `lib/server/auth/password.ts`): scrypt N=2^15, r=8, p=3 (OWASP; 32 MiB per hash), stored as `scrypt:N:r:p:salt:hash`. Old `salt:hash` hashes still verify and are re-hashed on the next good sign-in.
- **Lockout**: 5 wrong passwords for one username or email in 10 minutes locks it for 10 minutes (`lib/domain/auth/lockout.ts`; memory in file mode, `auth_lockouts` in db mode). Messages are generic ("That username and password don't match"). Rate limits: 10 sign-in attempts a minute per address + name (`attempt-store.ts`), and in db mode a loose per-address ceiling (150 sign-ins, 90 sign-ups a minute) so a class of 60 behind one school address gets in.
- Tests: `lib/server/auth/auth-modes.test.ts` (contract in both modes, rate limit, origin, lockout, import), `tests/integration/auth-journey.test.ts` (sign-up → onboarding → log out → log in through the real actions, both modes).
- [middleware.ts](app-web/middleware.ts) stays empty on purpose (edge runtime cannot open PGlite).

**Database layer (built, off by default).** `MINDSPARK_STORE=db` switches every store (profiles, sign-in, tutor keys, mock sessions, materials) to Postgres: Neon when `DATABASE_URL` is set, otherwise PGlite in `MINDSPARK_DB_DIR` (default `.dev-data/db`; one server process per folder). The default is `file`. Schema, client and checked-in migrations are in `lib/server/db/`; each store keeps its exports and delegates raw persistence to a `*-repo.ts` with a file and a database version. Store functions are async: `await` them. After changing `schema.ts`, run `npm run db:generate` and commit the migration. `npm run db:import-dev` copies `.dev-data` into the database, boards, viva sessions and teachers with their classes and tests included (idempotent, `--dry-run`; a class already there is left alone). Store tests run against both stores (`describe.each(STORE_MODES)` from `tests/helpers/store-modes.ts`, node environment). `db:import-dev` also brings local accounts into Better Auth with their hashes, so passwords keep working. Change a mock session only through `updateMockWith` (a row lock in db mode, so it holds across servers); `inTransaction()` in `lib/server/db/client.ts` makes every store call inside it one transaction. `npm run db:smoke` runs sign-in, profile, tutor key and a mock against a database and cleans up (PGlite by default; Neon only on a branch named for testing, see the hosting checklist §5). Students' own tutor API keys are encrypted at rest (AES-256-GCM, `lib/server/secrets/`, wrapped round the repo in `tutor-key-store.ts`) with a key from `MINDSPARK_SECRET_KEY` (required with Neon), or a generated `.dev-data/secret-key` locally; plain-text keys from before are sealed when next read. Never log a key. Design and run modes: [docs/database-design.md](docs/database-design.md); before hosting, work through [docs/hosting-checklist.md](docs/hosting-checklist.md).

### AI usage and limits

- Three OpenAI models on the operator's key, by tier (`ModelTier` in `lib/server/ai/providers.ts`): `"reply"` is the tutor's own words (`OPENAI_TUTOR_MODEL`, default gpt-4o); `"careful"` is anything with a right answer or that a student keeps (`OPENAI_CAREFUL_MODEL`, or its old name `OPENAI_DRAWING_MODEL`, default gpt-5.6-luna): homework reading, placing and solving, all marking, coach summary, study lab, viva, sticky notes, notes on a drawing; `"helper"`, the default, is small jobs (`OPENAI_HELPER_MODEL`, default gpt-4o-mini): chips, scope check, drafting. Tested on known answers (`reports/AI answers check.html`, `reports/Tutor model comparison.html`): gpt-4o-mini misread photos and missed false statements when marking, whatever the prompt; for homework answers the new prompt did most of the good. Reasoning models run at low effort with 3,000 extra tokens for their thinking.
- `npm run ai:check -- --env-file <file>` (`scripts/ai-check/`) runs every AI feature on cases with known answers and prints right/wrong, cost and seconds. Real, paid calls: never in the normal suite. Run it for a feature after changing its prompt or model. Prompts ask for the working (or the words found) before the verdict; keep that order.
- Every model call gets its providers through `meter(feature, providers)` ([lib/server/ai/usage/meter.ts](app-web/lib/server/ai/usage/meter.ts)) — `runStructuredTask` does it for you. Operator-paid providers (`billing: "operator"`) are wrapped to record calls, tokens and estimated cost per profile, Lagos day and feature (`ai_usage`; never text), and left out once the student's allowance or `AI_GLOBAL_DAILY_USD` is used up; `limited` then says which. A student's own key and the local model are not limited or recorded.
- Features name an `AiFeature` and share a bucket (chat, exam, study) in `lib/domain/ai-usage/limits.ts`; prices are in `prices.ts`. A limited feature falls back to what works without a model and shows `LimitNotice` once. Exams never depend on a model.
- Only a prompt with nothing of the student's in it may be cached for everyone (`lib/server/ai/usage/reply-cache.ts`; today first-turn chips via `isSharedReplyTurn`, and lesson starter questions). `npm run ai:usage` prints usage. Operator settings: [docs/hosting-checklist.md](docs/hosting-checklist.md) §8.

## Content authoring — quick reference

Full contract: [docs/content-authoring-guide.md](docs/content-authoring-guide.md). Reference implementation to copy: `content/subjects/mathematics/topics/algebra/`.

- ID grammar is strict and regex-enforced: `{level}.{subject}.{topic}.{subtopic}` etc., where `level` is `sec` or `ug`. See `docs/content-authoring-guide.md` §4 for the full table.
- Write `subject.json` (full topic/subtopic tree) before any lesson file, so the app stays browsable.
- Every question needs a real `explanation` (validator-enforced, not a restatement of the answer).
- **The right answer must never stand out as the longest option.** Same form and similar length for all options; reasons go in the explanation; wrong options get believable detail. Put this rule in the brief of every agent that writes or edits questions, and `OPTION_LENGTH_RULE` (`lib/content/option-length.ts`) in every prompt that asks a model for them. Run `npm run content:options` afterwards. The guard test's ceilings only go down: never raise one to make it pass. Guide: "Option length".
- Medical and mechanical courses live in `data/content.db`, which is not in git. Never edit it by hand: write the change (old and new words) in a file in `content/db-fixes/` and run `npm run content:db:fix`, so every copy gets it.
- Misconceptions: `<subject>/misconceptions.json` (ids `{level}.{subject}.mc.{slug}`, schema `lib/content/misconception-schema.ts`, guide §8c). Questions map wrong options to them with `optionMisconceptions`, an answer-key field stripped by `toPublicQuestion()`. Mathematics is the pilot; the free-text `misconceptionTags` are not used for detection.
- Prerequisites may cross subjects at the same level, never levels; cycles fail validation, and a later subtopic with none is a warning (coverage in `content:report`). Reasons live in the unloaded sidecar `<subject>/prerequisites.review.json`.
- After writing content, run `npm run content:validate` and fix errors immediately.

## Drafting studio

`/drafting` (shown only to students enrolled in `ug.cve-autocad-drafting`) turns a prompt or template into a DXF. The model writes a short Python script against `app-web/drafting/mindspark_draft/drawing.py`; `lib/server/drafting/` spawns `python -I drafting/run.py` (AST-allowlisted, time-limited) and returns DXF + SVG preview + AutoCAD command equivalents. Needs `npm run drafting:setup` once (Python 3.9+, private venv). Keep the API reference in `lib/domain/drafting/prompt.ts` in sync with `drawing.py`. Tests: `npm run drafting:test` (Python) and the vitest files under `lib/*/drafting`.

## Worktrees

Agent and integration work happens in git worktrees under `.claude/worktrees/`. As soon as a worktree's work is committed and pushed, remove it with `git worktree remove` and delete its branch once fully merged. Don't keep finished worktrees around: each carries its own `node_modules` and the dev laptop is short on disk and memory. A fresh worktree has no `app-web/data/content.db` (gitignored); the tests still pass, because Vitest's global setup (`tests/global-setup.ts`) then builds a catalogue-only database (course trees and programmes, no lessons) in a temp folder. Copy or restore the real one only to see undergraduate lessons in the app.

## Engineering guidelines

Full rules: [docs/engineering-guidelines.md](docs/engineering-guidelines.md). Points most likely to matter day-to-day:

- Server Components by default; `"use client"` only at the smallest interactive boundary.
- Don't introduce an abstraction until at least two real consumers justify it.
- Keep files under ~250 lines; split by responsibility before that.
- Use stable curriculum/concept IDs as keys, never display labels.
- Strict TypeScript; avoid `any`, use `unknown` + narrowing at trust boundaries.
- Visual system (v2): colour, type, radii, elevation and motion are tokens in [src/tokens.css](app-web/src/tokens.css); shared components (buttons, fields, the sidebar shell) are in [src/design.css](app-web/src/design.css); page-level styles are in [src/styles.css](app-web/src/styles.css), which keeps the original class names on top of the tokens through a small alias block. Use role tokens (`--bg`, `--surface`, `--text`, `--brand`, `--sb-*`), never raw colours, so level, dark mode and high contrast keep working. Variants are attributes on `<html>` or `.app-shell`: `data-level`, `data-theme`, `data-contrast`, `data-dyslexia`, `data-motion`, and `--text-scale`. The old cream "notebook" look is retired.

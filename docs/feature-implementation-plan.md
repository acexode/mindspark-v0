# Feature implementation plan: intelligent tutoring and beyond

Status: **in progress** (written 20 December 2026). Phase 0, sign-in, confidence, misconception detection, the exam coach and Teach Me Back are built; what each round left out is tracked in section 12.

This plan turns fourteen feature recommendations into buildable work for Mindspark. Every feature serves both secondary (JSS1 to SS3) and university students unless a section says otherwise. Where a feature does not fit one level as described, the section proposes a version for that level.

The plan is grounded in the code as it stands at commit `c2929b8`. Section 1 lists the facts it relies on. Section 9 answers the open questions with recommendations, and section 11 sets the deployment strategy (hosted first, offline kept), which changes the build order.

---

## Contents

0. [Principles that hold for every feature](#0-principles-that-hold-for-every-feature)
1. [What the codebase gives us today](#1-what-the-codebase-gives-us-today)
2. [Phase 0: shared foundations](#2-phase-0-shared-foundations)
3. [Phase 1: make Mindspark smarter](#3-phase-1-make-mindspark-smarter)
4. [Phase 2: make learning more engaging](#4-phase-2-make-learning-more-engaging)
5. [Phase 3: university depth (with secondary versions)](#5-phase-3-university-depth-with-secondary-versions)
6. [Phase 4: schools, devices and competition](#6-phase-4-schools-devices-and-competition)
7. [Order, dependencies and rough sizes](#7-order-dependencies-and-rough-sizes)
8. [Cross-cutting work](#8-cross-cutting-work)
9. [Open questions, with recommendations](#9-open-questions-with-recommendations)
10. [Where the recommendations were changed, and why](#10-where-the-recommendations-were-changed-and-why)
11. [Deployment strategy: hosted first, offline kept](#11-deployment-strategy-hosted-first-offline-kept)
12. [Follow-ups from built rounds](#12-follow-ups-from-built-rounds)

---

## 0. Principles that hold for every feature

These come from `CLAUDE.md` and decisions we have already made. Every section below assumes them.

1. **Hosted first, offline kept** (see section 11). The main product is the hosted app, used in a browser on a phone or laptop. Offline stays available in three forms: lessons and practice cached in the browser, a school hub on the local network, and the full desktop install. Every feature therefore has a version that works with no model at all (deterministic), and says which of its parts need the internet. Online models make a feature better; they are never the only way its core works.
2. **Deterministic first, AI second.** Grading, scheduling, mastery, detection rules and scores are pure functions in `lib/domain/`. AI is used for explanation, conversation, interpreting free text, and feedback wording. A result the AI produced is labelled as AI-written.
3. **Learning state is server-only.** The browser may ask for an action. It never assigns mastery, XP, scores, badges or misconception status.
4. **Content is JSON, never code.** New content kinds (misconceptions, labs, challenges, worked examples, grading scales) get a Zod schema, a folder under `content/`, a `content:validate` check, and a section in `docs/content-authoring-guide.md`. Guard tests keep question banks and answer keys out of `.ts` files. Simulation *engines* are code; what a lab asks and expects is content.
5. **Explainable.** Every judgement shown to a student or parent carries a plain-words reason, as mastery updates already do.
6. **Honest labels.** Generated questions are never labelled as real papers. AI-written guides say so. Unreviewed content does not move mastery.
7. **No negative marking**, in any exam, game or challenge.
8. **Premium design.** Each feature gets a design pass before it ships: role tokens only (`--bg`, `--surface`, `--text`, `--brand`, `--sb-*`), checked in light and dark mode, high contrast, dyslexia font, text scale, reduced motion and a 375px phone width. No generic dashboard look.
9. **Bulk content goes to Sonnet subagents**, never Opus. Every batch runs `content:validate` and the `content-reviewer` agent before it is merged.
10. **Children's data.** Secondary students are minors. Anything that remembers, records voice or images, or shows a student to others is opt-in where it can be, editable, deletable, and never sent to an online model without the student's own key or an operator setting.
11. **Swappable storage.** New per-student data lives behind a narrow read/write interface, like `readProfile`/`writeProfile` and `createMockStore`, so the move to a database later touches no page.
12. **Small files.** Under about 250 lines each, split by responsibility, as the engineering guidelines require.

---

## 1. What the codebase gives us today

Facts checked in the repository, and what each means for this plan.

| Fact | Where | Consequence for the plan |
|---|---|---|
| Mastery is per subtopic. `AttemptEvidence` carries `correct`, `difficulty`, `attempts`, `hintsUsed`. | `lib/domain/mastery/mastery.ts` | Confidence becomes one more optional field on the evidence. Topic and subject scores stay derived. |
| The mistakes notebook stores question ids only, with spaced return (1 day, then 3; cleared after two right answers on different days). | `lib/domain/mistakes/notebook.ts` | Misconception detection builds on the same recording point and the same "ids only, look up content" rule. |
| Answers are recorded in three places: `features/learning/server/actions.ts`, `features/quiz/server/actions.ts` and `lib/server/exams/record.ts` (`applyCourseEvidence`, shared by UTME and WAEC/NECO). | as named | These are the three choke points where a new evidence log is written. No other code needs to change to start collecting. |
| All profiles live in one file, `.dev-data/profiles.json`, rewritten on every save. | `lib/server/profile/store.ts` | Anything that grows with every answer (an event log, tutor memory) must **not** go on `StudentProfile`. It gets its own per-profile store, like mocks and materials do. |
| Exam sessions store `answers`, `flagged`, `startedAt`, `deadline`, `marks`. They do not store time per question or answer changes. | `lib/server/exams/mock-store.ts` | The exam coach needs a per-question event trail added to the session. |
| 23,306 subject questions. 18,334 have `distractorRationale` (why each wrong option is wrong). 2,322 have `misconceptionTags`, but these are free text with 1,920 distinct values. | `content/subjects/**` and `lib/content/schema.ts` | The rationales are a rich source for mapping wrong options to misconceptions. The existing tags are too scattered to reuse as they are: we need a small, controlled catalogue per subject. |
| 907 subtopics; 310 list prerequisites. | `subject.json` files | The knowledge graph has a real start, but two thirds of subtopics need prerequisites added, including links across subjects (Physics needing Mathematics). |
| The tutor has surfaces (`general`, `lesson`, `practice`, `quiz-review`) and modes (`explain`, `hint`, `check-my-thinking`), tries providers in order (Ollama, then online), and falls back to deterministic replies. | `lib/domain/tutor/`, `lib/server/ai/tutor.ts`, `providers.ts` | Teach Me Back, the homework assistant and the viva simulator reuse this provider chain and streaming, with new prompts. |
| The Study Lab already extracts text from PDF/DOCX, splits sections, grounds generated questions with a checked quote, matches a topic to a curriculum lesson (`lib/server/materials/reference.ts`), and has per-material chat. | `lib/domain/materials/`, `lib/server/materials/`, `lib/server/ai/materials.ts` | The homework assistant and viva simulator reuse extraction, grounding and the curriculum matcher. |
| Theory answers are marked against guide points on the server; online AI may pre-tick points as a suggestion only. | `lib/server/ai/theory-marking.ts`, SSCE | Teach Me Back marking follows the same pattern: key points, server-side scoring, AI as a labelled suggestion. |
| A Python venv already exists for the drafting studio (AST-allowlisted, time-limited). | `drafting/`, `lib/server/drafting/` | Available for SymPy if we want it, but it is installed only for AutoCAD students. The whiteboard should not depend on it (see 4.3). |
| Read-aloud uses the browser's speech synthesis. | `lib/domain/read-aloud/` | Text to speech works offline. Speech *recognition* (for spoken answers) does not: Chrome and Edge send audio to an online service. |
| Undergraduate courses carry `courseCode`, `creditUnits`, `semester`, `programmes`; programmes are in `content/programmes/`. | `lib/content/schema.ts` | The GPA simulator has the credit units it needs. |
| Progress report, study planner and recommendations are derived on read. | `lib/server/report/`, `lib/domain/planner/`, `lib/domain/recommendations/` | New signals (misconceptions, root causes, confidence calibration, exam behaviour) feed these as extra inputs; they keep deriving on read. |
| Dependencies are light: Next 15, React 19, `ai` SDK 4, KaTeX, Zod, unpdf, mammoth. No canvas, graph or CAS library. | `app-web/package.json` | Whiteboard, labs and graphs add libraries. Each choice below is checked for licence and offline use. |

---

## 2. Phase 0: shared foundations

Four pieces that several features need. Building them once, first, keeps the features small and consistent.

### 2.1 Learning evidence log

**Why.** Misconception detection, the exam coach, learning memory, confidence calibration, the knowledge graph and future device sync all need a history of what the student did, not just the current mastery score. Today that history is thrown away after mastery is updated.

**Design.**
- An append-only log, one JSON line per event, per profile: `.dev-data/evidence/<profileId>.jsonl`. Behind an interface in `lib/server/evidence/store.ts`:
  - `appendEvidence(profileId, events)`
  - `readEvidence(profileId, { since?, kinds?, subjectId? })`
  - `clearEvidenceFor(profileId)` (called from `resetProfile`, like `clearMocksFor`)
- Events are small and carry ids, never question text:

```ts
// lib/domain/evidence/types.ts
type EvidenceEvent =
  | { k: "answer"; at: string; q: string; sub: string; ok: boolean; opt?: string; // chosen option id
      src: "lesson" | "practice" | "quiz" | "utme" | "ssce" | "notebook" | "lab" | "challenge" | "arena";
      conf?: 1 | 2 | 3; ms?: number; hints?: number; tries?: number }
  | { k: "lesson"; at: string; sub: string }
  | { k: "tutor"; at: string; sub?: string; mode: string; helpful?: boolean }
  | { k: "teachback"; at: string; sub: string; score: number; missing: string[] }
  | { k: "misconception"; at: string; id: string; status: "suspected" | "confirmed" | "resolved" }
  | { k: "exam"; at: string; session: string; kind: string };
```

- Written at the three choke points (learning, quiz, exam record) plus each new feature. A write failure is logged and never blocks the student's answer.
- Compaction: when a file passes a size limit (say 5 MB), events older than 18 months are summarised into per-subtopic counts and dropped. The rule is a pure function, tested.
- Derived summaries that pages read often (for example per-subtopic recent accuracy) are computed on read and cached in memory per request, not stored.

**Tests.** Append and read round trip; filtering; compaction keeps counts exact; a corrupt line is skipped and reported, not fatal; reset clears it.

**Done when.** Every graded answer anywhere in the app produces exactly one `answer` event (checked by an integration test per surface), and nothing on screen changes.

**Size.** S (2 to 3 days).

### 2.2 Misconception catalogue (content)

**Why.** Detection needs a fixed, reviewed list of misconceptions per subject, and a way to know which wrong option points to which misconception. The existing `misconceptionTags` are free text and almost never repeat.

**Content shape.** One file per subject: `content/subjects/<subject>/misconceptions.json`.

```json
{
  "subjectId": "sec.mathematics",
  "misconceptions": [
    {
      "id": "sec.mathematics.mc.distribute-first-term-only",
      "name": "Multiplying only the first term in a bracket",
      "description": "Treats 2(x + 3) as 2x + 3.",
      "subtopicIds": ["sec.mathematics.algebra.expansion"],
      "studentWording": "You sometimes multiply the first term inside a bracket and leave the second one unchanged.",
      "remedy": {
        "lessonBlockRefs": ["sec.mathematics.algebra.expansion#block-3"],
        "workedExampleId": "optional, see 4.2",
        "probeQuestionIds": ["...", "...", "..."]
      }
    }
  ]
}
```

- A new optional field on questions: `optionMisconceptions: Record<optionId, misconceptionId>`. It sits beside `distractorRationale` and is stripped by `toPublicQuestion()` like the other answer-key fields.
- `content:validate` checks: ids follow the grammar (new segment `mc`), every referenced subtopic, question and block exists, every probe question belongs to a listed subtopic, every `optionMisconceptions` value is in the catalogue.
- The old free-text `misconceptionTags` stay as they are (authoring notes) and are not used for detection.

**Authoring work.**
1. Start with the six UTME secondary subjects (Mathematics, English, Physics, Chemistry, Biology, Economics), then university CS and engineering courses with question banks.
2. Sonnet subagents, one subject per agent: read the subject's `distractorRationale` texts, cluster them, propose 30 to 80 misconceptions per subject, and map options to them. Then a second pass by the `content-reviewer` agent. A person spot-checks 20 per subject before it is merged.
3. Probe questions: reuse existing bank questions whose wrong options map to the misconception. Write new ones only where fewer than three exist, marked `style: "exam-pattern"`.

**Size.** M for the schema and validation (2 to 3 days); content is the larger cost, about one agent batch per subject.

### 2.3 Prerequisite graph backfill (content)

**Why.** The knowledge graph and root-cause search depend on prerequisites. Today 310 of 907 subtopics list any.

**Work.**
- Allow prerequisites that cross subjects within the same level (Physics `motion` needing Mathematics `graphs`). Check the schema and validator accept that; add a cycle check to `content:validate` if there is none.
- Sonnet subagents propose prerequisites per subject, at most four per subtopic, each with a one-line reason kept in a sidecar review file (not shipped). `content-reviewer` checks them.
- A new validator warning (not an error) for subtopics above the first in a topic with no prerequisites, so coverage can be tracked in `content:report`.

**Size.** S for code (1 day); content in batches.

### 2.4 Structured AI task helper

**Why.** Teach Me Back marking, misconception explanations, homework extraction, viva questions and exam-coach wording all need "ask a model, get validated JSON back, fall back cleanly". Today each AI feature writes its own loop.

**Design.** `lib/server/ai/structured.ts`:

```ts
runStructuredTask<T>({
  task: "teachback-mark" | "homework-extract" | ...,
  schema: z.ZodType<T>,
  system: string,
  prompt: string,
  order?: "local-first" | "online-first",
  needsVision?: boolean,
  timeoutMs?: number,
}): Promise<{ ok: true; value: T; source: ProviderName } | { ok: false; reason: string }>
```

- Uses the same provider chain as the tutor (`tutorProviders`), skips a provider that fails once in a run (as `materials.ts` does), parses and validates with Zod, retries once with the validation error, then gives up with a plain reason.
- `needsVision` filters to providers that accept images (online only, see 4.6).
- Every caller has a deterministic fallback for `ok: false`.
- Prompt injection: student text and uploaded documents are fenced and described as data, as the Study Lab already does.

**Size.** S (1 to 2 days), with tests using a fake provider.

---

## 3. Phase 1: make Mindspark smarter

### 3.1 Confidence-based learning (feature 7)

**Levels.** All. Same behaviour; wording adapts to age band.

**Experience.**
- On some questions, before the answer is submitted, three chips appear: *Guessing*, *Fairly sure*, *Very sure*. One tap; the answer then submits. Keyboard: 1, 2, 3.
- Asked on about one question in five in practice and quizzes, on every notebook question, and never inside timed mocks (it would cost time). A setting in Profile turns it off ("Ask how sure I am").
- After answering: a short line where it matters. "Right, but you were guessing. It will come back in a few days to make sure." / "You were very sure, but this one is wrong. That is worth a closer look." (the second links to misconception checking, 3.2).
- On Progress and the report: a calibration line, "When you say you're very sure, you're right 84% of the time." Shown after 30 rated answers.

**Data.**
- `conf?: 1 | 2 | 3` on the `answer` evidence event and on `AttemptEvidence`.
- `StudentProfile.accessibilityPreferences` is the wrong home; add `StudentProfile.preferences?.askConfidence: boolean` (default true), or reuse an existing settings object if one fits.

**Logic** (`lib/domain/confidence/`):
- `shouldAskConfidence(context, seed)`: deterministic sampling from the question id and date, so a reload does not change it.
- `applyEvidence` changes, behind the optional field so old callers are unaffected:
  - correct + guessing: gain halved, reason "Correct, but you were guessing, so it counts for less."
  - wrong + very sure: same small loss as now, plus the subtopic is marked for an earlier return and the event is a strong signal for 3.2.
  - correct + very sure: unchanged.
- `calibration(events)`: accuracy per confidence level with counts; returns null below 30 rated answers.
- Notebook: a correct-but-guessing answer does not count toward clearing.

**Server and UI.** The three recording actions accept `confidence`. A shared `ConfidenceChips` client component in `components/ui/` (used by practice, quiz, lesson checks, notebook). Styles in `design.css` with role tokens.

**Tests.** Sampling is stable; mastery gain table for all six combinations; notebook rule; calibration thresholds; actions reject a confidence value outside 1 to 3.

**Done when.** Confidence is asked, stored, changes mastery as above, shows on Progress and the report, and can be turned off.

**Size.** S (3 to 4 days). **Depends on** 2.1.

### 3.2 Misconception detection (feature 1)

**Levels.** All. Secondary first (catalogue for six subjects), then university courses as their catalogues are written.

**Experience.**
1. A student picks a wrong option that maps to a misconception. Nothing visible changes yet beyond the normal explanation.
2. When the same misconception is hit on two *different* questions within 14 days (or once with "Very sure"), it becomes **suspected**. The student sees a calm card at the end of the session, not mid-question: "We may have spotted a pattern: *you sometimes multiply only the first term in a bracket.* Three quick questions will tell us. (2 minutes)"
3. The check uses probe questions. Two or more of three wrong in the pattern's way: **confirmed**. Otherwise: dismissed, with "False alarm. You've got this one."
4. A confirmed misconception opens a short **fix-it** pathway: the student wording, the lesson blocks named in `remedy`, a worked example if one exists (4.2), the tutor available in `explain` mode with the misconception in its context, then three targeted questions.
5. **Follow-up** three and then seven days later (one probe question each, via the planner and the home page). Two right on separate days: **resolved**. Wrong again: back to confirmed.
6. A *Patterns* tab in the mistakes notebook lists suspected, confirmed and resolved misconceptions. Resolved ones stay as encouragement.

**Free-text and theory answers.** Offline: no detection (the catalogue works on options). Online, optional: after an SSCE theory answer is marked, `runStructuredTask` may suggest a misconception id from the subtopic's catalogue, with a quote from the answer. A suggestion only becomes *suspected*, never confirmed, and still needs the probe check.

**Data.**
- `StudentProfile.misconceptions?: Record<misconceptionId, MisconceptionState>` (small: one entry per misconception ever suspected).

```ts
interface MisconceptionState {
  status: "suspected" | "checking" | "confirmed" | "resolved" | "dismissed";
  hits: Array<{ q: string; on: string; conf?: 1 | 2 | 3 }>; // last 5 only
  since: string;
  nextCheckOn?: string;
  rightInARow?: 0 | 1;
}
```

- Every status change is also written to the evidence log.

**Logic** (`lib/domain/misconceptions/`):
- `detect.ts`: `recordHit(state, misconceptionId, questionId, today, conf)`; the thresholds (two distinct questions in 14 days, or one very-sure hit) are named constants.
- `check.ts`: builds the three-question probe set (unanswered first, never the questions that triggered it), scores it, and moves the status.
- `followup.ts`: due dates, same spacing helpers as the notebook (`addDays`).
- `explain.ts`: the plain-words reason for every status change.
- Dismissed misconceptions need three new hits to be suspected again, so a student is not nagged.

**Server and UI.**
- `lib/server/misconceptions/record.ts` called from the three answer choke points after the evidence write, when the chosen option maps to a misconception.
- Route `/mistakes/patterns` and `/mistakes/patterns/[id]` (fix-it pathway). End-of-session card component in `features/mistakes/components/`.
- Planner: confirmed misconceptions and due follow-ups become items in `lib/domain/planner/priorities.ts`, ranked above ordinary review.
- Tutor: `TutorContext` gets an optional `misconception` field so the system prompt can address it directly.
- Report: a "Patterns we're working on" line (student) / "Common mistakes being corrected" (parent), counts and names only.

**Tests.** Hit thresholds and windows; very-sure shortcut; probe set selection excludes triggers and respects the subtopic; status transitions table; dismissed cool-off; follow-up dates; `toPublicQuestion` strips `optionMisconceptions`; guard test that no misconception text lives in source.

**Done when.** For Mathematics, a scripted student who repeatedly makes the bracket mistake is suspected, checked, confirmed, guided, followed up and resolved, end to end in a Playwright test.

**Size.** M to L (7 to 10 days of code) plus catalogue content. **Depends on** 2.1, 2.2; better with 3.1.

### 3.3 Teach Me Back (feature 2)

**Levels.** All. Wording and expectations follow `ageBand` and level: "Explain it to a JSS1 student" for SS students, "Explain it to a first-year who missed the lecture" for university, "Explain it to a younger cousin" for JSS.

**Experience.**
1. Offered at the end of a lesson (after its last check), and from the topic page for any visited subtopic. Never forced.
2. The prompt is built from the subtopic's objectives: "In your own words, explain how a plant makes its food. Include where each ingredient comes from."
3. The student types (with KaTeX preview for maths) into a large text box, with a hint that they can speak their answer through their keyboard's microphone (phone keyboards do voice typing, on Android offline too). No speech model of our own (9, question 6).
4. Feedback arrives in three parts: what they explained well, what is missing, and anything incorrect, each tied to a key point. Then **one follow-up question** on the biggest gap. The student answers; the result updates.
5. Result: a coverage ring (key points covered out of total), not a grade. Badge *Teaching Mastery* for a subtopic when coverage is 80%+ with no incorrect statements, earned at most once per subtopic.

**Key points (content).** A new optional lesson field `teachBack`:

```json
"teachBack": {
  "prompt": "Explain how a green plant makes its food...",
  "keyPoints": [
    { "id": "kp1", "text": "Light energy is absorbed by chlorophyll", "accept": ["chlorophyll", "light energy", "sunlight"] },
    { "id": "kp2", "text": "Carbon dioxide enters through the stomata", "accept": ["carbon dioxide", "co2", "stomata"] }
  ],
  "commonErrors": [{ "text": "Plants get food from the soil", "detect": ["food from the soil"] }]
}
```

- Written by Sonnet subagents from each lesson's own `summary` and `text` blocks (so it only asks for what we taught), 3 to 6 key points each, reviewed like other content. UTME subjects first.
- Where a lesson has no `teachBack`, the prompt is built from objectives and only AI marking is available (see below); with no model either, the feature is hidden for that lesson.

**Marking.**
- **Deterministic baseline** (always runs, offline): normalise the answer, check `accept` phrases and simple stems per key point, check `commonErrors`. It is generous by design and labelled "quick check".
- **AI marking** (`runStructuredTask`, online model first when one is configured, then the local one): given the lesson text, key points and the answer, return per key point `covered | partly | missing`, a quote from the answer as evidence, and any incorrect statements with a correction. A claimed `covered` without a quote that appears in the answer is downgraded to `partly`. Labelled "AI feedback".
- The final coverage is computed on the server from the per-point results. The AI does not produce a score.

**Effect on mastery.** None at first. Teach-back results go to the evidence log, the learning memory (3.4) and the report. A later decision may give a small mastery bonus once we have seen how reliable the marking is (9, question 2).

**Data.** `StudentProfile.teachBack?: Record<subtopicId, { best: number; badgeOn?: string; lastOn: string }>`. Full answers are not kept on the profile; the last answer per subtopic may be kept in a per-profile store so the student can reread it.

**Logic** (`lib/domain/teach-back/`): prompt building, the deterministic matcher, merging AI and baseline results, coverage, badge rule, follow-up selection (largest missing key point).

**Server and UI.** `features/teach-back/` with a server action for each step; route `/learn/[subject]/[topic]/[subtopic]/teach-back`. The writing surface reuses the tutor message styles so it feels like a conversation, not a form.

**Tests.** Matcher on accepted phrases, stems, negation ("not chlorophyll" must not count); quote check; coverage maths; badge once; feature hidden when no key points and no model.

**Done when.** A student can teach back any lesson that has key points, offline, and gets sensible feedback and a follow-up question; online marking adds nuance.

**Size.** M (6 to 8 days) plus content. **Depends on** 2.4.

### 3.4 AI learning memory (feature 10)

**Levels.** All.

**What it remembers.** Only learning facts, in a fixed shape. Never personal life, health, family or free text the student did not write as a learning goal.

```ts
interface LearningMemory {
  goals: Array<{ id: string; text: string; setOn: string }>;          // the student's own words, max 5
  struggles: Array<{ subtopicId: string; since: string; reason: string }>; // derived
  misconceptions: string[];                                              // ids, derived from 3.2
  whatHelped: Array<{ subtopicId: string; strategy: "worked-example" | "analogy" | "diagram" | "hint" | "alternate"; on: string }>;
  preferences: { explanationStyle?: "short" | "step-by-step" | "examples-first"; pace?: "slow" | "normal" };
  lastSession?: { on: string; subtopicId: string; note: string };       // derived
  hidden: string[];                                                      // facts the student removed, never re-derived
}
```

**How it is built.** Mostly derived, on read, from the evidence log and profile:
- *Struggles*: subtopics with three or more recent wrong answers or low mastery after repeated practice.
- *What helped*: a tutor turn with a strategy, followed within the same session by a right answer on that subtopic.
- *Last session*: the most recent subtopic and what happened.
- Goals and preferences are set by the student (onboarding's goal is the first entry).
- The AI never writes to memory directly. It may *propose* a preference ("You seem to like examples first. Remember that?") which the student accepts or ignores.

**Experience.**
- **Welcome back** card on Home after three or more days away: "Last time you worked on simultaneous equations and found elimination tricky. One quick question before we move on?" The question is a reviewed bank question from that subtopic.
- **"What Mindspark remembers"** page under Profile: every fact listed in plain words, each with *Remove* (adds to `hidden`) and *Edit* for goals and preferences. A *Forget everything* button.
- The tutor's system prompt receives a compact memory summary (at most about 120 words) so replies can refer to it. Memory text is built by code, never copied from a model reply.

**Data and storage.** Goals, preferences and `hidden` live on `StudentProfile.memory`. Everything else is derived, so it cannot drift and needs no migration.

**Logic** (`lib/domain/learning-memory/`): `deriveMemory(profile, events, today)`, `memoryPrompt(memory)` (length-capped, tested), `welcomeBack(memory, today)`.

**Tests.** Derivation rules; hidden facts never return; prompt summary cap and content filter; welcome back only after the gap.

**Done when.** The tutor greets a returning student with an accurate, useful line, and the student can see and remove everything remembered.

**Size.** M (5 to 7 days). **Depends on** 2.1, uses 3.2 and 3.3 when present.

### 3.5 Exam performance coach (feature 6)

**Levels.** Secondary: UTME mocks and WAEC/NECO objective papers. University: timed course quizzes (and course exams when they exist). Same engine.

**What is recorded.** The session gains an event trail, written by the server as it receives autosaves and navigation pings:

```ts
interface MockEvent { t: string; q: string; e: "view" | "answer" | "change" | "flag" | "unflag"; opt?: string }
// on MockSessionOf: events?: MockEvent[]
```

- Server time is used for every event. The browser only reports *which* question is on screen when it changes; it never sends times. This keeps the clock server-owned and means analytics cannot be gamed to change a score (they never change a score anyway).
- Cap at about 2,000 events per session; a full UTME mock is 180 questions.

**Analysis** (`lib/domain/exam-analytics/`, pure, all tested):
- Time per question (sum of view spans), per subject section and per quarter of the paper.
- *Rushed*: wrong answers given in under a third of the student's median time for that subject.
- *Changed answers*: right to wrong, wrong to right, wrong to wrong. "You changed 7 answers; 5 of those changes made them wrong" is one of the most useful lines a coach can say.
- *Fatigue*: accuracy in the last quarter compared with the first, with a minimum count before it is reported.
- *Time sinks*: questions that took over three times the median, and what they cost.
- *Skipped strengths*: unanswered questions in subtopics where mastery is proficient or better.
- *Avoidable errors*: wrong answers on subtopics with mastery 65+ that were also rushed or changed.
- *Time plan*: given the paper layout, a suggested minutes-per-subject split for next time, from the student's own speed and accuracy.

**Experience.**
- A *Coach* tab on the mock review page: score and target, then four to six findings ranked by marks at stake, each with one action ("Practise 10 timed Physics questions at 45 seconds each"). A timeline strip shows where time went.
- Wording is deterministic (templates, like the report narrative). Online AI may rewrite the summary paragraph more naturally, labelled, with the numbers fixed by code.
- Trends across mocks on the UTME and SSCE home pages once three coached mocks exist.
- *Timed drill* mode: a short set with a per-question timer, built from the coach's suggestions. No negative marking.

**Tests.** Each metric on hand-built event trails; minimum-count thresholds; event cap; browser cannot set times (action test); analysis runs on sessions with no events (old sessions) and says so.

**Done when.** After a mock, the student sees accurate, specific findings with actions, and the planner picks up the timed drill.

**Size.** M (6 to 8 days). **Depends on** the existing mock store; better with 2.1.

---

## 4. Phase 2: make learning more engaging

### 4.1 Personalised knowledge graph (feature 5)

**Levels.** All. Secondary graphs span a subject and its cross-subject prerequisites; university graphs span a course and the courses before it in the programme.

**Experience.**
- A *Map* view on each subject page (and a programme map for university): subtopics as nodes coloured by mastery state (role tokens per state, not raw colours), arrows for prerequisites, grouped by topic. Tap a node: mastery, last practised, *Learn* and *Practise* buttons.
- Accessible alternative: the same graph as an indented list ("Linear equations, 38%, needs Algebra basics"), which is also what a screen reader gets.
- **Root-cause suggestions**: when a student is weak in a subtopic, the app looks back through prerequisites for a weaker or untested ancestor: "Before differentiation, spend 15 minutes on algebraic simplification. Your recent answers there were 40%." With a reason, as the rule requires.
- A *Why am I stuck?* button on any low-mastery subtopic runs the same search on demand.

**Logic** (`lib/domain/knowledge-graph/`):
- `buildGraph(index, level)`: nodes and edges from `subject.json` prerequisites, including cross-subject ones; cached with the content index.
- `rootCauses(graph, mastery, subtopicId)`: breadth-first through ancestors up to depth 3, scoring each by weakness and evidence; returns at most two, with reasons. Untested ancestors count only if the student has never seen them.
- `layout(graph, scope)`: a simple layered layout (topological layers, then order within a layer to reduce crossings). Written in house to avoid a heavy graph library; if it proves poor, `elkjs` (EPL-2.0) or `dagre` (MIT) are the fallbacks.
- Recommendations and the planner take root causes as an extra input.

**Rendering.** SVG, server-rendered layout, client only for pan, zoom and the node panel. Large subjects (100+ subtopics) render one topic cluster at a time with a mini-map.

**Tests.** Graph build with cross-subject edges; cycle rejection (also in `content:validate`); root-cause ranking cases; layout is deterministic; list view matches the graph.

**Done when.** Every subject has a usable map and the home page can show a root-cause suggestion with a correct reason.

**Size.** M to L (8 to 10 days). **Depends on** 2.3.

### 4.2 Worked-example walkthroughs (already agreed; supports 3.2 and 4.3)

**Levels.** All. Mathematics first (secondary), then Physics, Chemistry, and university maths-heavy courses.

**Content.** A new lesson block type `walkthrough`, or standalone files `topics/<topic>/<topic>.examples.json`:

```json
{
  "id": "sec.mathematics.algebra.quadratics.we-01",
  "subtopicId": "sec.mathematics.algebra.quadratics",
  "problem": "Solve $x^2 - 5x + 6 = 0$.",
  "steps": [
    { "latex": "x^2 - 2x - 3x + 6 = 0", "why": "Split -5x into two terms whose product is +6x²." },
    { "latex": "x(x - 2) - 3(x - 2) = 0", "why": "Factor each pair." }
  ],
  "pauseAt": [2],
  "misconceptionIds": ["sec.mathematics.mc.sign-error-factorising"]
}
```

- Steps reveal one at a time; at `pauseAt` the student is asked to predict the next step (a multiple-choice step check) before it is shown.
- `content:validate` renders every KaTeX string and checks ids.

**Size.** S for the code (3 to 4 days); content by Sonnet subagents, reviewed.

### 4.3 Interactive AI whiteboard (feature 3)

**Levels.** All. Secondary: algebra, geometry constructions, graphs, circuits, biology diagrams. University: engineering sketches, proofs, calculus, CS diagrams (trees, state machines). Complements the drafting studio (which outputs DXF) rather than replacing it.

**Two surfaces, built in order.**

**A. Step-by-step maths workspace (first; offline).**
- The student solves a problem line by line using a maths input field (**MathLive**, MIT, works offline). Each line is checked as they go.
- Checking is **deterministic** with the **Cortex Compute Engine** (MIT, pairs with MathLive, runs in Node): each new line must be equivalent to the previous one (same solution set for equations, same value for expressions, checked symbolically and by evaluating at random points). The first non-equivalent line is highlighted: "Line 3 doesn't follow from line 2. Check the sign when you moved −3x."
- The tutor (in `hint` mode) gets the problem, the student's lines and the failing line, and gives one nudge without solving the rest. Offline with no model: a deterministic hint from the type of error found (sign change, dropped term, wrong operation on one side), using the misconception catalogue where a pattern matches.
- Problems come from bank questions with a `correctValue` or a known final form, and from worked examples (4.2), so the student can "try it yourself" after a walkthrough.
- Grades nothing into mastery unless the problem is a bank question, in which case the final answer is graded like any other answer.
- **Why not SymPy:** it needs Python, which is installed only for drafting students. Compute Engine runs in the same Node process. SymPy stays an option for university maths later through the existing sandbox.

**B. Free-form board (second).** *Built in round 10 (`round10/board`) with our own canvas and geometry model instead of Excalidraw and JSXGraph: lighter, offline, no dependency. See CLAUDE.md, "The Board".*
- A drawing canvas (**Excalidraw**, MIT; tldraw needs a commercial licence key for production use, which we should avoid unless we decide to pay) with a maths text tool and a graph tool (**JSXGraph**, LGPL/MIT dual licence) for plotting functions and geometry constructions with exact points.
- Geometry constructions are checked deterministically: the task defines required objects and relations (for example "perpendicular bisector of AB passes through the midpoint and is at 90°"), and JSXGraph's object model is checked against them.
- Free drawings (diagrams, circuits) are reviewed by AI only with an **online vision model**; offline, the student can label the diagram and ask the tutor in text. The board says which is available.
- Boards are saved per profile in a store like the materials store, with a size cap.

**Annotation.** The AI returns annotations as structured data (`{ target: lineIndex | shapeId, kind: "error" | "hint" | "good", text }`), validated, and the app draws them. The model never draws directly.

**Data.** `lib/server/whiteboard/store.ts` for saved boards; `answer` evidence events for graded problems.

**Tests.** Equivalence checker on a table of correct and incorrect steps (including tricky ones: dividing by a variable, squaring both sides, ± roots); error-type classifier; annotation schema; construction checker.

**Done when.** A student can solve a quadratic line by line offline, get the exact wrong line highlighted with a useful hint, and finish it.

**Size.** A: L (10 to 12 days). B: L (10 to 15 days). **Depends on** 2.4; better with 4.2.

### 4.4 Virtual practical laboratory (feature 4; replaces "interactive science simulations")

**Levels.** Secondary: Physics, Chemistry, Biology practicals that WAEC and NECO examine. University: engineering and CS labs (beam deflection, logic gates, digital circuits, fluid flow), first-year physics and chemistry.

**Structure.** Every lab is an **assessed experiment**: objective, prediction, manipulate variables, record observations in a results table, plot, conclude.

- **Engines (code)** in `features/labs/engines/`, each a self-contained React component with a pure model in `lib/domain/simulations/<engine>/` (the physics or chemistry maths, unit-tested). Draw in SVG or Canvas; no network.
- **Experiments (content)** in `content/labs/<subject>/<lab-id>.json`: which engine, starting values, allowed ranges, the prediction question, the table columns the student must fill, the expected relationship (for checking the plot), conclusion questions with marking-guide points, and links to subtopics.

**First engines** (trial set, chosen for exam relevance and reuse):

| Engine | Experiments it can host | Levels |
|---|---|---|
| Simple pendulum | g from period vs length; period independent of mass | SS, university physics |
| DC circuit builder | Ohm's law, series and parallel, potentiometer, meter bridge | SS, university |
| Titration | Acid–base titres, indicator choice, concentration from mean titre | SS, university chemistry |
| Ray optics bench | Lenses and mirrors, focal length by graph | SS |
| Projectile motion | Range vs angle, time of flight | SS, university |
| Osmosis and diffusion | Potato strip mass change, concentration gradient | SS biology |
| Virtual microscope | Prepared slides (images we own or are licensed), magnification calculations | JSS, SS biology |
| Logic gates and digital circuits | Truth tables, half adder, flip-flops | SS computer studies, university CS and EE |
| Beam loading | Deflection vs load and span, shear and moment diagrams | University civil and mechanical |

Molecular 3D models (**3Dmol.js**, BSD) come after the first set. Human anatomy needs licensed or commissioned art; it is listed but not scheduled (9, question 7).

**Assessment.**
- Recorded values are checked against the model with realistic tolerance (the engine adds small, seeded measurement noise so results are not copied from a book).
- Graph checks: gradient and intercept within tolerance of the true relationship.
- Conclusion questions are MCQs or short answers with guide points, marked like SSCE theory (server-side, AI suggestion optional).
- Results feed mastery for the linked subtopics through `applyCourseEvidence`, and the evidence log with `src: "lab"`.
- WAEC/NECO alternative-to-practical questions in the bank link to the matching lab ("Try this experiment").

**Tests.** Each engine's model against known values (pendulum period, titration end point, equivalent resistance); tolerance checks; seeded noise is reproducible; lab content validated (`content:validate` checks engine names, variable names, subtopic ids).

**Done when.** Five labs from the trial set run offline, are marked, and show on the subject pages; teachers could use them in a school with no laboratory.

**Size.** Framework M (5 to 7 days); each engine S to M (2 to 6 days); each experiment file is content.

### 4.5 Real-world learning challenges (feature 9)

**Levels.** All, with separate challenge sets. Secondary examples: tiling a room (area, cost, waste), budgeting a school trip, a market stall under inflation (Economics), planning a road between towns (Geography), a household solar setup (Physics). University: bridge within a budget (civil), a results management system design (CS), a small firm's financial statements (accounting), dosage calculations (MBBS).

**Structure (content)** in `content/challenges/<level>/<id>.json`:
- A scenario with data (tables, a map image, prices).
- Three to eight **stages**, each a question of a known type: numeric with tolerance and units, MCQ, ordering, short answer with guide points, or a lab engine run.
- Concepts used (subtopic ids) and a recommended class level.
- Optional *choice* stages with several defensible answers scored by a rubric (for example cost vs quality), so the challenge rewards reasoning.

**Experience.** A challenges page per level, each card showing the subjects it mixes and the time it takes. Stages unlock in order, hints cost XP but never marks, a final summary shows the concepts used with links to their lessons. Optional "explain your approach" box at the end, marked like Teach Me Back.

**Scoring.** Deterministic for every stage except explanations. XP for accuracy, a bonus for no hints, a smaller bonus for the explanation. Mastery evidence for each concept used.

**Tests.** Numeric checking with units and tolerance; stage flow; scoring; content validation.

**Size.** Framework M (5 to 6 days); challenges are content (Sonnet subagents with careful review, since numbers must be right).

### 4.6 AI homework assistant (feature 8)

**Levels.** All. Secondary homework and university assignments. Kept separate from verified curriculum mastery, like the Study Lab.

**Input.**
- Typed or pasted (with MathLive for maths), **always available**.
- PDF or DOCX of an assignment, using the Study Lab's extraction.
- **Photo** of a worksheet: online vision model only. A 3B local model cannot read handwriting or printed maths reliably on a typical laptop; offline, the app asks the student to type the question and says why.

**Flow.**
1. **Extract** questions (`runStructuredTask`, vision when it is a photo). The student confirms or edits the extracted text before anything else happens.
2. **Map** each question to subtopics with the existing curriculum matcher (`lib/server/materials/reference.ts`) plus a model check. Shown as "This looks like: Simultaneous equations (SS2)".
3. **Check understanding**: if the student's mastery for that subtopic is low or untested, offer two quick bank questions first.
4. **Help** in three modes, mapped to tutor modes:

| Mode | Behaviour | Tutor mode |
|---|---|---|
| Hint me | One small clue, never the next full step | `hint` |
| Guide me | Socratic questions, one step at a time; the student does each step | `check-my-thinking` |
| Teach me | The concept, with a **similar** worked example (from 4.2 or the bank), not their exact question | `explain` |

5. **Review an attempt**: the student enters their working; the step checker from 4.3 finds the first wrong line where it can; otherwise the tutor reviews it.
6. **Practise**: similar *reviewed* bank questions from the mapped subtopic first; generated ones only if the bank has too few, labelled AI-written and recorded nowhere.

**Integrity.** The assistant never gives the final answer to the student's own question in Hint or Guide mode, and Teach mode works a different example. This is stated on the page, so parents and teachers can trust it.

**Data.** Homework sessions in a per-profile store (like materials), with the last 20 kept. Bank questions answered from here count as normal practice; everything else does not touch mastery.

**Size.** M to L (8 to 10 days). **Depends on** 2.4, 4.3 A for attempt review.

---

## 5. Phase 3: university depth (with secondary versions)

### 5.1 Semester and GPA simulator (feature 13)

**University version.**
- Record results per semester: course (from the programme, so credit units fill in), grade or score.
- **Grading scales are content**: `content/grading-scales/*.json`. Nigerian universities commonly use a 5-point scale (A 70+ = 5, B 60–69 = 4, C 50–59 = 3, D 45–49 = 2, E 40–44 = 1, F = 0), some use 4-point scales, and polytechnics differ. The student picks their institution's scale; a custom scale can be entered.
- GPA, CGPA, class of degree (First Class, Second Class Upper, and so on, per scale).
- **Target solver**: "To graduate with 4.50 you need an average of 4.36 over your remaining 3 semesters (60 units)." Says plainly when a target is out of reach.
- **What-if**: drag grades on upcoming courses; CGPA updates live.
- **Priorities**: courses ranked by credit units times room to improve, fed into the planner so heavier, weaker courses get more study time.

**Secondary version: term results and exam grade targets.**
- Record school term results per subject (score out of 100) and see the average and trend.
- WAEC/NECO grade targets: "To get B3 or better in Physics you need about 65% on the objective paper and X marks in theory", using the SSCE grade bands already in `content/exams/ssce/exam.json` and the current predictions.
- UTME: the existing 220+ promise and prediction already cover this; link to it rather than duplicate.

**Data.** `StudentProfile.academics?: { scaleId: string; semesters: Array<{ id: string; label: string; results: Array<{ courseId?: string; title: string; units: number; grade: string }> }>; targetCgpa?: number }`; secondary: `termResults`.

**Logic** (`lib/domain/academic-planning/`): GPA and CGPA, class of degree, target solver (exact, handles impossible targets), what-if, priority ranking. All pure and table-tested.

**Size.** M (5 to 6 days).

### 5.2 Interview and viva simulator (feature 12)

**University version.**
- Sessions: final-year project defence, SIWES presentation, seminar, research proposal, oral examination on a course, technical interview.
- The student uploads their project report or proposal (reusing Study Lab extraction and section splitting), or picks a course for an oral exam.
- A **panel** of two or three personas (supervisor, external examiner, industry assessor), each a system prompt with a focus (methods, originality, practical value). Questions are grounded: each must reference a section of the uploaded document, checked like Study Lab quotes.
- Follow-up questions depend on the student's answers. Typed answers always; voice where available (same caveat as 3.3).
- A **timer** per answer, optional.
- **Report**: per-question rubric (clarity, accuracy, depth, handling of challenge), strongest and weakest answers, questions they should prepare for, and three things to fix in the document. Rubric scores come from structured AI output and are labelled as AI feedback.
- Online model recommended (the setup dialog says so, as topic runs do); the local model can run a simpler panel with fewer follow-ups.

**Secondary version: oral and interview practice.** Scholarship and school admission interviews, science fair and project presentations, and English oral practice (WAEC oral English topics: speaking on a set topic). Panel personas suited to the age band, gentler tone, shorter sessions.

**Data.** Sessions in a per-profile store; transcripts kept until the student deletes them; nothing goes to mastery.

**Size.** M to L (7 to 10 days). **Depends on** 2.4 and Study Lab extraction.

**Built in round 8** (`round8/viva`): `/viva`, typed answers only (voice is a follow-up in §12). See CLAUDE.md "Viva and interviews".

### 5.3 Research and practical workspaces (from the roadmap's phase 3)

Not detailed here: the drafting studio already covers AutoCAD students; research assistance overlaps the Study Lab. Listed so it is not lost; plan it after 5.1 and 5.2 based on what university students ask for.

---

## 6. Phase 4: schools, devices and competition

### 6.1 Offline content packs, profile export and device sync (feature 14)

Split into three parts with very different costs.

**A. Profile export and import (early; can ship in Phase 1).**
- Export: one `.mindspark` file (zip) with the profile, evidence log, notebook, materials and saved boards, plus a manifest with version and checksum. Optional password encryption (AES-GCM via Web Crypto on the server side with Node's crypto).
- Import: validates the schema and version, migrates old versions, and either restores into the current account or creates one.
- Uses: moving to a new laptop, backing up before a reinstall, and later, moving to the hosted app.
- Size: S to M (3 to 5 days).

**B. Content packs.**
- Today all content ships with the app. A pack is a zip of a content subtree (for example `subjects/physics` plus its labs and syllabus lines) with a manifest: id, version, level, size, depends-on packs, and a checksum.
- `content/packs.json` lists installed packs; the loader indexes only installed ones; uninstalling hides a subject without deleting progress.
- Incremental updates: a pack update replaces files of that pack only, then `content:validate` runs on it before it is activated; a failed pack is rolled back.
- Packs can be installed from a USB stick or a school machine (C), and later from the hosted app.
- Signed manifests (Ed25519) once packs come from anywhere other than our own build, so a tampered pack is refused.
- Size: M to L (8 to 10 days).

**C. School server on the local network, and sync.**
- One laptop runs Mindspark as the school server; students connect over Wi-Fi by its address. The app already runs as a Next server, so the technical step is small, **but** local accounts are not a security boundary today (`CLAUDE.md`, Accounts). This needs real authentication, and that work is shared with hosting.
- Sync between a student laptop and the school server (or the hosted app later): the append-only evidence log makes this tractable. Events carry a device id and a sequence number, merging is a union, and profile summaries are recomputed. Settings use last-writer-wins per field.
- **Scheduled with hosting** (end of January 2027 at the earliest), together with the parent portal and classroom mode already in `docs/future-plans.md`.
- Size: XL.

Section 11 replaces the order of A, B and C: hosting comes first, and A becomes "move my progress online".

### 6.2 MindSpark Arena (feature 11)

**Offline first (Phase 2 or 3).**
- **Duels against a computer opponent.** The bot's accuracy and speed are drawn from a skill rating near the student's own mastery for the chosen topic, so matches are close. Questions from the reviewed bank, no negative marking, a few seconds' grace for reading.
- **Personal best** runs: beat your own score and time on a topic.
- **Weekly tournament** (offline): a fixed seeded question set per week per subject, so students on different laptops face the same set and can compare scores by hand or on a printed board.
- Ratings per subject (Elo-style, pure and tested), shown privately by default.

**Online and classroom (Phase 4, after hosting and classroom mode).**
- Class competitions, team challenges, school-versus-school events.
- **Safety for minors**: private class groups only, display names chosen from a generated list (no free text), no chat (preset reactions only), teacher-controlled visibility, no public leaderboards of named children.

**Size.** Offline: M (6 to 8 days). Online: L, part of the schools work.

### 6.3 Classroom mode and parent portal

Already planned in `docs/future-plans.md`. This plan adds inputs to them: misconception counts per class (which patterns are most common), exam-coach findings across a class, lab results, and teach-back coverage. No new design here.

---

## 7. Order, dependencies and rough sizes

Sizes assume one developer working with Claude: S is up to 4 days, M 5 to 8, L 9 to 15, XL more. They cover code, tests and a design pass, not bulk content.

```mermaid
flowchart LR
  subgraph P0["Phase 0: foundations"]
    E[2.1 Evidence log]
    MC[2.2 Misconception catalogue]
    PR[2.3 Prerequisite backfill]
    AI[2.4 Structured AI helper]
  end
  subgraph P1["Phase 1: smarter"]
    CF[3.1 Confidence]
    MD[3.2 Misconception detection]
    TB[3.3 Teach Me Back]
    LM[3.4 Learning memory]
    XC[3.5 Exam coach]
    EX[6.1A Profile export]
  end
  subgraph P2["Phase 2: engaging"]
    KG[4.1 Knowledge graph]
    WE[4.2 Worked examples]
    WB[4.3 Whiteboard]
    LAB[4.4 Virtual lab]
    CH[4.5 Challenges]
    HW[4.6 Homework assistant]
    AR[6.2 Arena offline]
  end
  subgraph P3["Phase 3: university depth"]
    GPA[5.1 GPA and grade targets]
    VIVA[5.2 Viva and interviews]
  end
  subgraph P4["Phase 4: with hosting"]
    PK[6.1B Content packs]
    SY[6.1C School server and sync]
    ARO[6.2 Arena online]
    CL[Classroom and parents]
  end
  E --> CF & MD & LM & XC & KG
  MC --> MD
  CF --> MD
  AI --> TB & HW & VIVA & WB
  MD --> LM
  TB --> LM
  PR --> KG
  WE --> WB
  WB --> HW
  E --> SY
  SY --> ARO & CL
```

**Suggested sequence of the features** (stage 1 of section 11.6, the hosting foundation, now comes before all of it, and the stages there set the final order).

| Step | Work | Size | Notes |
|---:|---|:-:|---|
| 1 | 2.1 Evidence log, 2.4 AI helper | S + S | Invisible to students; everything after depends on them. |
| 2 | 3.1 Confidence | S | Quick, visible win; starts collecting signal early. |
| 3 | 2.2 Catalogue for Mathematics, then 3.2 Misconception detection | M + M/L | Catalogue for the other five UTME subjects runs in parallel as content work. |
| 4 | 3.5 Exam coach | M | Strong value for SS3 before UTME (usually April to May). |
| 5 | 3.3 Teach Me Back | M | Key-point content in parallel. |
| 6 | 3.4 Learning memory | M | Draws on everything above. |
| 7 | 6.1A Profile export and import | S/M | Protects students' progress before more data accumulates. |
| 8 | 4.2 Worked examples, then 4.3 A Maths workspace | S + L | |
| 9 | 2.3 Prerequisite backfill, then 4.1 Knowledge graph | S + M/L | |
| 10 | 4.4 Virtual lab: framework and five engines | M + 5×S/M | |
| 11 | 5.1 GPA and grade targets | M | Can move earlier; it is independent. |
| 12 | 4.6 Homework assistant | M/L | |
| 13 | 4.5 Challenges, 6.2 Arena offline | M + M | |
| 14 | 5.2 Viva and interviews, 4.3 B Free-form board | M/L + L | |
| 15 | Phase 4 with hosting | XL | Content packs, school server, sync, online Arena, classroom, parent portal. |

JSS content (planned for the week of 14 December 2026 and not yet started, beginning with Mathematics and English) is content work and runs alongside, through Sonnet subagents. Each new content kind above (misconceptions, key points, examples, labs, challenges) should include JSS once JSS lessons exist.

---

## 8. Cross-cutting work

### 8.1 Content contracts
Each new content kind gets: a Zod schema under `lib/content/`, validation in `content:validate` (references, KaTeX, ids, cycles), coverage in `content:report`, a section in `docs/content-authoring-guide.md`, and a guard test so none of it ends up in source. New id segments: `mc` (misconceptions), `we` (worked examples), `lab`, `ch` (challenges).

### 8.2 Profile growth and migration
- New `StudentProfile` fields are optional, so old profiles load unchanged.
- Anything that grows without bound goes into its own per-profile store (evidence, boards, homework, viva sessions, teach-back answers), each with a `clearXFor(profileId)` called from `resetProfile`.
- If `profiles.json` becomes slow, split it one file per profile behind the same interface. Measure first.

### 8.3 AI cost, speed and safety
- Every AI call goes through the provider chain, with a timeout, a fallback and a log line without the prompt or the response.
- Local model first for short structured tasks (marking, classification); online first only where quality clearly needs it (viva, topic guides, vision), with the setup dialog the Study Lab already uses.
- Student text and documents are always fenced as data. Outputs are validated with Zod and checked against source text where they claim to quote it.
- A per-task prompt version string, like `PROMPT_VERSION`, so results can be traced to the prompt that produced them.

### 8.4 Privacy and children
- Learning memory, voice input, photos and boards are each explained the first time they are used, in plain words, and each can be deleted.
- Nothing about a student is sent to an online model unless the student saved their own key or the operator configured one, as today.
- Arena never shows a minor's real name to students outside their class.

### 8.5 Testing
- Pure logic: Vitest, table-driven, in `lib/domain/**`.
- Each choke-point change: an integration test that an answer produces exactly one evidence event and the right side effects.
- New journeys in Playwright: misconception lifecycle, teach-back offline, exam coach after a mock, maths workspace, a lab run, GPA target.
- Accessibility: axe checks on every new page (the project already has `@axe-core/playwright`).
- AI paths tested with a fake provider; no test needs a live model.

### 8.6 Design
- A short design brief per feature before building its UI (layout, states, empty and error states, the printable form where relevant), reviewed against the premium bar.
- Charts follow one consistent system (the report and progress pages already set the tone).
- Every new page is checked in light and dark mode, high contrast, dyslexia font, large text, reduced motion and at phone width.

### 8.7 Documentation
- Each feature adds a short section to `CLAUDE.md` when it ships (as UTME, WAEC/NECO and the report did) and, where it has real design decisions, its own `docs/<feature>-design.md`.
- `docs/future-plans.md` is updated as items move from planned to built.

---

## 9. Open questions, with recommendations

Each question has a recommendation based on how the app works today and on the deployment strategy in section 11. Decisions marked **Decide** need your answer; the rest are my default unless you disagree.

1. **Order.** *Recommendation: change it.* Hosting moves to the front (section 11.6). Every new feature in this plan adds per-student data; building those on the current file stores and then migrating them doubles the work. Within the features, keep the exam coach early: SS3 students sit UTME around April to May 2027, so it is most useful by March. Move the GPA tools earlier only if university students are a large share of the first hosted users; otherwise they stay in stage 4.

2. **Teach Me Back and mastery.** *Recommendation: no effect on mastery, for now.* The deterministic matcher is deliberately generous, and the local 3B model marks free text unreliably. Mastery must stay trustworthy because the planner, report and UTME prediction all read it. Show teach-back results beside mastery (on Progress and the report) instead. Revisit after we have reviewed about 200 real student answers against the AI's marks; if agreement is high, allow a small bonus (at most +5, once per subtopic, online marking only).

3. **Confidence frequency.** *Recommendation: keep the plan, start at one in five.* Every extra tap slows practice, and students on phones feel it more. One in five in practice and quizzes, every notebook question (where it matters most), never in timed papers, and off with one setting. Raise to one in four if calibration data is too thin after a month.

4. **Misconception scope.** *Recommendation: Mathematics first, alone.* Build the catalogue and detection for SS Mathematics, run it with real students for two to three weeks, and check that suspected patterns are real before spending content budget on five more subjects. JSS Mathematics misconceptions should be written *while* the JSS Mathematics content is written, not afterwards: it is much cheaper to tag options as they are authored. Then Physics and Chemistry (calculation-heavy, where misconceptions are clearest), then Biology, Economics and English.

5. **Learning memory and parents.** *Recommendation: parents see the report-level summary only.* The memory is what the tutor knows to help the student; if a teenager knows a parent reads it, they will hide struggles from it, and it stops working. Parents get what the report already shows plus "patterns being worked on" by name. The student can choose to share more later. Teachers (classroom mode) get class-level patterns, not individual memory.

6. **Offline voice.** *Recommendation: no local speech model.* Most students will use phones, and Android and iOS keyboards already have voice typing that works into any text box (on Android, offline once the language is downloaded). The app just needs a large, comfortable text box and a hint: "You can speak your answer with your keyboard's microphone." This costs nothing and needs no download. A built-in voice button can come later for the hosted app only.

7. **Anatomy and microscope images.** *Recommendation: leave them out of the first lab set.* Start with engines we can draw ourselves (pendulum, circuits, titration, optics, logic gates). For the microscope later, openly licensed collections (for example Servier Medical Art, CC BY 4.0, and Wikimedia Commons with per-image licence checks) avoid a budget; record each image's licence and attribution in the lab content file.

8. **Whiteboard licence.** *Recommendation: Excalidraw, and build the free-form board last.* The step-by-step maths workspace (MathLive and Compute Engine) gives most of the value and is easier to make excellent. The free-form board is the most expensive item in the plan with the least checkable output.

9. **Homework integrity.** *Recommendation: keep the rule, with one release valve.* Never the full solution to the student's own question in any mode. After two genuine attempts (each reviewed by the step checker or the tutor), Teach mode works a *parallel* question: the same structure with different numbers, generated by code where the bank has the template, so the student can follow every step and still do their own. This protects the trust of parents and schools, which is a selling point once schools sign up.

10. **Grading scales.** *Recommendation: ship two named scales plus custom.* The university 5-point scale (A 70+ = 5, B 60–69 = 4, C 50–59 = 3, D 45–49 = 2, E 40–44 = 1, F below 40 = 0) and the polytechnic 4-point scale (A 75+ = 4.0, AB 70–74 = 3.5, B 65–69 = 3.25, BC 60–64 = 3.0, C 55–59 = 2.75, CD 50–54 = 2.5, D 45–49 = 2.25, E 40–44 = 2.0, F = 0). Both must be checked against a current university and polytechnic handbook before they ship. A custom scale covers the rest. **Decide:** if you know which institutions your university students attend, name them and we add those as presets.

11. **Arena before hosting.** *Recommendation: no.* Arena is about other people; offline bot duels are a thin version of it, and hosting is close. Build personal-best runs (small, useful) with the challenges, and the full Arena after classroom mode, when class groups and teacher controls exist.

12. **Content budget.** *Recommendation: content follows the feature being built, and each new kind is piloted before it is scaled.* Every new content kind (misconceptions, teach-back key points, worked examples, labs, challenges) starts with one subject, is used by real students, and is extended only after it proves useful. JSS Mathematics and English keep their place as the main content work. **Decide:** a monthly cap on subagent batches, if you want one.

13. **Sign-in for students without email.** *New question from section 11.* Many secondary students have no email of their own. **Decide:** allow sign-in by username or phone number, with a parent's email or phone for recovery? **Decided (20 December 2026):** username plus password for secondary students, with recovery through a linked parent or school account; email for university students.

14. **Which auth library.** *New question from section 11.* `CLAUDE.md` names Clerk. Clerk needs the internet at every sign-in and cannot run on a school hub. **Decided (20 December 2026):** replace Clerk with app-owned authentication (Auth.js or Better Auth, chosen in stage 1; sessions in our own database), so one sign-in system runs in all three modes.

## 10. Where the recommendations were changed, and why

| Recommendation | Change | Reason |
|---|---|---|
| Misconception detection | Built on a reviewed per-subject catalogue and option mapping, not on existing tags or on AI guessing | The existing tags are free text (1,920 distinct values on 2,322 questions); deterministic detection works offline and can be explained. |
| Teach Me Back by voice | Typed first; voice only when online, offline voice is an open question | Browser speech recognition sends audio online; a local speech model is a large download. |
| Whiteboard with tldraw and SymPy | MathLive + Compute Engine for the maths workspace, Excalidraw + JSXGraph for the free board | Offline in Node with no Python dependency; tldraw needs a paid licence for production. |
| Handwriting via a vision model | Online only, with a typed path offline | The local 3B model cannot read handwriting or printed maths reliably on student laptops. |
| Knowledge graph | Needs prerequisite backfill first | Only 310 of 907 subtopics list prerequisites today. |
| Exam coach | Server-timed event trail added to mock sessions | Sessions do not record time per question or answer changes, and the clock must stay on the server. |
| AI learning memory | Mostly derived from evidence; AI may only propose, the student accepts | Keeps memory accurate, editable and free of anything personal. |
| Offline packs and sync | Split into export/import (now), packs (mid), school server and sync (with hosting) | Export is cheap and protects progress today; a school server needs real authentication first. |
| Homework assistant | Reuses bank questions for practice; never solves the student's own question in Hint or Guide | Reviewed content first; trust from parents and teachers. |
| Arena | Offline bot duels first; social features only with classroom controls | Works without hosting and keeps minors safe. |
| GPA simulator for secondary | Term results and WAEC/NECO grade targets instead | GPA does not apply to secondary; the same idea of "what do I need to reach my target" does. |
| Viva for secondary | Interview, presentation and oral English practice | The same engine serves a real need at that level. |
| "Slow down content" | Not adopted as a pause; content runs in parallel through Sonnet subagents | JSS content is already planned, and most features here need new content to work. |

---

## 11. Deployment strategy: hosted first, offline kept

### 11.1 The problem

Mindspark was designed to be hosted, then installed on laptops for a few nearby students, which showed real advantages: it works with no internet, costs the student no data, and runs a local AI tutor. But installing it on each laptop does not scale to thousands of students: every machine needs Node, the app, the content (53 MB), and Ollama with a 2 GB model; updates are manual; support is per machine; and progress on one laptop is lost if the laptop is.

### 11.2 What the app assumes today

| Today | Effect on hosting |
|---|---|
| All profiles in one `profiles.json`, rewritten on every save; mocks, materials and keys in more files | Fine for a handful of students on one laptop. Not safe for many users writing at once on a server. Needs a database. |
| Local accounts (email and a scrypt hash in `accounts.json`) are explicitly not a security boundary | Needs real authentication before anyone signs in over a network. |
| Clerk, Drizzle and Neon are installed but not wired | Drizzle and Neon stay the plan. Clerk is dropped for app-owned sign-in (section 9, question 14, decided). |
| Storage sits behind narrow interfaces (`readProfile`/`writeProfile`, `createMockStore`, the materials store) | The move to a database touches the stores, not the pages. This was the right call. |
| Answer keys and grading never leave the server (`toPublicQuestion`) | Good for hosting. For offline use in a browser, practice needs keys on the device (11.4). |
| The tutor tries Ollama first, then the online model | When hosted, the operator pays for online calls by default; Ollama is only on hubs and desktops. |
| A web manifest and a service worker exist; the worker caches pages the student has visited (and is turned off on localhost) | A starting point for offline in the browser, not a real offline mode yet. |

### 11.3 Options compared

| | A. Install per laptop (today) | B. Hosted only | C. Hosted, with offline in the browser | D. School hub on the local network | E. Desktop installer |
|---|---|---|---|---|---|
| Reach | Laptops only, one at a time | Any phone or laptop with a browser | Same as B | One install per school | Individuals who download it |
| Setup per student | High | None | None ("Save for offline" per subject) | None for students; one machine per school | One installer |
| Works with no internet | Fully | No | Lessons, revision cards, practice; not mocks or AI | Fully on the school network | Fully |
| AI tutor | Local model (slow on CPU) | Online model, good | Online when connected; deterministic hints offline | Online via the hub's connection when available, local model otherwise | Local model, online if a key is saved |
| Updates | Manual | Instant | Instant, cached content refreshes | Automatic when the hub is online | Automatic when online |
| Progress if a device is lost | Lost | Safe | Safe (synced) | Safe on the hub, backed up to the cloud | Safe once synced |
| Cost to us | Our time | Hosting plus AI calls | Same as B | A machine per school (often the school's own) | Our time to package |
| Data cost to students | None | Every page | First visit only, then little | None | Updates only |

### 11.4 Recommendation

**One codebase with three run modes: hosted (B and C together), school hub (D) and desktop (E).** A configuration value (`MINDSPARK_MODE=hosted|hub|desktop`) chooses the storage, sign-in options and AI order; pages and features are the same everywhere.

- **Hosted, phone-first, is the main product.** It reaches students who have only a phone, which is most secondary students; it needs nothing installed; progress is safe; and parents, teachers and classroom mode only make sense here.
- **Offline in the browser is how most students get offline.** A student chooses *Save for offline* on a subject or topic. The app caches its lessons, figures, revision cards and a practice pack. Answers given offline are queued on the device and sent when the connection returns.
- **The school hub is how schools with poor internet get everything.** One machine on the school network runs Mindspark in hub mode; students connect from any device by Wi-Fi. It syncs to the cloud when it has internet (for example overnight). This replaces "install on every laptop" for schools.
- **The desktop install stays** for individual students who want it, and for your current students until they move online. It is the hub mode for one person. Later it gets a proper one-click installer with automatic updates, so it is not a manual setup.

### 11.5 What this means technically

**Database.** Move every store (profiles, accounts, mocks, materials, tutor keys, and the new evidence log) to a database behind the existing interfaces, in one migration, before new stores are added. Hosted: Postgres (Neon, as planned). Hub and desktop: **PGlite** (Postgres compiled to WebAssembly, runs inside Node, stores to one folder), so there is one schema and one set of queries everywhere. Prove this with a short spike first; if PGlite falls short, the hub installs a normal Postgres and the desktop keeps a file store behind the same interface.

**Authentication.** App-owned sign-in with sessions in the database (section 9, questions 13 and 14), working identically hosted and on a hub. Username and password for secondary students, recovery through a parent or school, email for university students; Google sign-in can be added for hosted use later. Rate limiting and lockout on sign-in.

**Offline in the browser.**
- The service worker caches content files with version hashes, so each lesson is downloaded once and refreshed only when it changes.
- A practice pack for offline use includes answer keys and explanations for practice questions only, so the device can give instant feedback. **This relaxes the "keys never leave the server" rule for practice packs only.** A determined student could read the keys; that only cheats themselves, because:
  - offline answers are queued as evidence events with the chosen option, and the **server re-grades every one from its own key** before mastery, XP or the notebook change. The server stays the authority;
  - mocks, UTME and WAEC/NECO papers, the daily UTME set and anything a teacher sets are never available offline in the browser.
- To limit bulk copying of the question bank, packs are per topic, tied to the signed-in account, and rate-limited.
- Offline, the tutor gives the deterministic hints that already exist; Teach Me Back uses the deterministic quick check; everything else that needs a model says so.

**AI when hosted.** The operator pays for every online call, so with thousands of students this needs control from day one:
- deterministic answers first wherever they exist;
- a low-cost default online model; students may still save their own key;
- per-student daily limits, shown kindly ("You've used today's tutor time; it resets tomorrow");
- caching of answers that are the same for everyone (for example "explain this bank question's answer", keyed by question and prompt version);
- spending alerts for the operator.
On a hub, the local model on an ordinary CPU serves one request at a time slowly, so a hub uses the online model through its own connection when it can and the local model as a fallback.

**Sync (hub and desktop to the cloud).** The evidence log (2.1) is the unit of sync: append-only events with a device id and a sequence number, so merging is a union and summaries are recomputed on the server. Settings use last-writer-wins per field. This is why the evidence log is the first thing built.

**Data cost and speed.** Target a lesson page under about 150 KB after the first visit, compressed figures, no large client libraries on pages that do not need them (the whiteboard and labs load their libraries only on their own pages).

**Moving current students online.** An import that takes a desktop profile (6.1 A, export) and attaches it to a new hosted account, so no one loses progress.

### 11.6 Revised build order

| Stage | Work | Notes |
|---|---|---|
| 1. Hosting foundation (January 2027) | Database migration behind the existing interfaces; app-owned authentication; evidence log as a table; deploy; structured AI helper with cost limits; confidence ratings (small) | Nothing new for students except sign-in; everything after builds on it. |
| 2. Smarter tutoring (February to March) | Misconception detection (Mathematics pilot), exam coach (before UTME), Teach Me Back, learning memory; "move my progress online" import | The core of the intelligent-tutoring plan. |
| 3. Offline and family | Offline in the browser (save for offline, answer queue, server re-grading); parent portal and classroom mode (already planned) | Offline arrives once there are hosted users to serve. |
| 4. Engaging learning | Worked examples, maths workspace, knowledge graph (after prerequisite backfill), first labs, GPA and grade targets, homework assistant | Order within the stage follows demand. |
| 5. Schools and the rest | School hub mode and sync, desktop installer, challenges, viva and interview practice, Arena, free-form board | Hub mode once the first schools ask for it. |

JSS Mathematics and English content runs alongside all stages.

### 11.7 Risks

- **Scope.** Stage 1 is the least visible and the most important. It should not be squeezed by feature work.
- **AI spending** grows with students, not with us. Limits and caching are part of stage 1, not an afterthought.
- **Children's data** becomes real personal data the moment it is hosted. Before launch: a privacy notice in plain words, parental consent for under-18s, data kept in a stated region, and a way for a student or parent to download and delete everything. Nigeria's Data Protection Act 2023 applies; get a short legal review before the first school signs up.
- **Two kinds of offline** (browser and hub) mean two things to test. Keep them on one codebase and one test suite, with run-mode switches in the tests.

---

## 12. Follow-ups from built rounds

Work that was left out of a round on purpose. Each item stays here until it is built; tick it and give the commit when it is. Check this list when planning every new round.

### From round 3 (exam coach, Teach Me Back, Skills; merged 21 December 2026)

- [x] **Planner suggests the timed drill.** The UTME and WAEC/NECO study plans (`lib/domain/utme/plan.ts`) don't yet offer the coach's 10-question timed drill when the latest mock shows pacing trouble. *Done in `round4/coach`: `lib/domain/exam-analytics/pacing.ts`; the UTME daily plan carries it as one item (its minutes come out of the day); WAEC/NECO has no daily plan, so it shows on the hub and the subject page.*
- [x] **Coach trend across mocks.** The coach reads one paper at a time. Add a "since your last three mocks" view: time per question, slips and blanks over time (3.5). *Done in `round4/coach`: "Since your last mocks" on the Coach tab, last five comparable papers (`trend.ts`).*
- [x] **AI summary for the coach.** An optional one-paragraph summary written by the online model from the findings, labelled AI-written; the template wording stays the default (3.5). *Done in `round4/coach`: `summary.ts`, `lib/server/exams/coach-summary.ts`; numbers checked against the findings, stored on the session with a prompt version.*
- [x] **Teach Me Back key points beyond the six pilots: partly done** (`round4/keypoints`). All 63 secondary Mathematics lessons now have `teachBack` key points. The other subjects are listed under "From round 4" below.
- [x] **Teach Me Back end-to-end test.** Done on `round4/portable`: `tests/e2e/teach-back-journey.spec.ts`; the e2e server now runs with no model keys. A Playwright journey: open a pilot lesson, explain it, see coverage and the follow-up question (offline Quick check, so no model is needed).
- [x] **Teach Me Back in the report and learning memory.** Show explained lessons and badges on `/report`, and feed missed key points into learning memory once 3.4 is built. Done in `round4/memory`: missed key points are a "Still to explain" fact in memory and in the tutor's summary; `/report` shows lessons explained, badges and the best three in student and parent wording.
- [x] **Coach session lock for several servers.** `withSessionLock` works in one process only; replace it with a row lock before running more than one app server (in `docs/hosting-checklist.md` §4). Done in `round5/scale`: every change to a mock session goes through `updateMockWith`, a transaction with `SELECT … FOR UPDATE` on the session row in db mode (the in-process lock stays for file mode); `npm run db:smoke` checks it across pool connections on Neon.
- [x] **Slow sign-in test.** Done on `round4/portable`: `auth-modes.test.ts` and `tests/integration/auth-journey.test.ts` (which also timed out once in a full run) allow 30 s per test; scrypt keeps its production cost. One test in `lib/server/auth/auth-modes.test.ts` timed out at 5 seconds once under load (scrypt is deliberately slow); give it a longer timeout or a cheaper hash in tests.
- [x] **`mock-exam.tsx` is 260 lines**, over the 250-line guideline; split the event recording out when it is next touched. *Done in `round4/coach`: `use-exam-recording.ts` (232 lines now).*

### From round 4 (content: Teach Me Back key points)

- [ ] **Teach Me Back key points for the other subjects.** Secondary: Biology, Chemistry, Physics, English, Economics, Government, Commerce, Accounting, Marketing. Undergraduate: the computer science, civil engineering (`cve-*`) and other course subjects. Bulk authoring goes to Sonnet subagents, one subject at a time, then a person spot-checks the common errors. The generic check in `lib/domain/teach-back/pilot-content.test.ts` runs over every lesson that gains a block. *Partly done (checked in round 10): every lesson in Biology, Chemistry, Physics, English, Economics and Government now has a `teachBack` block. Still without any: Commerce, Accounting, Marketing and every undergraduate course.*
- [ ] **Person spot-check of the Mathematics common errors.** The 57 new blocks were written from each lesson's own text and checked by tests only; a teacher should read the `commonErrors` of the lessons named in the round 4 report first.

### From round 4: profile export and import (`round4/portable`)

- [ ] **Merge an import into an account that has progress.** Today an import is refused unless the account has no learning progress. Merging needs the sync work (6.1 C): events with a device id and sequence number, a union of the logs, and mastery recomputed from evidence (the log has no difficulty or hint counts yet, so mastery cannot be rebuilt from it alone).
- [ ] **Signed exports.** A `.mindspark` file is checked (checksum, schema, limits) but not signed, so a student can edit their own file before importing it (see the forged-file note in `lib/server/portable/service.ts`). When files move between a school hub and the hosted app, sign them with the hub's key (Ed25519, as planned for content packs) and show unsigned imports as such to teachers.
- [x] **Import from onboarding.** *Done in `round5/privacy`: signed-in students see "I have a progress file" on step 1 (`features/onboarding/components/import-entry.tsx`, the same import dialog); a successful import goes straight to Home.* A student moving online goes through sign-up and the six-step wizard before reaching Profile. Offer "I have a progress file" on the first onboarding step so they can skip the wizard.
- [x] **Delete my data.** *Done in `round5/privacy`: Profile → Your data → Delete my account (download offered, password re-checked, then `/account-deleted`); `deleteEverything` in `lib/server/erasure/` covers every store in both modes, guarded by `tests/guards/erasure-coverage.test.ts`; a parent's route is described on `/privacy` (`MINDSPARK_PRIVACY_CONTACT`).* The Data Protection Act also asks for erasure on request. "Start again" (`resetProfile`) clears every store for the profile but leaves the account; add a delete-account path (and a parent's request route) before hosting.
- [x] **Import is not one transaction.** The restore writes several stores and the profile last, and clears the others if anything fails. In database mode it could be one transaction once the stores accept a transaction handle. Done in `round5/scale`: `inTransaction()` (db client) makes every store's `getDb()` join one transaction; the account is re-checked empty under an advisory lock, so two imports sent together cannot both land. File mode keeps the clean-up.

### From round 4: learning memory (`round4/memory`)

- [ ] **The tutor proposes a preference.** Plan 3.4's "You seem to like examples first. Remember that?" was left out: preferences are set only by the student on `/profile/memory`. If added, the suggestion must come from code reading tutor events, never from a model reply.
- [x] **Memory reads the misconception check's statuses.** *Done in `round7/misconceptions`: where `StudentProfile.misconceptions` has a status it decides (suspected, checking and confirmed are remembered; noticed, dismissed and resolved are not); with none, memory still infers from answers. A `dismissed` event counts like `resolved`. The report's "Patterns we're working on" line is built.* 3.2's suspected/confirmed/resolved state machine is not built yet, so memory remembers a mistake pattern after it shows up on two different questions in 30 days (straight from the evidence log). It already honours `misconception` events, so once 3.2 writes them nothing else needs to change. The report's "Patterns we're working on" line waits for 3.2.
- [ ] **Welcome-back question for university courses.** The card only offers a question when the subtopic has a published multiple-choice or true/false bank question; most undergraduate units have none, so the card shows without one.
- [x] **Learning memory end-to-end test.** A Playwright journey: seed evidence, see the Home card, remove a fact, forget everything. It was checked by hand-run scripts this round. *Done in `round8/followups`: `tests/e2e/memory-journey.spec.ts` (evidence written days back, the Home card, the facts, Remove, Forget everything, marks untouched).*
- [x] **Memory read cost.** Home, Profile and every tutor turn read up to 180 days of the evidence log. Fine at today's sizes; cache per request or keep a small derived summary if a busy student's log makes these pages slow. Done in `round5/scale`: on a 20,000-event log, about 2.2 s (file) and 1.4 s (db) down to about 70 ms and 80 ms. The cost was deriving memory (a new `Intl.DateTimeFormat` per event, two quadratic loops), not the read; the file log also skips old lines before validating. Measure with `npm run bench:evidence`. No per-request cache: each page reads memory once.

### From round 4: exam coach (`round4/coach`)

- [x] **The planner does not know a drill was done.** The suggested timed drill stays in the plan until the next timed paper (which re-reads the pacing) or for 14 days. Drills are graded as ordinary practice and leave no record of their own; record a finished drill (date, subject, pace) and drop the suggestion for that day once it is done. *Done in `round8/followups`: a finished drill is recorded on `utme.drills` / `ssce.drills` (date, subject, pace; last 20; `withDrill`, `drillDoneOn` in `lib/domain/exam-analytics/drill.ts`) by `finishUtmeDrill` / `finishSsceDrill`; that day the suggestion shows as done with "Another round", and a done drill takes no minutes from the UTME day. It comes back the next day while the latest paper still shows the trouble.*
- [x] **Trend on the UTME and WAEC/NECO home pages.** §3.5 puts a small trend on the hubs once three coached mocks exist; for now it is only on the Coach tab. *Done in `round8/followups`: `features/exam-coach/components/hub-trend.tsx` on `/utme` (from the third comparable coached mock) and per subject on `/ssce`; `hubTrend()` in `lib/server/exams/insights.ts` picks the newest coached paper with three comparable ones, so a subject mock in between does not hide the full mocks. Links to the Coach tab.*

### From round 4: integration review

- [x] **Tutor replies: markdown lists and headings.** `MathText` renders bold, italics, code and maths, but a model's `- ` and `1. ` lists and `###` headings show as plain text. Render them in tutor replies (not in lesson content, which has its own blocks). *Done in `round5/ailimits`: `features/tutor/components/tutor-reply.tsx` on `lib/domain/tutor/reply-blocks.ts`; every piece still goes through `MathText`.*
- [x] **Emoji in tutor replies.** *Decided 21 December 2026: keep them. Every level may use one now and then (at most one a reply, never inside maths; rarer for university), in `lib/domain/tutor/prompt.ts`. The rest of the app uses none.*

### From round 5: scale (`round5/scale`)

- [ ] **Tutor suggestions trusted on every server.** `isSuggestedQuestion` remembers suggestions in the process that wrote them; with several servers a tapped suggestion may get the scope check (one extra model call). Sign suggestions (HMAC with a server secret) or keep them in the database if that cost shows up.
- [ ] **Starting a mock twice at once** on two servers can leave an unused second session (it expires unmarked). A partial unique index or an advisory lock in `startMock`/`startSsceMock` would stop it.
- [ ] **Run `npm run db:smoke` on a Neon branch.** Built and run against PGlite only (no network database on the laptop); the cross-connection test of the row lock needs real Postgres (`docs/hosting-checklist.md` §5).

### From round 5: privacy (`round5/privacy`)

- [ ] **Legal review of the privacy notice and the consent wording** before the first school signs up (`docs/hosting-checklist.md` §7). Set `legalReview` to `done` in `content/legal/privacy-notice.json` afterwards.
- [ ] **Parent requests without the student.** Today a parent writes to `MINDSPARK_PRIVACY_CONTACT` and the operator acts by hand. Once the parent portal exists, let a linked parent download or delete a child's data from there, with the same `deleteEverything`.
- [ ] **Consent is not in the export file.** The `.mindspark` file leaves out `consent` (the importing account keeps its own). Fine for now; revisit if a hub-to-hosted move needs to carry it.
- [ ] **Deletion is not one transaction.** Each store is erased in turn and the account last, so a failure leaves a way back in and a second run finishes. Make it one transaction once the stores accept a transaction handle (same item as the import).

### From round 5: AI limits (`round5/ailimits`)

- [x] **Usage under-counts a cancelled stream.** The meter records a streamed call when the provider's finish part arrives; a reply the student stops, or one the tutor aborts after a stall, is not recorded. Count the characters streamed so far on cancel too (the SDK's transform has no cancel hook; wrap the response stream instead). *Done in `round8/followups`: `countedStream` in `lib/server/ai/usage/metered-model.ts` wraps the response stream and records once: on the finish part, at the end, on cancel, or on an error after some text; the tutor's guarded stream now aborts the model call when the reply is cancelled (`onCancel`).*
- [ ] **The global ceiling is per process for 30 seconds.** Each app server re-reads the day's spend every 30 s, so several servers can pass the ceiling by that much. If spend gets close to budget, keep the day's total in one row updated in the same statement as the usage row.
- [ ] **Keep or trim `ai_usage`.** Rows are kept forever in the database (the file store keeps 62 days). Decide a retention (for example 13 months for budgeting) and add a prune to `npm run ai:usage -- --prune` or a scheduled job.
- [ ] **More shared replies.** Only the fixed first-turn chips and the lesson starter questions are cached. Candidates that are also the same for everyone: a tap on a model-written starter question (server-written text, but cached only in memory today), sticky notes from a highlight (lesson passage plus the highlighted words). Each needs the same check that nothing of the student's is in the prompt.
- [ ] **An operator page.** `npm run ai:usage` is the only view; a small admin page (today, 7 days, top profiles, ceiling status) needs admin accounts first.
- [ ] **Show the allowance before it runs out.** Students only learn of the limit when they meet it. A quiet "about 5 tutor replies left today" in the tutor once 80% is used may be kinder; decide after watching real use.

### From the tutor model decision (21 December 2026)

- [x] **Check the other features on the helper model.** Done 22 December 2026 (round 11, `reports/AI answers check.html`); most moved to the new "careful" tier. Only tutor replies moved to gpt-4o. Teach Me Back marking, theory pre-marking, the coach summary, sticky notes and the Study lab still run on gpt-4o-mini; give each the same side-by-side test (`reports/Tutor model comparison.html`) with real answers, and move any that get facts wrong.
- [ ] **Repeat the model comparison when OpenAI's line-up or prices change.** Ten turns is a small sample: add questions per subject, and try newer models against gpt-4o on quality and cost before pricing is settled.
- [ ] **Price the plans.** Pricing is still to be discussed; the research and measured costs are in `reports/Mindspark willingness to pay Nigeria.md`.

### From round 6: examples (`round6/examples`)

- [x] **Wire "Try it yourself".** The walkthrough's closing area takes a `tryItYourself` node (`features/worked-examples/components/walkthrough.tsx`), rendered first beside the next links; at integration, pass the maths workspace entry with the example's `problem` and `answer` (both read on the server from `getWorkedExample`, never from the public shape). *Already done, ticked in round 10: commit 82fe854. The example page passes `tryItYourself` from `tryItYourselfFor()`: a similar graded problem from the subtopic, else the example itself.*
- [x] **Predictions and misconception detection.** *Done in `round7/misconceptions`: a wrong prediction that maps is a weaker hit (`weak: true`): predictions add at most one to the count, and only beside a bank question, so two predictions alone never make a pattern and a prediction never triggers the very-sure shortcut. Reason: the student is guessing the next line of someone else's working, with the answer about to be shown.* A wrong predict pick that maps to a misconception is named to the student and recorded as a `worked-example` evidence event (`opt` and `ok`), but it does not feed the misconception signal: learning memory finds mistake patterns from `answer` events through `misconceptionFor(questionId, optionId)`, and a prediction is not a bank question. When 3.2's suspected/confirmed state machine is built, decide whether a predict hit counts as a hit (probably a weaker one).
- [x] **Worked examples in learning memory and the tutor.** "What helped" (3.4) could count a walkthrough finished before a practice improvement, and the tutor could link a worked example (`/learn/.../examples/weNN`) in `explain` mode or in the fix-it pathway of 3.2. Neither is wired. *Done in `round8/followups`: the tutor half: under an `explain` reply on a subtopic, a link to a worked example (the misconception's fix-it walkthrough first, else one not yet walked through), chosen by code and sent in the `x-tutor-links` header (`features/tutor/server/aside-links.ts`). The learning-memory half ("what helped") is still open, below.*
- [x] **Show which examples a student has walked through.** The lesson cards and the topic page do not mark finished examples; the `end` events are in the evidence log if wanted. *Done in `round8/followups`: "Walked through" on the lesson's example cards ("Walk through again") and a count on the topic page, from `end` events (`lib/domain/worked-examples/walked.ts`).*
- [ ] **Compaction counts.** `worked-example` events are kept as they are by compaction (not folded into summaries). Add a count to `summary` events if the log grows enough to matter.
- [ ] **Examples beyond Mathematics.** Physics and Chemistry next (plan 4.2), then university maths-heavy courses; `content:report` does not yet show example coverage per subject. *Partly done (checked in round 10): Physics (21 subtopics) and Chemistry (10) have examples since round 8; university courses and the coverage line in `content:report` are still open.*

### From round 6: workspace (`round6/workspace`)

- [x] **Wire worked examples in.** `problemFromStatement()` (statement + known final answer) and the `ex:` reference are ready; `resolveProblem()` still returns null for `ex:` until the worked-example work is merged. *Already done, ticked in round 10: commit 82fe854. `resolveProblem("ex:…")` reads the example through `problemFromStatement()`, and `/workspace/…/we01` opens it, ungraded.*
- [ ] **More problems.** *Partly done in round 11: simultaneous linear equations and simplify, expand and factorise; 192 problems now. Inequalities, plain-text stems and formula rearranging are left.* 95 of 2,809 Mathematics questions are workable today (solve one equation in one unknown, or work out a value). Next: plain-text stems beyond "Solve the equation …", simplify and factorise with variables (equivalent expressions), simultaneous equations, inequalities (said "can't be checked yet"), and Further Mathematics and Physics formula rearranging. *Round 16 added 45 inequalities.*
- [ ] **University courses.** Off on purpose (`subjectHasWorkspace` is secondary only): their banks are in the content database and few have a single checkable answer.
- [x] **Slips the classifier doesn't name yet.** Wrong inverse for division (`x/2 = 6 → x = 3`), cancelling terms across a fraction, logs (`log(a+b) = log a + log b`). They are still marked as not following; only the named reason is missing. *Done in `round8/followups`: wrong inverse for division, cancelling across a fraction (`fraction-cancel`) and log of a sum or product (`log-of-sum`, mapped to `log-laws-applied-to-the-numbers`); value steps are classified against the line as written (`raw`), not the canonical form. Cancelling has no catalogue entry yet (below).*
- [x] **Save work in progress.** Lines live in the page only; a reload starts again. A per-problem draft in the session store would let a student come back. *Done in `round8/followups`: a per-problem draft in the session store under "workspace-drafts" (`lib/server/maths-workspace/drafts.ts`, both store modes, sessions eraser), saved 0.8 s after a change, brought back and re-checked with "Start again", cleared on submit. Not in the export file.*
- [x] **MathLive's own keyboard layouts.** The default numeric layout shows e, i, ∫ and ∀, which SS students rarely need; a slimmer custom layout (digits, x y, powers, roots, fractions, or) would be calmer on a phone. *Done in `round8/followups`: `features/maths-workspace/components/keyboard-layout.ts`: digits, operations, x y a b, brackets, squares and powers, roots, fractions, ±, π, log, a comma and "or"; letters one tab away.*

### From round 6: gpa (`round6/gpa`)

- [ ] **Check the grading scales against real handbooks.** The three scales in `content/grading-scales/` (and their class lines) are from general knowledge; the 4-point university scale varies most between schools. Set `"checked": true` per scale once a person has matched it to a named institution's handbook.
- [ ] **Check `objectiveShare` in the SSCE exam.json.** WAEC/NECO grade targets assume the objective paper is about 35% of a subject's marks (one exam-wide figure). Replace it with per-subject figures (`objectiveShare` on a subject) from WAEC's mark allocation; practical papers are not modelled.
- [ ] **Retakes and carry-overs.** A failed course entered again in a later semester counts twice in the CGPA (as most Nigerian universities do); schools that replace the old grade are not handled. Add a per-scale or per-student rule if students ask.
- [ ] **Rounding versus truncation.** CGPA is rounded to two places before the class is decided; some schools cut it off. A per-scale `rounding` field would settle a CGPA right on a class line.
- [ ] **Theory paper marks as marks.** Grade targets speak of a share of the theory marks, not "X marks", because exam.json does not hold each theory paper's total.
- [ ] **Learning memory in the export file** was missing from `.mindspark` files (the profile schema dropped it); version 2 now carries it. Check an older hub's files if any were made before this.

### From round 7: misconceptions (`round7/misconceptions`)

- [ ] **Free-text and theory answers.** Plan 3.2's optional online suggestion (after an SSCE theory answer is marked, `runStructuredTask` suggests a misconception id with a quote, which may only make it suspected) is not built. Offline there is no detection for typed answers, as planned.
- [ ] **Small probe pools.** A check needs at least two mapped questions besides the triggers; some Mathematics misconceptions have only three to five mapped questions in all, so after a check the fix-it set and the follow-ups fall back to other questions in the subtopic or reuse the pool. Write more probe questions (`style: "exam-pattern"`) where a catalogue entry has fewer than six mapped questions (`content:report` could list them). *Checked in round 10: Physics and Chemistry have at least six everywhere; 20 of 83 Mathematics entries still have fewer.*
- [ ] **Remedy blocks are chosen by word overlap** (`pickRemedyBlocks`), because lesson blocks have no stable ids. If a teacher wants to pick them, add optional block ids to lessons (authoring guide) and a `remedy.blockIds` field.
- [ ] **The planner shows pattern work beside the week, not in it.** Agenda items sit above today's sessions and are not slots: they are not counted in the week's minutes and cannot be marked done or skipped there.
- [ ] **Worked examples for the fix-it pathway.** Step 2 ("See it done") appears only when a worked example in the misconception's subtopics is tagged with it (`misconceptionIds`) or has a prediction mapped to it; most Mathematics misconceptions have none yet, so their pathway is lesson blocks, tutor and questions. Tag existing examples, or write one per misconception that lacks it.
- [ ] **University catalogues.** Detection works for any subject with `misconceptions.json`; none exist for university courses yet (plan 2.2, step 1).
- [x] **The end-of-session card is on practice, quizzes, the notebook review and UTME practice.** SSCE objective practice, the maths workspace and lesson checks have no session summary to put it on; Home picks a suspicion up there instead. *Done in `round8/followups`: the card is now also at the end of a WAEC/NECO objective set and under a finished maths workspace problem. Lesson checks still have no session summary.*

### From round 7: graph (`round7/graph`)

- [ ] **Real prerequisites for university courses.** Courses list none, so the map and root causes use edges inferred from course order (`course-order` in `lib/domain/knowledge-graph/graph.ts`). Write real ones (and cross-course ones within a programme), then the inferred edges switch off per course on their own.
- [ ] **Programme map.** §4.1 asks for a university map across a programme's courses; built per course only. Needs cross-course prerequisites first.
- [ ] **"Your recent answers there were 40%".** Reasons quote mastery and the answer count, not recent accuracy from the evidence log. Reading the log for each ancestor would be more exact; decide whether it is worth the read.
- [x] **More places for Why am I stuck?** It is on the topic page, the node panel and topic practice summaries; whole-subject practice, quizzes, the mistakes notebook and the tutor do not offer it yet. *Done in `round8/followups`: after whole-subject practice, a quiz and a notebook review (`StuckOffers`, server action `stuckAfterSession`, at most two, only when `isStuck` and a cause exists); in the tutor, a link under the reply when the student says they are stuck on a subtopic that has a cause.*
- [ ] **Cross-subject edges in the map at scale.** The "Comes first" lane shows at most 9 subtopics from elsewhere; check it once the prerequisites branch adds Physics → Mathematics links, and tune `CLUSTER_ABOVE` (40) and `OUTER_LANE_CAP` against real use.
- [x] **End-to-end test** of the map and Why am I stuck? (keyboard through the nodes, panel, list on a phone). Checked by unit tests and screenshots this round. *Done in `round8/followups`: `tests/e2e/map-journey.spec.ts`: keyboard to a node, the panel, Escape, Why am I stuck? to the cause; the list on a 390px phone.*

### From round 7: lab (`round7/lab`)

- [x] **More experiments on the three engines** (round 8, `round8/lab-experiments`: series, parallel, two pendulum experiments, three titrations).  One each so far: simple pendulum, Ohm's law, acid–base titration. Next with no new code: resistors in series and in parallel (`arrangement` is already in the dc-circuit setup), a pendulum against a different `oscillations` count, titrations with other ratios (Na₂CO₃ against HCl, 1 : 2).
- [x] **More engines** from plan 4.4. *Done in `round10/labs`: qualitative analysis, osmosis, lens and mirror, Hooke's law.* Still to do: metre bridge, moments, heat capacity, rates of reaction. Each is a model in `lib/domain/simulations/<engine>/`, an `ENGINE_SPECS` entry and a bench component. *Done in round 16: the other four, each played from the first screen to the final mark.*
- [ ] **University labs.** The schema takes `ug.` ids, but no undergraduate experiment is written and the Practicals section shows only on secondary subject pages that have labs.
- [ ] **The bench's unknowns are in the browser.** The client gets the attempt's seed and runs the model, so the resistor's value and the acid's concentration can be found in the page's code by a determined student. Marks are still made on the server; if this matters, move the readings (meters, burette, stopwatch) behind a server action per reading.
- [x] **Export version 3.** `StudentProfile.labs` is in the export (version 3, identity step from 2). The misconceptions work in round 7 may also bump to 3: at merge keep one version 3 step that carries both, or make labs version 4. *Already done, ticked in round 10: one version 3 step carries misconceptions and labs (commit bb7cf7c, `lib/domain/portable/migrate.ts`).*
- [ ] **Check AI marking of lab answers on real answers.** `lab-marking` goes through the helper model in the exam bucket, pre-ticking only; tested with fake providers, plus a few real calls on the reference answers.
- [x] **"Try this experiment" in the quiz review and UTME/SSCE practice.** Only the practice question card shows it (`AnswerResult.experiment`); the quiz review and exam practice feedback do not. `practiceMatch` finds 26 titration, 2 pendulum and 2 Ohm's law WAEC/NECO questions today. *Done in `round8/followups`: `experimentFor()` in `lib/content/labs.ts`, on the quiz review and the UTME and WAEC/NECO practice feedback (`ExperimentLink`). JAMB questions now match labs too.*
- [ ] **Teachers.** Lab results per class (plan §8) once teacher accounts exist; attempts are on the profile (`labs.attempts`, newest 60).

### From round 7: integration review

- [x] **Physics questions for untested misconceptions** (round 8: `round8/physics-probes`; 21 new entries and 197 probe MCQs; Physics now maps 16% of MCQs, every entry has at least six). Original note: 21 well-known Physics misconceptions (current used up, heavier objects fall faster, a force needed to keep moving, mass and weight, half-life as half the lifetime…) have no bank question whose wrong options test them, so they were left out of the catalogue. Write a few probe MCQs for each (Sonnet), then add the entries. Physics maps only 9% of MCQs today, Chemistry 20%.
- [x] **Chemistry catalogue additions the mappers saw repeatedly** (round 8: `round8/chemistry-additions`; nine entries with six probes each, q008/q016/q026/q028 fixed) but did not write: Kc expression, a catalyst shifting equilibrium, mass number as the neutron count, salt-solution pH, oxide classification, Hess's law signs, addition versus condensation polymers, covalent compounds conducting, qualitative-test reagents. Check `chemical-equilibrium` q008, q016, q026 and q028 (stems look cut short; q026's rationale is wrong for equal gas moles).
- [ ] **Person spot-check of the Physics and Chemistry mappings.** Integration sampled 14 each (13 and 12 right; the two misnamed entries were renamed). A teacher should read a larger sample before the catalogues are trusted for parents' reports.
- [x] **Map readability on desktop.** Fitting a topic's lane opens the map at about 70% scale, so node labels are small until zoomed. Let the stage use the full width when no node is selected (panel as an overlay), or wrap long lanes. *Done in `round8/followups`: the map takes the full width; the panel lies over its right side only when a subtopic is chosen (above 1024px), and the map never opens below 85% (a wide lane opens from its left edge).*
- [x] **Home can show two cards at once** (a pattern to check and a root cause). Fine for now; if both appear often, show the more urgent one and keep the other on its own page. *Done in `round8/followups`: `homeFocus()` in `lib/domain/recommendations/home-focus.ts` shows one: a follow-up, finish-check or check first, then the root cause, then a fix; the other becomes one line under it.*

### From round 8: lab-experiments (`round8/lab-experiments`)

- [x] *(Done in `round10/labs`: `CircuitLoad` draws the arrangement, the supply is read from `emf`, and the series experiment runs on 4.5 V.)* **The circuit bench draws one resistor and "Cells, 3.0 V".** The series and parallel experiments rely on text ("the box marked R is the pair") because `circuit-diagram.tsx` always draws a single R and a fixed 3.0 V, so every dc-circuit experiment must use `emf: 3.0`. Draw `arrangement` (two boxes, in line or side by side) and read the emf from the setup, then the experiments can use other supplies.
- [x] *(Done in `round10/labs`: `bobs` in the setup, a mass column and T against m.)* **The pendulum bench has no bob mass.** "Does the mass of the bob matter?" can only be answered by the student's value of g and by the conclusion questions; the table has no mass column. A `mass` setting and a second column would let the student really change it.
- [ ] **Titration end-point colours** are fixed per indicator (methyl orange, phenolphthalein); an experiment on another indicator (bromothymol blue, litmus) needs a new `Indicator`.

### From round 8: examples-science (`round8/examples-science`)

- [ ] **More Physics and Chemistry worked examples.** 31 subtopics now have two examples each (21 Physics, 10 Chemistry). Still without any: Physics motion graphs, electric cells, capacitors, a.c. circuits, electrostatics, gravitation, simple harmonic motion, kinetic theory, thermal expansion, electromagnetic induction, errors and precision, and the JSS subtopics; Chemistry rate of reaction, chemical equilibrium, pH and indicators, salt preparation, electron configuration, nuclear chemistry, and the alkane/alkene combustion calculations. Mathematics-style steps work for all of them.
- [ ] **Misconceptions with no example.** Physics 27 of 44 and Chemistry 35 of 45 catalogue entries still have no example tagged or mapped (the new examples cover 17 and 10). The fix-it pathway's "See it done" step is left out for those. In Mathematics seven are left: unlike terms treated as like, squares patterns confused, sum and product of roots, negation of "all" as "none", trig derivative and integral signs, quadrilateral properties, angle in a semicircle. Each needs a new example, not a tag on an existing one.
- [ ] **Person spot-check of the new examples.** Every number was recomputed in a script, but a teacher should read a sample of the Physics and Chemistry examples (especially bond-energy values and the 22.4 dm³ s.t.p. convention) against the WAEC/NECO scheme.

### From round 8: followups (`round8/followups`)

- [x] **Worked examples in "what helped".** Learning memory's "What has helped" counts tutor turns only. A walkthrough finished (an `end` event) before the student's next right answer on that subtopic could count as "Going through a worked example helped", the same two-hour rule as tutor turns (`deriveHelped` in `lib/domain/learning-memory/session.ts`). *Done in `round10/joins`: an `end` event counts like a tutor turn, with the same two hours (`helpIn` in `session.ts`).*
- [x] **A misconception for cancelling across a fraction.** The workspace names the slip (`fraction-cancel`) but the Mathematics catalogue has no entry for it, so it is not counted as a pattern. Add `sec.mathematics.mc.cancelling-terms-not-factors` with probe questions, then map it in `classify.ts`. *Done in `round10/joins`: `cancelling-terms-not-factors` with six probe questions (expressions q059 to q061, factorisation q054 and q055, linear-equations q038), mapped in `classify.ts`. The questions are `verified: false` and need a teacher's read.*
- [ ] **Workspace drafts in the export file.** Left out on purpose (scratch work; graded answers are in the evidence log). Add to a version 4 step only if students ask to carry unfinished working between devices.
- [x] **Hub trend for one WAEC/NECO subject on its own page.** The trend is on the WAEC/NECO hub per subject; the subject page (`/ssce/<slug>`) still shows only the Coach tab link. *Done in `round10/joins`: the same `HubTrend` on `/ssce/<slug>`, from the third comparable paper.*
- [x] **Why am I stuck? in lesson checks and the planner.** Lesson end-of-lesson checks and the study planner do not offer it; Home's root-cause card covers the planner's case for now. *Done in round 16 for the lesson end checks. The planner already plans a cause first.*
- [x] **No drill history.** Finished drills are kept as the last 20 on the exam state and only mark the day's suggestion done; nothing lists them, and the coach's trend leaves them out (they are practice, not timed papers). *Done in `round10/joins`: "Timed drills done" (day and pace) on the WAEC/NECO subject page and the UTME hub (`drill-history.tsx`). Scores are not kept, so not shown.*

### From round 8: challenges (`round8/challenges`)

- [ ] **Lab-engine stages.** Plan 4.5 allows a stage that runs a lab engine (a pendulum or circuit reading inside a challenge). Not built: the five other stage kinds cover the six written challenges. Add a `lab` kind that embeds a bench with its own seed once a challenge needs measured data.
- [ ] **More challenges** (Sonnet writers, careful review, since numbers must be right): planning a road between towns (Geography, with a map image), a small firm's financial statements (accounting), dosage calculations (MBBS), plus JSS sets (the six today suit SS1–SS2 and Year 2–3). Each needs a block in `lib/content/challenges-content.test.ts` recomputing its answers.
- [ ] **A person to check the engineering figures.** The footbridge uses a simplified ultimate-limit check (S275 steel, factored UDL, plastic modulus, no deflection or buckling check, which its last stage asks the student to name) and assumed Owerri steel prices; the results system uses assumed row sizes and hosting prices. A lecturer should confirm the method and the numbers are what a Year 2–3 student is taught.
- [x] **Links into challenges.** Reached from the sidebar only. Link a challenge from the subject and topic pages of its concepts, and offer one on Home after a topic is mastered. *Done in `round10/joins`: "Real problems that use …" on subject and topic pages (`challenge-links.tsx`), and one offered once after a topic is mastered, on the practice summary rather than Home (`lib/server/practice/offer.ts`, remembered in `challenges.offered`).*
- [x] **Export version 4.** `StudentProfile.challenges` is in the export at version 4 (identity step from 3). If another round 8 branch also bumps to 4, keep one version 4 step that carries both at merge. *Already done, ticked in round 10: one version 4 step carries challenges, the Arena, viva and homework (`migrate.ts`, `CURRENT_EXPORT_VERSION` 4).*
- [ ] **Teachers.** Challenge results per class (plan §8) once teacher accounts exist; attempts are on the profile (`challenges.attempts`, newest 60).

- [x] **Map readability on desktop.** Fitting a topic's lane opens the map at about 70% scale, so node labels are small until zoomed. Let the stage use the full width when no node is selected (panel as an overlay), or wrap long lanes. *Already done, ticked in round 10: a copy of the round 7 item above, done in `round8/followups`.*
- [x] **Home can show two cards at once** (a pattern to check and a root cause). Fine for now; if both appear often, show the more urgent one and keep the other on its own page. *Already done, ticked in round 10: a copy of the round 7 item above, done in `round8/followups` (`homeFocus()`).*

### From round 8: arena (`round8/arena`)

- [ ] **Online and classroom Arena** (plan 6.2, second half). *Mostly done in round 9: live rooms by code, teams, made-up names and set messages (`docs/arena-worlds-design.md`).* Still to come with classroom mode: a class's own standing competition, and a teacher's view and controls.
- [x] **Earlier weekly cards.** The card page shows the current week only; past weeks' entries are kept on the profile (newest 60) but have no page. Add a "past weeks" list if students ask for it. *Done in `round10/joins`: a "Past weeks" list on `/arena/weekly` (`pastWeeks`, last eight weeks). Past cards are not printable again.*
- [ ] **Arena matches are not in the export file.** They are short-lived sessions (the newest 20 kept); ratings, bests and weekly cards travel in the profile (format version 4). Add them only if a review of past matches on a new laptop is wanted.
- [ ] **Bot calibration from real data.** The question ratings (700/900/1100 by difficulty) and the bot's base times are judgement calls; once students have played, fit them to observed accuracy and answer times per difficulty.
- [x] **A link to the Arena from Home and the end of practice.** Today it is reached from the sidebar only. *Done in `round10/joins`: one row in "Other ways to study" (a line on the university dashboard), and "Take this topic into the Arena" after 70% or more on five or more answers. `/arena` and `/arena/worlds/<world>` take `?subject=&topic=`.*
- [x] **The Arena rebuilt** after the user's review ("I was expecting something that will blow my mind"): the night map of Nigeria, battles with Blackout over a drawn city, light, storm rounds and gear, and two players on one laptop. See CLAUDE.md, "Arena".
- [ ] **Have someone who knows each city look at its scene** (20 landmarks drawn in code). Benin's palace, Kano's gate and the two mosques are simplified shapes, not portraits.
- [ ] **Try the Arena on a real low-end laptop.** The scenes are plain 2D canvas at 40 frames a second and at most 1.5x pixels; if a school machine struggles, add a "simple scenes" setting (the still mode already exists).
- [x] **64 multiple choice questions show powers as plain text** ("x^2 + x - 6" outside maths markup) in stems or options. Seen in the Arena, but they show everywhere. Wrap them in maths markup, checked by eye. *Done in `round10/content`, with plain-text subscripts and roots too, and a guard test.*

### From round 8: viva (`round8/viva`)

- [ ] **Voice answers.** Typed only. Speech to text in the browser where available (same caveat as Teach Me Back, 3.3), and reading the examiner's question aloud with the existing read-aloud setting.
- [ ] **Local model untested.** Ollama was not running this round: the local path (a simpler panel, one follow-up, Mindspark's own questions as top-up) is covered by unit tests with fake providers only. Run one real session on a laptop with Ollama and check the plan and report survive the smaller model (`DIGEST_CHARS.local` is 4,500 characters).
- [x] **End-to-end test** of a session (choose, set up, answer, report) with fake providers or no model (the likely-questions page needs none). Checked by unit tests, a few real calls and screenshots this round. *Done in `round10/joins`: `tests/e2e/viva-journey.spec.ts` with no model: choose, set up, the likely-questions page, and the report staying quiet. The live panel and its report are still covered by unit tests only.*
- [ ] **Scanned PDFs.** Extraction is the Study Lab's: a scanned report has no text and is refused. OCR would help many final-year students whose reports are scans.
- [ ] **Oral exam from lessons is thin for courses without lessons.** `courseOptions` lists only modules with lessons; in a fresh worktree (catalogue-only database) a university student sees none and is told to pick another kind.
- [ ] **Supervisor view.** A lecturer could set the panel's focus or see a student's practice sessions once teacher accounts exist (plan §6.3).
- [x] **Report in the progress report.** `/report` does not mention viva practice; a line ("3 practice vivas, last on …") could be added if students want it there. Nothing goes to mastery on purpose. *Done in `round10/joins`: one line under the headline, only when a session was finished (`lib/domain/report/viva.ts`).*
- [x] **Export version 4.** Viva sessions are in the export as version 4 (identity step from 3). If another round 8 branch also bumps the version, keep one version 4 step at merge that carries both. *Already done, ticked in round 10: the same single version 4 step.*
- [x] **Migration number.** The `viva_sessions` table is migration `0005_viva_sessions`; another round 8 branch may also add a 0005. At merge regenerate the later one (`npm run db:generate`) so the journal stays in order. *Already done, ticked in round 10: the journal runs 0005_viva_sessions, 0006_arena_rooms, in order.*

### From round 8: homework (`round8/homework`)

- [ ] **AI-written practice when the bank has too few** (4.6 step 6). Not built: Practise shows reviewed bank questions only (three from the mapped subtopic, MCQ and true/false, no passages or images) and says so when there are none. Generated questions would need the Study Lab's grounding and "AI-written, recorded nowhere" labels.
- [ ] **Working review beyond one-unknown maths.** The step checker reviews a question with one equation in one unknown, or a value to work out. Simultaneous equations, word problems and every other subject go to the tutor (online only); offline the student is told the check needs a connection.
- [ ] **Photo reading is online only** (`homework-extract`, helper model). Offline, or with the allowance used, the Photo tab says why and offers typing. A school hub with a vision model could take this over.
- [ ] **The answer-leak guard is a check, not a proof.** It catches stated numbers, MCQ letters, key phrases and "the answer is" sentences (`lib/domain/homework/leak.ts`, table-tested), then asks once for a rewrite and falls back to lesson-based help. A reply that hints at the answer in words ("it's the number after four") can pass. Collect guarded replies (`[homework-help] … gave the answer away` in the log) to tune it.
- [ ] **Mapping is per question across the student's own subjects first.** A question from a subject the student hasn't chosen is matched against all subjects at their level; one with no good match is shown as "couldn't match this to a lesson", with help still working.
- [ ] **Teachers and parents.** The page tells them what the assistant will and won't do. A teacher view of what was asked (plan §8) waits for teacher accounts; sessions are on the profile's session store (`homework`, newest 20), in the export (version 4) without the private answers.

### From round 8: integration review

- [ ] **Teach Me Back key points for Biology, Economics, English and Government need a read.** About 25 thin lessons (JSS English, `economic-planning`, `citizenship`, `tools-of-analysis`) have literal points, and some `accept` phrases are too loose for the quick check (a lone "thin" covers the leaf-structure point in photosynthesis). A teacher should read them and tighten the phrases, as the guide (§8d) asks.
- [ ] **New Chemistry and Physics probe questions need a teacher's review.** 85 Chemistry and 202 Physics questions are `verified: false`. Two Physics mappings are judgement calls (a charged-rod option mapped to `like-poles-attract`; the 19° refraction option). Hess's law and Kc are tested but not taught in the remedy lessons.
- [x] *(Done in `round10/labs`: four brass bobs on the bench.)* **The pendulum bob-mass experiment lists a lighter bob the bench never uses** (the comparison is in the conclusion questions only). Reword the apparatus line, or add the mass setting (see lab-experiments above).
- [x] **The sidebar has grown** to 17 entries for SS2/SS3. Grouped after the user's review: nine rows at most (Exams, Practise, Study tools and My progress open in place).

### From round 9: live Arena worlds

- [ ] **Try a room with a real class.** Tested with computer players and a few browsers on one laptop. Try 20 or more phones on one school Wi-Fi, and a weak laptop as the host.
- [ ] **A musician's ear on the score.** The music and effects were composed in code and balanced by measurement (`scripts/arena-score/check.py`). Recorded players on the main melodies would lift them further.
- [ ] **Rooms are open to anyone with the code.** Fine for friends and a class; there is no public list. When teacher accounts exist, let a teacher lock a room and see who is who.
- [x] **A classroom screen.** A view of the room for a projector: the scene and standings with no question panel. *Done in `round10/joins`: `/arena/live/<code>/screen`, opened by the host from the lobby.*
- [ ] **Someone from each culture should look at the drawings and stories**: the bronzes, the four cities, the masquerade and canoe details.

### From round 10: content

- [x] **Wrong answer keys found in Physics and Chemistry.** Nine found by chance led to the audit below; all are fixed.
- [ ] **Plain fractions, products and Greek words** ("1/2 k e^2" is now maths, but "2 pi r", "v = u + at" and many "R = ρL/A" lines are still plain text). Only powers, subscripts and roots were rewritten.
- [ ] **No university accounting or finance subject.** The year-end accounts challenge is tagged with Mechanical Engineering economics and costing subtopics; retag it if an accounting course is added.
- [ ] **Person check of the six new challenges:** late-2026 prices, the dose exercise (a made-up drug; a pharmacist or doctor should read it) and the accounting treatment.

### From round 10: answer-key audit

About 4,900 multiple-choice questions from the "OpenAI curriculum pack" (all subjects but Mathematics, which was audited before) were answered blind by independent solvers and compared with our keys. 656 were repaired: 226 Physics and Chemistry (about 1 in 10 had a wrong key or no right option), 180 English, 250 others (wrong keys, two right answers, missing passages or data). Every repaired question was answered blind again and all matched.

- [ ] **A teacher should read a sample per subject**, first the ones named here: Government citizenship q002 and human rights q002 (1999 Constitution, sections 26 and 45), Biology kidney q011 and blood q012, English Pidgin translations (`formal-and-informal-usage` q010, q013, q021, q030), weak forms q012, q016, q030, and the Nigerian economy questions rewritten around settled history.
- [x] **True/false, theory, passage and picture questions in the same pack were not audited**, nor the unreviewed JAMB past papers (`reviewStatus: "review"`). University question banks were not either. *Done in round 13 for secondary (`reports/answer-check-round13.md`), with all 1,340 JAMB-style and set-novel questions we wrote. JAMB past papers were sampled, 120 a subject: no wrong key in 720, but 5 of 120 English ones had two right answers. The rest, and most university banks, are under round 13 below.*
- [ ] **A wrong answer key recorded earlier stays in a student's history.** Mastery from answers given before the fix is not recomputed. Only test profiles exist today.
- [x] **Near-duplicate questions**: optical-instruments q014 and q028 are the same; aquatic-habitats q017/q030, mixtures-jss q019/q029, transformers q009/q031 are close. *Done in round 13.*

### From round 10: joins (`round10/joins`)

- [ ] **A host who only wants to watch still has a seat.** Opening a room takes a seat, so a teacher running the big screen is counted as a player (away after 40 seconds without a lobby or game tab). When teacher accounts exist, let a teacher open a room without playing. If the host leaves the room the big screen closes, and the new host can open it again.
- [ ] **Try the big screen on a real projector.** Checked at 1366x768 and 1920x1080 in a browser. Washed-out projectors may need stronger colours for the four teams.
- [x] **A QR code beside the room code** would save typing on phones; it needs a small encoder written in-house or a new dependency. *Done in round 16 with our own encoder, on the lobby and the big screen.*
- [ ] **A teacher's read of the six cancelling questions** (`sec.mathematics.mc.cancelling-terms-not-factors`), written in round 10.
- [x] **Drill results in the history.** The record holds the day, subject and pace. To show "8 of 10 right", the server would have to count the answers it marked during the drill. *Done in round 16: "8 of 10 right, 45 s a question", counted by the server.*

### From round 10: labs (`round10/labs`)

- [ ] **A chemistry teacher should read the salt-analysis tables** (`lib/domain/simulations/salt-analysis/ions.ts`, `reactions.ts`, `words.ts`, `key.ts`) against the WAEC marking scheme: the phrases, and the points where schemes differ (lead(II) hydroxide "chalky" or "gelatinous", calcium with ammonia, the pale lead flame).
- [ ] **A biology teacher should check the osmosis figures.** The curve is a fit to typical class results (+18% in water, about −30% in 1.0 mol dm⁻³ sucrose, isotonic near 0.3), and yam's values are taken as potato's.
- [ ] **More for the salt bench:** sodium and potassium salts (flame yellow and lilac), potassium iodide for lead, bromide and iodide, a mixture of two salts and filtering, as WAEC often sets. *Round 16 added all but the last: a mixture of two salts, and filtering, are left.*
- [x] **Osmosis with lengths.** WAEC also measures the length of the strip with a rule; the bench only weighs. *Done in round 16.*
- [ ] **Lens magnification by graph** ($m$ against $v$, gradient $1/f$) and the displacement method. `optics` would need a second table, as the pendulum has.
- [x] **Unloading the spring.** WAEC tables average a loading and an unloading reading; the bench records loading only. *Done in round 16.*
- [ ] **The unknown is in the browser.** As with the older benches, the seed and the model run in the page, so a determined student can find the salt, focal length or constant. The marking key for inferences is not in the page. See the same item under round 7.
- [x] **Practicals are listed in file-name order** on a subject page. Physics now has ten; group them by topic or put the unfinished ones first. *Done in round 16: grouped by topic.*

### From round 10: board (`round10/board`)

- [x] **Notes on a drawing against a real model.** Done 22 December 2026 (`fix/board-notes`): 16 drawings, half with a known mistake, drawn by code. The helper model and gpt-4o misjudged circuits and forces, so notes now have their own model (`OPENAI_DRAWING_MODEL`, default gpt-5.6-luna) which works through checks before it writes: right on all 16 in four passes, about $0.001 a look.
- [ ] **Try the notes on students' own handwriting**, drawn with a finger or stylus. The test drawings were neat and labelled with typed words. Homework photos were tested the same way in round 11 and moved to the same model; real handwriting is still untried there too.
- [ ] **A person to try the pen on a real tablet and a weak laptop.** Pressure, palm rejection (a stylus turns fingers into the hand) and pinch were written to the browser's rules but tried only with a simulated mouse.
- [ ] **A teacher to read the eleven constructions**: the step wording, the "what is missing" messages and the exam tips.
- [ ] **More constructions**: 120° and 15°, copying an angle, dividing a line in a ratio, a quadrilateral from given measures, tangents from a point, loci (shading a region needs a new fact). *Round 16 added 120°, 15°, copy an angle, divide a line in a ratio and tangents from a point (16 in all). A quadrilateral from measures and loci are left.*
- [x] **Inequalities on graphs** (shading a region) and curves where y cannot be made the subject (a circle). Both are refused today with a plain message. *Done in round 16, on the Board and the calculator.*
- [x] **Sketch it** is on practice questions and the maths workspace. Not yet on quizzes, UTME and WAEC/NECO practice, the mistakes notebook, homework or the tutor. *Done in round 13, wherever a drawing helps (`sketchHelps`). Left out of timed papers and the tutor on purpose.*
- [x] **A construction as an answer.** WAEC/NECO theory questions on construction could open the matching task (as `experimentFor` does for labs). *Done in round 13: 27 questions (`practiceMatch`, `constructionFor`).*
- [ ] **Export version 5** (boards and `constructions`). If another round 10 branch also bumps to 5, keep one step at merge. The table is migration `0007_boards`; regenerate if another branch adds a 0007.
- [x] **`db:import-dev` does not copy boards** (nor viva sessions) from `.dev-data` into the database. *Done in round 13.*
- [ ] **The privacy notice does not mention boards**, or that "Ask about my drawing" sends a picture (homework photos and viva sessions are missing too). Left alone because changing its `version` asks every account to agree again: add all three at the legal review.

### From round 11: classes (`round11/classes`)

Built: teacher accounts, classes joined by code, timed class tests, results and a mark book (plan §6.3, first slice).

- [x] **Teachers must not sign themselves up (owner's decision, 23 December 2026; round 17, see [schools-design.md](schools-design.md)).** Students, parents and schools sign up; a school invites its teachers. This waits for the school management system (teachers, students and other management), **deferred until it is planned properly**. Until then the teacher sign-up from round 11 still works in the app: close it, or replace it with invitations, before the public launch. *Done in round 17: teachers come only by a school's invitation. Those who had signed up keep their accounts and classes.*
- [x] **More time after a power cut.** A test that has opened can only be closed early. Extending the closing time, or giving one student a second try, needs a rule that is fair to those who have finished. *Done in `round12/extend`: 10, 15, 30 or 60 minutes for everyone while a test is open, or for named students who were cut off or never started, up to a week after it closed. Nobody who handed in goes back. Before the answers are out the class's results wait for the last student; after that the teacher is told classmates can see them.*
- [ ] **Teachers can't open lessons.** They see questions and explanations, but not the lesson behind "Teach again". A read-only lesson view would help.
- [ ] **A teacher's own questions, and theory questions,** in a class test. Only reviewed multiple choice today; passage questions are left out.
- [ ] **Results of labs, challenges and homework per class** (asked for under rounds 6 to 8). Each needs its own agreement from the student, because joining promises the teacher sees tests only.
- [ ] **Teachers in the Arena**: open a room without a seat, lock it, see who is who (rounds 9 and 10). Teacher accounts now exist; the Arena does not use them yet.
- [x] **A QR code** beside the class code (same need as the Arena's). *Done in round 16, on the class page and the "Show on the board" screen.*
- [ ] **A school account and parents.** Classes belong to one teacher; there are no shared classes, deputies or handing over a class.
- [ ] **"Start again" takes a student out of their classes** and deletes their attempts, like everything else it clears.
- [x] **`db:import-dev` does not copy teachers, classes and tests** from `.dev-data` into the database. *Done in round 13; later tests are not added to a class already imported.*
- [ ] **The privacy notice has two new sections, not yet read by a lawyer.** Its version was kept because agreement is given on the join screen (hosting checklist §7).
- [ ] **A real class on real phones.** Tried with 40 simulated students and two real browser sessions on one laptop, not with 40 phones on school wifi.
- [ ] **A teacher should read the wording** of the results ("Who needs help", "Worth a word", "Teach again") and try setting a test without help.

### From round 12: more time for class tests (`round12/extend`)

- [ ] **A named student's time starts when the teacher confirms,** not when the student is back at the screen. Fine in a classroom; for homework tests a "start when you're ready, before 8 pm" window would be kinder.
- [ ] **Extra time given after the answers are out can't be taken back.** Before that, "End it now" ends it. A wrong name chosen late simply runs out.
- [ ] **Results held for extra time wait for the clock,** even when the last student hands in early. The teacher's page says so and offers "End it now"; it could release them by itself.
- [ ] **A reopened student can still meet the test's questions in ordinary practice,** as anyone can during any class test. Only the mistakes notebook leaves them out.
- [ ] **A student is told of added time only with the page open,** within about 20 seconds, or on Home and Classes. There are no notifications.

### From round 11: ai-check (`round11/ai-check`)

- [ ] **Decide the tutor's model.** gpt-5.6-luna was right on 34 of 36 test turns and gpt-4o on 33, at about a tenth of the cost and the same time to the first word. But its tone is plainer, and it gave way 2 times in 3 when a tired student pressed for the answer. Tighten the hint rule and read its replies before switching. The default is still gpt-4o; look again when pricing is decided. `OPENAI_TUTOR_MODEL=gpt-5.6-luna` tries it.
- [ ] **Test on cases the prompts have not seen.** The prompts were improved on the same cases that scored them. Write a second set for `scripts/ai-check/cases/`, with real (anonymous, permitted) handwriting for homework photos.
- [ ] **Topic guides still slip.** A strict checker passed 6 of 12; three had a real mistake (acid-base figures that do not fit together, for one). A second model pass over a finished guide would catch most, at roughly double the cost and time.
- [ ] **The viva panel presses a complete answer** once more, every time in the test. A real examiner may too; decide whether that is wanted.
- [ ] **Homework about a ladder goes to Trigonometric Functions**, not Trigonometric Ratios, two times in three. The two lessons overlap; a line in each summary saying what it covers may settle it.
- [ ] **Not tested:** the tutor's follow-up chips, the scope check and drafting (still gpt-4o-mini), and every feature on the local model or a student's own key with the new prompts.

### From round 11: JSS Mathematics and English

A JSS1 student used to see 6 Mathematics and 6 English subtopics. They now see 17 and 13; JSS2 sees 30 and 22, JSS3 38 and 28 (a class also sees the years before it). 54 lessons are new and the 12 old ones were rewritten. Scope follows NERDC Basic 7 to 9 through the published Lagos State unified schemes of work; NERDC's own document was not found online. 1,616 questions: 1,232 are new and 307 of the 384 older ones were reworded or replaced under the same id (so an answer a student gave before counts towards a different question).

- [x] **An AI agent, not a teacher, checked every JSS lesson** (23 December 2026): all 66 lessons, all English questions, 541 of 919 Mathematics questions. No wrong key; the revision cards were out of date and were corrected. Reports: `reports/jss-check-english.md`, `reports/jss-check-mathematics.md`.
- [ ] **A teacher should read these first:** Bearings and Angles of Elevation, Construction with Ruler and Compasses, Sine, Cosine and Tangent, Proportion and Compound Interest, Stress and Intonation, Consonant Sounds, Reported Speech, and the three literature lessons with their original poems and scene. Nothing here has been read by a teacher (`verified: false`). Their open questions for a teacher are at the end of both reports.
- [x] **A JSS3 student starts at JSS1 work.** Topics hold all three years and unlock in order, so a new JSS3 student was first sent to Place Value. A short placement check (round 12) now finds where a JSS2 or JSS3 student starts in each topic. Left out:
  - [x] **Reading comprehension is not checked.** The check leaves passage questions out, so in English the comprehension, facts-and-opinions and summary lessons are placed only through listening and speech. *Done in round 13: one short passage.*
  - [x] **The subject map does not say "Placed past".** Those lessons still read "Not started" there; the outline and topic pages say it. *Done in round 13.*
  - [x] **The report and teacher class pages do not mention the starting point.** *Report done in round 13; the class page stays out, because joining promises the teacher sees tests only.*
  - [ ] **The starting rules are tested on simulated students only.** Watch where the first real ones land, and whether they go back to lessons they were placed past.
- [ ] **JSS3 no longer sees senior topics** (number and numeration, sets, parts of speech, punctuation were tagged JSS3 and SS1). Their own lessons replace them, except sets, which the junior schemes of work we used do not list.
- [x] **Subject descriptions were written for seniors.** A junior student now reads the names of their own topics, sees NERDC only, and the constructions shelf no longer names WAEC and NECO (`summaryFor`).
- [x] **No worked examples, revision cards, labs or challenges for JSS** in the new topics. The three older English cards cover only their JSS1 lessons, so JSS2 and JSS3 students see the same card as JSS1. *Cards (English and Mathematics) and Mathematics examples done in round 13; labs and challenges are not.*
- [ ] **Listening is tested by reading.** The listening questions print the announcement; they need recorded audio.
- [x] **Quiz review shows the passage again** ("Read … again").
- [ ] **Homework, step-by-step and "welcome back" question pickers leave passage questions out.**
- [x] **Mistake patterns mixed junior and senior work.** 43 of the 83 Mathematics patterns gained JSS questions but kept senior fix-it lessons. `fitToClass` (`lib/content/misconception-class.ts`) now fits a pattern to the student's class. JSS has no worked examples, so a junior fix-it page has no walkthrough.
- [x] **The step-by-step maths list showed every class's problems.** It now follows the student's class.
- [ ] **English Arena cities moved** when four topics were added: the light a student has won stays with its topic, but the topic may now be another city.
- [x] **`lib/server/secrets/sealed.test.ts` failed about 1 run in 64.** Fixed.

### From round 13: answers, JSS, joins and university

- [x] **Check the answers of the other 20 university courses on disk, and those in `content.db`.** In the six courses checked, about a quarter of the numeric answers were wrong, and many worked examples in their lessons. This is the most urgent content job left. Use the same method: blind solving, then judge the disagreements, lessons included. *Done in round 14 for the 20 on disk (`reports/answer-check-round14-cs.md`, `-cve.md`): wrong keys on 15% of computing and 30% of civil number questions. The medical and mechanical courses in `content.db` were sampled: 0 wrong keys in 430, so no full check is planned.*
- [x] **The other JAMB past papers.** 6,050 multiple-choice ones were not checked. English is the one worth doing (2,195 left, about 90 likely to have two right answers); at least 19 pairs repeat between the 2012 and 2019 papers. *English done in round 14 (`reports/answer-check-round14-english.md`). The other five subjects were only sampled in round 13, with no wrong key.*
- [ ] **A teacher should settle** the list at the end of `reports/answer-check-round13.md`, and read a sample of the 127 rewritten theory guides. The set novel's notes still need a person with the book.
- [ ] **A lecturer should read** the 98 university mistake patterns, the 589 new questions and the 684 prerequisite links.
- [ ] **Mistake patterns for the other 14 university courses on disk** (six more were done in round 15), the medical and mechanical ones, and a map of a whole programme now that courses link to each other.
- [ ] **Few old wrong options were worth mapping** in the university banks, so spotting a pattern relies on the new questions.
- [ ] **A JSS worked example for "cancelling terms, not factors"**, and mistake patterns for fraction slips, place value and constructions, which have none.
- [ ] **Placement with a passage** places a JSS3 student two classes behind slightly less well (87% against 96%, simulated) and asks a strong JSS2 student to repeat one or two more lessons.
- [x] **JSS questions on ruler and compasses** do not offer the drawing task yet; only WAEC, NECO and JAMB ones do. *Done in round 16.*
- [ ] **"Why am I stuck?" does not know about lessons placed past.**
- [ ] **`db:import-dev` still skips** the evidence log, Teach Me Back answers, workspace drafts and Arena matches.
- [ ] **Homework placing with no model** is right on the lesson about half the time and on the subject 89% of the time (377 held-back bank questions, not real homework). "Not this?" covers the rest.
- [ ] **Full JSS3 revision cards print on two pages**, and a long section can split across them.
- [ ] **Lessons with code** (about 21 files) now show it as a code block; look over the ones outside the six courses.
- [x] **Screen readers miss formulas outside questions.** KaTeX output is hidden from them. Question stems, options and explanations in practice, quizzes and timed papers now carry the words (`components/ui/spoken-maths.tsx`); lessons, worked examples, the tutor, the Arena and review pages do not yet. *Done in round 16 in the shared component, so every screen has the words. Still to try with a real screen reader.*
- [x] **The "topic is locked" card on a phone**: its button sits off centre to the right when the topic name is long. *Done in round 16.*

### From round 14: answer checks

- [x] **The longest option is too often the right one** (chance is 25%; real past papers 17%): medical 67%, Government 54%, mechanical 53%, marketing 47%, Economics 44%. Agreed for round 15, starting with medical, mechanical, Government and Economics. The answers stay the same. *Done in round 15 in every subject: about 3,900 questions. A guard test and the authoring guide keep it that way.*
- [x] **Medical and mechanical lessons:** 3 of 30 sampled had a wrong or doubtful fact. Fix those and check more in round 15. `content.db` is not in git, so first decide how fixes to it are kept and shared. 24 explanations there name an option letter. Postmenopausal ovarian cyst risk score: 250 is used where RCOG prefers 200; a doctor should confirm. *Round 15 checked 120 medical and 60 mechanical lessons (`reports/answer-check-round15-medicine-mechanical.md`). Corrections to `content.db` are kept in git in `app-web/content/db-fixes/`.*
- [ ] **Which design code civil engineering follows.** Structural design now mostly uses Eurocodes 2 and 3, but the slab lesson still has a BS 8110 example; BS 8110 and BS 5950 are still common in Nigeria. A lecturer should decide. Some coefficients and section properties are quoted from memory.
- [ ] **Lesson objectives nothing teaches**, such as Bayes' theorem, specific gravity and slab distribution steel. They need new lesson blocks.
- [ ] **About 1,200 English past questions** have notes that only say an option "does not fit".
- [ ] **For an English teacher:** nine points at the end of the English report, first the seven changed keys. Two of our own pronoun questions disagree ("his or her" against "their" after "everyone").
- [ ] **For a lecturer or engineer:** the lists at the end of the two university reports.
- [x] **Long formulas on phones** are cut at the edge and slide sideways, with nothing to show that they do. Give them a visible cue (round 16, phone fixes). *Done in round 16: the edge fades on the side with more to see.*
- [x] **The `free` branch** still has the old mistakes in its university lessons, and round 14's question corrections. Its lesson captions also show raw maths. *Lessons, questions and captions brought over in round 14.*

### From round 15: options, medical lessons and more mistake patterns

- [ ] **A doctor should settle** the dozen points at the end of `reports/answer-check-round15-medicine-mechanical.md` before medical students rely on these lessons, first malaria prevention in pregnancy and live vaccines given together. Several corrections rest on extracts of guidelines, not the pages themselves.
- [ ] **465 medical and 384 mechanical lessons have not had the full check.** The medical ones checked first were those quoting most doses and thresholds; the common fault is guidance that has since changed.
- [ ] **Medical lessons follow UK practice.** Where Nigeria differs (abortion law, malaria in fever, measles vaccine at 9 months, capacity law) the lessons should say so.
- [ ] **A lecturer should read** the 94 new mistake patterns and 404 new questions (databases, operating systems, networks, soil mechanics, fluid mechanics, structural design), and the six points for a mechanical lecturer.
- [ ] **The structural cover table and two-way slab coefficients** are still BS 8110. Part of the design code decision above.
- [ ] **Old copies of the course database** (student laptops, other machines) need `npm run content:db:fix` after updating.
- [x] **The `free` branch** does not have round 15's rewritten options or corrected facts. *Brought over and pushed 23 December 2026.*

### Round 16: small items

- [x] **A scientific calculator beside questions.** A student testing the `free` branch could not answer a trigonometry question without one. In practice, lesson checks, quizzes, homework, mistakes, UTME and WAEC/NECO practice and theory, the maths workspace, practicals, challenges, study lab questions, WAEC/NECO papers and class tests. UTME mocks keep JAMB's simple one.
- [x] **Space between the practice card and "Next question".**
- [x] **The `free` branch** has neither of these two yet. *Both brought over and pushed 24 December 2026, with the high contrast fix.*
- [x] **Calculator modes and a quieter look** (asked for after the first version): Standard, Scientific, Graphing, Number bases, Statistics, Dates, Currency (the student types the rate) and twelve unit converters, with a full-screen size.
- [ ] **The calculator does not do** hyperbolic functions, complex numbers, inequalities on a graph or curves that are not y = …. *Inequalities and x-and-y curves came later in round 16; hyperbolic functions and complex numbers are left.*
- [x] **The rest of round 16** (fifteen items): formulas on phones and for screen readers, the locked card, revision cards printed with sections whole, four practicals, more salts, spring unloading, osmosis lengths, practicals by topic, five constructions, drawing tasks on JSS questions, inequalities and x-and-y curves, "Why am I stuck?" after lesson checks and aware of placement, drill scores, QR codes.
- [x] **Found on the way and fixed:** dollar amounts read as formulas (13 texts in economics and university courses), arrows typed as `->` in Chemistry, the Blackout map wider than a phone, a metre bridge that could not always balance, compass widths that came apart, and the best line in "Past the elastic limit".
- [ ] **A science teacher should check** the four new practicals and the sodium and potassium salts, and a mathematics teacher the five new constructions.
- [ ] **Try with real devices:** the spoken formulas with NVDA or TalkBack, and the big screen's QR code from the back of a class.
- [ ] **Homework's "Check my working"** does not use the inequality checker yet.
- [ ] **The calculator draws two graphs at a time**, so three or more inequalities need the Board.
- [ ] **A UTME browser journey**, timed drill included, and a unit test for the compass tool.
- [ ] **A printable class-code sheet** for teachers, if wanted.
- [ ] **Program proofs** (`{P} C {Q}`) are read aloud as sets.

### From round 17: schools and parents

- [ ] **A lawyer should read** the privacy notice (version 2026-12-24, still "pending") and how we handle children's data, before the first school. First question: who gives consent when a school makes the account.
- [ ] **A real school should try the plan** and the set-up guide.
- [ ] **Try with real things:** scan the slips' QR codes with a phone, print slips on paper, and upload a class list saved by Excel itself.
- [ ] **We can remove a parent only with a command on the server** (`npm run parents`). Give the owner's page a screen for it before there are many schools. A school can already undo a link its own code made.
- [ ] **A school administrator can make a parent's code for a student's account** and could use it themself. The student is told and it is recorded; decide whether that is enough.
- [ ] **`/my-school/join?code=…` opened while signed out** offers log-in and sign-up through the code's own link; the slips use `/join/school/…`, which keeps the code too.
- [ ] **Making 300 log-ins takes a little over a minute** (password hashing). Fine for one school; watch it when several do it in the same hour in September.
- [ ] **Two places make one-time passwords** (`lib/domain/family/one-time-password.ts`, `lib/domain/school-lists/password.ts`). Make them one.
- [ ] **JSS1 to JSS3 have lessons in Mathematics and English only.** Other junior subjects start unticked for a new child and for a school's junior classes.
- [x] **"All answers saved" could show too early** in an exam, for a second or so, when an answer was given while the last save was on its way. *Fixed in round 17. The `free` branch has the same fault.*

### From round 18: results, attendance and notices

- [x] **Match a real report sheet** (round 19). Two real sheets were compared with ours. The user prefers our design, so we kept it and added what those schools print and ours could not: ratings under headings, the terms before from the second term, one overall grade with a count of each, the class's best and lowest average, the date the term ended, and a motto, address, phone and email under the name.
- [ ] **Still only on those two sheets:** place in the whole year as well as the class (every arm has to be approved first, and a correction then moves cards in other classes); a third comment (guidance or house master); subjects the student doesn't take, listed empty; and sex, date of birth, height and weight, club and photo. The last group is children's personal data: it needs the user's decision and a change to the privacy notice before it is stored.
- [ ] **Comments can't be corrected after publishing**, only marks.
- [ ] **A student added after publishing can't get a card** for that term.
- [ ] **A student who changes class in the middle of a term** leaves their marks in the old class.
- [ ] **The weekend is Saturday and Sunday everywhere.** Some countries need another; put it in the country file.
- [ ] **Unsent comments are lost if the page is closed** (the browser warns first). Marks are kept.
- [ ] **"Publish all" doesn't say when cards will carry no attendance** because the calendar has moved to another term; publishing one class does.
- [ ] **Print on real paper**, in black and white, and from Firefox. Tested only as PDF from Edge.
- [ ] **Row locks for marks and publishing** were tested on PGlite, which runs one transaction at a time. Try two teachers at once on real Postgres before hosting (hosting checklist).

### From round 19: Cambridge IGCSE Mathematics

- [ ] **A teacher should read the lessons.** Every question was solved again without its answer, but no person has read the course (`verified` is false).
- [ ] **Time zones.** Every "day" in the app is the Lagos day: the streak, planner and allowances turn over at 03:00 in Dubai and 07:00 in Singapore. Needs a time zone on the profile. Do it before selling abroad.
- [ ] **The country is not asked**, and the privacy notice and consent follow Nigerian law only. Each new country needs its own check.
- [ ] **Core tier** (grades C to G), and **other IGCSE subjects**.
- [ ] **IGCSE classes in Nigerian schools**: moving up a year goes from SS3, ages are guessed from class order, one results scheme for the whole school, and "Year 10" or "Grade 9" in a pasted list is not understood.
- [ ] **A student who changes curriculum** keeps old mistakes and patterns from the other course.
- [ ] **Patterns** are thin: four lessons have none (constructions and nets, chords and tangents, vector geometry, scatter diagrams).
- [ ] **The progress report and the school's view of a student** say nothing about IGCSE papers.
- [ ] **No challenges, practicals or squared paper in print** for IGCSE yet.
- [x] **The day streak never moved from 1.** It is now worked out from the days studied. `free` had the same bug.
- [x] **Opening a running mock's results address handed it in with blank answers** (UTME and WAEC/NECO). It now goes back to the paper.

### From round 20: offline

- [ ] **Try the Windows set-up for real** on a spare computer, with a phone: the start-up task, firewall rule, folder permissions and sleep settings were only printed. Also port 80, a restart, Windows 10, and double-clicking the set-up.
- [x] **Node's licence** must go in the package (`app-web/windows/node-licence.txt`, from the release that is packaged). Added 26 December 2026 for Node 26.13.1; save it again when the packaged Node changes.
- [ ] **Sync between a school server and the hosted app.** Needs the hosted app first (plan §11.5). Until then a school's records stay on its server.
- [ ] **Real phones:** saved topics on Android Chrome and iPhone Safari, private mode, and a screen reader. Tested in Edge only.
- [ ] **Whole-topic practice offline uses every saved lesson**; online it uses only lessons the student has reached.
- [ ] **Offline reading leaves out** worked examples, study notes and Teach Me Back, though each could work without a model.
- [ ] **A phone too full to keep an answer** is not tested (saving a topic on a full phone is).
- [ ] **Clean up:** `windows/install.bat` and `windows/Mindspark.bat` can go once the package is trusted.
- [ ] **Old installs' kept data** (`data.from-before`, `before-restore-...`) is never removed by itself. It holds students' work.
- [ ] **A school server and time**: 60 at once was measured on one fast laptop with no Wi-Fi in between. Measure in a real school.
- [ ] **Naira written as "#"** in about 150 places in 41 content files ("#74.00"), as old papers print it. Make them ₦, after checking none is a real "#".

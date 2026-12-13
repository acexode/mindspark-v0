# UTME section: design

Status: draft for review, 2026-12-12. Nothing here is built yet.

## 1. Goal

Get SS2 and SS3 students to **at least 220 out of 400** in the JAMB UTME. In 2025, 70–77% of
candidates scored below 200. Most of our students will be sitting the exam for the first time.

**The promise.** It is conditional, stated as: *"Finish your plan and score 210+ on your last two
mocks, and you are on track for 210+."* We never say "guaranteed". The student always sees their
current predicted range next to the target, for example "now 185–205, target 220".

**The score strategy.** Each student sorts their four subjects into an easy pair and a hard pair,
based on a diagnostic.

| Subject | Target | Phase it is worked in |
|---|---|---|
| Easy 1 | 70–75 | Phase 1 |
| Easy 2 | 65–70 | Phase 1 |
| Hard 1 | 40–45 | Phase 2: only its high-frequency, low-effort topics |
| Hard 2 | 40–45 | Phase 2 |
| **Total** | **215–235** | Phase 3: most marks per hour, in any subject |

Targets adjust to mock results. A student scoring 85 in Maths gets a higher Maths target and lower
targets elsewhere.

## 2. Who can use it

- **Secondary students in SS2 or SS3 who have an account.** Guests who skipped sign-up (`/onboarding?guest=1`) see a prompt to sign up.
- **Access check.** A single `utmeAccess()` function checks access in every page, route and action, as `studyLabAccess()` does for the study lab. Anyone else gets a redirect or a 403.
- **Navigation.** A "UTME" item joins `SECONDARY_NAV` in `lib/domain/student/experience.ts`. It shows only when `utmeAccess()` allows it.
- **Device.** It is built for laptops first: keyboard shortcuts and a wide mock layout.

## 3. The exam, as the app models it

Taken from the official JAMB syllabi in `syllabus/` (ibass.jamb.gov.ng/e-syllabus).

- **Format.** 4 subjects: Use of English (compulsory) and 3 set by the course. Each is scored out of 100, total 400.
- **Questions and time.** 180 questions: 60 English and 40 for each other subject. 2 hours, about 40 seconds per question.
- **Options.** Four options, A–D. Papers before about 2010 have five options (A–E).
- **English layout.** This is fixed by the syllabus, and the mock copies it exactly:

  | Section | Part | Questions |
  |---|---|---|
  | Comprehension | Comprehension passage | 5 |
  | | Cloze passage | 10 |
  | | Reading text (the set novel) | 10 |
  | Lexis and structure | Sentence interpretation | 5 |
  | | Antonyms | 5 |
  | | Synonyms | 5 |
  | | Basic grammar | 10 |
  | Oral forms | Vowels, consonants, rhymes, word stress, emphatic stress | 2 each |

- **Other subjects.** The Maths, Physics and Economics syllabi list topics but no question counts. Topic weights come from past-question frequency (§5.3).
- **Scaling.** JAMB's scaling from raw marks to the reported score is not published. We report `correct ÷ questions × 100` per subject and say it is an estimate.

## 4. What already exists

- **Exam-style questions.** The four pilot subjects have about 1,300 questions already tagged `examMeta.board: "JAMB"`. All of them are `style: "exam-pattern"`, mostly 4-option MCQs:

  | Subject | Questions |
  |---|---|
  | English | 327 |
  | Mathematics | 383 |
  | Physics | 349 |
  | Economics | 237 |

  The diagnostic and the first mocks can run on these before any past paper is imported.
- **Lessons** cover most syllabus topics, with gaps:
  - Maths: calculus, and permutation and combination.
  - English: cloze passages, triphthongs, and the set novel.
  - Physics: energy and society.
- **Mastery** is tracked per subtopic in `lib/domain/mastery/mastery.ts`. UTME practice feeds the same records, so a student's learning shows up in both places.
- **Grading** (`lib/domain/assessment/grading.ts`), the quiz submission action, and `toPublicQuestion()` are reused unchanged.

## 5. Content

All UTME data lives in `content/`, never in code, as the guard tests require.

### 5.1 New files

```
content/exams/utme/
  exam.json              duration, question counts, per-subject layouts (English sections)
  combinations.json      course -> 3 subjects (English is implied)
  syllabus/
    use-of-english.json  JAMB syllabus lines, each mapped to our subtopic ids
    mathematics.json
    physics.json
    economics.json
  texts/
    <novel-slug>.json    set-novel study pack (summary, characters, themes, chapter notes)
```

**Syllabus line.** A line is one numbered item in JAMB's syllabus, for example "Mathematics II.4
Progression". Each has a stable id and maps to one or more existing subtopics:

```json
{
  "id": "utme.mathematics.algebra.progression",
  "section": "Algebra",
  "title": "Progression",
  "objectives": ["nth term of an A.P. or G.P.", "sum of an A.P. and G.P.", "sum to infinity of a G.P."],
  "subtopicIds": ["sec.mathematics.sequences-and-series.arithmetic-progression",
                  "sec.mathematics.sequences-and-series.geometric-progression"]
}
```

**Validation.** `content:validate` checks that every `subtopicIds` entry exists. A new report lists
syllabus lines that have no subtopics, and subtopics that have fewer than N JAMB questions. That
list is the authoring backlog.

### 5.2 Changes to the question schema

`lib/content/schema.ts` is marked as frozen, so these need sign-off:

1. **Allow older papers.** `examMeta.year` minimum goes from 1990 to 1978, so papers back to 1978 can be imported.
2. **Shared passages.** Add an optional `passageId` to questions, and a new `*.passages.json` file type with `{ id, title, text, kind: "comprehension" | "cloze" | "reading-text" }`.
   - Comprehension and cloze questions share one passage, and the schema cannot express that today.
   - The mock and practice screens show the passage beside its questions.
3. **Mark mock-eligible questions.** This is a validator rule, not a schema field. Five-option past questions are allowed but marked "classic". Mocks draw only 4-option questions, so the mock looks like the real exam.

Past questions keep `examMeta.style: "past-paper"` with `year` and `number`, and
`provenance.sources[].type: "past-paper"`. Questions are never edited to change what they ask.
Fixing typing errors and formatting is allowed.

### 5.3 Topic frequency

`scripts/utme-frequency.ts` counts past-paper questions per syllabus line across years and writes
`content/exams/utme/frequency/<subject>.json`, a generated file.

- **Use.** The weights drive the mock layout, the diagnostic sampling, and the "marks per hour" score in the plan.
- **Before import.** Until past papers are imported, every syllabus line in a subject gets equal weight.

### 5.4 Importing past questions

The source is the MySchoolGist PDFs in `past-questions/myschoolgist/`.
`past-questions/` is kept out of git.

1. **Extract.** `scripts/utme-import.ts` runs `pdftotext -layout`. It splits the text into years and questions, strips the site watermarks, and reads answer keys where they exist (Economics 2010–2018).
2. **Fill in with AI, one question at a time.** The model:
   - solves the question when there is no key, and states its working;
   - repairs symbols such as x3 to x³ and 600 to 60°;
   - writes the explanation;
   - picks the syllabus line and subtopic.

   The output is draft JSON.
3. **Check the answers.** Where a key exists, a disagreement with the model's answer flags the question. Where no key exists, a second independent solve must agree, or the question goes to review.
4. **Missing figures.** Questions that refer to a missing figure are set aside until the figure is redrawn.
5. **Review.** The `content-reviewer` agent and then a person review each batch. Questions are published only after review.

**Before importing at scale:** confirm that reusing these papers is permitted. Neither source site
names JAMB as the origin of its papers.

## 6. Domain logic (`lib/domain/utme/`)

Every function here is pure: typed in, typed out, unit-tested. Every decision returns a `reason` string.

| File | Responsibility |
|---|---|
| `blueprint.ts` | Builds a mock's question list from `exam.json` and frequency weights: English by its fixed sections, the other subjects by topic weight, 4-option questions only, avoiding recently seen questions |
| `scoring.ts` | Raw marks to subject scores and total, time per question, per-topic accuracy |
| `prediction.ts` | Predicted range per subject and in total (below) |
| `targets.ts` | Sorts subjects into easy and hard, and sets targets from the diagnostic and later mocks |
| `plan.ts` | Today's set and the week view (below) |
| `promise.ts` | Whether the student is on track for 210+: plan completion and the last two mocks |

### 6.1 Prediction

- **Accuracy per subject.** For each subject, accuracy is weighted by topic frequency. It uses recent UTME evidence: mocks count most, then the diagnostic, then practice.
- **Range.** We treat correct answers as draws from a Beta distribution, with a weak prior centred on 40%. The 80% interval of that distribution, times 100, is the range. It starts wide and narrows as evidence builds.
- **Recency.** Evidence older than 6 weeks counts for half as much.
- **Total.** The sum of the subject ranges. The upper and lower bounds are summed conservatively, so we never claim a narrow total.
- **Reason text.** For example: "Based on 2 mocks and 140 practice questions. Mechanics and Optics pull Physics down most."
- **Calibration.** After each exam season we ask students for their real score and store it beside the prediction, to correct the model later.

### 6.2 The plan

The plan is advisory: the student can always pick something else.

- **Inputs:**
  - exam date;
  - minutes per day (default 45 on weekdays and 90 at weekends);
  - targets;
  - current accuracy per syllabus line;
  - frequency weights.
- **Marks-per-hour score** for each syllabus line in each subject: `frequency weight × (target accuracy − current accuracy) ÷ estimated minutes to improve`. Lines with lower accuracy and simpler content (difficulty 1–2) get a smaller time estimate.
- **Phases decide which subjects are in play:**
  - **Phase 1:** easy pair until both reach about 70 predicted. A small share of each day (about 15%) still goes to the hard pair, so it is not neglected entirely.
  - **Phase 2:** hard pair, top-scoring lines only, until each reaches about 40.
  - **Phase 3:** any subject, highest score first.
- **Every day:** today's set is the top lines by score, filled with questions the student has not answered. Wrong answers come back after 1, 3 and 7 days (spaced review), taking up to 30% of the set.
- **Every week:** one full 2-hour mock, suggested for the weekend.
- **Final 3 weeks before the exam:** two mocks a week, review of wrong answers, and a quick pass of the set-novel pack.

## 7. Student data

Add an optional `utme` block to `StudentProfile`, read and written only through the existing
`readProfile` / `updateProfile` interface:

```ts
interface UtmeState {
  combination: { courseId?: string; subjectIds: string[] }; // English plus 3
  examDate?: string;                    // ISO date, editable
  minutesPerDay: { weekday: number; weekend: number };
  diagnostic?: { completedAt: string; perSubject: Record<string, { correct: number; total: number }> };
  targets?: Record<string, { target: number; band: "easy" | "hard"; reason: string }>;
  mocks: MockResult[];                  // last 20 kept in full, older ones summarised
  reviewQueue: Array<{ questionId: string; dueOn: string; step: 1 | 3 | 7 }>;
  planDays: Record<string, { assigned: number; done: number }>; // per date, for completion %
  actualResult?: { total: number; perSubject: Record<string, number>; reportedAt: string };
}
```

**Mocks in progress** are kept on the server in `.dev-data/mocks/`, one file per profile, through a
small store with the same narrow interface:
- The server owns the start time, so a refresh or a closed laptop does not reset the timer.
- Answers save every few seconds.
- Submission is refused after the deadline plus a 30-second grace period.

Answer keys stay on the server until the mock is submitted. Mock answers apply mastery evidence
the same way quizzes do, through `applyEvidence`.

## 8. Routes and screens

Routes take subject ids from the student's combination and hardcode no slug, as the guard test requires.

| Route | Purpose |
|---|---|
| `/utme` | Hub: predicted range against the 220 target, the promise status, today's set, the next mock, exam countdown |
| `/utme/setup` | Pick a course (fills in the subjects) or pick 3 subjects; exam date; daily minutes |
| `/utme/diagnostic` | 15 questions per subject, about 10 minutes each. Each subject can be taken separately |
| `/utme/today` | Today's set, question by question with explanations, timed against 40 seconds |
| `/utme/practice/[subject]` | Free practice by syllabus line, with frequency and accuracy shown |
| `/utme/mock` | Start a mock: full (180 questions, 2 hours) or one subject (40 or 60 questions, pro-rated time) |
| `/utme/mock/[id]` | The exam screen |
| `/utme/mock/[id]/review` | Score per subject, time per question, wrong answers with explanations, topics to work on |
| `/utme/progress` | Predicted range over time, mocks, accuracy per syllabus line |

**API.** It is under `app/api/v1/utme/` (mock start, save, submit, plan). Server actions sit in
`features/utme/server/`.

### 8.1 The mock screen

Built to feel like the JAMB CBT:
- **Layout.** One tab per subject. A palette of numbered questions per subject, showing answered, flagged and current.
- **Timer and calculator.** One countdown for the whole paper, with warnings at 30, 10 and 5 minutes. A basic calculator is on screen.
- **Passages.** They stay visible beside their questions.
- **Keyboard.** A–D answer, N and P go to the next and previous question, S submits after a confirmation.
- **Submission.** Submit asks for confirmation and reports how many questions are unanswered. It encourages answering everything: we believe JAMB does not deduct marks for wrong answers, which needs confirming.

## 9. Set novel

The reading text is 10 of the 60 English questions, the most predictable marks in the paper.

- **Content.** One `texts/<slug>.json` per set text: plot summary by chapter, characters, themes, setting, key quotes under 15 words each, and 60–100 exam-pattern questions.
- **Before writing.** Needs the current set title confirmed from JAMB's brochure.

## 10. Build order

Each phase ends with `typecheck`, `lint`, `test`, `content:validate` and a Playwright journey.

1. **Foundations.**
   - Content: `exam.json`, `combinations.json`, syllabus mapping for the 4 pilot subjects.
   - Code: schema changes (§5.2), `utmeAccess()`, `UtmeState`.
   - Screens: `/utme/setup` and an empty hub.
2. **Diagnostic and prediction.** `targets.ts`, `prediction.ts`, `/utme/diagnostic`, the hub's range and targets. Runs on the existing ~1,300 questions.
3. **Mock exam.** `blueprint.ts`, `scoring.ts`, the mock store, the exam screen and the review screen.
4. **Plan.** `plan.ts`, `/utme/today`, the review queue, `promise.ts`, the promise status on the hub.
5. **Past-paper import.** Import script, reviewed batches for the pilot subjects, frequency weights, gap report.
6. **Gaps and the novel.** Lessons and questions for calculus, cloze, triphthongs and energy; the set-novel pack.
7. **All UTME subjects.** Syllabus mapping for the rest, starting with Biology and Chemistry, which already have about 320 JAMB questions each, then Government, Literature, CRS, Commerce, Accounts and Geography.

**Pilot done when:**
- a signed-up SS3 student with the Computer Science combination can set up, take the diagnostic, see a range and targets, follow a daily plan, and sit and review a full 2-hour mock;
- each pilot subject has at least 500 reviewed mock-eligible questions.

## 11. Decisions (2026-12-12)

1. **Licence.** Confirmed: we may use the MySchoolGist papers.
2. **Recent papers.** We write questions in the style of the 2015–2025 papers from the syllabus and the existing PDFs. They are stored as `style: "exam-pattern"` with no `year`. They are never labelled as real papers from a given year.
3. **Set novel.** The pack is written from the syllabus in the same way, once the set title is confirmed. Book text is never reproduced beyond short quotes.
4. **Exam rules.** 2 hours. Wrong and skipped answers both score 0, so nothing is deducted. The mock tells students to answer every question.
5. **Exam date.** The default is mid-April of the student's exam year. JAMB sometimes holds the exam in March, so the student can change the date.
6. **Schema sign-off.** The changes in §5.2 are approved.
7. **Question generation.** Questions are written by subagents running Sonnet, not Opus, to keep the cost down.

## 12. Visual direction

The UTME section must look premium and considered, not generic. It uses the v2 tokens
(`src/tokens.css`), with these rules:
- **Restraint.** One accent per screen, generous white space, and a clear type hierarchy. Large tabular numerals carry the scores.
- **The hub leads with the score.** The predicted range is drawn as a band on a 0–400 scale against the 220 line, not a plain progress bar.
- **The exam screen is calm and dense, like a real CBT.** No decoration, and focus states are obvious.
- **Motion is quiet and meaningful:** the range band settling, a palette cell filling in. Everything respects `data-motion`.
- **Copy is specific.** "12 more correct answers in Physics" says more than "keep going!".

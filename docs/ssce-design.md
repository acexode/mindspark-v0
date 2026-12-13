# WAEC / NECO (SSCE) prep: design

Status: built 2026-12-13. Sits beside UTME prep (`docs/utme-design.md`) and reuses its pieces.

## 1. Goal

Help SS3 (and SS2) students earn a credit (C6 or better) in their SSCE subjects, the five-credit
requirement for admission. The UTME is objective-only; the SSCE is not. Every subject has an
objective paper **and** a theory paper, and the theory paper carries most of the marks. So this
section has two halves:

- **Objective**: practice by syllabus topic and timed objective mocks, built the way UTME mocks are.
- **Theory**: write a full answer, then mark it against the marking guide point by point.

## 2. Who can use it

Secondary students in SS2 or SS3 with an account, exactly as UTME prep. Both checks now go through
one helper, `examAccess()` in `lib/server/exams/access.ts`; `utmeAccess()` and `ssceAccess()` are thin
wrappers. Guests see a sign-up gate. The nav item "WAEC/NECO" shows for the same students.

There is no setup step. The student's SSCE subjects are the offered subjects, with those they already
take in Mindspark listed first. Starting anything creates the `ssce` block on the profile.

## 3. Content (`content/exams/ssce/`)

```
exam.json               boards, grade bands (A1–F9), credit grade, per-subject paper layout
syllabus/<subject>.json WAEC syllabus lines, each mapped to existing subtopic ids
```

- **Paper layout per subject**: the objective paper (question count, minutes) and the theory paper
  (minutes, sections with "set" and "answer" counts), plus any practical or orals paper as a note.
  Board differences (NECO sets 60 objectives in some subjects) are a note.
- **`layoutChecked: false`** until a person confirms the layout against the current WAEC syllabus. While
  false, the subject page says the layout is our best reading and that the timetable for the year wins.
  Public sources disagree on some durations, so we do not claim them as official.
- **Syllabus lines** use the UTME line shape (`ssce.<subject>.<line>`), validated by the same schema
  factory. Lines are weighted by how many WAEC/NECO questions they hold, so the mock spreads across the
  syllabus.
- **Subjects at launch**: Mathematics, English, Physics, Chemistry, Biology, Economics. Each has
  370–950 WAEC/NECO MCQs already; Mathematics has the most (944 WAEC, 393 NECO).

## 4. Questions

- **Objective pool**: 4-option MCQs tagged `examMeta.board` WAEC or NECO from the mapped subtopics. A line
  with fewer than 8 falls back to the line's JAMB 4-option MCQs (same syllabus content, same shape).
  Questions that mention a passage or figure they don't carry are left out, as in UTME.
- **Theory pool**: `type: "theory"` questions from the mapped subtopics, WAEC/NECO only. Each
  `markingGuide` entry is one creditable point worth one mark, so the marks for a question are the number
  of guide points. No schema change.
- The bank had 9–26 theory questions per subject, most of them thin. New theory questions are written by
  Sonnet subagents as `style: "exam-pattern"` with no `year`, never labelled as real papers, and validated
  with `content:validate`.

## 5. Theory marking

1. The student sees the question, the marks available and a suggested time (theory minutes ÷ questions
   to answer). The marking guide is not sent to the browser.
2. They write their answer and submit. Only then does the server return the guide and the model answer
   (`explanation`).
3. They tick each guide point their answer earns. The score is ticked ÷ points.
4. **AI marking (optional)**: when an online model is configured (the student's own key, `CLOUD_AI_*`
   or `OPENAI_API_KEY`), a "Mark it for me" button asks the model which points the answer earns. It
   pre-ticks the boxes with a one-line reason each; the student can change any tick before saving.
   It is labelled "AI suggestion, check it". The small local model is not offered: it is not reliable
   enough to judge an answer. The answer is fenced in the prompt and treated as data.
5. Saving records the attempt (last 200 kept) and applies course mastery: 60% or more counts as a
   correct answer for `applyEvidence`.

## 6. Shared code (two consumers now)

| Piece | Was | Now |
|---|---|---|
| Access | `utmeAccess()` | `examAccess()` + wrappers |
| Course mastery from a graded answer | inside `applyGradedAnswer` | `applyCourseEvidence()` in `lib/server/exams/record.ts` |
| Mock sessions on disk | `utme/mock-store.ts` | `createMockStore(dir)` in `lib/server/exams/mock-store.ts` |
| Syllabus schema | UTME only | `examSyllabusSchema(linePattern)` |
| Exam screen | UTME actions hard-wired | `MockExam` takes `save`/`submit` actions, a title and a review path |

`buildPaper`, `apportion`, `seededRng`, `recordEvidence` and the grading function are reused as they are.

## 7. Domain logic (`lib/domain/ssce/`)

- `grades.ts`: percentage to WAEC grade from `exam.json` bands; credit check.
- `theory.ts`: score a self-marked attempt; suggested minutes per question; summary per subject.
- `estimate.ts`: an objective-only grade estimate per subject from line accuracy (shrunk toward 40% when
  evidence is thin), always shown with the words "objective only".

## 8. State (`StudentProfile.ssce`)

```ts
interface SsceState {
  startedAt: string;
  lineStats: LineStats;                 // as UTME, keyed by ssce line id
  mocks: SsceMockSummary[];             // objective mocks
  theory: TheoryAttempt[];              // newest first, 200 kept
}
```

Objective mocks in progress live in `.dev-data/ssce-mocks/` through the shared mock store; the server owns
the deadline and grades on submission, exactly as UTME.

## 9. Routes

| Route | Purpose |
|---|---|
| `/ssce` | Hub: every subject with its objective estimate, theory average and last mock |
| `/ssce/[subject]` | The paper layout, weakest topics, start a mock, practise objective or theory |
| `/ssce/[subject]/practice` | 10 objective questions with instant feedback, optionally one topic (`?line=`) |
| `/ssce/[subject]/theory` | One theory question: write, submit, self-mark, save, next |
| `/ssce/mock/[id]` | The exam screen (shared with UTME) |
| `/ssce/mock/[id]/review` | Score, grade, wrong answers with explanations, topics to work on |

## 10. Not in this version

A timed full theory paper, NECO-specific mocks, and subjects beyond the first six.

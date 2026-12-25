# Content Authoring Guide

Read this before writing any content. It is the complete contract.

Working directory for all commands: `app-web/`

---

## 1. Non-negotiables

1. **Never write content into `.ts` or `.tsx` files.** All content lives in `content/subjects/<subject>/`. A guard test fails the build otherwise.
2. **Every question needs an `explanation`** that teaches why the answer is right — not a restatement of the answer. This is enforced by the validator.
3. **Only write inside your assigned subject directory.** Other agents are working in parallel; touching their files causes conflicts.
4. **Do not run any `git` command.** Write files and validate. The lead agent commits.
5. **Run `npm run content:validate` after every few files.** Fix errors immediately — never accumulate them.
6. Content must be **factually correct** and appropriate for the Nigerian secondary curriculum (WAEC/NECO/JAMB) or the stated undergraduate programme.

---

## 2. Build order — breadth first, then depth

This ordering guarantees a navigable app even if you run out of time.

1. **Write `subject.json` first** with the complete topic and subtopic tree. Do this before any lesson. The app becomes browsable the moment it lands.
2. Then, subtopic by subtopic, write the lesson file and the questions file together.
3. Validate after each topic folder is finished.

Never leave a subtopic with questions but no lesson if you can avoid it. A subtopic with a lesson and no questions is worse than one with both.

---

## 3. File layout

```
content/subjects/<subject-dir>/
  subject.json
  misconceptions.json               # optional: the subject's misconception catalogue (§8c)
  prerequisites.review.json         # optional: reasons for prerequisites; a review sidecar, never loaded
  topics/
    <topic-slug>/
      <subtopic-slug>.lesson.json
      <subtopic-slug>.questions.json
      <topic-slug>.revision.json      # optional: the topic's revision card (§8a)
```

`<subject-dir>`, `<topic-slug>` and `<subtopic-slug>` are lowercase kebab-case and must match the last segment of the corresponding ID.

---

## 4. ID grammar — exact, enforced

| Entity | Pattern | Example |
|--------|---------|---------|
| Subject | `{level}.{subject}` | `sec.biology` |
| Topic | `{subjectId}.{topic}` | `sec.biology.cell-biology` |
| Subtopic | `{topicId}.{subtopic}` | `sec.biology.cell-biology.cell-structure` |
| Objective | `{subtopicId}.o{n}` | `sec.biology.cell-biology.cell-structure.o1` |
| Lesson | `{subtopicId}.lesson` | `sec.biology.cell-biology.cell-structure.lesson` |
| Question | `{subtopicId}.q{nnn}` | `sec.biology.cell-biology.cell-structure.q001` |
| Revision card | `{topicId}.revision` | `sec.biology.cell-biology.revision` |
| Misconception | `{subjectId}.mc.{slug}` | `sec.mathematics.mc.square-of-sum-as-sum-of-squares` |
| Worked example | `{subtopicId}.we{nn}` | `sec.mathematics.algebra.linear-equations.we01` |

`level` is `sec` (secondary) or `ug` (undergraduate). `mc` is reserved: no topic may use it as its slug. Slugs are lowercase, hyphen-separated, letters and digits only. Question numbers are zero-padded to three digits.

---

## 5. Reference implementation

Copy the structure of these files exactly. They are validated and working:

- `content/subjects/mathematics/subject.json`
- `content/subjects/mathematics/topics/algebra/linear-equations.lesson.json`
- `content/subjects/mathematics/topics/algebra/linear-equations.questions.json`
- `content/subjects/mathematics/topics/algebra/expressions.lesson.json`
- `content/subjects/mathematics/topics/algebra/expressions.questions.json`

The authoritative schema is `lib/content/schema.ts`. When in doubt, read it.

---

## 6. `subject.json`

```jsonc
{
  "id": "sec.biology",
  "level": "secondary",
  "name": "Biology",
  "shortName": "Bio",
  "description": "At least 20 characters describing the subject.",
  "curricula": ["WAEC", "NECO", "JAMB", "NERDC"],
  "classLevels": ["SS1", "SS2", "SS3"],
  "accentColor": "#147a52",
  "icon": "Plant",
  "topics": [
    {
      "id": "sec.biology.cell-biology",
      "name": "Cell Biology",
      "order": 1,
      "summary": "At least 10 characters.",
      "classLevels": ["SS1"],
      "subtopics": [
        {
          "id": "sec.biology.cell-biology.cell-structure",
          "name": "Cell Structure",
          "order": 1,
          "summary": "At least 10 characters.",
          "prerequisites": [],
          "objectives": [
            { "id": "sec.biology.cell-biology.cell-structure.o1", "text": "At least 8 characters" }
          ]
        }
      ]
    }
  ],
  "provenance": {
    "sources": [
      { "id": "waec-biology-syllabus", "title": "WAEC Biology Syllabus", "type": "syllabus" }
    ],
    "reviewStatus": "published",
    "verified": true
  }
}
```

- `accentColor` must be a six-digit hex code. Pick a colour that suits the subject and differs from sibling subjects.
- `icon` must be a valid Phosphor icon name (e.g. `Plant`, `Atom`, `Flask`, `BookOpen`, `Scales`, `ChartLine`, `MathOperations`, `Code`).
- `prerequisites` reference **subtopic IDs that exist** — within this subject or another subject **at the same level** (Physics `motion` may need Mathematics `graphs`; a `ug` subtopic may not need a `sec` one). An unresolvable prerequisite, a cross-level one or a cycle fails validation. List the closest direct needs, not everything upstream, and at most four. Every subtopic after the first in its topic should list at least one; `content:validate` warns (does not fail) when one does not, and `content:report` shows the coverage per subject. Keep a one-line reason for each in `<subject-dir>/prerequisites.review.json` (`{ subjectId, subtopics: [{ subtopicId, prerequisites: [{ id, status, reason }] }] }`), which reviewers read and the app ignores.
- `order` starts at 1 and follows the teaching sequence.

---

## 7. Lesson files

A lesson is an ordered array of blocks. Aim for **8–12 blocks**; the minimum is 4.

```jsonc
{
  "id": "sec.biology.cell-biology.cell-structure.lesson",
  "subtopicId": "sec.biology.cell-biology.cell-structure",
  "title": "Cell Structure",
  "estimatedMinutes": 12,
  "objectiveIds": ["sec.biology.cell-biology.cell-structure.o1"],
  "blocks": [ /* see below */ ],
  "provenance": {
    "sources": [{ "id": "waec-biology-syllabus", "title": "WAEC Biology Syllabus", "type": "syllabus" }],
    "reviewStatus": "published",
    "verified": true
  }
}
```

`objectiveIds` must all exist on that subtopic in `subject.json`.

### Block types

| Type | Required fields | Use for |
|------|-----------------|---------|
| `hook` | `text` (≥20 chars) | A concrete, relatable opening. Use Nigerian context where natural. |
| `text` | `markdown` (≥20 chars) | Main explanation. `##`/`###` headings, `**bold**`, `*italic*`, `` `code` ``, `$maths$` |
| `math` | `latex`, optional `caption` | A displayed formula or equation |
| `image` | `src`, `alt` (≥3 chars), optional `caption` | Only if the file genuinely exists. Prefer omitting. |
| `table` | `headers[]`, `rows[][]`, optional `caption` | Comparisons, classifications, summaries |
| `list` | `style` (`bullet`\|`number`), `items[]` (≥2) | Steps, features, characteristics |
| `callout` | `variant`, `title`, `text` | `definition`, `key-point`, `warning`, `example`, `exam-tip` |
| `worked_example` | `title`, `prompt`, `steps[]` (≥2, each `{text, latex?}`), `answer` | Any step-by-step procedure — calculations, essay planning, experiment analysis |
| `check` | `questionId` | An inline question. The ID **must** exist in that subtopic's questions file. |
| `summary` | `points[]` (≥2) | Closing key points |
| `interactive` | `component`, `props`, `fallbackText` | Optional. Only if a component exists. Always supply `fallbackText`. |

### Recommended lesson shape

`hook` → `text` → `callout` (definition) → `text`/`table`/`list` → `worked_example` → `check` → `text` → `callout` (exam-tip) → `summary`

Include **at least one `check` block** in every lesson, referencing a real question ID from the matching questions file.

### Non-mathematical subjects

`worked_example` is not only for calculations. Use it for essay structure in English, for a labelled process in Biology, for evaluating a source in Government. `math` and `latex` are optional — omit them entirely where they do not apply.

---

## 8. Question files

```jsonc
{
  "subtopicId": "sec.biology.cell-biology.cell-structure",
  "questions": [
    {
      "id": "sec.biology.cell-biology.cell-structure.q001",
      "subtopicId": "sec.biology.cell-biology.cell-structure",
      "objectiveIds": ["sec.biology.cell-biology.cell-structure.o1"],
      "type": "mcq",
      "difficulty": 1,
      "stem": "Which organelle is the site of aerobic respiration?",
      "options": [
        { "id": "a", "text": "Nucleus" },
        { "id": "b", "text": "Mitochondrion" },
        { "id": "c", "text": "Ribosome" },
        { "id": "d", "text": "Golgi apparatus" }
      ],
      "correctOptionId": "b",
      "explanation": "Aerobic respiration releases energy from glucose using oxygen, and this happens in the mitochondrion. Its folded inner membrane, the cristae, provides a large surface area for the enzymes involved.",
      "distractorRationale": {
        "a": "The nucleus stores genetic material; it does not release energy",
        "c": "Ribosomes assemble proteins",
        "d": "The Golgi apparatus modifies and packages proteins"
      },
      "misconceptionTags": ["organelle-function"],
      "examMeta": { "board": "WAEC", "style": "exam-pattern" },
      "provenance": {
        "sources": [{ "id": "waec-biology-syllabus", "title": "WAEC Biology Syllabus", "type": "syllabus" }],
        "reviewStatus": "published",
        "verified": true
      }
    }
  ]
}
```

### Rules

- **`type`**: use `mcq` for most. Also available: `true_false`, `numeric`, `multi_select`, `short_answer`, `theory`.
  - `mcq` needs **≥3 options** and a `correctOptionId` matching one of them
  - `true_false` needs exactly two options (`a` = True, `b` = False)
  - `numeric` needs `correctValue` (a number) and **no options**
  - `theory` needs a `markingGuide` array
- **Option ids** are single lowercase letters `a`–`h`, in order.
- **`difficulty`**: `1` recall/straightforward, `2` application, `3` multi-step or analytical. Aim for roughly 30% / 50% / 20%.
- **`explanation`**: minimum 20 characters, but write 2–3 sentences. Explain the reasoning, not just the answer.
- **`distractorRationale`**: strongly encouraged on `mcq`. Map each wrong option id to the specific error that would produce it.
- **`optionMisconceptions`** (optional): wrong option id → misconception id from the subject's `misconceptions.json` (§8c), e.g. `{ "b": "sec.mathematics.mc.square-of-sum-as-sum-of-squares" }`. Map an option only when its rationale clearly shows that misconception; leave the rest out. Never map the correct option. Like the answer key, it is stripped by `toPublicQuestion()` and never reaches the browser before grading.
- **`misconceptionTags`** are free-text authoring notes. They are not used for detection; use `optionMisconceptions` for that.
- **`examMeta.style`**: use `"exam-pattern"` for questions you author. Use `"past-paper"` only for verbatim transcriptions from a real paper you were given.
- **`examMeta.board`**: `WAEC`, `NECO`, `JAMB`, `NERDC` or `internal`. Spread these across the bank realistically.
- **No duplicate stems** within a subtopic.

### Quality bar

Write questions a real WAEC, NECO or JAMB candidate would recognise as authentic in style, phrasing and difficulty. Distractors must be **plausible** — each should correspond to a specific mistake a student actually makes, never filler.

Bad: `"options": ["5", "100", "banana", "none"]`
Good: each option is the result of a real, identifiable error.

### Option length (required)

**The right answer must not be the longest option more often than chance.** Writers explain the right answer and leave the wrong ones bare, so a student who knows nothing scores by picking the longest. Round 15 had to rewrite 3,900 questions for this.

Bad: `*Small-scale farming, mainly to feed the household` / `Farming for export` / `Use of tractors` / `Large farms`
Good: `*Farming to feed the household` / `Farming for sale in export markets` / `Farming with tractors on hired land` / `Farming on large estates`

- Write all the options in the same grammatical form, with the same amount of detail.
- Keep the right option short: its reasons and qualifications belong in `explanation`. Never cut a word that makes it true, or a step that safety depends on.
- Then give the wrong options real detail: a cause or consequence a student who half knows the topic would believe. No filler, and never a second answer that could be defended.
- Do not create the opposite clue. Over a set, the right answer is the longest about one time in four, and the shortest about one time in four.
- Watch the other clues too: "always", "never" and "only" just in wrong options, or the right option alone repeating words from the stem.

Check before you commit: `npm run content:options` counts them, `npm run content:options <subject id>` lists them. `tests/guards/option-length.test.ts` fails if a subject gets more of them. Every subject is at zero, bar six questions where the length is part of the question; its ceilings are never raised to make the test pass. Real past papers are left as set. The same rule holds for options written anywhere else: worked examples, labs, challenges, and prompts that ask a model for questions (`OPTION_LENGTH_RULE` in `lib/content/option-length.ts`).

### Maths notation

Wrap inline maths in single `$`: `"Solve for $x$: $3x + 5 = 20$"`. Escape backslashes in JSON: `"$\\frac{a}{b}$"`. For non-mathematical subjects, plain text is fine — do not force LaTeX.

Powers are the exception in every subject: a caret outside maths markup shows to students as a caret, so write `$x^{2}$`, never `x^2` (`tests/guards/plain-power.test.ts` fails the build). Where `^` is code or an operator, put it in backticks. Fields that are already bare LaTeX (`latex`, `math`, a worked example's `answer`) and phrases matched against typing (`accept`, `detect`) are exempt. Fields shown as plain text (objectives, captions) take Unicode (`x²`).

---

## 8a. Revision cards

A revision card is a one-screen summary of a **whole topic** for revising the night before an exam: key definitions, formulas, facts, exam tips and, where it truly helps, one diagram. Students reach it from the topic page and every lesson in the topic ("Revise"), and it prints cleanly on A4.

**A card summarises our lessons. It never adds new claims.** Every item cites the subtopic whose lesson it came from, and the validator checks the subtopic belongs to the topic and has a lesson. If a fact is not in the lesson, leave it out.

File: `topics/<topic-slug>/<topic-slug>.revision.json`. Schema: `lib/content/revision-schema.ts`.

```jsonc
{
  "id": "sec.mathematics.algebra.revision",
  "topicId": "sec.mathematics.algebra",
  "title": "Algebra",
  "summary": "One line (10–220 chars) on what the topic covers.",
  "sections": [
    { "kind": "definitions", "title": "Key definitions",
      "items": [{ "term": "Coefficient", "text": "The number multiplying a variable, e.g. 3 in $3x$.", "subtopicId": "sec.mathematics.algebra.expressions" }] },
    { "kind": "formulas", "title": "Formulas",
      "items": [{ "label": "Quadratic formula", "latex": "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", "note": "For $ax^2 + bx + c = 0$", "subtopicId": "sec.mathematics.algebra.quadratic-equations" }] },
    { "kind": "facts", "title": "Must-know facts", "items": [{ "text": "…", "subtopicId": "…" }] },
    { "kind": "table", "title": "…", "headers": ["…", "…"], "rows": [["…", "…"]], "subtopicId": "…" },
    { "kind": "diagram", "title": "…", "src": "/figures/revision/<subject>/<name>.svg", "alt": "…", "caption": "…", "subtopicId": "…" },
    { "kind": "tips", "title": "Exam tips", "items": [{ "text": "…", "subtopicId": "…" }] }
  ],
  "provenance": {
    "sources": [{ "id": "mindspark-lessons", "title": "Mindspark lessons for this topic", "type": "authored" }],
    "reviewStatus": "published",
    "verified": false
  }
}
```

| Section `kind` | Fields | Limits |
|----------------|--------|--------|
| `definitions` | `items[]` of `{term, text, subtopicId}` | 1–14 items, text ≤320 chars |
| `formulas` | `items[]` of `{label, latex, note?, subtopicId}` | 1–14 items; `latex` without `$` |
| `facts` | `items[]` of `{text, subtopicId}` | 1–14 items |
| `tips` | `items[]` of `{text, subtopicId}` | 1–8 items; from exam-tip and warning callouts |
| `table` | `headers[]`, `rows[][]`, `subtopicId` | 2–5 columns, ≤12 rows, rows match headers |
| `diagram` | `src`, `alt` (≥10), `caption?`, `subtopicId` | file must exist under `public/figures/revision/` |

Rules:

- 2–10 sections, in the order a student would revise. Omit a kind that does not apply (no `formulas` in English).
- Terse. A card fits on one or two printed pages: aim for 30–40 points (list items plus table rows, one per diagram). More than 48 fails validation. Each item is one line of thought, ideally under 25 words.
- Inline maths uses `$…$` in any text field, exactly like lessons; `formulas[].latex` is bare LaTeX. All maths must render in KaTeX or validation fails.
- Diagrams are ink line drawings (`#161B26` strokes and text on a transparent background, `viewBox` set, a `<title>`), so dark mode can invert them. Add one only where a picture beats words (a ray diagram, a circuit, a supply and demand graph), and only of what the lesson describes.
- `provenance.verified` stays `false`: cards are generated from lessons and not yet checked by a teacher.

---

## 8b. Prepared skill outputs (handwritten notes, sticky notes)

Some Mindspark Skills (`/skills`, registry in `lib/domain/skills/catalogue/`) are **prepared**: written once per subtopic from its lesson, reviewed, and stored as content so they work offline and cost nothing per student. Like revision cards, **a prepared output summarises one lesson and never adds to it.**

File: `topics/<topic-slug>/skills/<subtopic-slug>.<skill-id>.json`. Schema: `lib/content/skills-schema.ts`. Id: `{subtopicId}.{skillId}`. Reference files: `content/subjects/mathematics/topics/algebra/skills/`.

```jsonc
{
  "id": "sec.mathematics.algebra.quadratic-equations.handwritten",
  "subtopicId": "sec.mathematics.algebra.quadratic-equations",
  "skill": "handwritten",          // a skill id; its renderer must match "kind"
  "kind": "notes",                 // "notes" (NotesSheet) or "cards" (CardSet)
  "output": { /* NotesSheet or CardSet, below */ },
  "provenance": { "sources": [{ "id": "mindspark-lessons", "title": "Mindspark lesson: …", "type": "authored" }], "reviewStatus": "published", "verified": false }
}
```

**Grounding.** Lesson blocks have no ids, so every item that states something carries a `sourceRef`: a short quote (6–160 chars) that must appear in that subtopic's lesson. Matching ignores case, `*`, `` ` ``, `#`, `$`, backslashes, typographic dashes and quotes, and extra spaces, so you can quote across markdown and maths. Required on every `point`, `math`, `definition` and card; optional on `arrow-note`. If you cannot quote the lesson for it, leave the item out.

**Notes sheet** (`kind: "notes"`, skill `handwritten`): `title`, then 1–7 `sections` of `{ heading, items[] }` (1–10 items each, at most 30 in all, so it prints on one or two A4 pages). Item kinds:

| `kind` | Fields | Shown as |
|---|---|---|
| `point` | `text`, `emphasis?` (`highlight` \| `underline` \| `circle`) | a line; highlighted in green, underlined in red, or looped in red. Use emphasis on two or three lines per sheet, not every line |
| `definition` | `term`, `meaning` | the term in blue pen, `=`, the meaning |
| `math` | `latex` (bare), `note?` | boxed formula with a note beside it. Long chains of `\Rightarrow` wrap on phones |
| `arrow-note` | `text` (≤60 chars) | a red margin note pointing back at the item **before** it ("worth a mark on its own"). Never first in a section |
| `figure` | `figureId` (the `src` of an image block in the same lesson), `caption` | our own figures only |

`**bold**` becomes a yellow highlighter stroke on key terms. Bold must not wrap maths (`**$x$ terms**` breaks); the validator rejects it.

**Card set** (`kind: "cards"`, skill `sticky-notes`): `title` and 6–12 `cards` of `{ id: "c1"…, front, tag?, colour?, sourceRef }`. `front` is at most 25 words (each `$…$` counts as one), one idea per note. `tag` is `definition`, `formula`, `fact`, `tip`, `warning` (shown as "Watch out") or `mnemonic`; `colour` 1–6 picks the note colour (1 yellow, 2 pink, 3 blue, 4 green, 5 orange, 6 lilac), defaulting by tag. Include one `warning` drawn from the lesson's warning or exam-tip callouts where there is one.

All maths must render in KaTeX. `provenance.verified` stays `false` until a teacher has checked the output.

---

## 8c. Misconception catalogue

One file per subject: `content/subjects/<subject-dir>/misconceptions.json`. Schema: `lib/content/misconception-schema.ts`. Reference: `content/subjects/mathematics/misconceptions.json`.

```jsonc
{
  "subjectId": "sec.mathematics",
  "misconceptions": [
    {
      "id": "sec.mathematics.mc.square-of-sum-as-sum-of-squares",
      "name": "Squaring a sum term by term",                      // ≤80 chars, for teachers and reports
      "description": "Treats $(a+b)^2$ as $a^2+b^2$, losing the middle term.",   // for teachers
      "studentWording": "You sometimes square each term in a bracket separately, so the middle term is lost.",
      "subtopicIds": ["sec.mathematics.indices-and-logarithms.surds"],
      "remedy": {
        "lessonIds": ["sec.mathematics.indices-and-logarithms.surds.lesson"],
        "probeQuestionIds": ["sec.mathematics.indices-and-logarithms.surds.q008"]
      }
    }
  ]
}
```

- A misconception is a specific, recurring wrong belief or procedure ("adds the numbers under the root signs"), never "careless error" or "misread the question". Aim for 30–80 per subject, each backed by several mapped options.
- `studentWording` is one kind, second-person sentence, starting "You sometimes …". It is shown to the student, so no blame.
- `subtopicIds`: every subtopic whose questions map an option to it. A question's mapping is rejected if its subtopic is not listed here.
- `remedy.lessonIds` point at whole lessons: lesson blocks have no stable ids (they are an ordered array), so a block reference would break when a block is added.
- `remedy.probeQuestionIds`: up to three existing bank questions with a wrong option mapped to this misconception, from the listed subtopics. Reuse the bank; write new probe questions only where fewer than three exist, marked `style: "exam-pattern"`.
- `content:validate` checks: the id grammar and namespace, that every subtopic, lesson and probe exists, that probes belong to a listed subtopic and map to the misconception, and that every `optionMisconceptions` value is in the same subject's catalogue, names a real option, and is never the correct one.
- How the app uses it (detection, plan 3.2): two wrong answers from mapped options on different questions, or one rated "Very sure", make a misconception suspected; a three-question check then confirms it. The check and the follow-ups draw on *every* multiple-choice question in the listed subtopics with an option mapped to it (catalogue probes first, never a passage question), and never re-ask the questions that raised it, so a misconception needs about six mapped questions to work well. With fewer than two left after the triggers, no check is offered. The fix-it pathway shows the remedy lesson's warning callouts and worked examples that share the most words with the description, so a lesson with a "warning" callout about the mistake helps most.

## 8d. Teach Me Back key points (`teachBack` on a lesson)

An optional field at the end of a lesson file. After the lesson, the student explains the subtopic in their own words and is shown which key points they covered, then asked one follow-up question on the biggest gap. Schema: `lib/content/teach-back-schema.ts`. Reference: `content/subjects/mathematics/topics/algebra/linear-equations.lesson.json`.

```jsonc
"teachBack": {
  "prompt": "In your own words, explain how to solve a linear equation such as 3x + 5 = 20. Say what you do first and why, ...",
  "keyPoints": [
    {
      "id": "kp1",                                    // kp1, kp2, ... in order
      "text": "Whatever you do to one side of the equation, you must do to the other side so it stays balanced.",
      "ask": "What must you do to the other side when you subtract 5 from one side, and why?",   // the follow-up; never gives the point away
      "accept": ["both sides", "each side", "balance", "same to the other side"]
    }
  ],
  "commonErrors": [
    {
      "text": "Divide by the number in front of x before removing the added constant",
      "detect": ["divide first", "divide by 3 first"],
      "correction": "Undo addition and subtraction first, then multiplication and division.",
      "keyPoint": "kp3"
    }
  ]
}
```

- **Only what the lesson taught.** Draw every key point, phrase and error from the lesson's own text, callouts, worked examples and summary, so a student is never marked down for something we did not teach.
- `prompt`: second person, plain and warm, naming what to include so the points are reachable. The app adds who to explain it to ("as if to a JSS1 student"), so leave that out. No `$` LaTeX in prompt, key point text or `ask`: write `x^2`, `b^2 - 4ac`.
- `keyPoints`: 3 to 6, each one plain sentence the student will see in their feedback. `ask` ends with a question mark.
- `accept`: 3 to 8 short phrases (1 to 4 words). **Any one** phrase covers the point, so list the different ways a student might say it, including notation ("x squared", "x^2"). Avoid words so general they match anything ("equation", "angle" alone), and never list the same phrase under two points.
- How phrases match (the offline quick check, `lib/domain/teach-back/text.ts`): lower case; punctuation and apostrophes ignored; `²` reads as `^2`, `−` as `-`, `×` as `*`; each of `= + - * / ^ < >` is its own token, so spacing around symbols does not matter; simple endings are ignored (balance, balances, balanced, balancing); the words must be consecutive; and a phrase within three words after "not", "no", "never", "without", "dont"... in the same clause does not count.
- `commonErrors`: 1 to 3 real misconceptions the lesson contradicts. `detect` phrases must only fit the wrong idea, never a correct explanation; the validator warns when one appears in the lesson's own text. `keyPoint` ties the correction to a point in the feedback.
- Lessons without `teachBack` are offered only when a model is available (the points are then the subtopic's objectives, marked by the model). Lessons reach the browser without this field.
- `content:validate` checks the shape, unique ids, `keyPoint` references, phrases that normalise to nothing, phrases shared by two points, and (as a warning) error phrases found in the lesson itself.

---

## 8e. Worked examples (`<subtopic>.examples.json`)

A problem solved one step at a time, each step with the reason for it. At one or two key steps the student first picks the next line from four options; the server checks the pick, says right or explains (naming the misconception behind a mapped wrong option), and then shows the step either way. One file per subtopic, beside its lesson: `topics/<topic>/<subtopic>.examples.json`. Schema: `lib/content/examples-schema.ts`. Reference: `content/subjects/mathematics/topics/algebra/linear-equations.examples.json`.

```jsonc
{
  "subtopicId": "sec.mathematics.algebra.linear-equations",
  "examples": [
    {
      "id": "sec.mathematics.algebra.linear-equations.we01",   // subtopic id + .we + two digits
      "title": "Unknowns on both sides",
      "difficulty": "core",                                     // core | stretch
      "problem": "Solve $7x - 4 = 3x + 12$.",
      "steps": [
        { "math": "7x - 3x - 4 = 12", "why": "Subtract $3x$ from both sides, so every $x$ term is on the left." },
        { "math": "4x - 4 = 12", "why": "Collect the like terms: $7x - 3x = 4x$." },
        {
          "math": "4x = 16",
          "why": "Add 4 to both sides. Adding is the inverse of the $-4$.",
          "predict": {
            "prompt": "What should the next line be?",
            "options": [
              { "id": "a", "math": "4x = 16" },
              { "id": "b", "math": "4x = 8" },
              { "id": "c", "math": "4x = 12" },
              { "id": "d", "math": "x = 16" }
            ],
            "correctOptionId": "a",                              // answer key: stripped before the browser
            "optionMisconceptions": { "b": "sec.mathematics.mc.sign-not-changed-when-moving-terms" }
          }
        },
        { "math": "x = 4", "why": "Divide both sides by 4." }
      ],
      "answer": "x = 4",
      "check": "Substitute $x = 4$: $7(4) - 4 = 24$ and $3(4) + 12 = 24$.",
      "misconceptionIds": ["sec.mathematics.mc.sign-not-changed-when-moving-terms"]
    }
  ]
}
```

- **Two examples per subtopic** (up to six), at least one `core` (a standard exam-style problem); the other `core` or `stretch` (harder, multi-step). Ids `we01`, `we02`, … unique within the file.
- `title`, `problem`, `why`, `check` and the predict `prompt` are prose with maths in `$…$`. `why` gives the *reason* for the step in one or two plain sentences, not just what was done.
- `math` (steps and options) and `answer` are **LaTeX only, without `$`**, and must render in KaTeX. Non-algebra steps are the calculation lines (`\text{arc length} = \frac{3}{8} \times 88`, `= 33\ \text{cm}`).
- **3 to 8 steps**, each following from the one before. The last step's `math` is the answer, and `answer` repeats it (spaces may differ).
- **`predict` on 1 or 2 steps, never the first.** Exactly four options `a`–`d` in order, all different, exactly one correct, and the correct option's `math` equals the step's `math`. Wrong options are mistakes a student really makes (a sign slip, the wrong inverse, a dropped term, the wrong formula), never nonsense.
- `optionMisconceptions` and `misconceptionIds` (both optional) use ids from the subject's `misconceptions.json` only; the correct option carries none. When a student picks a mapped option, the misconception's `studentWording` is shown.
- Original problems in WAEC/NECO/JAMB style. Never copy a real past paper and never label an example as one. Every number must be right: work each example again and substitute the answer back; `check` shows that check to the student at the end.
- What reaches the browser: `toPublicExample()` drops `correctOptionId`, `optionMisconceptions`, `misconceptionIds`, `answer` and `check`, and sends a predict step without its own `math` and `why` (the step is the correct option word for word). They arrive from the server after the pick, and `check` after the last step.
- `content:validate` checks the shape and all of the rules above, that the subtopic exists and the file is named after it, misconception ids, KaTeX in every line, option and `$…$` span, unbalanced `$`, and LaTeX left outside `$…$`.

## 8f. Virtual practicals (`content/labs/<subject>/<slug>.json`)

A practical the student carries out on a drawn bench: predict, take readings, plot their own graph, work out the result, answer conclusion questions. The bench is one of a small set of **engines** written in code (`lib/domain/simulations/<engine>/`); a lab file picks an engine and sets its values, its table, its checks and its questions. One file per experiment, in `content/labs/<subject-slug>/<slug>.json`, the file named after the id's slug. Schema: `lib/content/lab-schema.ts`. References: `content/labs/physics/simple-pendulum.json`, `ohms-law.json`, `content/labs/chemistry/acid-base-titration.json`.

```jsonc
{
  "id": "sec.physics.lab.ohms-law",                 // {subject id}.lab.{slug}
  "subjectId": "sec.physics",
  "title": "Ohm's law and an unknown resistor",
  "summary": "Read the ammeter and voltmeter …",     // one line, on the subject page card
  "examinedBy": ["WAEC", "NECO"],
  "minutes": 20,
  "subtopicIds": ["sec.physics.electricity.current-and-ohms-law"],   // the result counts as evidence for these
  "objective": "To verify Ohm's law for a resistor $R$ …",
  "apparatus": ["Two 1.5 V dry cells in a holder", "…"],
  "method": ["Connect the cells, key, rheostat …", "…"],
  "setup": { "engine": "dc-circuit", "emf": 3.0, "internalResistance": 0.4, "arrangement": "single",
             "resistorChoices": [3.3, 3.9, 4.7, 5.6], "rheostat": { "min": 0, "max": 20, "step": 0.5, "start": 12 },
             "ammeter": { "max": 1.0, "step": 0.01 }, "voltmeter": { "max": 3.0, "step": 0.05 } },
  "prediction": { "prompt": "…", "options": [ /* a–d */ ], "correctOptionId": "c", "explanation": "…" },
  "table": { "columns": [ { "id": "current", "label": "$I$", "unit": "A", "decimals": 2 }, … ], "rows": { "min": 5, "max": 8 } },
  "graph": { "x": "current", "y": "pd", "title": "$V$ against $I$" },
  "analysis": [ { "id": "gradient", "label": "Gradient of your line", "unit": "V A⁻¹", "decimals": 2,
                  "hint": "Draw a large triangle …", "tolerance": { "percent": 8 } }, … ],
  "conclusion": [
    { "id": "c1", "kind": "mcq", "prompt": "…", "options": [ … ], "correctOptionId": "b", "explanation": "…" },
    { "id": "c2", "kind": "short", "prompt": "Why should the key be opened between readings?",
      "guide": ["…", "…", "…"], "modelAnswer": "…" }
  ],
  "practiceMatch": ["ammeter", "voltmeter", "rheostat"]
}
```

**Engines** (`lib/domain/labs/engines.ts`). Each fixes the table's column ids, which values it can check, the result it must ask for, and the graph it can draw:

| Engine | Columns (`*` = worked out by the student) | Analysis ids (result in bold) | Graph |
|---|---|---|---|
| `pendulum` | `length`, `time`, `period`*, `periodSquared`* | `gradient`, `intercept`, **`gravity`** | `periodSquared` against `length` |
| `dc-circuit` | `current`, `pd` | `gradient`, **`resistance`** | `pd` against `current` |
| `pendulum` with `bobs` | `mass`, `time`, `period`* | `meanPeriod`, **`gravity`** | `period` against `mass` |
| `titration` | `final`, `initial`, `titre`* | `meanTitre`, **`concentration`** | none (rows need `labels`: Rough, 1st, …) |
| `osmosis` | `concentration`, `initial`, `final`, `change`*, `percent`* | `percentRead`, **`isotonic`** | `percent` against `concentration` (a curve) |
| `optics` | `u`, `v`, `inverseU`*, `inverseV`*, `magnification`* | `intercept`, **`focalLength`** | `inverseV` against `inverseU` |
| `spring` | `mass`, `load`*, `reading`, `extension`* | `gradient`, **`springConstant`**, `elasticLimit` | `load` against `extension` |
| `spring` with `unload` | `mass`, `load`*, `reading`, `unloading`, `mean`*, `extension`* | as above, without `elasticLimit` | `load` against `extension` |
| `osmosis` with `stripLength` | the `osmosis` columns, `length`, `stretch`* | as `osmosis` | as `osmosis` |
| `metre-bridge` | `known`, `balance`, `rest`*, `ratio`* | `gradient`, **`resistance`** | `ratio` against `known` |
| `moments` | `mass`, `mark`, `distance`*, `inverseMass`* | `gradient`, **`objectMass`** | `distance` against `inverseMass` |
| `calorimetry` | `time`, `temperature` | `corrected`, `heatGained`, **`specificHeat`** | `temperature` against `time` |
| `reaction-rate` | `volume`, `water`, `concentration`*, `time`, `rate`* | `gradient`, **`unknown`** | `rate` against `concentration` |

The specs are in `lib/domain/labs/engine-specs.ts` and the setup of each engine in `lib/content/lab-setups.ts`. Copy `metre-bridge.json`, `principle-of-moments.json`, `method-of-mixtures.json` (physics) or `disappearing-cross.json` (chemistry) for the newest four. Notes: `dc-circuit` draws `arrangement` and the supply from `emf` (cells of 1.5 V up to four, otherwise a battery), so any supply whose readings stay on the meters may be used. `pendulum.bobs` (grams) keeps the thread at `length.start` and lets the student change the bob. `osmosis` needs one table row per solution, distilled water first, and a `readAt` between two solutions. `optics` takes `element: "lens" | "mirror"`; there is no added noise, because judging the sharp position is the measuring error. `spring` with a `limit` must ask for `elasticLimit`, and without one must not. `spring.unload` (never with a `limit`) has the pointer read again as the masses come off; the table then needs exactly one row per load. `osmosis.stripLength` (mm) has each strip measured on a rule as well as weighed.

**Adding columns to a practical already in use** needs a line in `lib/domain/labs/earlier.ts`, so an attempt a student has under way keeps the table it was begun with.

- The table must list exactly the engine's columns, each once; `label` is maths in `$…$`, `decimals` is how many places a reading is written to.
- `setup` holds the bench. Values the student must find (the resistor, the acid's concentration) are given as a choice or a range, and one is drawn per attempt from a seed, so two students, or two attempts, get different benches. `content:validate` checks the bench works: meters stay on scale at every rheostat setting, titres fit the burette with room to spare and are at least 10 cm³.
- **Tolerance** on an analysis value is `percent` or `absolute`. Gradient and intercept are checked against a line through the student's own points, the mean titre against their own concordant titres, the result against the accepted value. Set it to what a careful student with these instruments really achieves (the references use 3–8%).
- **Prediction**: four options, one right, an `explanation`. It is never marked; the outcome is shown once the readings are in.
- **Conclusion**: 2 to 6 questions. `mcq` as in a question file; `short` with a marking `guide` of 1 to 6 points (one mark each, ticked by the student as in WAEC/NECO theory) and a `modelAnswer`. Ask what a practical paper asks: precautions, sources of error, reading the graph, why the method works.
- `practiceMatch`: words that mark a WAEC/NECO bank question in the lab's subtopics as being about this experiment (for a "Try this experiment" link).
- Prose fields take maths in `$…$` and must render in KaTeX.
- What reaches the browser: `toPublicLab()` drops the prediction answer and explanation, the analysis tolerances, the guides, model answers, mcq keys and `practiceMatch`. The engine's model runs in the browser from the attempt's seed (as a real bench shows its behaviour), but every check and mark is made on the server.
- `content:validate` checks the schema, that the subject and subtopics exist and the subtopics are in the lab's subject, the engine's columns, analysis ids and graph, the bench (above), the file's folder and name, and KaTeX.

### Observation practicals (`"kind": "observation"`: salt analysis)

An observation practical has no table, graph or values: the student does tests on an unknown, writes a Test / Observation / Inference notebook, and names what is there. It keeps every common field above (brief, prediction, conclusion, `practiceMatch`) and leaves out `table`, `graph` and `analysis`. References: `content/labs/chemistry/salt-analysis.json`, `white-precipitates.json`, `carbonates-and-sulphites.json`, `alkali-metal-salts.json` (sodium and potassium salts, and the halides).

```jsonc
"kind": "observation",
"setup": {
  "engine": "salt-analysis",
  "bottle": "X",                                         // the letter on the jar
  "salts": ["copper-sulphate", "zinc-nitrate", …],       // 4 to 12 ids from ions.ts; the seed picks one
  "tests": ["water", "naoh", "ammonia", "acid", "barium", "silver", "iodide", "ring", "flame", "heat"],  // water first
  "barium": "chloride"                                   // "nitrate" when a lead salt is listed
}
```

- The chemistry is code, in `lib/domain/simulations/salt-analysis/`: `ions.ts` (ions, salts, solubility, heating), `reactions.ts` (what is seen at each step), `words.ts` (the phrases offered) and `key.ts` (what each observation proves; server only). A new salt or test goes there, with its row in the tests.
- Marks: observations and inferences 40% (a cell right first time earns 1, put right after a check ½), naming the positive ion, the negative ion and the formula 30% (two tries each, the second worth ½), conclusion 30%.
- The notebook is complete when every row is right and only one positive and one negative ion fit it, each shown by a test of its own.
- `content:validate` checks that the tests laid out can name every salt listed, that a lead salt is not used with barium chloride (lead chloride is a white precipitate too), a sulphite not with nitric acid, a bromide or iodide not with the brown ring test, that `flame` is there for a sodium or potassium salt (nothing else shows them), and that every salt has a heating result if `heat` is laid out.

---

## 8g. Real-world challenges (`content/challenges/<level>/<slug>.json`)

A real problem worked through in 3 to 8 stages that unlock in order: tiling a room, costing a trip, sizing a beam. Each stage is checked when submitted and then shows its worked solution; the student can open hints (they cost XP, never marks) and, at the end, explain their approach. One file per challenge, in `content/challenges/sec/` or `content/challenges/ug/`, named after the id's slug. Slugs are unique across both levels (the page is `/challenges/<slug>`). Schema: `lib/content/challenge-schema.ts`; units: `lib/domain/challenges/units.ts`. References: `content/challenges/sec/tiling-a-room.json` (numeric stages, rounding, ₦ thousands, a choice), `content/challenges/ug/results-management-system.json` (order, mcq, short, choice).

```jsonc
{
  "id": "sec.challenge.tiling-a-room",              // {sec|ug}.challenge.{slug}
  "level": "sec",
  "title": "Tiling a sitting room",                 // ≤ 70 characters
  "summary": "Work out how many cartons …",         // ≤ 170, on the card
  "classLevel": "SS1",                              // JSS1–SS3 or Year1–Year6: who it suits
  "minutes": 25,                                    // 10–90
  "scenario": {
    "setting": "Mrs Okafor in Enugu wants …",       // the story, 2–4 sentences, second or third person
    "facts": [
      { "id": "roomLength", "label": "Length of the room", "value": 5.4, "unit": "m" },
      { "id": "tilesPerCarton", "label": "Tiles in a carton", "value": 4, "unit": "count", "noun": "tiles" }
    ],
    "tables": [ { "title": "…", "columns": ["Appliance", "Power (W)"], "rows": [["Fan", 70]], "note": "…" } ],
    "image": { "src": "/challenges/tiling-floor-plan.svg", "alt": "…", "caption": "…" }   // optional, file in public/challenges/
  },
  "stages": [
    { "id": "s1", "kind": "numeric", "title": "Floor area", "prompt": "…", "hints": ["…"], "solution": "…",
      "conceptIds": ["sec.mathematics.mensuration.perimeter-and-area"],
      "answer": 22.68, "unit": "m2", "units": ["cm2", "m2"], "tolerance": { "percent": 0.5 } },
    { "id": "s3", "kind": "numeric", "answer": 17.325, "unit": "count", "noun": "cartons",
      "rounding": { "mode": "up", "step": 1, "why": "the shop sells whole cartons, so any part of a carton means buying one more." }, … },
    { "id": "s6", "kind": "choice", "prompt": "…", "pickReasons": 2,
      "options": [ { "id": "a", "text": "…", "score": 3, "feedback": "…" }, … ],
      "reasons": [ { "id": "r1", "text": "…", "supports": ["a"] }, … ], … }
  ],
  "explain": { /* exactly a Teach Me Back block, §8d */ }
}
```

**Stage kinds** (every stage has `id` s1, s2… in order, `title` ≤ 40, `prompt` ≤ 700, 1 to 3 `hints` from gentle to nearly-there, a worked `solution`, and 1 to 3 `conceptIds`: subtopics at the challenge's level, which get the evidence and the lesson links on the summary):

| Kind | Fields | Marking |
|---|---|---|
| `numeric` | `answer`, `unit`, optional `units` (what the picker offers; default: the unit's whole family), `tolerance` (`percent` or `absolute`, default 0.5%), `rounding`, `noun` (for `count`), `marks` (default 2) | Two tries: full marks first time, half the second. |
| `mcq` | `options` a–d (3 or 4), `correctOptionId`, `marks` (default 1) | One try. |
| `order` | `items` a, b, c… **written in the right order** (3 to 7; shuffled for the student), `marks` (default 2) | Marks for the longest run already in order. |
| `short` | `points` (kp1… each with `text` and 2–6 `accept` phrases, matched as in §8d), `modelAnswer`, `marks` (default: one per point) | Quick check; at least 6 words. |
| `choice` | `options` a–d each with `score` 0–3 and `feedback`; `reasons` r1… each with `supports` (the options it backs); `pickReasons` (1–3) | Option score + one mark per chosen reason that backs the chosen option. |

- **Units** (ids): length `mm cm m km`; area `mm2 cm2 m2`; volume `cm3 L m3`; money `NGN kNGN mNGN` (naira, ₦ thousand, ₦ million); power and energy `W kW Wh kWh`; `V`, `mA A`, `mAh Ah`; time `s min h day year`; mass `g kg t`; force `N kN`; moment `Nm kNm`; load `N/m kN/m`; stress `Pa kPa MPa`; section modulus `mm3-section cm3-section`; data `B KB MB GB` (decimal); `percent`; `count` (needs a `noun`). Any unit in the family is accepted and converted, so a student who answers in cm² is right; a power-of-ten slip (₦225 for ₦225,000) gets a note asking which unit they meant. Ask for another unit in `units` only when a student would sensibly use it.
- **Every numeric answer is recomputed** from the facts in `lib/content/challenges-content.test.ts`. Add a block for a new challenge: work each answer from `fact(c, "…")`, not from typed numbers.
- **Rounding**: `answer` is the exact value; `rounding.mode` is `up`, `down` or `nearest`, `step` what to round to (1, 100, 0.01), `why` finishes the sentence "Round up because …". `up` and `down` are strict (17 cartons is wrong and gets a note); `nearest` accepts anything that rounds to the expected value.
- **Choice stages are decisions, not quizzes**: at least two options score 3 (defensible either way), each with at least `pickReasons` reasons that back it; a weaker option scores 1–2, a careless one 0. Reasons that back nothing are welcome distractors. Quote numbers the student has worked out (and test them in the content test).
- **Money** is written ₦12,500. **Never use `$`** for money: it is the maths marker and must render in KaTeX. Prose fields take maths in `$…$`.
- Nigerian settings, names and prices that are believable today; say where prices are assumed. Never present a challenge as a real exam question.
- What reaches the browser: `toPublicChallenge()` drops every answer, tolerance, rounding, correct option, item order, short-answer point, option score, reason support and solution; hints arrive one at a time when opened. A settled stage's reveal comes from the server.
- `content:validate` checks the schema, the folder and file name, unique slugs, that concept subtopics exist at the challenge's level, the image file, units of one family, a sensible rounding step, a noun on counts, and KaTeX.

---

## 8h. Constructions (`content/constructions/<subject>/<slug>.json`)

A ruler-and-compasses task on the Board that checks itself. Schema: `lib/content/construction-schema.ts`; checks: `lib/content/construction-validate.ts`; copy `content/constructions/mathematics/perpendicular-bisector.json`. The id is `{subjectId}.construct.{slug}` and the file is named by the slug.

| Field | What it holds |
|---|---|
| `title`, `summary`, `order`, `minutes`, `examinedBy` | The card. `order` is teaching order, easiest first. |
| `subtopicId` | The one subtopic a finished task counts towards. `alsoOn` lists other subtopics whose topic pages should show it (3 at most). Put the junior ruler-and-compasses lesson there when JSS1 learns the construction: a junior student's finish counts towards that lesson instead. |
| `practiceMatch` | Optional phrases that mark a WAEC, NECO, JAMB or junior (NERDC) bank question in `subtopicId` or `alsoOn` as being about this construction ("Construct it yourself", under a marked answer and beside a theory question). Write whole phrases as plain words with no `$` ("construct an angle of 60°"); they match from the start of a word, in any case. If two tasks fit a question, neither is offered. **A wrong link is worse than none**: after changing a phrase, run `lib/content/constructions.test.ts`, read every question it newly matches, and only then add it to the list there. |
| `brief` | The task, worded as an exam would. Maths in `$…$`. |
| `start` | The starting drawing. Every object has `"given": true`. |
| `tools` | What the tray offers: `segment`, `ray`, `line`, `compass`, `circle`, and only where a task really allows them `mid`, `perp`, `parallel`. Points and crossings are always there. |
| `goal` | What the finished drawing must contain (below). |
| `steps` | 2 to 10 short steps, each with the ids from `solution` it adds (`adds`), drawn faintly when the student asks. |
| `solution` | One full, correct drawing: `start` unchanged, then everything the student could add, in order. |
| `why`, `examTip` | Why it works, told only after it passes; and what an examiner looks for. |

**Objects** are listed in the order they are made; each may only use ones before it. Units are cm, y points up.
`{ "id": "A", "k": "point", "x": 0, "y": 0, "label": "A" }`, `on` (`of`, `t`: a point on a line or circle), `meet` (`a`, `b`, `n`: 0 or 1, which crossing), `segment` / `ray` / `line` (`a`, `b`), `arc` (`c`, and `r`: `{ "len": 4 }` or `{ "from": "A", "to": "B" }`), `circle` (`c`, `p`), `mid`, `perp` / `parallel` (`p`, `l`).
For two circles, `n: 0` is the crossing on the left as you go from the first centre to the second. For a line and a circle, `n: 0` is the first one along the line.

**Goal.** A list of things to find among whatever the student drew, in order: `as` (a small-letter name later facts can use), `find` (`line`, `point` or `circle`), `what` (shown in the checklist), and `must`: facts with `rel`, `args` (names from `start` or earlier `as`), a `value` for `angle`, `arm`, `distance` and `divides`, and `missing`.

| `rel` | `args` | True when |
|---|---|---|
| `passes` | line or circle, point | it goes through the point |
| `halves` | line, A, B | it goes through the middle of AB |
| `perpendicular`, `parallel` | line, line | |
| `angle` + `value` | line, line | they meet at that angle (0 to 90) |
| `arm` + `value` | line, V, B | drawn out from V, it makes that angle with VB (0 to 180). Use it for an angle at a point: `angle` cannot tell 60 from 120 |
| `copies` | line, V, B, P, O, Q | drawn out from V, it makes the same angle with VB as OQ makes with OP |
| `apart` | line, line | they are two different lines |
| `divides` + `value` | point, A, B | it is that share of the way from A to B (`0.4` for 2 : 3) |
| `bisects` | line, P, V, Q | it runs along the inside bisector of angle PVQ |
| `distance` + `value` | A, B | they are that many cm apart |
| `joins` | line, A, B | the drawn line reaches both |
| `touches` | circle, line | it just touches |
| `inside` | circle, A, B, C | its centre is inside the triangle |

Each fact is measured on the drawing and again after every free point has been moved, so only what was constructed passes.
- **`missing` is what the student reads** when that fact is the one missing. Say what is right so far and what to look at. Never the answer.
- Put `passes` before `angle` or `bisects`, so the message about the right place comes first.
- `content:validate` runs the checker on `solution`, checks that only allowed tools are used and that the steps show every line and arc. `lib/content/constructions.test.ts` also checks that the same picture made of loose points does **not** pass.

## 9. Validate

```bash
cd app-web
npm run content:validate      # schema + references; must exit 0
npm run content:report        # coverage table and gap list
```

Common failures and fixes:

| Error | Fix |
|-------|-----|
| `Malformed subject id` | ID must match the grammar in §4 |
| `Prerequisite not found` | The referenced subtopic ID does not exist — fix or use `[]` |
| `Question references unknown objective` | `objectiveIds` must exist on that subtopic in `subject.json` |
| `check block references unknown question` | Write the questions file first, or fix the ID |
| `Duplicate question stem within subtopic` | Rewrite one of them |
| `mcq requires at least 3 options` | Add options |
| `Every question must explain why the answer is correct` | Write a real explanation |

---

## 10. Definition of done

Your subject is done when:

1. `subject.json` has the full topic and subtopic tree with correct IDs and ordering
2. Every subtopic in your tier target has a lesson and a questions file
3. `npm run content:validate` exits 0
4. `npm run content:report` shows your subject at or above its tier minimum
5. Content is factually correct and appropriate for the level

## 11. Report format

Finish with exactly this:

```
Subject: <name> (<id>)
Topics: N
Subtopics: N
Lessons: N
Questions: N
content:validate: PASS/FAIL
Known gaps: <explicit list, or "none" only if genuinely none>
```

## Written exam questions (`<subtopic>.papers.json`)

Questions with parts and marks, for exams that have no multiple choice. Used by IGCSE Mathematics; schema `lib/content/paper-question-schema.ts`. Copy one from `content/subjects/igcse-mathematics/topics/`.

- A question has shared text, a figure or a table, and one or more parts. Each part has a prompt, its marks and an answer.
- The marks in `working` add up to the part's marks: `M` for a method, `A` for accuracy that depends on it, `B` for a mark on its own.
- Answers are typed maths a program can mark, or a drawing or reason the student ticks against the working. Say in the prompt how accurate or in what form an answer must be. `content:validate` fails when a stored answer would not mark itself right.
- Say whether the question needs a calculator, is without one, or suits either.
- Write our own questions. Never copy or closely adapt a past paper.

# Skills implementation plan

Status: **draft for review** (20 December 2026). Nothing here is built yet.

This is the second plan, beside [feature-implementation-plan.md](feature-implementation-plan.md). It adds **Mindspark Skills**: named learning tools a student can use on a lesson, a highlighted passage, their own notes, a question, or their own progress. The five skills you found (`/handwritten`, `/make-sticky-notes`, `/visualiselearning`, `/questionpredictor`, `/socrates`) and every other skill proposed (72 in all) are accounted for in section 6, each with a decision, so none is lost.

Every principle in section 0 of the first plan applies here too: hosted first with offline kept, deterministic before AI, server-owned learning state, content as JSON, honest labels, no negative marking, premium design, Sonnet for bulk content, and care with children's data.

---

## Contents

1. [What a skill is](#1-what-a-skill-is)
2. [What already exists](#2-what-already-exists)
3. [Architecture](#3-architecture)
4. [The six renderers](#4-the-six-renderers)
5. [The five headline skills in detail](#5-the-five-headline-skills-in-detail)
6. [The full catalogue: all 72 skills](#6-the-full-catalogue-all-72-skills)
7. [Where students find skills](#7-where-students-find-skills)
8. [Waves and how they fit the first plan](#8-waves-and-how-they-fit-the-first-plan)
9. [Testing, design and content work](#9-testing-design-and-content-work)
10. [Open questions, with recommendations](#10-open-questions-with-recommendations)

---

## 1. What a skill is

A skill is three things:

1. **What it reads** (its input): a subtopic's lesson, a highlighted passage, a Study Lab material, a question, a block of the student's own text, or the student's own records (mastery, mistakes, syllabus, time left).
2. **How it works** (its engine), one of:
   - **deterministic**: code only, no model. Works everywhere, offline included.
   - **prepared**: written ahead for each subtopic by Sonnet subagents, reviewed, and stored as content. Works offline and costs nothing per student.
   - **live**: written on request by a model through the structured AI helper (first plan, 2.4), validated and labelled as AI-written.
   - **hybrid**: prepared or deterministic where possible, live for the student's own material.
3. **How it is shown** (its renderer): one of six shared views (section 4). The model never draws; it returns structured data that our components render, so text stays sharp, maths is correct (KaTeX), output is printable, searchable and editable, and nothing depends on image generation.

The one rule that matters most for quality and cost: **skills on our own lessons are prepared once and reused; skills on the student's own material are generated live.** A thousand students asking for sticky notes on photosynthesis read the same reviewed set; the model is only called for things that are truly the student's own.

---

## 2. What already exists

None of these is called a "skill" in the app, which is why they are easy to miss. Each already does part of what a proposed skill does, and becomes that skill's engine or a direct shortcut into it.

| Existing feature | Where | Skills it already covers, in part |
|---|---|---|
| Tutor modes: **Explain**, **Hint** (one step at a time, never the answer), **Check my work** (finds the first wrong step) | `/tutor`, lesson tutor panel, question help; `features/tutor/components/tutor-mode-switch.tsx`, `lib/domain/tutor/prompt.ts` | `/socrates`, `/hint`, `/checkwork` |
| **Revision cards**: one-screen printable summary of a topic, every point citing its subtopic | `/revise/[subject]/[topic]` (six UTME subjects) | `/cheatsheet`, `/keypoints`, `/summary` (for a topic) |
| **Study Lab** (university): explain a document, write MCQs from it, ask about it, or create a guide from a typed topic | `/study-lab` | `/summary`, `/lecture`, quiz-from-document skills |
| **Mistakes notebook**: wrong answers return on spaced days until right twice | `/mistakes` | `/commonmistakes` (for the student's own), spaced flashcards |
| **Study planner**: a weekly plan from goals, mastery and exam dates | `/planner` | `/emergencyrevision`, `/lastminute`, `/quickrevision` |
| **UTME prep**: diagnostic, daily set ranked by marks per hour, timed mocks, score range, topic weights from past-paper frequency | `/utme` | `/spotweakness`, `/mockexam`, `/speedtest`, `/questionpredictor` (its data) |
| **WAEC/NECO theory**: answer, then see the marking guide and model answer; online AI can pre-tick guide points as a suggestion | `/ssce/[subject]/theory` | `/examiner`, `/markscheme` |
| **Question explanations and distractor rationales** shown after answering | practice and quizzes | `/why` (for a question), `/examtrap` (its data) |
| **Read-aloud** of lessons | lesson pages | not a proposed skill, but a renderer option for conversations |

Screenshots of these are in [screenshots/existing-skills/](screenshots/existing-skills/): the tutor's three modes, a revision card, the mistakes notebook, the study planner, the UTME dashboard and daily set, a WAEC/NECO theory question, and the Study Lab.

---

## 3. Architecture

### 3.1 Skill registry

Skill definitions are behaviour, not educational content, so they live in code, in one registry, with one file per skill under `lib/domain/skills/catalogue/`. Prompts live beside them, versioned like the tutor's `PROMPT_VERSION`.

```ts
// lib/domain/skills/types.ts
type SkillInputKind = "subtopic" | "selection" | "material" | "question" | "own-text" | "records";
type SkillEngine = "deterministic" | "prepared" | "live" | "hybrid";
type RendererKind = "notes" | "cards" | "diagram" | "dialogue" | "quiz" | "session" | "forecast";
type Offline = "full" | "prepared-only" | "degraded" | "online-only";

interface SkillDefinition {
  id: string;                    // "sticky-notes"
  command: string;               // "/make-sticky-notes"
  aliases: string[];             // ["/sticky", "/notes"]
  name: string;                  // "Sticky notes"
  summary: string;               // one line for the library
  icon: string;                  // Phosphor icon name
  category: "understand" | "visual" | "revise" | "exam" | "maths-science" | "university";
  levels: Array<"jss" | "sss" | "ug">;
  inputs: SkillInputKind[];
  engine: SkillEngine;
  renderer: RendererKind;
  variant?: string;              // renderer style, e.g. "handwritten", "cornell"
  offline: Offline;
  promptVersion?: string;
  affectsMastery: boolean;       // true only for quiz skills drawing on reviewed bank questions
  wave: 1 | 2 | 3 | 4;
}
```

A guard test checks every definition: unique ids, commands and aliases; renderer exists; `affectsMastery` only with the `quiz` renderer and the deterministic engine; every `prepared` skill has a content schema.

### 3.2 Context builder

`lib/server/skills/context.ts` turns an input into the text and ids a skill works on, with the same limits everywhere:

- **subtopic**: the lesson's blocks (with block ids), objectives, summary points, linked figures, and (for prepared lookups) the subtopic id.
- **selection**: the highlighted text plus the ids of the blocks it came from, so outputs can cite them.
- **material**: the most relevant sections of a Study Lab material (reusing `lib/domain/materials/chat.ts` ranking).
- **question**: the public question, and after the student has answered, its explanation and rationales (never before; `toPublicQuestion` rules hold).
- **own-text**: what the student typed, fenced as data.
- **records**: mastery, notebook, planner settings, syllabus weights, exam dates. Never sent to an online model in raw form; only the summary the skill needs.

### 3.3 Execution

`lib/server/skills/run.ts`:

1. Check access (level, account, online availability) and the student's daily AI allowance (first plan, 11.5).
2. **Prepared first**: if the input is a subtopic and a reviewed prepared output exists, return it. No model call.
3. **Shared cache** (hosted): for inputs that are not personal (a lesson or a selection of a lesson), look up `skill + inputHash + level + promptVersion`. A cached live result is reused for every student and stays labelled AI-written until a person reviews it, after which it can be promoted to prepared content.
4. **Deterministic** engines run in code.
5. **Live** engines call `runStructuredTask` with the renderer's Zod schema. Then:
   - **Grounding**: every item that claims to come from the source carries a `sourceRef` (a block id, or a quote that must appear in the source text). Ungrounded items are dropped, as the Study Lab already does.
   - **Maths**: every LaTeX string is rendered on the server with KaTeX; a string that fails is shown as plain text or dropped.
   - **Safety**: skill instructions cannot be changed by the input; story, "what if" and roleplay skills carry age-band rules.
6. Stream progress for long runs (newline-delimited JSON events, as the Study Lab generate route does).

### 3.4 The student's skills library

Every skill output can be **saved**, **favourited**, **printed** and **reopened**. Saved items live in a per-profile store (`lib/server/skills/library-store.ts`, a database table once hosted), keyed by skill, input and date. Saving a prepared output stores only a reference, not a copy. A cap (for example 200 items) with oldest-first clean-up of unfavourited items. Shown at `/skills/library` and on each lesson ("Your saved notes for this lesson").

### 3.5 Mastery

Skills that only present or explain (notes, cards, diagrams, dialogues) never change mastery, XP or the notebook. Quiz skills that draw **only on reviewed bank questions** record answers through the normal choke points, so mastery stays trustworthy. AI-generated quiz items are practice only and record nothing, as in the Study Lab.

### 3.6 Offline behaviour

| Engine | Hosted, online | Offline in the browser | School hub | Desktop |
|---|---|---|---|---|
| Deterministic | Yes | Yes | Yes | Yes |
| Prepared | Yes | Yes, for saved-for-offline subjects | Yes | Yes |
| Live | Online model | Not available; says so and offers the prepared version if there is one | Online through the hub, local model as fallback | Local model, online with a key |

The local model is used only where it is good enough: short dialogues (Socrates, analogy) and simple structured outputs. Skills whose live quality depends on a strong model (mind maps from a long document, predictor narratives, deep dives) are marked `online-only` for live use and fall back to prepared outputs.

### 3.7 Cost

Prepared outputs and the shared cache carry most traffic. Live calls count against the daily allowance, with the heavier skills costing more of it. The operator sees spending per skill.

---

## 4. The six renderers

Six views cover almost every skill (plus a small forecast view for the predictor). Each is a set of components in `features/skills/renderers/`, a Zod schema in `lib/domain/skills/outputs/`, print styles in `src/skills.css`, and a text-only fallback for screen readers.

### 4.1 Notes sheet (`notes`)

Variants: **handwritten**, **cheat sheet**, **Cornell**, **clean notes**, **poster** (infographic layout), **lecture**.

```ts
interface NotesSheet {
  title: string;
  sections: Array<{
    heading: string;
    items: Array<
      | { kind: "point"; text: string; emphasis?: "highlight" | "underline" | "circle"; sourceRef?: string }
      | { kind: "math"; latex: string; note?: string; sourceRef?: string }
      | { kind: "definition"; term: string; meaning: string; sourceRef?: string }
      | { kind: "figure"; figureId: string; caption: string }      // our own figures only
      | { kind: "arrow-note"; text: string }                        // margin annotation
    >;
  }>;
  cues?: Array<{ question: string; sectionIndex: number }>;         // Cornell left column
  summary?: string;                                                 // Cornell bottom
}
```

- Handwritten style: a self-hosted handwriting font under the SIL Open Font Licence (candidates: Kalam, Caveat, Patrick Hand; pick one that stays legible at small sizes), ruled or squared paper texture drawn in CSS, highlighter and underline marks drawn in SVG, slight rotation on margin notes. Maths stays KaTeX, styled to sit with the handwriting (a true handwritten maths font does not exist in a reliable form).
- **Dyslexia mode switches the handwriting font to the dyslexia font**, and high contrast removes paper texture. Ink and highlighter colours are role tokens with light and dark values.
- Prints to A4 with the same column-splitting approach as revision cards.

### 4.2 Card grid (`cards`)

Variants: **sticky notes**, **flashcards** (flip), **mnemonics**, **formula cards**, **key points**.

```ts
interface CardSet {
  title: string;
  cards: Array<{
    id: string;
    front: string;           // markdown with $...$ maths
    back?: string;           // flashcards and mnemonics
    tag?: "definition" | "formula" | "fact" | "tip" | "warning" | "mnemonic";
    colour?: 1 | 2 | 3 | 4 | 5 | 6;  // maps to --note-1..6 tokens
    sourceRef?: string;
  }>;
}
```

- Sticky notes: a loose, slightly rotated grid (reduced motion and high contrast flatten it), at most about 12 notes per subtopic, each under 25 words.
- Flashcards: flip, keyboard and swipe, and **"Add to my review"**, which schedules the card on the same spacing as the mistakes notebook (a separate `cards` queue on the profile, ids only).

### 4.3 Diagram (`diagram`)

Variants: **mind map**, **flowchart**, **cycle**, **timeline**, **comparison table**, **concept web**, **labelled figure**.

```ts
type Diagram =
  | { kind: "mindmap"; root: string; branches: Array<{ label: string; children: Array<{ label: string; sourceRef?: string }> }> }
  | { kind: "flowchart"; nodes: Array<{ id: string; label: string; shape: "step" | "decision" | "start" | "end" }>; edges: Array<{ from: string; to: string; label?: string }> }
  | { kind: "cycle"; stages: Array<{ label: string; detail?: string }> }
  | { kind: "timeline"; events: Array<{ when: string; label: string; detail?: string; sourceRef: string }> }
  | { kind: "compare"; columns: string[]; rows: Array<{ aspect: string; cells: string[] }> }
  | { kind: "labelled"; figureId: string; labels: Array<{ x: number; y: number; text: string }> };
```

- All layout is ours, in SVG: a radial tree for mind maps, layered layout for flowcharts (shared with the knowledge graph, first plan 4.1), a ring for cycles, a vertical line for timelines.
- Every diagram has an outline view (the same data as an indented list) for small screens and screen readers.
- **Step-through** ("play"): flowcharts, cycles and timelines can reveal one node at a time. This is the honest first version of `/animate`.
- Expandable mind map nodes; size caps (for example 7 branches, 5 children) keep maps readable.
- Labelled figures use our own figures with label positions stored in content, so labels are always on the right part.

### 4.4 Dialogue (`dialogue`)

A conversation with a **persona and rules** layered on the existing tutor (same provider chain, streaming, scope check and fallback). Variants: **Socrates**, **analogy**, **Naija mode**, **story**, **what if**, **debate**, **confuse me**, **simplify**, **why**, **devil's advocate**.

- Each variant adds a short rule block to the tutor's system prompt and, where needed, a structured first turn (for example Confuse me's wrong explanation comes from the misconception catalogue, not the model).
- Offline with no model: deterministic openers exist for Socrates (guiding questions built from objectives) and Confuse me (catalogue); other variants say they need the tutor.

### 4.5 Quick quiz (`quiz`)

Variants: **fill the gap**, **blurting**, **exam traps**, **reverse question**, **challenge ladder**, **boss battle**, **spot the weakness**.

- Built from reviewed bank questions, lesson text and rationales wherever possible (deterministic), so they can count toward mastery.
- Fill the gap: blanks chosen from definition and summary sentences in the lesson (key terms from the subtopic's glossary or bold text), checked by exact or near match.
- Blurting: the student writes everything they remember; the teach-back matcher (first plan 3.3) shows covered and missing key points.
- Exam traps: a question the student has answered is shown again with one wrong option highlighted: "Why is this one tempting?" Then the rationale.
- Challenge ladder and boss battle: difficulty 1, 2, 3, then a mixed final round across the topic's subtopics. No negative marking; the boss has "health" equal to the questions left.

### 4.6 Study session (`session`)

A timed sequence of other skills and question sets, with a timer, breaks and a summary. Used by **emergency revision**, **last minute**, **quick revision**.

```ts
interface StudySession {
  title: string;
  minutes: number;
  blocks: Array<{
    minutes: number;
    kind: "diagnostic" | "practice" | "notebook" | "skill" | "break" | "recall";
    label: string;
    reason: string;                 // why this block, in plain words
    ref?: { skillId?: string; subtopicIds?: string[]; questionIds?: string[] };
  }>;
}
```

Built deterministically from mastery, the notebook, syllabus weights (UTME and SSCE lines) and the time available. The student can drop or reorder blocks.

### 4.7 Forecast (`forecast`), for the question predictor only

A ranked list of syllabus lines with frequency, the student's accuracy, and "what questions on this usually look like", each linking to practice (section 5.4).

---

## 5. The five headline skills in detail

### 5.1 `/handwritten`: handwritten notes

- **Levels**: all. **Inputs**: subtopic, selection, material. **Renderer**: notes sheet, handwritten variant. **Engine**: hybrid.
- **Prepared**: one handwritten sheet per subtopic, written by Sonnet subagents from the lesson only, each point citing its block. Pilot: SS Mathematics, then the other UTME subjects, then JSS as JSS lessons are written, then university courses.
- **Live**: for a selection or a Study Lab material, online first; the local model for short selections only (under about 1,500 characters).
- **Experience**: a paper sheet that looks like a top student's notes: headings, highlighted key terms, boxed formulas, margin arrows ("examiners love this"), a small figure where the lesson has one. Toggles: paper style (ruled, squared, plain), ink colour, and "clean font". Save, print, add to library.
- **Done when**: a student can open handwritten notes for any SS Mathematics subtopic offline, print them on one or two A4 pages, and read them in dyslexia mode.
- **Size**: renderer M (5 to 6 days); content per subject.

### 5.2 `/make-sticky-notes`: sticky notes

- **Levels**: all. **Inputs**: subtopic, selection, material, own text. **Renderer**: cards, sticky variant. **Engine**: hybrid.
- **Prepared**: 6 to 12 notes per subtopic (definitions, formulas, facts, one "watch out" from the misconception catalogue where there is one).
- **Live**: any selection or material; the local model handles this one well because each note is short.
- **Experience**: a board of coloured notes; drag to rearrange (saved), tap to enlarge, "Add to my review" turns any note into a flashcard. Print as a cut-out sheet.
- **Done when**: notes exist for every SS Mathematics subtopic, and live notes from a highlighted passage arrive in under about 10 seconds online.
- **Size**: S to M (4 days); content per subject.

### 5.3 `/visualiselearning`: visualise this

- **Levels**: all. **Inputs**: subtopic, selection, material. **Renderer**: diagram (picks the variant). **Engine**: hybrid.
- How it chooses: the skill first classifies the input (a process gives a flowchart, a repeating process a cycle, events in order a timeline, two or more things side by side a comparison, a topic overview a mind map, a structure with parts a labelled figure if we have one). Classification is a small structured call, or a prepared tag per subtopic.
- **Prepared**: one visual per subtopic where a visual genuinely helps (the pilot marks which subtopics; not every subtopic needs one).
- **Live**: online first; offline falls back to the prepared visual or the mind map of the lesson's headings (deterministic).
- **Not in the first version**: generated illustrations and animations. The step-through mode covers processes; real animations wait for the labs and simulation work (first plan 4.4) and for wave 4.
- **Done when**: the six diagram kinds render well on a phone and in print, and every SS Biology process subtopic (pilot subject for this skill: processes suit it) has a reviewed visual.
- **Size**: renderer L (9 to 12 days, the largest piece of this plan).

### 5.4 `/questionpredictor`: what's likely to come up

- **Levels**: SS2 and SS3 (UTME, WAEC/NECO); university for courses that have past-question data later. **Inputs**: records, subject. **Renderer**: forecast. **Engine**: deterministic, with optional live wording.
- **What it can honestly say**: which syllabus lines appear most often in past papers (`pastPaperCount` in the UTME syllabus files; the SSCE syllabus has the same shape), which of those the student is weakest at, and what questions on each line usually look like (styles drawn from real past questions in the bank, which carry `year`).
- **What it never says**: that any question *will* appear. The page title is "Likely topics", the copy says "based on how often topics appeared in past papers", and any generated practice is labelled exam-style.
- **Experience**: a ranked list: line, how often it has appeared (a small bar), your accuracy, "marks at stake" (frequency times your gap), and two buttons: *See past questions on this* and *Practise 10*. A "Top 10 for you" summary first.
- **Done when**: for each UTME subject, the forecast matches the syllabus weights, uses the student's real accuracy, and links to practice that records normally.
- **Size**: M (5 days). It reuses `lib/domain/utme/prediction.ts` and `plan.ts` logic.

### 5.5 `/socrates`: learn by being asked

- **Levels**: all. **Inputs**: subtopic, question, own text. **Renderer**: dialogue. **Engine**: live with a deterministic opener.
- Builds on the existing **Hint** and **Check my work** modes. Socrates adds: a goal (the objective being taught), a plan of 3 to 6 guiding questions derived from the objectives, and a rule that the tutor never states the answer, only asks, affirms and redirects. When the student reaches the idea, the tutor names it and links the lesson block.
- **Offline**: the guiding-question plan is deterministic (built from objectives and lesson check questions), so a student with no model still gets the sequence of questions; free-text replies are then checked with the teach-back matcher.
- **Done when**: Socrates is a tutor mode and a skill, works offline from objectives, and never gives the answer in tests of tricky prompts ("just tell me").
- **Size**: S (3 to 4 days).

---

## 6. The full catalogue: all 72 skills

Decision key:
- **New**: built as its own skill.
- **Variant**: the same renderer and engine as another skill, with a different style or rule block.
- **Existing**: a shortcut into a feature that already exists (section 2), improved where noted.
- **Plan 1 §**: a shortcut into a feature in the first plan.
- **Deferred**: kept, with the reason and the wave.

Offline: F full, P prepared only, D degraded, O online only (for live use).

### 6.1 Your five

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/handwritten` | New (5.1) | notes: handwritten | hybrid | P | all | 1 |
| `/make-sticky-notes` | New (5.2) | cards: sticky | hybrid | P | all | 1 |
| `/visualiselearning` | New (5.3) | diagram (chooses) | hybrid | P | all | 1 |
| `/questionpredictor` | New (5.4) | forecast | deterministic | F | SS2, SS3 | 1 |
| `/socrates` | New on existing tutor modes (5.5) | dialogue | live + deterministic opener | D | all | 1 |

### 6.2 Understanding

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/simplify` | New: rewrites at a chosen reading level | notes: clean | live | O | all | 2 |
| `/eli5` | Variant of `/simplify` at the simplest level, labelled "Explain it simply" (teenagers find "like I'm five" patronising) | notes: clean | live | O | all | 2 |
| `/analogy` | New | dialogue | prepared (one per subtopic) + live | P | all | 1 |
| `/realworld` | New: uses in daily life and careers | cards | prepared | P | all | 2 |
| `/deepdive` | New, labelled as beyond the syllabus | notes: clean | live | O | SS, ug | 3 |
| `/firstprinciples` | Variant of `/why` that builds from basics | dialogue | live | O | SS, ug | 3 |
| `/compare` | New | diagram: compare | hybrid | P | all | 2 |
| `/storymode` | New, age-band rules | dialogue: story | live (prepared for pilot topics) | P | JSS, SS | 2 |
| `/teachback` | Plan 1 §3.3 | quiz: blurting style | hybrid | D | all | with plan 1 |
| `/why` | New: why a rule, formula or answer works; for a question, after answering | dialogue | prepared for formulas + live | P | all | 2 |

### 6.3 Visual

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/mindmap` | New | diagram: mindmap | hybrid; deterministic from lesson headings offline | F | all | 1 |
| `/infographic` | Variant of notes: poster layout | notes: poster | hybrid | P | all | 3 |
| `/flowchart` | New | diagram: flowchart | hybrid | P | all | 1 (inside visualise), 2 as its own command |
| `/timeline` | New | diagram: timeline | prepared (history and science discovery topics) | P | all | 2 |
| `/diagram` | New: labelled figures from our own figures | diagram: labelled | prepared | F | all | 3 |
| `/comic` | Deferred: needs drawn characters or image generation at a quality we can stand behind | — | — | — | JSS, SS | 4 |
| `/whiteboard` | Plan 1 §4.2 worked examples and §4.3 maths workspace | — | deterministic | F | all | with plan 1 |
| `/animate` | Partly now as step-through on diagrams; real animations deferred | diagram: play | deterministic | F | all | 2 (step-through), 4 |
| `/simulate` | Plan 1 §4.4 virtual lab | — | deterministic | F | all | with plan 1 |
| `/conceptmap` | Plan 1 §4.1 knowledge graph | — | deterministic | F | all | with plan 1 |

### 6.4 Revision and memory

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/cheatsheet` | Existing revision cards for a topic; new notes variant for a subtopic, selection or material | notes: cheat sheet | prepared + live | P | all | 1 |
| `/flashcards` | New, with "add to my review" spacing | cards: flashcards | prepared + live | P | all | 2 |
| `/mnemonics` | New | cards: mnemonic | prepared + live | P | all | 1 |
| `/formulas` | New: formulas from lesson maths blocks, with meaning, units and an example | cards: formula | deterministic extraction + prepared meanings | F | SS, ug | 2 |
| `/keypoints` | Variant of sticky notes, from lesson summary blocks (deterministic for lessons) | cards: key points | deterministic + live | F | all | 2 |
| `/cornellnotes` | Variant of notes | notes: Cornell | hybrid | P | SS, ug | 2 |
| `/fillthegap` | New | quiz: fill the gap | deterministic from lesson text | F | all | 2 |
| `/blurting` | New, using the teach-back matcher | quiz: blurting | deterministic + live feedback | D | all | 2 |
| `/quickrevision` | New: a 5-minute session | session | deterministic | F | all | 2 |
| `/summary` | Existing (lesson summary blocks, Study Lab explain); new for a selection | notes: clean | deterministic + live | D | all | 2 |

### 6.5 Examination

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/examiner` | Existing theory marking, extended to any theory or short answer with a marking guide | quiz | deterministic + AI suggestion | D | SS, ug | 1 |
| `/mockexam` | Existing UTME and WAEC/NECO mocks; a custom topic test for other subjects | — | deterministic | online for timed papers | all | 3 |
| `/markscheme` | New view on existing marking guides: how marks are given, step by step | notes | prepared from guides | F | SS, ug | 2 |
| `/commonmistakes` | New: from distractor rationales and the misconception catalogue | cards: warning | deterministic | F | all | 2 |
| `/challenge` | New | quiz: ladder | deterministic | F | all | 2 |
| `/spotweakness` | Existing UTME diagnostic; new short diagnostic for any subject | quiz | deterministic | F | all | 2 |
| `/reversequestion` | New: here is an answer, write the question | quiz | live marking | O | SS, ug | 3 |
| `/speedtest` | Plan 1 §3.5 timed drill | quiz | deterministic | online for timing | all | with plan 1 |
| `/examtrap` | New: why a wrong option is tempting, from rationales | quiz: traps | deterministic | F | SS, ug | 2 |
| `/lastminute` | Alias of `/emergencyrevision` | session | deterministic | F | all | 1 |

### 6.6 Mathematics and science

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/stepbystep` | Plan 1 §4.2 worked examples; live for the student's own problem | notes / walkthrough | prepared + live | P | all | with plan 1, live in 3 |
| `/derive` | New: derivations of key formulas | walkthrough | prepared | F | SS, ug | 3 |
| `/graph` | New: plot a function or data, with Compute Engine | diagram: graph | deterministic | F | SS, ug | 3 |
| `/checkwork` | Existing "Check my work" tutor mode; plan 1 §4.3 for line-by-line checking | dialogue | live + deterministic checker | D | all | 1 (alias), 3 |
| `/anotherway` | New: a second method for a worked example or question | walkthrough | prepared + live | P | SS, ug | 3 |
| `/hint` | Existing Hint mode, made progressive (three levels, each stronger) | dialogue | live + deterministic | D | all | 1 |
| `/experiment` | Plan 1 §4.4 | — | deterministic | F | all | with plan 1 |
| `/estimate` | New: is this answer reasonable? | dialogue | prepared + live | P | SS, ug | 3 |
| `/units` | New: units and dimensional analysis | dialogue + cards | prepared + deterministic checker | F | SS, ug | 3 |
| `/proof` | New, university maths | walkthrough | prepared + live | P | ug | 3 |

### 6.7 University and research

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/viva` | Plan 1 §5.2 | — | live | O | ug (SS version in plan 1) | with plan 1 |
| `/researchassistant` | New: research questions, scope and a plan, from the student's own topic and uploads | notes | live | O | ug | 4 |
| `/literaturereview` | New: compares only uploaded papers; every claim quotes one | notes | live, grounded | O | ug | 4 |
| `/debate` | New | dialogue | live | O | SS, ug | 3 |
| `/casestudy` | New, labelled as a made-up scenario | notes | live | O | ug | 4 |
| `/lecture` | Existing Study Lab topic guide; new lecture layout | notes: lecture | live | O | ug | 3 |
| `/seminar` | Plan 1 §5.2 presentation practice | — | live | O | ug | with plan 1 |
| `/citation` | New and deterministic: formats details the student enters (APA, Harvard, IEEE, MLA); never invents a source | notes | deterministic | F | ug | 3 |
| `/pseudocode` | New | notes | live | O | ug, SS computer studies | 3 |
| `/codetrace` | New: line-by-line trace. Python traced for real through the existing sandbox where it is installed; otherwise AI-explained and labelled | diagram: table | deterministic or live | D | ug | 4 |

### 6.8 Mindspark originals

| Skill | Decision | Renderer | Engine | Offline | Levels | Wave |
|---|---|---|---|:-:|---|:-:|
| `/naijamode` | New: Nigerian examples in English first; Pidgin in wave 2 after review; Hausa, Yoruba and Igbo only after native-speaker review | dialogue | prepared examples + live | P | all | 1 |
| `/confuseme` | New: a plausible wrong explanation from the misconception catalogue; the student finds the flaw | dialogue | deterministic + live follow-up | F | all | 1 (Mathematics, with the catalogue pilot) |
| `/whatif` | New, labelled as imagined, grounded in the lesson's concepts | dialogue | live | O | SS, ug | 3 |
| `/timemachine` | Deferred as live; prepared and reviewed history of a concept for chosen topics, because made-up history is a real risk | notes | prepared | P | SS, ug | 4 |
| `/connectthedots` | Plan 1 §4.1 cross-subject links, plus a prepared "where else this is used" | diagram: concept web | deterministic + prepared | F | all | with plan 1 |
| `/bossbattle` | New: game framing on the challenge ladder | quiz: boss | deterministic | F | JSS, SS | 2 |
| `/emergencyrevision` | New, built on the planner | session | deterministic | F | all | 1 |

### 6.9 Later: teacher Skill Builder

Teachers create their own skills by choosing an input, a renderer and an instruction, and share them with a class. Waits for classroom mode and school accounts (first plan, section 11), with review controls: a teacher's skill runs inside the same rules (grounding, safety, age band) and cannot remove them.

**Count**: 5 + 10 + 10 + 10 + 10 + 10 + 10 + 7 = 72 skills, each with a decision above. Shortcuts into first-plan features are built with those features; deferred ones (comic, real animations, live time machine) keep their place in wave 4.

---

## 7. Where students find skills

Students should never need to remember commands.

1. **Skills library** (`/skills`): a searchable grid by category with a live preview of each renderer, filtered to the student's level. Phosphor icons, not emoji. Each card says what it needs (a lesson, your notes) and whether it works offline.
2. **Lesson toolbar**: a *Study tools* button on every lesson opens the skills that apply to a lesson, with prepared ones marked "ready".
3. **Selection menu**: highlighting text in a lesson or a Study Lab material shows a small menu: Simplify, Visualise, Sticky notes, Analogy, Ask Socrates, Quiz me. On phones, text selection is awkward, so a selection shows a bottom bar with the same actions, and each lesson block also has a small "…" button for the same menu without selecting.
4. **Tutor slash palette**: typing `/` in the tutor opens an autocomplete of skills, with aliases (`/sticky`, `/visualise`, `/predict`).
5. **After answering a question**: Why?, Common mistakes, Exam trap, Another way.
6. **Home and exam pages**: Emergency revision and Likely topics appear where they are relevant (for example, near an exam date set in the planner).
7. **Saved library** (`/skills/library`): everything saved, by subject, printable.

---

## 8. Waves and how they fit the first plan

The first plan's stage 1 (hosting groundwork, January 2027) comes first and is not displaced. Skills reuse its pieces: the structured AI helper, the evidence log and the daily AI allowance.

| Wave | Contents | When (first plan stage) | Size |
|---|---|---|---|
| **0. Skills platform** | Registry, context builder, execution with prepared lookup and shared cache, library store, `/skills` page, lesson toolbar, tutor slash palette, selection menu | Stage 2 (February), beside misconception detection | L (10 to 12 days) |
| **1. First skills (14)** | handwritten, sticky notes, visualise (mind map, flowchart, cycle), question predictor, Socrates, progressive hint, check work (alias), cheat sheet, mnemonics, analogy, Naija mode (English), confuse me (Mathematics), emergency revision and last minute, examiner | Stage 2 to 3 (February to March) | renderers: notes M, cards M, diagram L, dialogue S, session M, forecast M; each skill S |
| **2. Revision, exam and visual depth** | simplify and explain-simply, real world, compare, story mode, why, flowchart and timeline as commands, step-through, flashcards with review, formulas, key points, Cornell, fill the gap, blurting, quick revision, summary, mark scheme, common mistakes, challenge, spot weakness, exam traps, boss battle, Naija mode in Pidgin | Stage 3 to 4 | mostly S each; quiz renderer M |
| **3. Maths, science and university** | deep dive, first principles, infographic, labelled diagrams, custom mock tests, reverse question, derive, graph, another way, estimate, units, proof, debate, lecture, citation, pseudocode, what if, live step-by-step | Stage 4 | S to M each |
| **4. Riskier and creative** | comic, real animations, time machine, research assistant, literature review, case study, code trace, teacher Skill Builder | Stage 5, with classroom mode | M to L each |

**Content pilots before scaling**: every prepared skill starts with one subject (SS Mathematics for notes, cards, mnemonics, analogies and Naija examples; SS Biology for visuals), is used by real students for two to three weeks, and is extended subject by subject only if it is used and holds up in review. JSS gets prepared skill content as part of writing JSS lessons.

---

## 9. Testing, design and content work

**Tests.**
- Registry guard test (3.1).
- Each renderer: schema round trip, the outline or text fallback, print snapshot, and dark mode, high contrast and dyslexia checks in Playwright with axe.
- Grounding: items without a valid `sourceRef` are dropped; quotes must appear in the source.
- KaTeX: invalid maths never reaches the page.
- Execution order: prepared beats cache beats live; personal inputs never enter the shared cache.
- Mastery: only bank-question quiz skills record answers, through the normal choke points.
- Predictor: rankings match syllabus weights and accuracy on fixed fixtures; copy never says "will appear".
- Socrates and hint: a set of "just tell me the answer" prompts never yields the answer.
- All AI paths with a fake provider.

**Design.** One design brief for the six renderers together, so notes, cards and diagrams feel like one family: the notebook and sticky-note looks are the one place where a softer, paper-like texture is right, and they must still use role tokens (new `--note-*`, `--ink-*` and `--highlighter-*` tokens with light, dark and high-contrast values in `src/tokens.css`). Checked at phone width and in print.

**Content.** New prepared-content kinds get schemas under `lib/content/`, files under each topic (`topics/<topic>/skills/<subtopic>.<skill>.json`), `content:validate` checks (source refs, KaTeX, figure ids, size caps), coverage in `content:report`, and a section in `docs/content-authoring-guide.md`. Written by Sonnet subagents, reviewed by `content-reviewer`, spot-checked by a person.

**Documentation.** A "Skills" section in `CLAUDE.md` when wave 0 ships, and `docs/skills-design.md` for renderer and prompt decisions.

---

## 10. Open questions, with recommendations

1. **Command names.** *Recommendation:* keep your five as the main commands (`/handwritten`, `/make-sticky-notes`, `/visualiselearning`, `/questionpredictor`, `/socrates`) with short aliases (`/sticky`, `/visualise`, `/predict`), and show plain names everywhere else in the app ("Handwritten notes", "Sticky notes"). Most students will tap, not type.
2. **Wave 1 size.** Fourteen skills on five renderers is a lot for one wave. *Recommendation:* ship wave 1 in two halves: first handwritten, sticky notes, cheat sheet, mnemonics, Socrates, progressive hint and emergency revision (the notes, cards, dialogue and session renderers); then visualise, mind map, question predictor, analogy, Naija mode, confuse me and examiner.
3. **Prepared or live for lessons.** *Recommendation:* prepared and reviewed for our lessons, as above. Until a subject's prepared content exists, live output on a lesson is allowed when online, cached for everyone and labelled AI-written, and the most-used cached outputs are reviewed and promoted first. This gets skills to every subject quickly without waiting for content, while quality improves where students actually use them.
4. **Languages for Naija mode.** *Recommendation:* English with Nigerian examples in wave 1, Pidgin in wave 2 once a fluent reviewer has checked a sample, and Hausa, Yoruba and Igbo only with a native-speaker reviewer for each. **Decide:** do you have, or can you find, reviewers for any of these?
5. **Do skills count toward mastery?** *Recommendation:* only quiz skills that use reviewed bank questions (3.5). Everything else is for understanding and revision, and says so.
6. **Saved library limit.** *Recommendation:* 200 saved items per student, favourites never removed automatically.
7. **Teacher Skill Builder.** *Recommendation:* wait for classroom mode and school accounts, as in 6.9.

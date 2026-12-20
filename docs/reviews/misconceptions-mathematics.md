# Review: Mathematics misconception catalogue and prerequisites (pilot)

20 December 2026. Scope: secondary Mathematics (`sec.mathematics`, 19 topics and 63 subtopics, including the two JSS topics). This was the pilot for `docs/feature-implementation-plan.md` §2.2 and §2.3.

## What was produced

| Item | Count |
|---|---|
| Misconceptions in `content/subjects/mathematics/misconceptions.json` | 73 |
| Wrong options mapped (`optionMisconceptions`) | 897, on 558 questions in 56 question files |
| Wrong options in the bank that have a `distractorRationale` | 8,145, on 2,688 questions (so 11% are mapped) |
| Subtopics with at least one misconception | 56 of 63 |
| Misconceptions with 3 probe questions | 70 of 73 |
| Prerequisites added to `subject.json` | 80 (37 existing kept, none removed) |
| Subtopics listing prerequisites | 60 of 63, up from 37 |
| Questions left unmapped because their answer key looks wrong | 110 |

## How it was made

- The `distractorRationale` texts were split into eight batches by topic. Sonnet agents clustered each batch into 5 to 10 misconceptions and mapped options only where the rationale clearly showed the misconception. Cross-cutting misconceptions shared fixed slugs, so they merged. These are `negative-sign-dropped`, `percentage-of-wrong-base`, `units-not-converted` and `square-of-sum-as-sum-of-squares`.
- The merge script dropped every mapping on a question an agent or I flagged as having a wrong key. Each misconception's `subtopicIds` are the subtopics its mapped options come from.
- Probes are picked automatically. The script takes up to three mapped questions, one subtopic at a time, easiest first. Remedies point at whole lessons, because lesson blocks have no stable ids.
- Prerequisites were proposed by one Sonnet agent, at most four per subtopic, each with a reason. The reasons are in `content/subjects/mathematics/prerequisites.review.json`, which the app does not load.

## What I checked and fixed

**Mappings.** I read 76 mappings against their stems, options, keys and rationales: a seeded random sample of 40, plus 3 from each of 12 misconceptions. I also read the whole of the largest misconception, `reflection-rotation-coordinate-rules-mixed-up` (84 mappings before fixes).

- Removed 4 wrong or vague mappings:
  - `percentages-and-profit.q039` c: the rationale was "wrong base", but the option is the 40% profit figure.
  - `angles-and-lines.q001` c: "doubled 65" is not a wrong angle total.
  - `combined-events.q006` c: the rationale is ambiguous.
  - `arithmetic-progression.q005` c: the option does not come from using $a + nd$.
- In `transformations.reflection-and-rotation`, I computed every reflection and rotation answer. Nine questions have a wrong key: q004, q006, q007, q011, q012, q017, q018, q021, q024. In five of them, the option the agent had mapped as a misconception is the true answer. I unmapped all nine.
- In the same subtopic I dropped options whose rationale is only "the point is unchanged", which names no rule. The misconception now has 49 mappings.
- Renamed two misconceptions:
  - `degrees-and-radians-or-units-mixed` became `units-not-converted`, because none of its options involve radians.
  - The calculus "sin, cos and tan rules" misconception became `trig-derivative-and-integral-signs-mixed-up`. The old name would have merged it with the trigonometric-ratio one.
- Tightened wording on six entries.
- I read all 73 names, descriptions and student wordings.

**Prerequisites.** I read all 63 subtopics' lists. I checked 15 of them against lesson text or objectives: differentiation needs trig functions, quadratic graphs need gradient, binary operations need equations, distances on the earth need arcs, simple probability needs sets, matrices need simultaneous equations, and others.

- Removed 3 proposals:
  - Surds ← LCM and HCF, and polygons ← LCM and HCF. The agent said square roots are taught in LCM and HCF; that lesson and its objectives do not cover them.
  - Perimeter and area ← approximation. Rounding an answer is not a prerequisite.
- `content:validate` finds no cycles. Mathematics no longer raises the missing-prerequisite warning.

## Problems found in the question bank (not fixed: answer keys, stems and options were out of scope)

**Answer keys that look wrong.** All 110 are left unmapped. Confirmed examples:
- `hire-purchase.q001`: the deposit plus instalments come to ₦60,000, but the key is ₦65,000.
- `hire-purchase.q010`: the extra cost is ₦0, but the key is ₦7,000.
- `applications-of-sets.q003`: the answer is 50, but the key is 70.
- `modular-arithmetic.q007`: $28 \bmod 9 = 1$, but the key is 4.

The agents' full list, which I have not all re-checked:
- `commercial-arithmetic.hire-purchase`: q001, q003, q005, q007, q009–q015, q018–q021, q023–q032 (q018 and q028 have duplicate options)
- `commercial-arithmetic.percentages-and-profit`: q010, q018, q019, q020, q023, q025, q030
- `commercial-arithmetic.simple-and-compound-interest`: q002, q005, q006, q009, q012, q016, q019, q025, q026, q029, q030
- `further-number.logical-reasoning`: q002, q008, q018, q019, q021
- `further-number.matrices-2-by-2`: q002, q008, q009, q014, q015, q021, q022, q027, q032
- `further-number.modular-arithmetic`: q007, q011, q013, q014, q016, q018, q020, q022, q024, q026, q028, q029, q031
- `sets.applications-of-sets`: q002–q004, q006–q008, q010, q013, q016, q019, q020, q022, q023, q025, q026, q028, q030, q032
- `sets.venn-diagrams`: q005, q012
- `sets.set-language`: q023
- `transformations.reflection-and-rotation`: q004–q007, q011, q012, q017, q018, q021, q024
- One each:
  - `geometry.polygons-and-triangles` q032
  - `indices-and-logarithms.indices` q019
  - `indices-and-logarithms.surds` q021
  - `jss-number.lcm-and-hcf` q013
  - `sequences-and-series.arithmetic-progression` q025
  - `sequences-and-series.geometric-progression` q018 and q031
  - `jss-shapes-and-graphs.scale-drawing` q014 and q016 (rationales call a wrong option correct)

These subtopics need an answer-key audit before students rely on them: hire purchase, applications of sets, modular arithmetic and reflection and rotation. `scripts/audit-answer-keys.ts` may help. The agents for batches 5 to 7 (mensuration, coordinate geometry, earth geometry, trigonometry, further algebra, statistics, probability) were not asked to list key errors. Mappings there were spot-checked but not audited.

**Broken LaTeX.** About 67 questions contain control characters where `\frac`, `\times`, `\theta` or `\beta` lost their backslash in JSON (`\f` and `\t` became escapes). For example, `indices.q025` shows `$16^{- rac{1}{2}}$`. Most are in logarithms, change of subject, indices, geometric progression, surds, and sine and cosine rules.

**Other.**
- Duplicate options in several linear-equation and factorisation items.
- A garbled `\neq` in `inequalities.q012` and `q022`.
- Mixed-number questions filed under surds (`surds.q011` and `q012`).

## Gaps

- **Fewer than three probes.** These misconceptions need new exam-pattern probe questions:
  - `square-of-sum-as-sum-of-squares` (2)
  - `pythagoras-theorem-misapplied` (2)
  - `compound-interest-treated-as-simple` (2, because most interest questions are flagged)
- **No misconception yet:**
  - `sets.set-language`
  - `earth-geometry.longitude-and-latitude`
  - `earth-geometry.distances-on-the-earth`
  - `jss-shapes-and-graphs.plane-shapes`
  - `jss-shapes-and-graphs.simple-graphs`
  - `further-number.modular-arithmetic`
  - `further-algebra-geometry.quadratic-graphs`

  Their rationales were too generic, or the batch was at its cap.
- **Broad misconceptions** that could be split later:
  - `negative-sign-dropped` (57 options across algebra, directed numbers and vectors)
  - `reflection-rotation-coordinate-rules-mixed-up`
  - `scale-or-scale-factor-reversed`
- **Missed misconceptions.** Candidates the agents saw but left out at the cap:
  - the angle in a semicircle
  - an answer not reduced mod n
  - a quotient given as the remainder
- **No prerequisites:** `sets.set-language`, `jss-number.whole-numbers-and-primes` and `jss-shapes-and-graphs.plane-shapes`. All three are foundational, so this is intended.
- **Second review not run.** The plan calls for the `content-reviewer` agent and a person to spot-check 20 before merging. Neither has been done.

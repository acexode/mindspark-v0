# Answer check, round 14: civil engineering

23 December 2026. An AI check, not an engineer's: nothing was marked `"verified": true`.

**Result.** All 1,803 questions and all 188 lessons of ten civil engineering courses were checked.

- **Number questions: 141 of 473 (30%) had a wrong key.** 109 of those were wrong by more than 10%.
- **Other questions: 31 of 935 (3%) had no right key and 69 (7%) had two right answers.**
- **Theory: 324 of 395 marking guides were repaired.**
- **Lessons: 180 of 384 worked examples were corrected**, and 124 of those ended with a different answer.
- **Nothing was retired.** No id was removed or reused.

## By course

Counted by script from the diff. "Other repairs" are unclear or incomplete questions, wrong tolerances and wrong explanations. A lesson passage is one block: an example, formula, table or paragraph.

| Course | Checked | Wrong key | Two right answers | Other repairs | Retired | Theory repaired | Lesson passages fixed | Worked examples corrected |
|---|---|---|---|---|---|---|---|---|
| autocad-drafting | 250 | 1 | 9 | 36 | 0 | 45 of 57 | 54 | 25 of 57 |
| design-and-practice | 172 | 10 | 4 | 21 | 0 | 36 of 37 | 22 | 14 of 36 |
| engineering-materials | 174 | 7 | 7 | 30 | 0 | 30 of 36 | 28 | 14 of 36 |
| engineering-mathematics-2 | 170 | 20 | 8 | 28 | 0 | 28 of 38 | 31 | 12 of 40 |
| fluid-mechanics-1 | 170 | 22 | 4 | 22 | 0 | 24 of 36 | 26 | 11 of 36 |
| hydraulics | 174 | 27 | 4 | 38 | 0 | 33 of 41 | 47 | 24 of 36 |
| soil-mechanics | 177 | 16 | 5 | 33 | 0 | 32 of 37 | 37 | 14 of 36 |
| structural-design | 171 | 27 | 10 | 29 | 0 | 29 of 37 | 56 | 27 of 35 |
| structural-mechanics-2 | 172 | 23 | 8 | 36 | 0 | 35 of 37 | 48 | 24 of 36 |
| surveying-computation | 173 | 19 | 10 | 30 | 0 | 32 of 39 | 30 | 15 of 36 |
| **Total** | 1803 | 172 | 69 | 303 | 0 | 324 of 395 | 379 | 180 of 384 |

## Error rates

| Course | Number questions | Wrong key | Wrong by more than 10% | Other questions | Wrong key | Two right |
|---|---|---|---|---|---|---|
| autocad-drafting | 58 | 1 (2%) | 1 | 135 | 0 | 9 |
| design-and-practice | 43 | 10 (23%) | 8 | 92 | 0 | 4 |
| engineering-materials | 41 | 6 (15%) | 5 | 97 | 1 | 7 |
| engineering-mathematics-2 | 50 | 16 (32%) | 11 | 82 | 4 | 8 |
| fluid-mechanics-1 | 43 | 16 (37%) | 10 | 91 | 6 | 4 |
| hydraulics | 48 | 23 (48%) | 17 | 85 | 4 | 4 |
| soil-mechanics | 47 | 12 (26%) | 9 | 93 | 4 | 5 |
| structural-design | 49 | 20 (41%) | 16 | 85 | 7 | 10 |
| structural-mechanics-2 | 46 | 20 (43%) | 19 | 89 | 3 | 8 |
| surveying-computation | 48 | 17 (35%) | 13 | 86 | 2 | 10 |
| **Total** | 473 | 141 (30%) | 109 | 935 | 31 | 69 |

A wrong key here means wrong for the question as it was written. In structural design some keys were right under the American formulas the question used, but left out the safety factors of the Eurocodes the lessons follow. Those questions were moved to the Eurocodes.

## How it was done

1. **Blind solving.** Solvers (Claude Sonnet) answered every multiple-choice, true/false, short answer and number question without the key or explanation. They did the numbers in Python. A script compared the answers.
2. **Judging.** I read every entry marked as a wrong key, two right answers, unclear question or wrong tolerance, and changed about twenty of the proposed repairs.
3. **Second blind solve.** All 544 changed questions with a key went to a different solver. None disagreed with the new key. It asked for 13 small changes, mostly to explanations and guides. Those were read by me but not solved again by a solver.
4. **Lessons.** A solver recomputed every example, table and formula. I read every change. Different solvers then re-solved the changed examples from the prompt alone. All answers agreed, except one rounding and two prompts that lacked data. They asked for 18 changes, mostly data missing from a prompt. Those were read by me only.
5. **Checks.** `content:validate` gives 0 errors with the content database in place. Without it, a fresh worktree reports 20 errors about mechanical engineering lessons that live only in that database. The guard and content tests pass (322). All maths in the changed files was run through KaTeX with no error.

## The most serious errors

### A student could carry these to a real design or site

| Where | Before | After |
|---|---|---|
| Structural design, shear lesson | Concrete without links resists 625 kN | 85.9 kN |
| Structural design, shear key | 562.5 kN | 69.9 kN |
| Structural design, steel column lesson | Buckling resistance 4.7 MN | 355 kN |
| Structural design, one-way slab (lesson and key) | Main steel perpendicular to the span | Parallel to the span |
| Structural design, column key | 7,100 kN | 4,170 kN |
| Structural design, T-beam lesson | Moment capacity 1,275 kNm | 733 kNm |
| Structural design, bolt shear key | 60,000 N (no safety factor) | 36,000 N |
| Structural mechanics, collapse load key | 80 kN/m | 4 kN/m |
| Structural mechanics, collapse load lesson | 16Mp/L² | 8Mp/L² |
| Structural mechanics, moving load key | 10 kNm | 60 kNm |
| Structural mechanics, dynamic amplification key | 1.11 | 2.54 |
| Soil mechanics, flow net lesson | Seepage 0.0001 m³/s, formula upside down | 0.004 m³/s |
| Soil mechanics, lowering the water table | Effective stress falls by 29.4 kPa | Rises by 29.4 kPa |
| Soil mechanics, SPT lesson | N = 15 means 100% relative density | About 35% to 65% (medium dense) |
| Design and practice, load combination key | 537.6 kN | 633.6 kN |
| Design and practice, snow load lesson | 10,000 N (gravity left out) | 98,100 N |
| Design and practice, probability of safety key | 50% when 2% fail | 98% |
| Hydraulics, storm drain lesson | 2.5 m diameter | 4.41 m |
| Hydraulics, storm drain key | 2.1 m | 3.68 m |
| Fluid mechanics, jet on a plate key | 3,000 N | 4,500 N |
| Fluid mechanics, pipe bend lesson | Pressure force not mentioned | Stated: about 12,000 N more each way at 300 kPa |
| Surveying, setting out lesson | Easting and northing swapped | Point is (200, 236.60), not (236.60, 200) |
| Surveying, beam deflection key | 6.25 mm | 76.19 mm |
| Surveying, superelevation key | 62.5% | A new question with a gentler curve, 4.82% |
| Mathematics 2, characteristic strength lesson | The smallest of five results | Mean less 1.64 standard deviations (13.2, not 15) |

### Plain wrong

- **Units.** Bar stiffness 1,000 kN/m, should be 1,000,000. Tensile strength 2,500 MPa, should be 2.5.
- **Formulas.** Slope-deflection equations lacked a factor of 2. Both weir formulas lacked √(2g). Consolidation settlement lacked Cc. The hydraulic jump energy formula was not a real one.
- **Impossible examples.** Several channel humps and contractions would have choked the flow.
- **Missing data.** Many examples only described a method and gave no numbers. They now have data and an answer.
- **AutoCAD.** Only one key was wrong. The lessons described old TRIM and EXTEND steps, and typed absolute points that Dynamic Input reads as relative.

## For a lecturer or practising engineer to settle

1. **Which code structural design should follow.** It now follows Eurocodes 2 and 3 throughout, with αcc = 0.85. BS 8110 and BS 5950 are still common in Nigeria.
2. **Values quoted from memory, not from a copy of the code.** Two-way slab coefficients, the bar stress limit for crack control, UB section properties, BS 8110 cover for severe exposure, imposed loads for libraries, and the 1.4/1.6 load combination and 5 kN/m² assembly load.
3. **Shear strut strength.** The shear lesson takes αcc = 1.0 for the struts (419 kN). With 0.85 it is 356 kN. The links in the example are enough either way.
4. **Data we had to invent.** Standpipe area, compression index, fatigue slopes, jump widths and the SPT density correlation are plausible, not from a real job.
5. **AutoCAD.** Nothing was tried in AutoCAD. Check TRIM and EXTEND Quick mode, `#` coordinates, the effect of editing a text style, and the suggested hatch scales.
6. **Embodied carbon table.** Timber at 50 kg CO₂/m³ looks low against published figures. It was left as it was.
7. **Rational Method on 5 km²** in the hydrology lesson is a large area for that method. It was left as it was.

## What was not checked

- Solver, writer and judge are all AI models, so a mistake they share would not show.
- Questions that were not changed were solved once only.
- Repaired theory guides and explanations were read by a second checker. I read all of them only for soil mechanics and structural design.
- Some lesson objectives are not taught in the lesson at all, such as Bayes' theorem, specific gravity and slab distribution steel. Adding them needs new lesson blocks, so it was left.

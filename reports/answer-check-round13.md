# Answer check, round 13

23 December 2026. An AI check, not a teacher's: nothing was marked `"verified": true`.

**Result.** The 2,356 questions no earlier audit had covered were checked in full, and 720 of the 6,770 JAMB past-paper questions were sampled.

- **Keys were mostly right.** Eight were wrong as printed: five English passage questions and three true/false statements.
- **Theory was the weak spot.** 127 of 364 questions needed repair. 71 of them had no model answer at all, only a filler sentence.
- **16 JAMB questions were retired** because two options are right, or the answer cannot be settled from the paper as we have it.
- **The past-paper sample had no confirmed wrong key.** English had five questions with two right answers.

## How it was done

A solver (Claude Sonnet) answered each multiple-choice, true/false and number question without seeing the key or explanation. For picture questions it opened the drawing. A script compared the answers. I then judged every disagreement and flag with the key, explanation and passage in view, and 33 disputed questions went to a second blind solver. Repaired questions were answered blind once more.

Theory was different: the checker first solved each question, then read our guide. Every rewritten guide went to another checker, which found ten faults in 127. Those ten were fixed and checked again. That found one missing point, which was added but not re-checked.

Limit: solver and writer are both AI models, so a mistake they share would not show up.

## What was checked

"Repaired" counts changed questions. "Retired" means removed from the bank.

| Group | Subject | Checked | Repaired | Retired |
|---|---|---|---|---|
| 1. True/false, multi-select, number, short answer | Accounting | 23 | 0 | 0 |
| | Biology | 28 | 1 | 0 |
| | Chemistry | 36 | 0 | 0 |
| | Commerce | 24 | 1 | 0 |
| | Economics | 50 | 2 | 0 |
| | English | 29 | 0 | 0 |
| | Government | 31 | 0 | 0 |
| | Marketing | 23 | 0 | 0 |
| | Mathematics (114 are JSS) | 175 | 0 | 0 |
| | Physics | 136 | 1 | 0 |
| 2. Theory | Accounting | 15 | 6 | 0 |
| | Biology | 57 | 32 | 0 |
| | Chemistry | 51 | 9 | 0 |
| | Commerce | 22 | 20 | 0 |
| | Economics | 53 | 16 | 0 |
| | English | 34 | 6 | 0 |
| | Government | 8 | 8 | 0 |
| | Marketing | 20 | 19 | 0 |
| | Mathematics | 52 | 1 | 0 |
| | Physics | 52 | 10 | 0 |
| 3. Passage questions | English | 975 | 10, and 3 passages | 7 |
| 4. Picture questions | Biology | 121 | 1 | 2 |
| | Chemistry | 51 | 1 | 1 |
| | Economics | 57 | 1 (the drawing) | 1 |
| | Mathematics (13 are JSS) | 132 | 0 | 0 |
| | Physics | 101 | 3 | 0 |
| 5. JAMB past papers, sample | Six subjects | 720 | 4 | 5 |

Left out because round 12 read them: the 101 JSS English passage questions.

## Past-paper sample

120 questions a subject, drawn at random with a fixed seed (20261223). Government has no past papers in the bank. Pictures and passages are in groups 3 and 4.

| Subject | In the bank | Wrong key, confirmed | Two right answers (retired) | Misprint (fixed) | Disputed, left alone |
|---|---|---|---|---|---|
| Biology | 1,066 | 0 | 0 | 0 | 0 |
| Chemistry | 801 | 0 | 0 | 0 | 2 |
| Economics | 1,123 | 0 | 0 | 1 | 0 |
| English | 2,315 | 0 | 5 (4%) | 1 | 0 |
| Mathematics | 698 | 0 | 0 | 0 | 0 |
| Physics | 767 | 0 | 0 | 2 | 1 |

**Estimate for the 6,050 not checked** (95% ranges)

- Wrong keys: none seen in 720. The true rate is probably under 0.5% overall, so about 25 at most. For one subject alone, 0 in 120 only shows that the rate is under about 3%.
- English with two right answers: about 90 of the remaining 2,195, somewhere between 30 and 210.

These papers were already solved twice when they were typed in, which fits the low rate. If more checking is wanted, English gives the most for the effort. The other five can wait.

## Examples

- **Wrong key, cloze.** "The two ___ for several minutes": the story is in the present tense, so "bargain", not "bargained".
- **Wrong key, comprehension.** The passage says luck "plays a dominant role" in Ludo. Our key said chance and skill count equally.
- **Wrong key, Commerce.** "A partnership deed is optional" was keyed False. The law does not require one. Reworded and keyed True.
- **Two right answers.** "___ being equal": both "other things" and "all other things" are correct.
- **Filler model answer** (71 questions): "This answer is correct for Capacitors because it matches the syllabus definition; the other options mix up related but different ideas."
- **Wrong facts in theory guides.** Closing stock "subtracted from the cost of sales"; maintenance as capital expenditure; the doubtful debts provision as a liability; loans as government revenue; import steps in the export procedure.
- **Marks that did not add up.** Guides listed six points when the question asked for four, or wrote "(2 marks)" on a point the app counts as one. A full answer could score 60%.
- **Drawings.** The JAMB 2002 demand and supply graph had 100 and 300 in the wrong places. The amino acid (1993) was missing a hydrogen. A frog diagram (2018) had two labels "II".

## Retired questions

All are JAMB past-paper questions.

| Question | Why |
|---|---|
| cloze-passages q164, q267, q322 | "may/can", "realization/conclusion" and "subjects/issues" both fit |
| passage-comprehension q184, q385 | Two options are supported by the passage |
| passage-comprehension q403, q404 | Solvers could not agree; the options do not match the passage |
| sentence-completion q160, q266 | Two correct forms |
| synonyms q145 | "Bears watching" means both "deserves" and "needs" |
| verbs q043 | "Hates being" and "hates to be" are both standard |
| subject-verb-concord q045 | "Am" and "will be" both fit |
| cell-structure q058 | Two labelled parts contain RNA |
| plant-and-animal-kingdoms q142 | None of the animals drawn is ovoviviparous |
| solubility-and-colloids q040 | All four curves rise, so the graph does not single out two |
| cost-and-revenue q097 | "Optimum output" can mean lowest average cost or highest profit |

Every UTME syllabus line still has at least 8 four-option JAMB questions.

## Also done

- The four near-duplicate pairs: the second of each pair is now a different question.
- `triphthongs` and `consonant-clusters` have 8 questions each (2 added to each).
- Four modular arithmetic explanations no longer name an option letter.

## For a teacher to settle

1. **Chemistry**, non-metals q054: do chlorine, bromine and iodine resemble one another in dissolving in alkalis (our key) or in displacing one another?
2. **Chemistry**, air-and-oxygen q049: the printed gas ratios look the wrong way round (oxygen to nitrogen "4:1" in air). The key still holds.
3. **Physics**, dams q011: is the efficiency at Kainji E/(Q₁ − Q₂) (our key) or E/Q₁?
4. **English**, passage-comprehension q134 and narrative-reading q103: our keys stand, but both blind solvers chose another option.
5. **English**, narrative-reading q084: the key was changed to "big brothers must protect their younger ones". Is that what the examiner wanted?
6. **Physics**, pressure q055: the pump drawing has no valve at Q, though the question names one.
7. **Theory**: please read a sample of the 127 rewritten guides, first the export procedure (Commerce, barriers-and-procedures q005), citizenship (Government, citizenship q005) and farm policies (Economics, agricultural-economics q005).

## Not checked

- 6,050 JAMB past-paper questions outside the sample.
- About 1,280 JAMB-pattern questions we wrote (`jamb-utme-syllabus`, no passage) and 55 set-novel questions. They were not in this round's list. The 153 Mathematics ones among them may have been covered by the earlier Mathematics audit; I did not confirm it.
- Explanations and wrong-option notes where the solver agreed with the key.
- 76 multiple-choice explanations matched a search for option letters ("option b"), some possibly by chance. The app shuffles options, so a real one can mislead.
- University question banks.

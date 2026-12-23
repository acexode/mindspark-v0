# Answer and lesson check, round 14: computer science

Ten university courses, checked on 23 December 2026 on the branch `round14/cs`. 1,752 questions and 186 lessons.

## Result

About one numeric answer in seven was wrong (56 of 381, 15%). A further 73 numeric questions had the right key but a stem that did not give enough data, a rounding or a unit, or did not really ask for a number, so 34% of numeric questions needed more than a change of tolerance. Of the 1,035 other closed questions, 29 (2.8%) had a wrong key or no right option, and 52 (5%) had a wrong option that could be defended.

Counted by script from the difference between this branch and its start (`df447680`).

| Course | Questions | Wrong key: numeric | Wrong key: other | Defensible wrong option | Stem or key option reworded | Tolerance only | Explanation or notes only | Retired | Theory repaired | Lessons | Lesson errors fixed | Lesson wording or layout |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cs-algorithm-design | 173 | 10 of 39 | 3 of 95 | 4 | 14 | 2 | 28 | 0 | 23 of 39 | 18 | 51 | 19 |
| cs-compilers | 179 | 3 of 35 | 6 of 109 | 5 | 16 | 7 | 31 | 0 | 20 of 35 | 18 | 39 | 21 |
| cs-computer-networks | 174 | 4 of 35 | 4 of 104 | 4 | 11 | 13 | 12 | 0 | 19 of 35 | 18 | 19 | 21 |
| cs-computer-systems | 175 | 10 of 42 | 4 of 97 | 6 | 12 | 6 | 9 | 0 | 26 of 36 | 18 | 26 | 30 |
| cs-databases | 172 | 3 of 38 | 2 of 97 | 5 | 12 | 15 | 12 | 0 | 31 of 37 | 18 | 32 | 45 |
| cs-logic-and-reasoning | 167 | 4 of 41 | 2 of 88 | 14 | 10 | 1 | 12 | 0 | 28 of 38 | 18 | 22 | 8 |
| cs-operating-systems | 170 | 9 of 38 | 3 of 94 | 4 | 8 | 9 | 6 | 0 | 27 of 38 | 18 | 39 | 16 |
| cs-probability-statistics | 167 | 11 of 47 | 4 of 84 | 3 | 8 | 6 | 10 | 0 | 22 of 36 | 18 | 27 | 12 |
| cs-software-engineering | 177 | 2 of 36 | 0 of 105 | 5 | 9 | 13 | 26 | 0 | 19 of 36 | 18 | 11 | 9 |
| undergrad-cs | 198 | 0 of 30 | 1 of 162 | 2 | 1 | 3 | 12 | 0 | 2 of 6 | 24 | 22 | 12 |
| **Total** | 1752 | 56 of 381 | 29 of 1035 | 52 | 101 | 75 | 158 | 0 | 217 of 336 | 186 | 288 | 193 |

How each column is counted:

- *Wrong key*: our blind answer did not match the stored key and the question was changed. It includes questions with no right option and questions where the stem allowed another answer (a few of these kept their key and had the stem fixed).
- *Defensible wrong option*: the key was right and a wrong option was rewritten.
- *Tolerance only*: mostly whole-number answers whose tolerance also took neighbouring whole numbers, for example 45 in binary (`101101`) was marked right for `101100`, and "maximum of a 10-bit integer" took both 511 and 512.
- *Theory repaired*: the marking guide or the question changed. Most old guides were instructions ("Provide an example") that a student could not tick.
- *Lesson errors* and *wording or layout* count changed fields, not lessons. 143 of the 186 lessons were changed. Five more lesson fields, fixed after the second check, are not in these two columns.

No question was retired. No id was changed or given to a different concept.

## How it was done

1. Keys and explanations were taken out by script. Sonnet solvers worked every closed question blind, with numbers and traces computed in Python.
2. A script compared the answers with the keys. The lead worked through every disagreement and every flag.
3. A separate pass read every explanation and option note, and recomputed every worked example, table, formula and code output in the lessons.
4. Theory questions were solved first, then compared with the guide.
5. Fresh Sonnet solvers, who had not seen the first round, solved all repaired closed questions again without keys, then checked the new explanations, guides and lesson blocks. Their answers agreed with the new key on every question. They found 17 smaller faults (an incorrect note, a guide point missing from a model answer, a loose table cell); all were fixed.
6. The lead's own scan then found the loose tolerances and two questions that asked for a fraction the answer box cannot take. The reworded questions were solved blind once more.

`content:validate` gives 0 errors and the guard and content tests pass.

## The most serious errors

| Course | Question | Before | After |
|---|---|---|---|
| Algorithm design | Master Theorem for 4T(n/2) + n² | Θ(n²) | Θ(n² log n) |
| Algorithm design | Two maximum flow questions | 12 and 9 | 13 and 10 |
| Algorithm design | Knapsack, capacity 10 | 11 | 13 |
| Algorithm design | Bit flips counting from 0 to 15 | 32 | 26 |
| Algorithm design | Floyd-Warshall distance A to C | 3 | 5 |
| Computer systems | Simplify A + A′B | A | A + B |
| Computer systems | Amdahl: 80% on 5 processors; 75% on 10 | 3.23; 3.64 | 2.78; 3.08 |
| Computer systems | CPU time, 1.5 million instructions | 0.45 µs | 450 µs |
| Computer systems | Hit rate, addresses 0, 8, 16 in 8 lines | 57.14% | 0% |
| Networks | Congestion window after slow start passes ssthresh | 20 | 11 |
| Operating systems | LRU page faults, 3 frames | 8 | 10 |
| Operating systems | "LRU always gives fewer faults than FIFO" | True | False |
| Operating systems | Physical address of 0x1234 | 13364 | 12852 |
| Operating systems | CPU time spent on interrupts | 10% | 1% |
| Operating systems | Rate-monotonic bound for 2 tasks | 0.693 | 0.828 |
| Probability | P(green given not red) | 0.43 | 0.6 |
| Probability | Spam filter, Bayes | 0.74 | 0.92 |
| Probability | Are A and B independent? (0.5, 0.4, 0.2) | No | Yes |
| Probability | Two Markov chain questions | 0.296; 0.42 | 0.44; 0.39 |
| Software engineering | Share of unit tests (300, 60, 15) | 75% | 80% |

In lessons:

- Operating systems: page fault totals for FIFO and LRU, a physical address (1283, now 1475), a Round Robin average (15.67, now 17.67), and a task set called unschedulable only because it was over the rate-monotonic bound.
- Algorithm design: a Huffman code that was not optimal, a Bellman-Ford example with a negative cycle, a wrong Floyd-Warshall matrix, a residual graph with no reverse edges, and a reduction argued in the wrong direction.
- Computer systems: a cache example with a hit rate of 4/7 that is really 0.
- Logic: a halting problem proof that never ran the machine on itself.
- Databases: the largest size of an inner join (5, now 50) and B+ tree reads (3, now 4).
- Software engineering: error, fault and failure mixed up.
- Several courses had sentences or SQL in maths fields, which show as run-together letters. They are now text or fenced code.

## For a lecturer to settle

These follow one convention among several. Each question now states its convention where it matters.

1. Average memory access time: hit time plus miss rate times penalty (used here), or a weighted average of hit and miss times.
2. Lost updates: the smallest final value of two unsynchronised loops of 1,000 increments is given as 2, from separate load and store steps. Some courses teach 1,000.
3. BCNF in the lesson is "every determinant is a candidate key"; strictly it is a superkey.
4. Abstraction and information hiding are treated as close but separate ideas (`design-principles.abstraction`). Textbooks differ.
5. Standard error for a sample from a small population: the finite population correction would change 0.71 to 0.70 (`data-analysis.sampling.q004`).
6. `os-structure.os-role.q003` treats a virtual machine as a way to structure an operating system.
7. `sql.sql-queries.q009`: Oracle accepts `UNIQUE` in place of `DISTINCT`; the question assumes standard SQL.
8. Software engineering has several numeric questions that are plain arithmetic (a percentage of a budget). They are correct but test little about the subject.

## Limits

- Solvers and writers are models from the same family, so they can share a blind spot. No lecturer has read the changes, and nothing is marked verified. 25 questions and lessons in `undergrad-cs` that carried `"verified": true` were changed, so that mark was set to false.
- The lead read every closed-question disagreement and flag, and the changed text of guides and lessons. The lead did not read every new model answer for theory questions (the second solvers did), and did not re-solve every question where solver and key agreed.
- Questions that were not repaired were solved blind once, not twice.
- Pages were not looked at in the app.
- Prices in dollars were left as they are.

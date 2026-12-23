# JSS Mathematics check

An AI reading each lesson as a junior secondary Mathematics teacher would, 23 December 2026. It is not a teacher: every item stays `"verified": false`.

**Result:** all 38 lessons read. No wrong answer key, formula or final figure found. The worst problem was the two revision cards, written before the lessons were rewritten: each left out most of its topic. One wrong explanation and a few smaller problems were fixed in the lessons.

## Lessons

"Fine" means nothing found worth changing, within the limits under "Not checked".

| Lesson | Class | Verdict | Found |
|---|---|---|---|
| place-value-and-large-numbers | JSS1 | fine | |
| whole-numbers-and-primes (and its worked examples) | JSS1 | fine | |
| lcm-and-hcf (and its worked examples) | JSS1 | fine | |
| rounding-and-estimation | JSS1 | fine | |
| binary-numbers | JSS1 | fine | |
| directed-numbers (and its worked examples) | JSS1 | fixed | An example put Jos at −3 °C |
| squares-roots-and-standard-form | JSS2 | fine | |
| multiplying-directed-numbers | JSS2 | fine | |
| understanding-fractions | JSS1 | fine | |
| fraction-operations | JSS1 | fine | |
| decimals-and-percentages | JSS1 | fine | |
| ratio-and-rates | JSS2 | fine | |
| buying-selling-and-interest | JSS2 | fine | |
| proportion-and-compound-interest | JSS3 | fine | |
| letters-for-numbers | JSS1 | fixed | A worked step gave the wrong rule as its reason |
| simple-equations | JSS1 | fine | |
| expanding-and-factorising | JSS2 | fine | |
| equations-and-inequalities | JSS2 | fine | |
| factorising-by-patterns | JSS3 | fine | |
| word-problems-and-fractional-equations | JSS3 | fine | |
| formulae-and-change-of-subject | JSS3 | fine | |
| simultaneous-equations-at-jss | JSS3 | fine | |
| plane-shapes (and its worked examples) | JSS1 | needs a teacher | Definitions of trapezium and kite |
| angles-and-lines-at-jss | JSS1 | fine | Diagram letters agree with text and questions |
| ruler-and-compasses | JSS1 | fixed, needs a teacher | Never said how to bisect an angle before using it; class placing |
| scale-drawing (and its worked examples) | JSS2 | fine | |
| simple-graphs (and its worked examples) | JSS2 | needs a teacher | A worked example teaches gradient, which the lesson does not |
| angles-in-polygons | JSS2 | fine | |
| bearings-and-elevation | JSS2 | fixed | A warning could be read two ways |
| similar-shapes-and-scale-factors | JSS3 | needs a teacher | Area and volume factors |
| perimeter-and-area-at-jss | JSS1 | fine | |
| solids-and-volume | JSS1 | needs a teacher | Edge and vertex convention for cone and cylinder |
| pythagoras-theorem | JSS2 | needs a teacher | Class placing |
| circles-and-cylinders | JSS3 | fixed | A "window" 14 cm wide |
| sine-cosine-and-tangent | JSS3 | needs a teacher | Ratio values are always given; no tables |
| data-and-charts | JSS1 | fine | |
| averages-and-range | JSS2 | fine | |
| chance-and-probability | JSS2 | fine | |

## Revision cards

Every line of both was checked against the lesson it cites, and both were rewritten from the lessons as they are now.

**JSS Number** (`jss-number/jss-number.revision.json`, now 31 points)

- Missing: nothing on place value, rounding, square roots, standard form, base two or multiplying directed numbers (5 of the 8 lessons). Added.
- "You can add or multiply in either order…" (before my first pass: "commutative") cited the primes lesson, which teaches no such rule. Removed.
- "Prime factors of 56: divide by 2 repeatedly, then by the next prime." The next prime after 2 is 3, which does not divide 56. Now "divide by the smallest prime that works".
- "Also called the GCD", "non-negative", "magnitude": no lesson uses these words. Removed or put in the lesson's words.
- "Highest / lowest power of each prime": the LCM lesson counts repeated primes and does not use powers. Reworded to match it.
- "Check your calculations twice": replaced by the lessons' actual warnings.

**JSS Shapes and Graphs** (`jss-shapes-and-graphs/jss-shapes-and-graphs.revision.json`, now 38 points)

- Missing: nothing on angles, constructions, polygons, bearings or similar shapes (5 of the 8 lessons). Added.
- Drawing length used "scale factor", which these lessons use for similar shapes. Now "what 1 cm stands for".
- The trapezium was missing from the table of shapes; "opposite sides parallel" was missing for square and rhombus.
- "A diamond-shaped pendant is a rhombus" and "linear relationships": not in the lessons. Removed or reworded.

A card covers a topic taught over two or three classes, so a JSS1 pupil sees lines from later years. That is how the cards are designed.

## Lesson fixes, most serious first

All paths are under `app-web/content/subjects/mathematics/topics/`.

1. `jss-algebra/letters-for-numbers.lesson.json`, "Find the value" (5a − 2b, b = −4). The step multiplies 2 by −4.
   - Before: "Multiply first. A negative times a negative is positive."
   - After: "Multiply first. 5 times 3 is 15, and 2 times negative 4 is negative 8."
2. `jss-shapes-and-graphs/ruler-and-compasses.lesson.json`. The lesson said to bisect 90° and 60° but had only taught bisecting a line.
   - Before: "To get 45°, bisect the 90° angle. To get 30°, bisect the 60° angle."
   - After: the same, preceded by "To **bisect an angle** at O, draw an arc with centre O that cuts both arms of the angle. From each of those two points, draw an arc of the same radius, so that the two new arcs cross. Join O to the crossing point."
3. `jss-number/directed-numbers.examples.json`. Unreal context.
   - Before: "the temperature in Jos is −3 °C"
   - After: "the temperature in London is −3 °C"
4. `jss-shapes-and-graphs/bearings-and-elevation.lesson.json`, warning.
   - Before: "Many students take the bearing from 180° or 360°. That is wrong."
   - After: "Many students subtract the bearing from 180° or 360° to find the way back. That is wrong."
5. `jss-measurement/circles-and-cylinders.lesson.json`, worked example.
   - Before: "A window is a rectangle 14 cm wide …" and "together they make the window."
   - After: "A paper card is a rectangle 14 cm wide …" and "together they make the card."

## For a human teacher

1. Class placing against the scheme your schools use: ruler-and-compasses constructions in JSS1; Pythagoras' theorem in JSS2.
2. `simple-graphs.examples.json`, second example, finds a gradient with m = (y₂ − y₁)/(x₂ − x₁). Neither the JSS2 lesson nor its objectives mention gradient. Keep, move to JSS3 or remove?
3. Similar shapes (JSS3) covers area and volume factors, including cube roots in questions. Is that wanted at this level?
4. Trapezium is defined as having "exactly one" pair of parallel sides. Some books say "at least one". Is ours the school convention? The same for how the kite is described.
5. The solids lesson gives a cylinder "two curved edges and no vertex" and a cone "one pointed tip" without calling it a vertex. Do your textbooks count these the same way?
6. Sine, cosine and tangent always supplies the ratio's value. Should JSS3 pupils also read tables?
7. Prices (rice, petrol, fans, fares) are believable but date quickly. A yearly look is worth it.

## Checks run

- `npm run content:validate`: PASS, 0 errors, 97 warnings.
- `npx vitest run --maxWorkers=1 tests/guards`: 7 files, 41 tests, all passed.
- `npx vitest run --maxWorkers=1 lib/content`: 25 files, 184 tests, all passed.
- A script over all JSS Mathematics questions found no two options with the same text or value.

## Not checked

- Questions: the banks hold 919. I read 541 (12 per lesson picked by a risk score, plus the lesson check questions) with their options and explanations, and did not rework every distractor. **The other 378 I did not read.** No fault was found in what I read, so no bank was read whole.
- `optionMisconceptions` mappings and the misconception catalogue: not looked at.
- Arithmetic was reworked by hand, not in Python.
- Lessons and cards were read as text from the JSON, not on screen in the app or printed. The lesson diagrams were viewed as rendered images of the SVG files.
- teachBack "accept" phrases were skimmed, not tested against pupil answers.
- The official NERDC curriculum document was not opened. Class placing rests on general knowledge.
- Constructions, labs, challenges and other content outside `topics/jss-*`: not part of this check.

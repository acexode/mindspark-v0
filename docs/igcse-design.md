# Cambridge IGCSE Mathematics (round 19)

Agreed 24 December 2026, started 25 December 2026. The first course for students outside the Nigerian curriculum: Cambridge IGCSE Mathematics **0580, Extended** (grades A* to E). One course serves 2025 to 2030: Cambridge says the 2028–2030 syllabus has no significant changes affecting teaching.

## Decisions

- **A course of its own**, `sec.igcse-mathematics`, not a view of `sec.mathematics`. Our senior lessons speak of WAEC, JAMB and naira, almost all their questions carry those boards, and about a third of the Extended content was missing (bounds, recurring decimals, histograms, functions, 3D trigonometry, vector geometry…).
- **Two classes, `IGCSE1` and `IGCSE2`**, a band of their own in `class-visibility.ts`. Every IGCSE lesson is open to both years, because schools teach the topics in different orders. `classLevelName` writes "IGCSE year 1". A curriculum is not a country: Nigerian international schools teach IGCSE too.
- **The course tree and the syllabus map come from one table**, `scripts/igcse/course.py`. Every section of the Extended syllabus belongs to at least one lesson and every lesson to a section (`validateIgcse`).
- **Written questions with parts and marks** (`<subtopic>.papers.json`, `lib/content/paper-question-schema.ts`), because the real papers have no multiple choice. Answers are typed maths a program can mark (`lib/domain/igcse/value.ts`); drawings and reasons are ticked by the student against the working. Method marks (M), accuracy marks (A) and marks on their own (B), as Cambridge gives them. Practice in the rest of the app uses the ordinary question bank.
- **Two papers** (`content/exams/igcse/exam.json`): Paper 2 without a calculator, Paper 4 with one; 100 marks and two hours each, half of the result each. The formula list is the one printed in the papers.
- **No grades are predicted.** Cambridge sets grade boundaries after each series. We show marks and percentages, and say so.
- **Our own questions only.** Cambridge does not allow its past questions in electronic form. Never copy or closely adapt one, never label ours as one, and never suggest Cambridge endorses us. The words "Cambridge IGCSE" only say what the course prepares for.
- **Core** (grades C to G) is not offered yet; its content is a part of Extended.

## Money and places in questions

Students are anywhere in the world. Use a mix of currencies and countries, and never the dollar sign for money in content: it marks maths. Write "45 dollars", "€45", "£45", "1200 rupees".

## Papers and marking (`/igcse`)

For a student in an IGCSE class with an account (`igcseAccess()`); a guest sees a sign-up gate.

- **Marking** is pure, in `lib/domain/igcse/`. The screen and the marker read a box with the same function (`readBox`), so what the student sees read back is what is marked. An answer is right, nearly right (the right value in the wrong form or accuracy: the last mark is lost), wrong, left blank, or one we can't read. **An answer we can't read is never a zero**: it is typed again, before or after handing in.
- **Marks for working are the student's to claim.** A right final answer earns the whole part. Otherwise the working is shown and the student ticks the lines on their own page; a line that needs the right answer has no box (`tickable`). Marks from the computer and marks the student ticked are always shown apart.
- **A paper** (`buildPaper`) has 100 marks, only questions its calculator rule allows, short ones first, all nine parts of the syllabus by `weight` (our own choice: Cambridge publishes none), and nothing from the last four papers while other questions remain. With too few questions it is shorter, with less time, and says so. `lib/server/igcse/real-papers.test.ts` checks this and every stored answer against the real content.
- **Sessions** are a store like the other mocks (`igcse-papers`), on the server's clock. `kind: "print"` is a paper to write on by hand: no clock, answers typed in later, or its mark scheme opened, after which nothing from it is recorded. A paper still being sat never shows its scheme.
- **State** is `StudentProfile.igcse`: papers with marks by section, how each question went last time (coverage is worked out from it on read), and one practice question waiting for its ticks. Export format version 10.
- **Course practice**: each question counts once (`src: "igcse"`), right from 60% of its marks, as soon as the student's ticks can no longer change that, and at the latest when they finish marking.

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

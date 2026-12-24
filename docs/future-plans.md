# Future plans

Ideas agreed for later. Nothing here is built yet.

## School management, students and parents (coming weeks)

The agreed plan is [schools-design.md](schools-design.md); it replaces the outline below.

Mindspark grows from a student app into a school management app.

- Students, parents and schools can each sign up.
- A parent account can link several children in different levels: JSS, SSS and university.
- Each child keeps their own profile and progress, and the parent sees all of them.

The two features below are the first steps toward this.

## Printable progress report (in progress)

A one-page report per student, printable or saved as PDF. Decisions:

- It covers every level: JSS, SSS and university. UTME and WAEC/NECO sections appear only where they apply.
- It carries the school's name and logo (kept as a local setting until there are school accounts).
- It has two tones, student and parent, on the same data.
- It is a pure function, profile in and report data out, so the parent view can later call it once per linked child.

Contents: mastery by subject, the UTME score range with the number of questions behind it, weak topics, time studied and streak.

## Classroom mode

A teacher sets a test on a laptop:

- subject and topics;
- number of questions;
- time limit.

Students take it on their own profiles. The teacher then sees the class results (scores, the questions most students got wrong, and who needs help) and can print them.

This is the smallest real step toward school management. It brings in the ideas of a teacher, a class and an assignment, which the school app will need.

## More feature ideas

Agreed order after the progress report:

1. **Interactive science simulations.** Small HTML simulations with sliders (projectile motion, titration, pendulum, circuits) for Physics, Chemistry and Biology. They run fully offline. Start with a few as a trial.
2. **Worked-example walkthroughs for Mathematics.** Each step of a solution appears in sequence. Pure content, no AI at run time.
3. **JSS content.** Planned for the week of 14 December 2026, starting with Mathematics and English, written by Sonnet subagents.
4. **AI-narrated lessons.** A lesson that talks through a diagram. Costly offline, so it waits for hosting.

### OpenMAIC (reference, not a base)

[THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) (MIT) generates multi-agent classrooms: slides, AI teacher and classmates, whiteboard, simulations. We borrow ideas, not the codebase: it needs PostgreSQL and online models for nearly everything, and it has no exam syllabus or mastery tracking. Small pieces may be reused with the licence notice kept.

### Google Classroom API (when hosted)

Needs hosting, the internet, and Google's OAuth verification (weeks, and stricter for children's data). Worth doing only if target schools use Google Classroom; check with two or three schools first. Useful parts: import a class roster to create student profiles, and post an assignment and return grades. Pairs with classroom mode.

## Not planned yet

- **Hosting online.** Mindspark runs offline on laptops for now. Real authentication (app-owned, not Clerk: decided 20 December 2026) and a database (Postgres via Drizzle and Neon) wait until it is hosted; the strategy is in `docs/feature-implementation-plan.md`, section 11; see `CLAUDE.md`, "Auth and persistence".
- **Set novel pack.** It stays marked `checkedAgainstBook: false` until a person checks it against a copy of the book.
